/**
 * 動きの部品。画面の動きは、ここにある物でそろえる（`motion/react`）。
 *
 * 使い方:
 *   <MotionRoot>            アプリの根に 1 つ。動きを減らす設定の端末では、位置の動きを止めてフェードだけにする
 *   <Stagger> + <Item>      並んだ物（カード・行）。最初は順にばねで出て、あとから増えた・減った・並びが変わった時も動く
 *   <Swap id={状態}>         同じ場所の言葉が変わる時に、新しい言葉を短く出す（「つながります」⇄「つながりません」）
 *   <Presence> + <PopIn>    出たり消えたりする物（知らせ）。ダイアログは <Presence> で包むだけで、閉じる動きが付く
 *   <Glide>                 ます目の上の物が、置き直した所へ滑って移る（ホームの配置）
 *   <SlidingPill>           選んである印が、選び直した所へ滑って移る（タブ・文字サイズ）
 *   <Roll value="12:05">     数字が 1 字ずつ、めくれて変わる（時計）
 *
 * 決まり:
 *   - 動かすのは transform と opacity だけ（壁のタブレットは速くない）
 *   - くり返す動きは、1 画面に 3 つまで（つや・背景・時計の「:」）。CSS の `animate-*` を使う
 *   - 押した時の沈み込みは CSS（index.css の `.chunky`・`.pressable`）。押した結果を、動きが終わるまで待たせない
 *   - 消える動きは 0.15 秒まで（次の操作のじゃまをしない）
 *   - 言葉・数字・面の中身は、動きを待たずに変える（Swap・Roll・TabPanels は CSS の動き。古い物が消えるのを待たない）。
 *     動きが止まっても（裏のタブ・試験の作り物の時計）、出ている言葉は正しいままにする
 */
import {
  AnimatePresence,
  type HTMLMotionProps,
  MotionConfig,
  motion,
  type Transition,
  type Variants,
} from "motion/react";
import { type ReactNode, useRef } from "react";
import { cx } from "./cx";

/** ばねの種類。`snap` は場所が移る時、`bounce` は跳ねて出る時、`soft` はゆっくり落ち着く時。 */
export const SPRING = {
  snap: { type: "spring", stiffness: 520, damping: 36, mass: 0.9 },
  bounce: { type: "spring", stiffness: 430, damping: 22 },
  soft: { type: "spring", stiffness: 260, damping: 26 },
} as const satisfies Record<string, Transition>;

/** 消える時。短く、跳ねない。 */
export const LEAVE = { duration: 0.14, ease: "easeIn" } as const satisfies Transition;

/** アプリの根に置く。端末の「動きを減らす」設定に従う。 */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={SPRING.snap}>
      {children}
    </MotionConfig>
  );
}

const STAGGER: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.03 } },
};

const ITEM: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.95 },
  show: { opacity: 1, y: 0, scale: 1, transition: SPRING.bounce },
  gone: { opacity: 0, scale: 0.92, transition: LEAVE },
};

type ListTag = "div" | "ul";
type ItemTag = "div" | "li";

/**
 * 並んだ物の入れ物。中身は、`key` を付けた `<Item>` を直接並べる。
 * 最初に出る時は、順に少しずつ遅れて出る。あとから増えた物は跳ねて出て、消えた物は縮んで消え、残りは空いた所へ滑る。
 */
export function Stagger({
  as = "div",
  className,
  children,
  ...rest
}: {
  as?: ListTag;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const Tag = as === "ul" ? motion.ul : motion.div;
  return (
    <Tag
      variants={STAGGER}
      initial="hidden"
      animate="show"
      // 消える物は、並びから外して（absolute）消す。そのための基準
      className={cx("relative", className)}
      {...rest}
    >
      <AnimatePresence mode="popLayout">{children}</AnimatePresence>
    </Tag>
  );
}

/** `<Stagger>` の中の 1 つ。大きさが変わった時は動かさず、場所が変わった時だけ滑らせる。 */
export function Item({
  as = "div",
  className,
  children,
  ...rest
}: {
  as?: ItemTag;
  className?: string;
  children: ReactNode;
} & Pick<HTMLMotionProps<"div">, "ref">) {
  const Tag = (as === "li" ? motion.li : motion.div) as typeof motion.div;
  return (
    <Tag variants={ITEM} exit="gone" layout="position" className={className} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * 値が、出した時から 1 度でも変わったか。最初から出ている物は動かさず、変わった物だけを動かすために使う。
 */
function useChanged(value: string): boolean {
  const seen = useRef({ value, changed: false });
  if (seen.current.value !== value) seen.current = { value, changed: true };
  return seen.current.changed;
}

/**
 * 同じ場所の言葉を入れ替える。`id` が変わると、新しい言葉が、すぐに下から短く出る。
 * 字の並びの中（`<p>` の中など）に置ける。
 * 言葉そのものは、動きを待たずに変わる（CSS の動きだけ。古い言葉が消えるのを待たない）。
 */
export function Swap({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  const changed = useChanged(id);
  return (
    <span key={id} className={cx("inline-block", changed && "animate-swap", className)}>
      {children}
    </span>
  );
}

/**
 * 出たり消えたりする物の入れ物。`{条件 && <PopIn>…</PopIn>}` や `{条件 && <Dialog>…</Dialog>}` を包む。
 * 最初から出ている物は、動かさない。
 */
export function Presence({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>;
}

/** 跳ねて出て、すっと消える（知らせ）。`<Presence>` の中で使うと、消える時も動く。 */
export function PopIn({
  className,
  children,
  ...rest
}: { className?: string; children: ReactNode } & Pick<HTMLMotionProps<"div">, "role" | "ref">) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0, transition: SPRING.bounce }}
      exit={{ opacity: 0, scale: 0.96, transition: LEAVE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * 置いた場所（`style` の left・top など）が変わると、そこへ滑って移る。大きさが変わった時は、動かさない。
 * `still` の間は、滑らせない（指でつかんで動かしている物は、指に付いて来るので）。
 */
export function Glide({
  still = false,
  className,
  children,
  ...rest
}: { still?: boolean; className?: string; children: ReactNode } & Pick<
  HTMLMotionProps<"div">,
  "style"
>) {
  return (
    <motion.div
      layout={still ? false : "position"}
      transition={SPRING.snap}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * 選んである印。同じ `group` の印は 1 つだけ出しておくと、選び直した時に、前の所から滑って移る。
 * 置く側は、選んである物の中にだけ、これを描く（`absolute inset-0` などで下に敷く）。
 */
export function SlidingPill({
  group,
  className,
  children,
}: {
  group: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <motion.span layoutId={group} transition={SPRING.snap} aria-hidden="true" className={className}>
      {children}
    </motion.span>
  );
}

/**
 * 数字が 1 字ずつ、下からめくれて変わる（時計・台数）。幅がそろうように、`tabular-nums` の書体で使う。
 * 読み上げには出さない（置く側が、`<time>` などで言葉を添える）。
 * 数字そのものは、動きを待たずに変わる（CSS の動きだけ）。
 */
export function Roll({ value, className }: { value: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("inline-flex", className)}>
      {[...value].map((char, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 桁の場所ごとに、中の字だけを入れ替える
        <RollChar key={index} char={char} />
      ))}
    </span>
  );
}

function RollChar({ char }: { char: string }) {
  const changed = useChanged(char);
  return (
    <span className="relative inline-flex justify-center overflow-hidden">
      <span key={char} className={cx("inline-block", changed && "animate-roll")}>
        {char}
      </span>
    </span>
  );
}

export { useReducedMotion } from "motion/react";
