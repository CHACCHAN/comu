import { HOME_GRID, type HomeWidget, type HomeWidgetKind, knownHomeWidgets } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { errorMessage } from "../../messages";
import { useHome } from "../../queries";
import { ConnectionNotice } from "../../realtime/ConnectionNotice";
import { WIDGETS } from "../../screens/home/widgets";
import { MissedCalls } from "../../screens/MissedCalls";
import { Button } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { EmptyState } from "../../ui/EmptyState";
import { HOME_CELL, HOME_CELL_DENSE, HOME_OPENED, HomeGrid } from "../../ui/HomeTile";
import { ChevronLeftIcon, ExpandIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PageNote } from "../../ui/WebPage";
import { NowPanel, NowPill } from "../NowPanel";
import { ClockWidget, type HomeOwner } from "./ClockWidget";
import { NewsWidget } from "./NewsWidget";
import { PhotoWidget } from "./PhotoWidget";
import { WeatherWidget } from "./WeatherWidget";

/** 狭い画面（縦に積む時）の、面の高さ。広い画面では、ます目が決める。 */
const STACKED: Record<HomeWidgetKind, string> = {
  clock: "h-56",
  weather: "h-112",
  news: "h-80",
  photos: "aspect-4/3",
  // 狭い画面では、「いまの様子」は、上に 1 行の札にして出す（NowPill）
  now: "hidden",
};

/**
 * ホームを送る所。画面の枠（AppShell）では、窓ではなく、中身の所（`main`）が送られる。
 */
function scroller(): Element | null {
  return document.querySelector("main");
}

/** 押しても、面を広げない物（その物の働きをする）。 */
const INTERACTIVE = "button, a, input, select, summary, label";

/** ます目の上の、置く所。 */
function cellOf(widget: HomeWidget): CSSProperties {
  return {
    gridColumn: `${widget.x + 1} / span ${widget.w}`,
    gridRow: `${widget.y + 1} / span ${widget.h}`,
  };
}

/**
 * キオスクのホーム（スマートホームのトップ画面）。管理者が決めた配置の通りに、時計・天気予報・ニュース・写真・いまの様子を並べる。
 * 見た目は /ui のホームの升と同じ（`ui/HomeTile.tsx`）: 細い線で区切った升に、大きな平らな見出し。動きは、すっと出るだけ。
 * `fit` の時（広い画面）は、見えている広さにぴったり収め、送らずに全部が見える。
 * 狭い画面（縦に置いたタブレット）では、上から順に、縦に積む。「いまの様子」は、いちばん上に 1 行の札（`NowPill`）にして出す。
 * 面を押すと、その面だけが、ホームいっぱいに広がる（レールは、そのまま）。広げた面では、詳しく見られる
 * （予報の全部・見出しの全部と分野・写真を自分で送る）。「ホームに戻る」か Esc で、元の配置に戻る。
 */
export function HomeBoard({
  owner,
  fit,
  calling,
}: {
  owner: HomeOwner;
  fit: boolean;
  calling: ReturnType<typeof useStartCall>;
}) {
  const home = useHome();
  /** 広げている面。`keyboard` は、キーボード（面の中の「…を広げる」）で広げた時。 */
  const [opened, setOpened] = useState<{ kind: HomeWidgetKind; keyboard: boolean } | null>(null);
  /** キーボードで広げて、戻った時に、選び直す面（元いた所へ、戻す）。 */
  const [returned, setReturned] = useState<HomeWidgetKind | null>(null);
  /** 広げる前に、送ってあった所（狭い画面。戻った時に、同じ所へ戻す）。 */
  const scrolled = useRef(0);

  const open = (kind: HomeWidgetKind, keyboard: boolean) => {
    scrolled.current = scroller()?.scrollTop ?? 0;
    setOpened({ kind, keyboard });
    setReturned(null);
  };
  const close = () => {
    setReturned(opened?.keyboard ? opened.kind : null);
    setOpened(null);
  };

  useEffect(() => {
    // 広げたら上から見せ、戻ったら、元の所へ（狭い画面は、縦に長いので）
    scroller()?.scrollTo({ top: opened === null ? scrolled.current : 0 });
    if (opened === null) return;
    const onKey = (event: KeyboardEvent) => {
      // ダイアログ（通話・知らせ）が前に出ている時の Esc は、そちらの物
      if (event.key === "Escape" && document.querySelector("dialog[open]") === null) {
        setReturned(opened.keyboard ? opened.kind : null);
        setOpened(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [opened]);

  if (!home.data) {
    if (home.error) {
      return (
        <div className="flex max-w-xl flex-col items-start gap-4">
          <Notice tone="danger">{errorMessage(home.error)}</Notice>
          <Button onClick={() => home.refetch()}>もう一度試す</Button>
        </div>
      );
    }
    return <PageNote>読み込んでいます</PageNote>;
  }

  const { settings, photos } = home.data;
  const layout = knownHomeWidgets(home.data.layout);
  if (layout.length === 0) {
    return (
      <EmptyState title="ホームに、まだ何も置いていません">
        管理者が、時計や天気予報を置くと、ここに出ます。
      </EmptyState>
    );
  }

  const content: Record<HomeWidgetKind, (full: boolean) => ReactNode> = {
    clock: (full) => <ClockWidget owner={owner} full={full} />,
    weather: (full) => (
      <WeatherWidget chosen={(settings.weatherSource ?? null) !== null} full={full} />
    ),
    news: (full) => <NewsWidget chosen={settings.newsSources.length > 0} full={full} />,
    photos: (full) => <PhotoWidget photos={photos} seconds={settings.photoSeconds} full={full} />,
    now: (full) => <NowPanel calling={calling} full={full} />,
  };

  // 広げている面（管理者が、その面を外した時は、元の配置に戻る）
  const wide = layout.find((widget) => widget.kind === opened?.kind);
  if (wide !== undefined) {
    return (
      <section
        aria-label={`${WIDGETS[wide.kind].name}（広げています）`}
        className={cx("flex flex-col gap-4", fit && "min-h-0 flex-1")}
      >
        <div className="flex shrink-0">
          {/* キーボードで来た人は、ここから続けられる（指で広げた時は、枠を出さない） */}
          <Button autoFocus={opened?.keyboard} className="pl-4!" onClick={close}>
            <ChevronLeftIcon />
            ホームに戻る
          </Button>
        </div>
        {/* 広げた升の名前は、升の中の見出しが言う */}
        <div
          className={cx(
            HOME_OPENED,
            wide.kind !== "photos" && HOME_CELL_DENSE,
            // 縦に積んだホームでも、見えている高さを、ほぼ使い切る（入りきらない分は、面の中で送る）。
            // 引く分: 上下の余白・「ホームに戻る」の段・地震の帯
            fit ? "flex-1" : "h-[max(24rem,calc(100dvh-var(--alert-space,0px)-9.5rem))]",
          )}
        >
          {content[wide.kind](true)}
        </div>
      </section>
    );
  }

  // 縦に積む時は、上にある物から、同じ高さなら左から
  const ordered = fit ? layout : [...layout].sort((a, b) => a.y - b.y || a.x - b.x);
  const hasNow = layout.some((widget) => widget.kind === "now");

  return (
    <>
      {/* 出られなかった呼び出しがあれば、いちばん上に（無ければ、何も出ない） */}
      <MissedCalls calling={calling} className="shrink-0" />
      {/* 狭い画面: 「いまの様子」は、上に 1 行の札で。置いていなくても、サーバーとつながっていない知らせは出す */}
      {!fit && (hasNow ? <NowPill calling={calling} /> : <ConnectionNotice />)}
      {fit && !hasNow && <ConnectionNotice className="shrink-0" />}
      <HomeGrid
        fit={fit}
        style={
          fit
            ? {
                gridTemplateColumns: `repeat(${HOME_GRID.columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${HOME_GRID.rows}, minmax(0, 1fr))`,
              }
            : undefined
        }
      >
        {ordered.map((widget) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: 面のどこを押しても広がるのは、指とマウスのための近道。キーボードと読み上げには、中の「…を広げる」のボタンがある
          // biome-ignore lint/a11y/useKeyWithClickEvents: 同じ（キーボードは、中のボタンで）
          <div
            key={widget.kind}
            data-pressable
            onClick={(event) => {
              // 面の中のボタン（「参加する」など）は、その働きをする
              if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return;
              open(widget.kind, false);
            }}
            style={fit ? cellOf(widget) : undefined}
            className={cx(
              HOME_CELL,
              // 写真は、升いっぱいに出す（余白を置かない）
              !(widget.kind === "photos" && photos.length > 0) && HOME_CELL_DENSE,
              !fit && STACKED[widget.kind],
            )}
          >
            {content[widget.kind](false)}
            {/* キーボードで来た時だけ、升の右下に出る（指とマウスは、升のどこを押しても広がる） */}
            <Button
              variant="frame"
              // 広げた面から戻った時に、元いた所から続けられるように
              autoFocus={returned === widget.kind}
              // 見えていない時に、指やマウスで押された分（detail が 1 以上）は、キーボードとは数えない
              onClick={(event) => open(widget.kind, event.detail === 0)}
              className="absolute right-3 bottom-3 opacity-0 focus-visible:opacity-100"
            >
              <ExpandIcon className="size-5 shrink-0" />
              {WIDGETS[widget.kind].name}を広げる
            </Button>
          </div>
        ))}
      </HomeGrid>
    </>
  );
}
