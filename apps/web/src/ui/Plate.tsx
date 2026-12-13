import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { LEAVE, SPRING } from "./motion";

/** `hero` は、ホームのいちばん上の面で、この端末の部屋を出す大きさ。`xl` は、通話の画面で相手の部屋を出す大きさ。 */
type Size = "md" | "lg" | "hero" | "xl";

/** 灯り。点いていれば、いまつながる（つながっている）。 */
export type PlateLamp = "lit" | "unlit" | "unknown";

/** 字の大きさ（表札も、板の無い名前も、同じ段）。 */
const TEXT: Record<Size, string> = {
  md: "text-lg",
  lg: "text-lg lg:text-xl",
  hero: "text-3xl lg:text-4xl",
  xl: "text-3xl sm:text-4xl lg:text-5xl",
};

/** 表札の板の余白（丸薬の形なので、左右を広めに）。 */
const PAD: Record<Size, string> = {
  md: "px-[0.8em] py-[0.16em]",
  lg: "px-[0.8em] py-[0.16em]",
  hero: "px-[0.7em] py-[0.12em]",
  xl: "px-[0.7em] py-[0.14em]",
};

const BULB: Record<PlateLamp, string> = {
  lit: "bg-lamp ring-[0.2em] ring-lamp/35",
  unlit: "border-[0.14em] border-current opacity-45",
  // 分からない時は、点いているとも消えているとも見せない
  unknown: "bg-current opacity-25",
};

/**
 * 灯り（丸い印）。点く時は、跳ねて、光の輪が 1 度だけ広がる。
 * 大きさは字に合わせる（em）。飾りなので、同じことを必ず言葉でも近くに出す。
 */
export function Lamp({ state, className }: { state: PlateLamp; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("relative inline-flex size-[0.6em] shrink-0", className)}
    >
      <AnimatePresence initial={false}>
        {state === "lit" && (
          <motion.span
            key="glow"
            initial={{ scale: 1, opacity: 0.8 }}
            animate={{ scale: 3.2, opacity: 0 }}
            exit={{ opacity: 0, transition: LEAVE }}
            transition={{ duration: 0.75, ease: "easeOut" }}
            className="absolute inset-0 rounded-full bg-lamp"
          />
        )}
        <motion.span
          key={state}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: LEAVE }}
          transition={SPRING.bounce}
          className="absolute inset-0"
        >
          <span className={cx("block size-full rounded-full", BULB[state])} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * 部屋の名前を、選ぶ行・ダイアログ・通話の画面に出す時の形。板の無い、ふつうの太い字（大きさは `Plate` と同じ段）。
 * `lamp` を渡すと、名前の左に灯りを付ける。名前は折らない（長い名前は「…」）。
 */
export function RoomName({
  size = "lg",
  lamp,
  className,
  children,
}: {
  size?: Size;
  lamp?: PlateLamp;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "max-w-full overflow-hidden text-ellipsis whitespace-nowrap font-bold font-display leading-snug",
        lamp === undefined ? "inline-block" : "inline-flex items-center gap-[0.45em]",
        TEXT[size],
        className,
      )}
    >
      {lamp !== undefined && <Lamp state={lamp} />}
      {lamp === undefined ? (
        children
      ) : (
        <span className="min-w-0 overflow-hidden text-ellipsis">{children}</span>
      )}
    </span>
  );
}

/**
 * 部屋の名札（表札）。部屋の名前を、札にして出す所（出られなかった呼び出し・音のダイアログ・通話）で使う:
 * 丸薬の形の、平らな板に、太い字。明るい時はココアの板にクリームの字、暗い時はクリームの板に濃い茶の字。
 * `lamp` を渡すと、名前の左に灯りを付ける（灯りは、板の色に負けないように、小さな受け皿に載せる）。
 */
export function Plate({
  size = "md",
  lamp,
  className,
  children,
}: {
  size?: Size;
  lamp?: PlateLamp;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        // 名前は折らない（長い名前は、板の中で「…」にする）
        "max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-full bg-plate font-bold font-display text-on-plate leading-snug",
        lamp === undefined ? "inline-block" : "inline-flex items-center gap-[0.45em]",
        PAD[size],
        TEXT[size],
        className,
      )}
    >
      {lamp !== undefined && (
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center rounded-full bg-on-plate/15 p-[0.14em]"
        >
          <Lamp state={lamp} />
        </span>
      )}
      {lamp === undefined ? (
        children
      ) : (
        <span className="min-w-0 overflow-hidden text-ellipsis">{children}</span>
      )}
    </span>
  );
}
