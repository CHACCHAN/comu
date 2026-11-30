import {
  DEFAULT_HOME_LAYOUT,
  HOME_GRID,
  HOME_WIDGET_KINDS,
  type Home,
  type HomeLayout,
  type HomeWidget,
  type HomeWidgetKind,
  knownHomeWidgets,
} from "@comu/shared";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { errorMessage } from "../messages";
import { useSaveHomeLayout } from "../queries";
import { WIDGETS } from "../screens/home/widgets";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog, DialogActions, DialogLead } from "../ui/Dialog";
import { CloseIcon, GripIcon, PlusIcon, ResizeIcon } from "../ui/icons";
import { Glide } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { useToast } from "../ui/Toast";
import {
  addWidget,
  moveWidget,
  placeText,
  removeWidget,
  resizeWidget,
  sameLayout,
} from "./home-layout";

const { columns: COLUMNS, rows: ROWS } = HOME_GRID;
const CELLS = Array.from({ length: COLUMNS * ROWS }, (_, index) => index);

/** ます目の上の場所を、盤の中の割合にする。 */
function rectOf(widget: HomeWidget): CSSProperties {
  return {
    left: `${(widget.x / COLUMNS) * 100}%`,
    top: `${(widget.y / ROWS) * 100}%`,
    width: `${(widget.w / COLUMNS) * 100}%`,
    height: `${(widget.h / ROWS) * 100}%`,
  };
}

type Drag = {
  kind: HomeWidgetKind;
  mode: "move" | "resize";
  /** つかんだ所（画面の px）と、つかんだ所から物の角までの隔たり（ます）。 */
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  /** つかんでから動いた分（px）。 */
  dx: number;
  dy: number;
  /** 離した時の配置。置けない所の上では null。 */
  preview: HomeLayout | null;
};

/**
 * ホームの配置を変える（管理者だけ）。画面と同じ形の盤（横 12・縦 8 のます目）の上で、
 * 置いた物をつかんで動かし、右下のつまみで大きさを変える。ほかの物の上に置くと、場所が入れ替わる。
 * 大きくして隣に当たると、隣が、その分だけ縮む。キーボードでは、矢印で動かす（つまみの上では、大きさ）。
 * 「保存する」を押すまで、家の画面は変わらない。
 */
export function HomeLayoutDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const toast = useToast();
  const save = useSaveHomeLayout();
  const [layout, setLayout] = useState<HomeLayout>(() => knownHomeWidgets(home.layout));
  const [drag, setDrag] = useState<Drag | null>(null);
  /** つかんで動かした物。指に付いて来た後なので、置いた所へ滑らせない。 */
  const [still, setStill] = useState<HomeWidgetKind | null>(null);
  /** いま起きたこと（読み上げと、盤の下の 1 行）。 */
  const [said, setSaid] = useState("");
  const board = useRef<HTMLDivElement>(null);

  const cellAt = (event: { clientX: number; clientY: number }) => {
    const rect = board.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * COLUMNS,
      y: ((event.clientY - rect.top) / rect.height) * ROWS,
    };
  };

  /** 配置を変える。変えられない時は、そのことを言う。 */
  const apply = (next: HomeLayout | null, kind: HomeWidgetKind, done?: string) => {
    const name = WIDGETS[kind].name;
    if (next === null) {
      setSaid(`「${name}」は、そこには置けません`);
      return;
    }
    const placed = next.find((widget) => widget.kind === kind);
    setLayout(next);
    setSaid(done ?? (placed ? `「${name}」: ${placeText(placed)}` : ""));
  };

  const grab = (widget: HomeWidget, mode: Drag["mode"], event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = cellAt(event);
    setStill(widget.kind);
    setDrag({
      kind: widget.kind,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      // 動かす時は、物の左上まで。大きさを変える時は、物の右下まで
      grabX: mode === "move" ? at.x - widget.x : widget.x + widget.w - at.x,
      grabY: mode === "move" ? at.y - widget.y : widget.y + widget.h - at.y,
      dx: 0,
      dy: 0,
      preview: layout,
    });
  };

  const pull = (event: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return;
    const widget = layout.find((candidate) => candidate.kind === drag.kind);
    if (widget === undefined) return;
    const at = cellAt(event);
    const preview =
      drag.mode === "move"
        ? moveWidget(
            layout,
            drag.kind,
            Math.round(at.x - drag.grabX),
            Math.round(at.y - drag.grabY),
          )
        : resizeWidget(
            layout,
            drag.kind,
            Math.round(at.x + drag.grabX - widget.x),
            Math.round(at.y + drag.grabY - widget.y),
          );
    setDrag({
      ...drag,
      dx: event.clientX - drag.startX,
      dy: event.clientY - drag.startY,
      preview,
    });
  };

  const release = () => {
    if (drag === null) return;
    setDrag(null);
    if (drag.preview === null || !sameLayout(drag.preview, layout)) apply(drag.preview, drag.kind);
  };

  const onKey = (widget: HomeWidget, mode: Drag["mode"], event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      event.key
    ];
    if (step === undefined) return;
    event.preventDefault();
    const [dx = 0, dy = 0] = step;
    setStill(null);
    apply(
      mode === "move"
        ? moveWidget(layout, widget.kind, widget.x + dx, widget.y + dy)
        : resizeWidget(layout, widget.kind, widget.w + dx, widget.h + dy),
      widget.kind,
    );
  };

  // つかんでいる間、ほかの物は、離した時の場所に出しておく（入れ替わる相手・縮む相手が、先に見える）
  const shown = drag?.preview ?? layout;
  const missing = HOME_WIDGET_KINDS.filter((kind) => !layout.some((w) => w.kind === kind));
  const changed = !sameLayout(layout, knownHomeWidgets(home.layout));

  return (
    <Dialog title="ホームの配置を変える" size="wide" onClose={onClose}>
      <DialogLead picture={<Picture kind="board" className="h-12 w-auto" />}>
        置いた物をつかんで、動かします。右下のつまみで、大きさを変えます。ほかの物の上に置くと、場所が入れ替わります。
      </DialogLead>

      {/* 狭い画面では、盤を横に送る（ますが、指で押せる大きさを下回らないように） */}
      <div className="-mx-1 shrink-0 overflow-x-auto px-1 pb-1">
        {/* biome-ignore lint/a11y/useSemanticElements: 盤は、物を並べる所。fieldset の枠や legend は要らない */}
        <div
          ref={board}
          role="group"
          aria-label="ホームの配置"
          // 高さは、ダイアログの全部（盤・説明・「保存する」）が、送らずに見える所まで
          className="relative h-[min(30rem,calc(92dvh-27rem))] min-h-[20rem] w-full min-w-[44rem] select-none overflow-hidden rounded-md bg-well"
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
            }}
          >
            {CELLS.map((cell) => (
              <span key={cell} className="border-[0.03rem] border-line" />
            ))}
          </div>

          {/* 離すと、ここに置かれる */}
          {drag?.mode === "move" &&
            drag.preview?.flatMap((widget) =>
              widget.kind !== drag.kind
                ? []
                : [
                    <div
                      key="ghost"
                      aria-hidden="true"
                      style={rectOf(widget)}
                      className="absolute p-1"
                    >
                      <div className="size-full rounded-md border-[0.16rem] border-frame border-dashed bg-frame-wash" />
                    </div>,
                  ],
            )}

          {HOME_WIDGET_KINDS.map((kind) => {
            const moving = drag?.kind === kind && drag.mode === "move";
            // つかんで動かしている物は、元の所に置いたまま、指の分だけずらす
            const widget = (moving ? layout : shown).find((candidate) => candidate.kind === kind);
            if (widget === undefined) return null;
            const { name, icon } = WIDGETS[kind];
            const held = drag?.kind === kind;
            return (
              <Glide
                key={kind}
                still={still === kind}
                style={rectOf(widget)}
                className={cx("absolute p-1", held && "z-10")}
              >
                <div
                  style={
                    moving ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined
                  }
                  className={cx(
                    "relative size-full rounded-md border-[0.09rem] bg-surface",
                    held
                      ? "border-frame shadow-[var(--shadow-raised)]"
                      : "border-line shadow-[var(--shadow-ledge)]",
                    drag?.kind === kind && drag.preview === null && "opacity-60",
                  )}
                >
                  <button
                    type="button"
                    aria-label={`${name}（${placeText(widget)}）。矢印のキーで動かせます`}
                    onPointerDown={(event) => grab(widget, "move", event)}
                    onPointerMove={pull}
                    onPointerUp={release}
                    onPointerCancel={() => setDrag(null)}
                    onKeyDown={(event) => onKey(widget, "move", event)}
                    className={cx(
                      "absolute inset-0 flex touch-none flex-col items-center justify-center gap-1 rounded-md p-2 text-center",
                      held ? "cursor-grabbing" : "cursor-grab",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-ink-soft">
                      <GripIcon className="size-5 shrink-0" />
                      {icon}
                    </span>
                    <span className="font-display font-extrabold leading-tight">{name}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`${name}を外す`}
                    onClick={() => {
                      setStill(null);
                      apply(removeWidget(layout, kind), kind, `「${name}」を外しました`);
                    }}
                    className="pressable absolute top-0 right-0 flex size-touch items-center justify-center rounded-full text-ink-soft hover:bg-well active:bg-well"
                  >
                    <CloseIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${name}の大きさを変える（幅 ${widget.w}・高さ ${widget.h}）。矢印のキーで変えられます`}
                    onPointerDown={(event) => grab(widget, "resize", event)}
                    onPointerMove={pull}
                    onPointerUp={release}
                    onPointerCancel={() => setDrag(null)}
                    onKeyDown={(event) => onKey(widget, "resize", event)}
                    className="absolute right-0 bottom-0 flex size-touch cursor-nwse-resize touch-none items-end justify-end rounded-md p-1.5 text-frame-ink"
                  >
                    <ResizeIcon className="size-6" />
                  </button>
                </div>
              </Glide>
            );
          })}
        </div>
      </div>

      <p role="status" className="min-h-[1.6em] text-sm text-ink-soft">
        {said}
      </p>

      {missing.length > 0 && (
        <div className="flex flex-col gap-2 rounded-md bg-well px-4 py-3">
          <p className="font-display font-extrabold">置いていない物</p>
          <div className="flex flex-wrap gap-2">
            {missing.map((kind) => {
              const next = addWidget(layout, kind);
              return (
                <Button
                  key={kind}
                  variant="frame"
                  disabled={next === null}
                  onClick={() => {
                    setStill(null);
                    apply(next, kind);
                  }}
                >
                  <PlusIcon />
                  {WIDGETS[kind].name}を置く
                </Button>
              );
            })}
          </div>
          <p className="text-sm text-ink-soft">
            空いている所に置きます。置けない時は、ほかの物を小さくして、空きを作ってください。
          </p>
        </div>
      )}

      <p className="text-sm text-ink-soft">
        スマホなどの狭い画面では、この配置ではなく、上にある物から順に、縦に並びます（「いまの様子」は、画面の上にたたんで出ます）。
      </p>

      {save.isError && <Notice tone="danger">{errorMessage(save.error)}</Notice>}
      <DialogActions>
        <Button
          variant="primary"
          busy={save.isPending}
          onClick={() => {
            if (!changed) {
              onClose();
              return;
            }
            save.mutate(layout, {
              onSuccess: () => {
                toast("ホームの配置を保存しました");
                onClose();
              },
            });
          }}
        >
          保存する
        </Button>
        <Button onClick={onClose}>やめる</Button>
        <Button
          variant="quiet"
          className="sm:mr-auto"
          disabled={sameLayout(layout, DEFAULT_HOME_LAYOUT)}
          onClick={() => {
            setStill(null);
            setLayout(DEFAULT_HOME_LAYOUT);
            setSaid("初めの配置に戻しました（保存するまで、家の画面は変わりません）");
          }}
        >
          初めの配置に戻す
        </Button>
      </DialogActions>
    </Dialog>
  );
}
