// ホームの配置の案を、LLM に作らせる。頼み方（ます目の決まり）は、ここにある。
// LLM の返事は、信じない: JSON として読み、配置の決まり（`homeLayoutSchema`）で確かめた物だけを通す。
import {
  HOME_GRID,
  HOME_LAYOUT_PROPOSAL_COUNT,
  HOME_WIDGET_MIN,
  type HomeLayout,
  type HomeLayoutProposalsRequest,
  homeLayoutSchema,
} from "@comu/shared";
import { collect } from "./candidates";
import { type ChatMessage, LlmError } from "./chat";

/** 置ける物の、LLM への説明（英語）。 */
const WIDGETS: Record<keyof typeof HOME_WIDGET_MIN, string> = {
  clock: "clock and date",
  weather: "weather forecast",
  news: "news headlines (a list of text lines)",
  photos: "photo frame (one photo at a time)",
  now: "who is talking with whom, and which tablets are online (a list)",
};

const RULES = `You arrange the widgets on the home screen of a wall-mounted tablet (landscape) for a home intercom app.
Reply with exactly one JSON array and nothing else: no explanation, no Markdown fences.

The screen is a grid of ${HOME_GRID.columns} columns (x: 0-${HOME_GRID.columns - 1}) and ${HOME_GRID.rows} rows (y: 0-${HOME_GRID.rows - 1}).
Each item is {"kind": string, "x": int, "y": int, "w": int, "h": int}: x,y is the top-left cell, w,h the size in cells.
Widgets (each at most once) and their minimum size (w x h):
${Object.entries(WIDGETS)
  .map(([kind, words]) => {
    const min = HOME_WIDGET_MIN[kind as keyof typeof HOME_WIDGET_MIN];
    return `- "${kind}": ${words} (min ${min.w}x${min.h})`;
  })
  .join("\n")}

Rules:
- x + w <= ${HOME_GRID.columns} and y + h <= ${HOME_GRID.rows}. No two widgets overlap.
- Place all five widgets unless the wish says to leave some out.
- Fill the whole grid: no empty cells if possible.`;

/** 案ごとの、頼み方の違い（同じ配置が並ばないように）。 */
const ANGLES = [
  "写真を、いちばん大きく。",
  "時計と天気を、大きく。遠くからでも見えるように。",
  "いまの様子とニュースを、読みやすく大きく。",
];

function messagesFor(request: HomeLayoutProposalsRequest, index: number): ChatMessage[] {
  const lines: string[] = [];
  if (request.hint) lines.push(`希望: ${request.hint}`);
  lines.push(`案 ${index + 1}: ${ANGLES[index % ANGLES.length]}`);
  return [
    { role: "system", content: RULES },
    { role: "user", content: lines.join("\n") },
  ];
}

/** 並べる順（比べる時・返す時）。 */
const byPlace = (a: HomeLayout[number], b: HomeLayout[number]) => a.y - b.y || a.x - b.x;

/**
 * 返事の字から、配置を取り出す。説明の字や Markdown の囲みに包まれていても、最初の `[` から最後の `]` までを読む。
 * JSON でない・決まりに合わない（重なる・はみ出す・小さすぎる・知らない物）・何も置いていない返事は、使わない（null）。
 */
export function parseHomeLayout(reply: string): HomeLayout | null {
  const start = reply.indexOf("[");
  const end = reply.lastIndexOf("]");
  if (start === -1 || end <= start) return null;
  let value: unknown;
  try {
    value = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return null;
  }
  const parsed = homeLayoutSchema.safeParse(value);
  if (!parsed.success || parsed.data.length === 0) return null;
  // 決まった項目だけにして、左上から並べる
  return parsed.data.map(({ kind, x, y, w, h }) => ({ kind, x, y, w, h })).sort(byPlace);
}

/**
 * ホームの配置の案（`HOME_LAYOUT_PROPOSAL_COUNT` つまで）。案ごとに 1 回ずつ、同時に頼み、決まりに合う物だけを返す。
 * 1 つも使えなければ、`LlmError`（全部が同じ訳で失敗した時は、その訳。使えない返事だけだった時は `llm_no_layout`）。
 */
export function proposeHomeLayouts(
  ask: (messages: ChatMessage[]) => Promise<string>,
  request: HomeLayoutProposalsRequest,
): Promise<HomeLayout[]> {
  return collect(
    Array.from({ length: HOME_LAYOUT_PROPOSAL_COUNT }, (_, index) =>
      ask(messagesFor(request, index)),
    ),
    parseHomeLayout,
    (layout) => JSON.stringify(layout),
    new LlmError("llm_no_layout", "LLM の返事に、使える配置が無かった"),
  );
}
