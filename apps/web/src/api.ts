import type { AppType } from "@comu/api";
import { errorResponseSchema } from "@comu/shared";
import { hc } from "hono/client";
import { getDeviceToken } from "./device-token";

/** 登録済みのタブレットは、全部の呼び出しに端末トークンを付ける。 */
function authHeaders(): Record<string, string> {
  const token = getDeviceToken();
  return token === null ? {} : { Authorization: `Bearer ${token}` };
}

/**
 * api の呼び出し口。パスと返事の型は api の定義から来る。
 * api は、いつも画面と同じ origin にある（タブレットのアプリも、サーバーの画面を開いている）。
 */
export const api = hc<AppType>("/", { headers: authHeaders }).api;

/** 合図（WebSocket）の入口。ブラウザの WebSocket はヘッダを付けられないので、切符を URL に付ける。 */
export function realtimeSocketUrl(ticket: string): string {
  const origin = window.location.origin.replace(/^http/, "ws");
  return `${origin}/api/realtime/ws?ticket=${encodeURIComponent(ticket)}`;
}

/** ログインの入口。fetch ではなく、ブラウザがこの URL へ移動する。 */
export function loginUrl(returnTo: string): string {
  return `/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`;
}

/**
 * api が失敗を返した時の例外。画面は `code` で出し分ける。
 * api に届かなかった時は `code` が "network"、`status` が 0。
 */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(`api: ${code} (${status})`);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

type Reply = { ok: boolean; status: number; json(): Promise<unknown> };

/** 共有のスキーマ（Zod）のうち、ここで使う部分。 */
type Schema<T> = { parse(data: unknown): T };

/**
 * api を呼び、返事を共有のスキーマで確かめて返す。失敗は `ApiError` にそろえる。
 * 本文の無い返事（204）は、スキーマを渡さずに呼ぶ。
 */
export async function call(request: Promise<Reply>): Promise<void>;
export async function call<T>(request: Promise<Reply>, schema: Schema<T>): Promise<T>;
export async function call(request: Promise<Reply>, schema?: Schema<unknown>): Promise<unknown> {
  let reply: Reply;
  try {
    reply = await request;
  } catch {
    throw new ApiError("network", 0);
  }
  if (!reply.ok) {
    const body = errorResponseSchema.safeParse(await reply.json().catch(() => null));
    throw new ApiError(body.success ? body.data.error.code : "unknown", reply.status);
  }
  if (schema === undefined) return;
  return schema.parse(await reply.json());
}

/**
 * api から、終わりの無い流れ（カメラの映像など）を取る。失敗は `ApiError` にそろえる。
 * 止める時は、呼ぶ時に渡した `signal` を abort する。
 */
export async function openStream(
  request: Promise<Reply & { body: ReadableStream<Uint8Array> | null }>,
): Promise<ReadableStream<Uint8Array>> {
  let reply: Awaited<typeof request>;
  try {
    reply = await request;
  } catch {
    throw new ApiError("network", 0);
  }
  if (!reply.ok || reply.body === null) {
    const body = errorResponseSchema.safeParse(await reply.json().catch(() => null));
    throw new ApiError(body.success ? body.data.error.code : "unknown", reply.status);
  }
  return reply.body;
}

/** api から、ファイルの中身（画像など）を取る。失敗は `ApiError` にそろえる。 */
export async function download(request: Promise<Reply & { blob(): Promise<Blob> }>): Promise<Blob> {
  let reply: Awaited<typeof request>;
  try {
    reply = await request;
  } catch {
    throw new ApiError("network", 0);
  }
  if (!reply.ok) {
    const body = errorResponseSchema.safeParse(await reply.json().catch(() => null));
    throw new ApiError(body.success ? body.data.error.code : "unknown", reply.status);
  }
  return reply.blob();
}
