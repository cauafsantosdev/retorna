import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api";
import { catalogKinds, directories, type Directory } from "@/lib/registry";
import { serverRead } from "@/lib/session.server";

export type SearchParams = Record<string, string | string[] | undefined>;
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function directoryKey(value: string): Directory {
  if (!Object.hasOwn(directories, value)) notFound();
  return value as Directory;
}

export async function readRegistry<T>(path: string): Promise<T | null> {
  try {
    return await serverRead<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}

export function listParams(params: SearchParams, directory: Directory) {
  const query = new URLSearchParams();
  if (typeof params.q === "string" && params.q.trim())
    query.set("q", params.q.trim().slice(0, 120));
  if (params.status === "archived" || params.status === "all")
    query.set("status", params.status);
  if (
    typeof params.page === "string" &&
    /^[1-9][0-9]{0,5}$/.test(params.page) &&
    Number(params.page) <= 100000
  ) {
    query.set("page", params.page);
  }
  if (
    directory === "catalogo" &&
    typeof params.kind === "string" &&
    Object.hasOwn(catalogKinds, params.kind)
  ) {
    query.set("kind", params.kind);
  }
  if (
    directory === "equipamentos" &&
    typeof params.customer_id === "string" &&
    uuidPattern.test(params.customer_id)
  ) {
    query.set("customer_id", params.customer_id);
  }
  return query;
}
