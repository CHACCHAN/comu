// 管理者が選んだ画像を、部屋の画像として送れる形にする。
// 送る前に、画面の側で縮めて書き直す: カードに出す大きさで足りる・撮った場所などの付いた情報（EXIF）が落ちる・
// ブラウザが開ける形式（HEIC・GIF など）なら何でも受けられる。
import { ROOM_IMAGE_MAX_BYTES } from "@comu/shared";

/** 長い辺の上限（px）。壁のタブレットのカードや、通話の画面の皿に出しても、粗く見えない大きさ。 */
const MAX_EDGE = 1280;
/** 書き直す時の質（0〜1）。 */
const QUALITY = 0.86;

/** 画像として開けなかった（壊れている・ブラウザの知らない形式）。 */
export class UnreadableImageError extends Error {}

/** 縦横の比を保ったまま、長い辺が `maxEdge` に収まる大きさ。小さい画像は、引き伸ばさない。 */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

async function draw(picture: ImageBitmap, maxEdge: number): Promise<Blob> {
  const { width, height } = fitWithin(picture.width, picture.height, maxEdge);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) throw new UnreadableImageError();
  context.drawImage(picture, 0, 0, width, height);

  // WebP は、小さくて、透けた所も残る。書けないブラウザ（PNG で返してくる）では、白い地の JPEG にする
  const webp = await encode(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  const jpeg = await encode(canvas, "image/jpeg");
  if (jpeg === null) throw new UnreadableImageError();
  return jpeg;
}

/**
 * 選んだファイルを、送れる画像（WebP か JPEG。長い辺は 1280px まで）にする。
 * 開けない時は `UnreadableImageError`。
 */
export async function prepareRoomImage(file: Blob): Promise<Blob> {
  let picture: ImageBitmap;
  try {
    // 写真の向き（EXIF）は、ここで絵に焼き込まれる
    picture = await createImageBitmap(file);
  } catch {
    throw new UnreadableImageError();
  }
  try {
    // ふつうは 1 回で収まる。細かい模様の大きな絵で、上限を越えた時だけ、もっと縮める
    for (let maxEdge = MAX_EDGE; maxEdge >= MAX_EDGE / 4; maxEdge /= 2) {
      const image = await draw(picture, maxEdge);
      if (image.size <= ROOM_IMAGE_MAX_BYTES) return image;
    }
    throw new UnreadableImageError();
  } finally {
    picture.close();
  }
}
