// 部屋の絵の候補を、LLM に作らせる。頼み方（絵の決まり）は、ここにある。
import { ROOM_PICTURE_COUNT, type RoomPicture, type RoomPicturesRequest } from "@comu/shared";
import { type ChatMessage, LlmError } from "./chat";
import { sanitizeSvg } from "./svg";

/**
 * 絵の決まり。comu の部屋の絵（`apps/web/src/ui/RoomPicture.tsx`）と同じ色・同じ線にそろえる。
 * 使える要素は、`svg.ts` が通す物と同じ（ほかの物を書いても、落ちる）。
 */
const RULES = `You draw small, flat, friendly pictograms as SVG for a home intercom app.
Reply with exactly one SVG document and nothing else: no explanation, no Markdown fences.

Rules:
- Root element: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
- Use only these elements: g, path, rect, circle, ellipse, line, polyline, polygon.
  No text, no images, no gradients, no filters, no style, no script, no links.
- Use only these colors: #2b2119 (outlines), #d9774a (main surfaces), #fff8ec (light surfaces),
  #f5b83d (one small warm accent, such as a lamp or a flame).
- Outlines: stroke="#2b2119" stroke-width="3" stroke-linecap="round" stroke-linejoin="round".
- Draw ONE object that stands for the room (a piece of furniture or a thing found there),
  centered, filling about 70% of the canvas. Rounded shapes. No background. At most 14 shapes.`;

/** 候補ごとの、頼み方の違い（同じ絵が 4 枚にならないように）。 */
const ANGLES = [
  "その部屋を、いちばん分かりやすく表す物を 1 つ。",
  "その部屋にある、別の家具を 1 つ。",
  "その部屋で使う、小さな物を 1 つ。",
  "正面から見た、できるだけ単純な形で 1 つ。",
];

function messagesFor(request: RoomPicturesRequest, index: number): ChatMessage[] {
  const lines = [`部屋の名前: ${request.name}`];
  if (request.hint) lines.push(`希望: ${request.hint}`);
  lines.push(`案 ${index + 1}: ${ANGLES[index % ANGLES.length]}`);
  return [
    { role: "system", content: RULES },
    { role: "user", content: lines.join("\n") },
  ];
}

/**
 * 部屋の絵の候補（`ROOM_PICTURE_COUNT` 枚まで）。候補ごとに 1 回ずつ、同時に頼み、使える絵だけを返す。
 * 1 枚も使えなければ、`LlmError`: 全部が同じ訳で失敗した時は、その訳。絵にならない返事だけだった時は `llm_no_picture`。
 */
export async function drawRoomPictures(
  ask: (messages: ChatMessage[]) => Promise<string>,
  request: RoomPicturesRequest,
): Promise<RoomPicture[]> {
  const results = await Promise.allSettled(
    Array.from({ length: ROOM_PICTURE_COUNT }, (_, index) => ask(messagesFor(request, index))),
  );
  const pictures: RoomPicture[] = [];
  let failure: LlmError | undefined;
  for (const result of results) {
    if (result.status === "rejected") {
      if (!(result.reason instanceof LlmError)) throw result.reason;
      failure ??= result.reason;
      continue;
    }
    const svg = sanitizeSvg(result.value);
    // 同じ絵は、1 枚にする
    if (svg !== null && !pictures.some((picture) => picture.svg === svg)) pictures.push({ svg });
  }
  if (pictures.length > 0) return pictures;
  if (failure !== undefined && results.every((result) => result.status === "rejected")) {
    throw failure;
  }
  throw new LlmError("llm_no_picture", "LLM の返事に、使える絵が無かった");
}
