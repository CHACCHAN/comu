import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { LEAVE, SPRING } from "./motion";

/** `hero` は、ホームのいちばん上の面で、この端末の部屋を出す大きさ。`xl` は、通話の画面で相手の部屋を出す大きさ。 */
type Size = "md" | "lg" | "hero" | "xl";

/** 灯り。点いていれば、いまつながる（つながっている）。 */
export type PlateLamp = "lit" | "unlit" | "unknown";

const SIZE: Record<Size, string> = {
  md: "px-[0.85em] py-[0.2em] text-lg",
  lg: "px-[0.85em] py-[0.2em] text-lg lg:text-xl",
  hero: "px-[0.6em] py-[0.12em] text-3xl lg:text-4xl",
  xl: "px-[0.6em] py-[0.14em] text-3xl sm:text-4xl lg:text-5xl",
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
 * 部屋の名札。部屋の名前は、どの画面でもこの形（紺の札に、丸ゴシックの白い字）で出す。
 * `lamp` を渡すと、名前の左に灯りを付ける。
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
        "max-w-full rounded-[1.05em] bg-plate font-display font-extrabold text-on-plate leading-snug",
        "ring-2 ring-on-plate/25 ring-inset",
        lamp === undefined ? "inline-block" : "inline-flex items-center gap-[0.5em]",
        SIZE[size],
        className,
      )}
    >
      {lamp !== undefined && <Lamp state={lamp} />}
      {lamp === undefined ? children : <span className="min-w-0">{children}</span>}
    </span>
  );
}
