// 画面から送られてくるファイル（部屋の画像など）を受ける・返す時の、共通の道具。
// ファイルは DB に置く（家の中の小さな物だけ。置き場所を増やさないので、DB の控えを取れば一緒に残る）。
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { jsonError } from "./http";

/** 本文の大きさを限る。越えたら 413 `file_too_large`（全部を読む前に断る）。 */
export function uploadLimit(maxBytes: number) {
  return bodyLimit({
    maxSize: maxBytes,
    onError: (c) => jsonError(c, 413, "file_too_large", "ファイルが大きすぎる"),
  });
}

export type ImageType = "image/png" | "image/jpeg" | "image/webp";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/**
 * 中身の先頭のバイトから、画像の形式を見分ける。PNG・JPEG・WebP のどれでもなければ null。
 * 送り主の言う形式（Content-Type）は見ない。SVG や HTML を、画像として置かせないため。
 */
export function imageTypeOf(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, PNG)) return "image/png";
  if (startsWith(bytes, JPEG)) return "image/jpeg";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return "image/webp";
  return null;
}

export type AudioType = "audio/mpeg" | "audio/wav" | "audio/ogg" | "audio/mp4";

const WAVE = [0x57, 0x41, 0x56, 0x45];
const OGG = [0x4f, 0x67, 0x67, 0x53];
const ID3 = [0x49, 0x44, 0x33];
const FTYP = [0x66, 0x74, 0x79, 0x70];

/**
 * 中身の先頭のバイトから、音の形式を見分ける。MP3・WAV・Ogg・M4A のどれでもなければ null。
 * 本当に鳴らせるかは、ここでは分からない（画面が、送る前に開いて確かめる）。
 */
export function audioTypeOf(bytes: Uint8Array): AudioType | null {
  if (startsWith(bytes, RIFF) && startsWith(bytes, WAVE, 8)) return "audio/wav";
  if (startsWith(bytes, OGG)) return "audio/ogg";
  if (startsWith(bytes, FTYP, 4)) return "audio/mp4";
  if (startsWith(bytes, ID3)) return "audio/mpeg";
  // タグの無い MP3 は、音のかたまりの頭（11 個の 1 と、0 でない「層」）から始まる
  const [first = 0, second = 0] = bytes;
  if (first === 0xff && (second & 0xe0) === 0xe0 && (second & 0x06) !== 0) return "audio/mpeg";
  return null;
}

/**
 * 置いてあるファイルを返す。
 * `pinned`（URL に、今の版が付いている）の時は、ブラウザに長く覚えさせる。中身が変わると版も変わるので、古い物は出ない。
 */
export function fileResponse(
  c: Context,
  file: { bytes: Uint8Array; contentType: string },
  pinned: boolean,
) {
  return c.body(new Uint8Array(file.bytes), 200, {
    "Content-Type": file.contentType,
    "Cache-Control": pinned ? "private, max-age=31536000, immutable" : "private, no-cache",
    // 形式を、ブラウザに推し量らせない
    "X-Content-Type-Options": "nosniff",
  });
}
