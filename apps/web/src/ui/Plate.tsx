import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { cx } from "./cx";
import { LEAVE, SPRING } from "./motion";

/** `hero` は、ホームのいちばん上の面で、この端末の部屋を出す大きさ。`xl` は、通話の画面で相手の部屋を出す大きさ。 */
type Size = "md" | "lg" | "hero" | "xl";

/** 灯り。点いていれば、いまつながる（つながっている）。 */
export type PlateLamp = "lit" | "unlit" | "unknown";

const SIZE: Record<Size, string> = {
  md: "px-[0.6em] py-[0.16em] text-lg",
  lg: "px-[0.6em] py-[0.16em] text-lg lg:text-xl",
  hero: "px-[0.5em] py-[0.12em] text-3xl lg:text-4xl",
  xl: "px-[0.5em] py-[0.14em] text-3xl sm:text-4xl lg:text-5xl",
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
 * 部屋の名前を、選ぶ行・ダイアログの中に出す時の形。キオスクでは表札（`Plate`）、クライアントでは、ふつうの字
 * （クライアントの面には、表札を置かない決まり）。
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
    <Plate
      size={size}
      lamp={lamp}
      className={cx(
        "client:rounded-none client:bg-transparent client:p-0 client:font-bold client:text-inherit client:inset-shadow-none client:shadow-none",
        className,
      )}
    >
      {children}
    </Plate>
  );
}

/**
 * 部屋の名札（表札）。部屋の名前は、どの画面でもこの形で出す: 角の丸い板に、丸ゴシックの太い字。
 * 明るい時はココアの板にクリームの字、暗い時はクリームの板に濃い茶の字。板の下の縁に、うすい影（厚み）。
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
        "max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-[0.4em] bg-plate font-display font-extrabold text-on-plate leading-snug",
        "inset-shadow-[0_-0.1em_0_0_color-mix(in_srgb,var(--color-plate)_72%,black)]",
        // クライアント（ふつうの Web の形）では、平らな四角い札
        "client:rounded-none client:inset-shadow-none",
        lamp === undefined ? "inline-block" : "inline-flex items-center gap-[0.45em]",
        SIZE[size],
        className,
      )}
    >
      {lamp !== undefined && (
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center rounded-full bg-on-plate/15 p-[0.14em] client:bg-transparent"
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
