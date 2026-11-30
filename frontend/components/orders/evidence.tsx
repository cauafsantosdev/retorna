"use client";

import Image from "next/image";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, mutate } from "@/lib/api";
import {
  categories,
  sendEvidence,
  type Attachment,
  type Gallery,
} from "@/lib/evidence";
import { dateTime } from "@/lib/registry";
import { linkClass } from "@/components/registry/list";
import { Label, heading, input, panel } from "./shared";

const imageTypes = "image/jpeg,image/png,image/webp";
const formatLimit = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 2,
});

export function Evidences({
  initial,
  path,
  csrf,
  editable,
  canShare,
}: {
  initial: Gallery;
  path: string;
  csrf: string;
  editable: boolean;
  canShare: boolean;
}) {
  const [gallery, setGallery] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const [success, setSuccess] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  function showError(reason: unknown) {
    if (reason instanceof ApiError && reason.status === 401) {
      window.location.replace("/login");
      return;
    }
    if (reason instanceof ApiError) {
      setError(reason.message);
      if (
        reason.detail.code === "invalid_file" ||
        reason.detail.code === "file_too_large"
      ) {
        setField("file");
      } else {
        setField(Object.keys(reason.detail.fields)[0] ?? "");
      }
    } else {
      setError("Falha na conexão. Tente novamente.");
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess("");
    setField("");
    if (!file || file.size > gallery.max_upload_bytes) {
      setField("file");
      setError(
        file
          ? "O arquivo excede o limite de tamanho da OS."
          : "Selecione um arquivo para enviar.",
      );
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("file", file);
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      const saved = await sendEvidence(path, data, csrf, setProgress);
      setGallery((previous) => ({
        ...previous,
        active: [saved, ...previous.active],
      }));
      setFile(null);
      form.reset();
      setSuccess("Evidência enviada.");
    } catch (failure) {
      showError(failure);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function update(attachment: Attachment, remove = false) {
    const prompt = remove
      ? "Remover esta evidência? O arquivo ficará indisponível e a remoção será registrada."
      : "Autorizar esta evidência para o acompanhamento do cliente?";
    if ((remove || !attachment.public) && !window.confirm(prompt)) return;
    setBusy(true);
    setError("");
    setField("");
    setSuccess("");
    try {
      const saved = await mutate<Attachment>(
        `${path}/${attachment.id}${remove ? "" : "/visibility"}`,
        remove ? "DELETE" : "PUT",
        remove ? undefined : { public: !attachment.public },
        csrf,
      );
      setGallery((previous) => ({
        ...previous,
        active: remove
          ? previous.active.filter((item) => item.id !== saved.id)
          : previous.active.map((item) =>
              item.id === saved.id ? saved : item,
            ),
        removed: remove ? [saved, ...previous.removed] : previous.removed,
      }));
      setSuccess(remove ? "Evidência removida." : "Visibilidade salva.");
    } catch (failure) {
      showError(failure);
    } finally {
      setBusy(false);
    }
  }

  const full = gallery.active.length >= gallery.max_attachments;
  return (
    <section className={panel} aria-labelledby="evidence-heading">
      <h2 id="evidence-heading" tabIndex={-1} className={heading}>
        Evidências da OS
      </h2>
      <p className="text-sm text-muted-foreground">
        {gallery.active.length} de {gallery.max_attachments} anexos ativos ·
        JPEG, PNG, WebP ou PDF · até{" "}
        {formatLimit.format(gallery.max_upload_bytes / 1048576)} MiB por
        arquivo.
      </p>
      {editable && full && <p>A OS atingiu o limite de evidências ativas.</p>}
      {editable && !full && (
        <form
          method="post"
          className="grid gap-3 rounded-xl border p-3 sm:p-4"
          onSubmit={upload}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-3">
            <input
              type="file"
              ref={picker}
              hidden
              aria-label="Arquivo da evidência"
              aria-invalid={field === "file"}
              accept={imageTypes + ",application/pdf"}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                if (chosen) setFile(chosen);
                event.target.value = "";
              }}
            />
            <input
              type="file"
              ref={camera}
              hidden
              tabIndex={-1}
              accept={imageTypes}
              capture="environment"
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                if (chosen) setFile(chosen);
                event.target.value = "";
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                aria-describedby={
                  field === "file"
                    ? "arquivo-selecionado evidence-error"
                    : "arquivo-selecionado"
                }
                onClick={() => picker.current?.click()}
              >
                Selecionar arquivo
              </Button>
              <Button variant="outline" onClick={() => camera.current?.click()}>
                Tirar foto
              </Button>
            </div>
            <p
              id="arquivo-selecionado"
              aria-live="polite"
              className="text-sm break-words text-muted-foreground"
            >
              {file
                ? `Selecionado: ${file.name}`
                : "Nenhum arquivo selecionado."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Label label="Categoria">
                <select
                  name="category"
                  className={input}
                  aria-invalid={field === "category"}
                  aria-describedby={
                    field === "category" ? "evidence-error" : undefined
                  }
                >
                  {Object.entries(categories).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Label>
              <Label label="Legenda (opcional)">
                <input
                  name="caption"
                  maxLength={240}
                  className={input}
                  aria-invalid={field === "caption"}
                  aria-describedby={
                    field === "caption" ? "evidence-error" : undefined
                  }
                />
              </Label>
            </div>
            <Button type="submit" className="justify-self-start">
              Enviar evidência
            </Button>
          </fieldset>
          {progress !== null && (
            <div className="grid gap-1">
              <progress
                className="w-full accent-primary"
                aria-label="Progresso do envio"
                value={progress}
                max={100}
              />
              <p role="status" className="text-sm">
                {progress === 100
                  ? "Validando e salvando o arquivo…"
                  : `Enviando arquivo, ${progress}%`}
              </p>
            </div>
          )}
        </form>
      )}
      {error && (
        <p role="alert" id="evidence-error" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm text-primary">
          {success}
        </p>
      )}
      {gallery.active.length === 0 ? (
        <p>Nenhuma evidência anexada.</p>
      ) : (
        <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
          {gallery.active.map((item) => {
            const pdf = item.media_type === "application/pdf";
            const source = `/api/v1${path}/${item.id}/content`;
            const label = item.caption || categories[item.category];
            return (
              <li
                key={item.id}
                className="grid min-w-0 content-start gap-2 rounded-xl border p-3"
              >
                {!pdf && (
                  <a
                    href={source}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Abrir imagem: ${label}`}
                    className="relative block aspect-video overflow-hidden rounded-lg bg-muted focus-visible:outline-ring"
                  >
                    <Image
                      src={source}
                      unoptimized
                      alt={label}
                      fill
                      className="object-contain"
                    />
                  </a>
                )}
                <p className="break-words font-medium">{label}</p>
                <p className="break-words text-sm text-muted-foreground">
                  {categories[item.category]} · {item.author_name} ·{" "}
                  {dateTime.format(new Date(item.created_at))}
                </p>
                <p className="text-sm">
                  {item.public ? "Compartilhamento autorizado" : "Privada"}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    className={linkClass + " inline-flex min-h-11 items-center"}
                    href={source + "?download=true"}
                  >
                    {pdf ? "Baixar PDF" : "Baixar imagem"}
                  </a>
                  {editable && canShare && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void update(item)}
                    >
                      {item.public
                        ? "Tornar privada"
                        : "Autorizar compartilhamento"}
                    </Button>
                  )}
                  {editable && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void update(item, true)}
                    >
                      Remover {pdf ? "PDF" : "imagem"}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {gallery.removed.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2">
            Evidências removidas ({gallery.removed.length})
          </summary>
          <ul className="grid gap-2 text-sm">
            {gallery.removed.map((item) => (
              <li key={item.id} className="break-words">
                {item.caption || categories[item.category]} · removida por{" "}
                {item.removed_by_name} em{" "}
                {item.removed_at && dateTime.format(new Date(item.removed_at))}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
