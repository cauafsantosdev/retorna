import logging
from collections.abc import AsyncGenerator, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from tempfile import SpooledTemporaryFile
from threading import BoundedSemaphore
from typing import BinaryIO, cast

from fastapi import Request
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import ValidationError
from pypdf import PdfReader
from pypdf.errors import PyPdfError
from python_multipart.exceptions import FormParserError
from starlette.datastructures import FormData, Headers, UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser
from starlette.requests import ClientDisconnect

from app.errors import AppError
from app.evidence.schemas import AttachmentInput, MediaType

FORM_OVERHEAD = 16 * 1024
MAX_PIXELS = 25_000_000
IMAGE_TYPES: dict[str, MediaType] = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
decode_slots = BoundedSemaphore(2)
# PDF parser diagnostics may contain submitted document data.
logging.getLogger("pypdf").setLevel(logging.CRITICAL)


class BodyTooLarge(MultiPartException):
    """The streamed request exceeded the bounded multipart envelope."""


@dataclass(frozen=True)
class Content:
    file: BinaryIO
    media_type: MediaType
    size: int


def too_large() -> AppError:
    return AppError(413, "file_too_large", "O arquivo excede o limite de tamanho da OS.")


def invalid_file() -> AppError:
    return AppError(
        415, "invalid_file", "Envie uma imagem JPEG, PNG ou WebP válida ou um PDF válido."
    )


@contextmanager
def validated_content(file: BinaryIO, size: int, limit: int) -> Iterator[Content]:
    """Determine content type from bytes and stream a metadata-free copy of any image."""
    if size > limit:
        raise too_large()
    is_pdf = file.read(8).startswith(b"%PDF-")
    file.seek(0)
    if is_pdf:
        try:
            reader = PdfReader(file, strict=True)
            pages = reader.root_object.get("/Pages")
            if reader.is_encrypted or pages is None or not len(reader.pages):
                raise invalid_file()
        except (PyPdfError, OSError, TypeError, ValueError, KeyError, RecursionError):
            raise invalid_file() from None
        file.seek(0)
        yield Content(file, "application/pdf", size)
        return

    with decode_slots, SpooledTemporaryFile(max_size=1024 * 1024) as clean:
        try:
            with Image.open(file, formats=tuple(IMAGE_TYPES)) as source:
                format_name = source.format
                if (
                    format_name not in IMAGE_TYPES
                    or source.width * source.height > MAX_PIXELS
                    or getattr(source, "is_animated", False)
                ):
                    raise invalid_file()
                source.verify()
            file.seek(0)
            with Image.open(file, formats=tuple(IMAGE_TYPES)) as source:
                ImageOps.exif_transpose(source, in_place=True)
                mode = (
                    "RGBA"
                    if format_name != "JPEG"
                    and ("A" in source.getbands() or "transparency" in source.info)
                    else "RGB"
                )
                source.thumbnail((2560, 2560))
                with source.convert(mode) as converted, Image.new(mode, source.size) as image:
                    image.paste(converted)
                    image.save(clean, format=format_name, quality=88)
        except (
            UnidentifiedImageError,
            Image.DecompressionBombError,
            OSError,
            ValueError,
            SyntaxError,
            OverflowError,
            TypeError,
            KeyError,
        ):
            raise invalid_file() from None
        clean_size = clean.tell()
        if clean_size > limit:
            raise too_large()
        clean.seek(0)
        yield Content(cast(BinaryIO, clean), IMAGE_TYPES[format_name], clean_size)


def upload_parts(
    form_items: list[tuple[str, str | UploadFile]],
) -> tuple[UploadFile, AttachmentInput]:
    fields = dict(form_items)
    uploaded = fields.pop("file", None)
    if (
        len(fields) + 1 != len(form_items)
        or not isinstance(uploaded, UploadFile)
        or not uploaded.size
    ):
        raise AppError(422, "invalid_upload", "Selecione um arquivo para enviar.")
    try:
        metadata = AttachmentInput.model_validate(fields)
    except ValidationError as error:
        raise AppError(
            422,
            "invalid_upload",
            "Confira os dados da evidência.",
            {str(err["loc"][0]): "Valor inválido." for err in error.errors()},
        ) from None
    return uploaded, metadata


class UploadParser(MultiPartParser):
    def __init__(self, headers: Headers, stream: AsyncGenerator[bytes], file_limit: int) -> None:
        super().__init__(headers, stream, max_files=1, max_fields=2, max_part_size=4096)
        self.file_limit = file_limit
        self.file_bytes = 0
        self.complete = False

    def on_part_data(self, data: bytes, start: int, end: int) -> None:
        if self._current_part.file is not None:
            self.file_bytes += end - start
            if self.file_bytes > self.file_limit:
                raise BodyTooLarge("")
        super().on_part_data(data, start, end)

    def on_end(self) -> None:
        self.complete = True

    async def parse(self) -> FormData:
        # Close spooled files also on disconnects, truncation and multipart syntax errors.
        try:
            form = await super().parse()
            if not self.complete:
                raise MultiPartException("Incomplete multipart form.")
            return form
        except BaseException:
            for file in self._files_to_close_on_error:
                file.close()
            raise


async def read_upload(request: Request, limit: int) -> FormData:
    body_limit = limit + FORM_OVERHEAD
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdecimal() and int(content_length) > body_limit:
        raise too_large()
    if request.headers.get("content-type", "").split(";", 1)[0].lower() != "multipart/form-data":
        raise AppError(415, "invalid_upload", "Use um formulário com um arquivo.")

    async def bounded() -> AsyncGenerator[bytes]:
        received = 0
        async for chunk in request.stream():
            received += len(chunk)
            if received > body_limit:
                raise BodyTooLarge("")
            yield chunk

    try:
        return await UploadParser(request.headers, bounded(), limit).parse()
    except BodyTooLarge:
        raise too_large() from None
    except (MultiPartException, FormParserError, ClientDisconnect):
        raise AppError(422, "invalid_upload", "Envio incompleto ou inválido.") from None
