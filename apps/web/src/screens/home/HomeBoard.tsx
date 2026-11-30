import { HOME_GRID, type HomeWidget, type HomeWidgetKind, knownHomeWidgets } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import type { useStartCall } from "../../calls/CallProvider";
import { errorMessage } from "../../messages";
import { useHome } from "../../queries";
import { ConnectionNotice } from "../../realtime/ConnectionNotice";
import { Button } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { EmptyState } from "../../ui/EmptyState";
import { ChevronLeftIcon, ExpandIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { MissedCalls } from "../MissedCalls";
import { NowPanel, NowPill } from "../NowPanel";
import { ClockWidget, type HomeOwner } from "./ClockWidget";
import { NewsWidget } from "./NewsWidget";
import { PhotoWidget } from "./PhotoWidget";
import { WeatherWidget } from "./WeatherWidget";
import { WIDGETS } from "./widgets";

/** 狭い画面（縦に積む時）の、面の高さ。広い画面では、ます目が決める。 */
const STACKED: Record<HomeWidgetKind, string> = {
  clock: "h-56",
  weather: "h-[28rem]",
  news: "h-80",
  photos: "aspect-4/3",
  // 狭い画面では、「いまの様子」は、上に 1 行の札にして出す（NowPill）
  now: "hidden",
};

/** 面が、順に弾んで出る時の、1 つずつの遅れ。 */
const STAGGER_MS = 90;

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
 * ホーム（スマートホームのトップ画面）。管理者が決めた配置の通りに、時計・天気予報・ニュース・写真・いまの様子を並べる。
 * 見た目は静か: 大きな時計と、やわらかいカード。読み込むと、面が順に弾んで出る。
 * `fit` の時（広い画面）は、見えている広さにぴったり収め、送らずに全部が見える。
 * 狭い画面（スマホ）では、上から順に、縦に積む。「いまの様子」は、いちばん上に 1 行の札（`NowPill`）にして出す。
 * 面を押すと、その面だけが、ホームいっぱいに広がる（レール・下のタブは、そのまま）。広げた面では、詳しく見られる
 * （予報の全部・見出しの全部と分野・写真を自分で送る）。「ホームに戻る」か Esc で、元の配置に戻る。
 */
export function HomeBoard({
  owner,
  fit,
  calling,
  canManage = false,
}: {
  owner: HomeOwner;
  fit: boolean;
  calling: ReturnType<typeof useStartCall>;
  canManage?: boolean;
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
    return <p className="font-display font-extrabold text-ink-soft">読み込んでいます</p>;
  }

  const { settings, photos } = home.data;
  const layout = knownHomeWidgets(home.data.layout);
  if (layout.length === 0) {
    return (
      <EmptyState title="ホームに、まだ何も置いていません">
        {canManage
          ? "「管理」の「ホームの配置を変える」で、時計や天気予報を置けます。"
          : "管理者が、時計や天気予報を置くと、ここに出ます。"}
      </EmptyState>
    );
  }

  const content: Record<HomeWidgetKind, (full: boolean) => ReactNode> = {
    clock: (full) => <ClockWidget owner={owner} full={full} />,
    weather: (full) => (
      <WeatherWidget chosen={settings.weatherPlace !== null} canManage={canManage} full={full} />
    ),
    news: (full) => (
      <NewsWidget chosen={settings.newsTopics.length > 0} canManage={canManage} full={full} />
    ),
    photos: (full) => (
      <PhotoWidget
        photos={photos}
        seconds={settings.photoSeconds}
        canManage={canManage}
        full={full}
      />
    ),
    now: (full) => <NowPanel calling={calling} full={full} />,
  };

  // 広げている面（管理者が、その面を外した時は、元の配置に戻る）
  const wide = layout.find((widget) => widget.kind === opened?.kind);
  if (wide !== undefined) {
    return (
      <section
        aria-label={`${WIDGETS[wide.kind].name}（広げています）`}
        className={cx("flex flex-col gap-3", fit && "min-h-0 flex-1")}
      >
        <div className="flex shrink-0 items-center gap-4">
          {/* キーボードで来た人は、ここから続けられる（指で広げた時は、枠を出さない） */}
          <Button autoFocus={opened?.keyboard} size="lg" className="pl-5!" onClick={close}>
            <ChevronLeftIcon />
            ホームに戻る
          </Button>
          <h2 className="font-display text-2xl font-extrabold">{WIDGETS[wide.kind].name}</h2>
        </div>
        <div
          className={cx(
            "min-h-0 min-w-0 animate-rise",
            // 狭い画面でも、見えている高さを、ほぼ使い切る（入りきらない分は、面の中で送る）。
            // 引く分: 上下の余白・「ホームに戻る」の段・地震の帯・下のタブ（広い画面では、タブは無い）
            fit
              ? "flex-1"
              : "h-[max(24rem,calc(100dvh-var(--alert-space,0px)-8.5rem-var(--spacing-bar)))] md:h-[max(24rem,calc(100dvh-var(--alert-space,0px)-9rem))]",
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
      <div
        className={fit ? "grid min-h-0 flex-1 gap-4" : "flex flex-col gap-4"}
        style={
          fit
            ? {
                gridTemplateColumns: `repeat(${HOME_GRID.columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${HOME_GRID.rows}, minmax(0, 1fr))`,
              }
            : undefined
        }
      >
        {ordered.map((widget, index) => (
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
            style={{
              ...(fit ? cellOf(widget) : undefined),
              animationDelay: `${index * STAGGER_MS}ms`,
            }}
            className={cx(
              "group relative min-h-0 min-w-0 animate-spring-in cursor-pointer",
              !fit && STACKED[widget.kind],
            )}
          >
            {content[widget.kind](false)}
            {/* 押すと広がる、の印（飾り。静かに）。キーボードで来た時は、同じ所に、ボタンが出る */}
            <span
              aria-hidden="true"
              className={cx(
                "pointer-events-none absolute flex size-9 items-center justify-center rounded-full group-focus-within:opacity-0",
                widget.kind === "photos"
                  ? // 写真の上では、見えるように、うすい地を敷く
                    "right-6 bottom-6 bg-surface/75 text-ink-soft"
                  : "right-3 bottom-3 text-ink-soft/55",
              )}
            >
              <ExpandIcon className="size-5" />
            </span>
            <button
              type="button"
              // biome-ignore lint/a11y/noAutofocus: 広げた面から戻った時に、元いた所から続けられるように
              autoFocus={returned === widget.kind}
              // 見えていない時に、指やマウスで押された分（detail が 1 以上）は、キーボードとは数えない
              onClick={(event) => open(widget.kind, event.detail === 0)}
              className="absolute right-2 bottom-3 flex min-h-touch items-center gap-1.5 rounded-full bg-frame px-4 font-display font-extrabold text-on-frame opacity-0 focus-visible:opacity-100"
            >
              <ExpandIcon className="size-5" />
              {WIDGETS[widget.kind].name}を広げる
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
