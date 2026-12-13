import type { CSSProperties, ReactNode } from "react";
import { PANEL } from "./Card";
import { cx } from "./cx";
import { ChevronRightIcon } from "./icons";

/*
 * キオスクのホーム（掲示板: 時計・天気予報・ニュース・写真・いまの様子）の盤。iPadOS のホーム画面の、ウィジェットの形:
 * 間をあけて並ぶ、角の丸い面。面そのものは、/ui と同じ部品で組む（見出しと中身は `PageCell`、一覧は `LineList`、
 * 何も無い時は `PageNote`、押す所は `Button`。どれも、自分で丸い面＝`PANEL` になる）。
 * ここにあるのは、キオスクにしか無い物だけ: 盤の並べ方（管理者が決めた ます目）・升の詰め方・広げる印と、
 * 中身（時計・天気・ニュース）の字の大きさ。
 */

/**
 * 升を並べる盤。升と升の間は、線ではなく、余白（地が見える）。`fit` は、見えている広さにぴったり収める時（ます目）。
 * 管理者が、何も置かずに空けた所は、地のまま。
 */
export function HomeGrid({
  fit,
  style,
  children,
}: {
  fit: boolean;
  /** ます目の数（`gridTemplateColumns`・`gridTemplateRows`）。 */
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div
      className={cx("animate-fade gap-3", fit ? "grid min-h-0 flex-1" : "flex flex-col")}
      style={style}
    >
      {children}
    </div>
  );
}

/**
 * 盤の升 1 つ（押すと広がる。押している間は、ほんの少し縮む）。中の面（`PageCell` などの `section`。丸い面）を、升の高さいっぱいに
 * 伸ばす。升は、中身の出し分けの基準（`[container-type:size]`。`@container` の幅と高さは、升の広さ）。
 */
export const HOME_CELL =
  "relative grid min-h-0 min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] transition-transform duration-150 [container-type:size] active:scale-[0.985] motion-reduce:transition-none";

/**
 * 升の中の面の余白を詰める（盤の升は、/ui の升より狭いので）。写真のように、面いっぱいに出す物には付けない。
 */
export const HOME_CELL_DENSE =
  "[&>section]:gap-2 [&>section]:px-3 [&>section]:py-4 @min-[14.5rem]:[&>section]:px-4 @min-[16rem]:[&>section]:px-5";

/** 広げた升の枠（盤の升 1 つが、ホームいっぱいになった形）。中の面を、枠の高さいっぱいに伸ばす。 */
export const HOME_OPENED =
  "grid min-h-0 min-w-0 animate-fade grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] [container-type:size]";

/**
 * 升の中身を、`PageCell` を使わずに組む時の面（時計）。丸い面（`PANEL`）と、升と同じ余白。
 */
export const HOME_FACE = cx("flex min-h-0 flex-col px-4 py-5 md:px-6 md:py-6", PANEL);

/**
 * 写真の面（升いっぱいの写真）。丸い面の角に合わせて、写真を切る。
 */
export const HOME_PHOTO = "relative isolate min-h-0 overflow-hidden rounded-card bg-well";

/**
 * 升の見出しの右（`PageCell` の `aside`）に置く物: 静かな 1 言（出どころ・場所。狭い升では出さない）と、
 * 押すと広がる印（/ui の、押して進む行と同じ「進む」の印。`more`）。
 */
export function HomeCellAside({ note, more = false }: { note?: ReactNode; more?: boolean }) {
  if (!note && !more) return null;
  return (
    <span className="flex min-w-0 items-center gap-3 text-ink-soft">
      {note && <span className="max-w-[12em] truncate text-lg @max-[24rem]:hidden">{note}</span>}
      {/* とても狭い升では、印を出さない（見出しを、折らずに 1 行に） */}
      {more && <ChevronRightIcon className="size-6 shrink-0 @max-[14.5rem]:hidden" />}
    </span>
  );
}

/**
 * 見出しの下の中身の所。`scroll` は、入りきらない分を、この中で送る時（広げた升）。寄せ方は、置く側が足す。
 */
export function HomeArea({
  scroll = false,
  className,
  children,
}: {
  scroll?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex min-h-0 flex-1 flex-col gap-4",
        scroll ? "overflow-y-auto overscroll-contain" : "overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}

// --- 中身（時計・天気・ニュース）の字。2 m 離れても読める大きさ。1 つの升で、見出し（`PageCell`）とあわせて 4 つまで ---

/** 大きな数字（いまの気温）。 */
export const HOME_FIGURE = "font-display text-5xl font-bold leading-none tabular-nums";

/** 主な言葉（天気の言葉・ニュースの見出し）。 */
export const HOME_LEAD = "font-display text-2xl font-bold leading-snug";

/** 小さな見出し（あす・あさって・日の名前）。 */
export const HOME_LABEL = "font-display text-xl font-bold leading-snug";

/** ふつうの言葉（最高と最低）。 */
export const HOME_TEXT = "text-xl leading-snug";

/** 添える言葉の大きさ（色は、置く側が決める）。 */
export const HOME_SMALL = "text-lg leading-snug";

/** 添える言葉（出どころ・いつ・雨の確率）。うすい字。 */
export const HOME_NOTE = cx(HOME_SMALL, "text-ink-soft");

/**
 * 広げた天気予報の、時間ごとの表。面の中の、小さな丸い枠に入れ、横に入りきらない分は、表を横に送る。
 * 行の見出し（`HOME_TABLE_HEAD`）は、送っても左に残る。いちばん上の行（`HOME_TABLE_TOP`）は、くぼみの色。
 */
export function HomeTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    // relative: 中の読み上げ用の字（absolute）を、この枠の中に留める（無いと、画面の幅が広がる）
    <div className="relative shrink-0 overflow-x-auto overscroll-x-contain rounded-inset ring-1 ring-line/70">
      <table aria-label={label} className="w-full border-collapse">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** 表のいちばん上の行（時刻）。 */
export const HOME_TABLE_TOP = "bg-well";

/** 表の、区切りの線のある行（雨の確率から下）。 */
export const HOME_TABLE_RULE = "border-line border-t";

/** 表の行の見出し（左の列。送っても残る）。 */
export const HOME_TABLE_HEAD =
  "sticky left-0 z-10 whitespace-nowrap border-line border-r bg-well px-4 py-2 text-left font-display text-lg font-bold leading-snug text-ink-soft [@container_(max-width:36rem)]:px-3";

/** 行の見出しの単位（「（mm）」）。狭い面では、次の行へ送る（見出しの列で、表の半分を取らない）。 */
export const HOME_TABLE_UNIT = "font-normal [@container_(max-width:36rem)]:block";

/** 表の升 1 つ。 */
export const HOME_TABLE_CELL = "min-w-17 px-1.5 py-2 text-center text-lg tabular-nums";

/** 気温の棒（高さで、上がり下がりが分かる。数字も、いつも添える）。高さは、置く側が `style` で渡す。 */
export const HOME_TABLE_BAR = "w-6 rounded-full bg-ground-deep";
