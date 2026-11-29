import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError, readResponse } from "@/lib/api";
import type { Session } from "@/lib/auth";

const cookieName = "retorna_session";

export async function serverRead<T>(path: string): Promise<T> {
  const token = (await cookies()).get(cookieName)?.value ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) redirect("/login");
  const api = process.env.INTERNAL_API_URL ?? "http://backend:8000";
  const headers = { Cookie: `${cookieName}=${token}` };
  try {
    return await readResponse<T>(
      await fetch(`${api}/api/v1${path}`, {
        cache: "no-store",
        headers,
        signal: AbortSignal.timeout(6000),
      }),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
}

export const requireSession = cache(() => serverRead<Session>("/auth/session"));

export async function readAdminData<T>(path: string): Promise<T | null> {
  try {
    return await serverRead<T>(path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}
