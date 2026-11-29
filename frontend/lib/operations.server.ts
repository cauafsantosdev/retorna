import { notFound } from "next/navigation";
import { ApiError } from "./api";
import type { Page } from "./registry";
import { uuidPattern } from "./registry.server";
import { serverRead } from "./session.server";

export async function options<T>(path: string): Promise<T[]> {
  const prefix = path + (path.includes("?") ? "&" : "?");
  const first = await serverRead<Page<T>>(`${prefix}page=1`);
  const rows = first.items;
  for (let page = 2; page <= Math.ceil(first.total / first.page_size); page++) {
    rows.push(...(await serverRead<Page<T>>(`${prefix}page=${page}`)).items);
  }
  return rows;
}

export async function operation<T>(path: string, id: string) {
  if (!uuidPattern.test(id)) notFound();
  try {
    return await serverRead<T>(`${path}/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
