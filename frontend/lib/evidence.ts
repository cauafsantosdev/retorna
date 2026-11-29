import { ApiError } from "./api";

export const categories = {
  receipt: "Recebimento",
  diagnosis: "Diagnóstico",
  before: "Antes",
  after: "Depois",
  documents: "Documentos",
  other: "Outras evidências",
};

export type Attachment = {
  id: string;
  category: keyof typeof categories;
  caption: string;
  media_type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  size: number;
  author_name: string;
  created_at: string;
  public: boolean;
  removed_at: string | null;
  removed_by_name: string | null;
};

export type Gallery = {
  active: Attachment[];
  removed: Attachment[];
  max_upload_bytes: number;
  max_attachments: number;
};

export function sendEvidence(
  path: string,
  form: FormData,
  csrf: string,
  progress: (percent: number) => void,
): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const fail = () => reject(new Error("Falha na conexão. Tente novamente."));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        progress(Math.round((100 * event.loaded) / event.total));
      }
    };
    xhr.onerror = fail;
    xhr.onabort = fail;
    xhr.onload = () => {
      if (xhr.status === 201 && xhr.response) return resolve(xhr.response);
      reject(
        new ApiError(
          xhr.status,
          xhr.response?.error ?? {
            code: "unavailable",
            message: "Não foi possível enviar a evidência. Tente novamente.",
            fields: {},
          },
        ),
      );
    };
    xhr.open("POST", `/api/v1${path}`);
    xhr.responseType = "json";
    xhr.setRequestHeader("X-CSRF-Token", csrf);
    xhr.send(form);
  });
}
