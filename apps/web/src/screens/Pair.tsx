import { PAIRING_TTL_SECONDS } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { type Pairing, useClaimPairing, useMe, usePairing } from "../queries";
import { isTabletApp } from "../tablet-app";
import { remainingText } from "../time";
import { AppBuild } from "../ui/AppBuild";
import { Button, buttonClass } from "../ui/Button";
import { CARD, Panel, WARM_WELL } from "../ui/Card";
import { cx } from "../ui/cx";
import { ClockIcon, HomeIcon, RetryIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture, type PictureKind } from "../ui/Picture";
import { Shell } from "../ui/Shell";
import { TextSizeSwitch } from "../ui/TextSize";
import { useToast } from "../ui/Toast";
import { WaitingDots } from "../ui/Waiting";
import { useNow } from "../use-now";

const TTL_MS = PAIRING_TTL_SECONDS * 1000;
const MINUTE = 60_000;
const CODE_LENGTH = 6;

/** 登録できた時に、喜びの画面を出しておく長さ。過ぎると、ひとりでにホームへ移る。 */
const CELEBRATE_MS = 2_600;

/**
 * 番号が使えなくなる時刻（この端末の時計で）。
 * ネットにつながらないタブレットは時計がずれていることがあり、api の `expiresAt` とそのまま比べられない。
 * 受け取った時からの残りに直して数え、ずれが大きすぎる時は、番号の寿命いっぱいとして数える。
 * （本当に切れたかどうかは、api の返事（404）でも分かる）
 */
function deadlineOf(pairing: Pairing): number {
  const fromApi = Date.parse(pairing.expiresAt) - pairing.receivedAt;
  const remaining = fromApi > 0 && fromApi <= TTL_MS + 5_000 ? fromApi : TTL_MS;
  return pairing.receivedAt + remaining;
}

/**
 * タブレットを登録する画面。番号を主役にして大きく出し、管理者が登録するのを待つ。
 * 登録できたら、少しの間だけ喜んでから、ホームへ移る。
 * くり返す動きは 2 つ: 待っている印の 3 つの点と、残りが 1 分を切った時の、時計の点滅。
 */
export function Pair() {
  const toast = useToast();
  const now = useNow(1_000);
  const me = useMe();
  const alreadyPaired = me.data?.kind === "device";

  const pairing = usePairing(!me.isPending && !alreadyPaired);
  const current = pairing.isFetching ? undefined : pairing.data;
  const remainingMs = current ? deadlineOf(current) - now : 0;

  const claim = useClaimPairing(current && remainingMs > 0 ? current.pairingSecret : undefined);
  const approved = claim.data?.status === "approved";
  const expired =
    current !== undefined && (remainingMs <= 0 || isApiError(claim.error, "pairing_not_found"));

  // この画面で番号を出していて、登録された時だけ喜ぶ（登録済みの端末でこの画面を開いた時は、すぐホームへ戻す）
  const [celebrated, setCelebrated] = useState(false);
  const justPaired = (approved || alreadyPaired) && current !== undefined;

  if (justPaired && !celebrated) {
    return (
      <Frame>
        <Paired
          name={
            claim.data?.status === "approved"
              ? claim.data.device.name
              : me.data?.kind === "device"
                ? me.data.name
                : undefined
          }
          onDone={() => {
            toast("この端末を登録しました");
            setCelebrated(true);
          }}
        />
      </Frame>
    );
  }
  if (alreadyPaired || approved) return <Navigate to="/" replace />;

  return (
    <Frame
      aside={
        // タブレットのアプリには、戻る先（入口の画面）が無い
        isTabletApp ? undefined : (
          <Link to="/" className={buttonClass({ variant: "quiet" })}>
            やめる
          </Link>
        )
      }
    >
      {pairing.isError ? (
        <Stopped
          picture="tablet-code"
          title="番号を出せませんでした"
          action="もう一度試す"
          onAction={() => pairing.refetch()}
        >
          {errorMessage(pairing.error)}
        </Stopped>
      ) : expired ? (
        <Stopped
          picture="tablet-expired"
          title="番号の期限が切れました"
          action="番号を取り直す"
          onAction={() => pairing.refetch()}
        >
          番号が使えるのは 10 分間です。新しい番号を出して、もう一度登録してください。
        </Stopped>
      ) : (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 lg:gap-5">
          <h1 className="font-display text-2xl font-extrabold leading-snug md:text-[2.375rem] md:leading-snug">
            {current === undefined ? (
              "番号を用意しています"
            ) : (
              <>
                <span className="inline-block">管理者の画面で、</span>
                <span className="inline-block">この番号を入れてください</span>
              </>
            )}
          </h1>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-6">
            <div className="flex flex-col gap-4">
              <section
                className={cx(CARD, "@container flex flex-col gap-4 p-4 sm:gap-5 sm:p-6 md:p-7")}
              >
                {current === undefined ? (
                  <BlankCode />
                ) : (
                  <>
                    <Code code={current.code} />
                    <TimeLeft remainingMs={remainingMs} />
                    <p className="flex items-center gap-3 border-line border-t-[0.09rem] pt-4 font-display font-extrabold text-ink-soft md:text-xl">
                      <WaitingDots className="size-3" />
                      登録されるのを待っています
                    </p>
                  </>
                )}
              </section>
              {claim.isError && !expired && (
                <Notice tone="danger">
                  サーバーに届きません。つながるまで、このまま待ちます。
                </Notice>
              )}
            </div>

            <Panel title="登録のしかた">
              <Stagger as="ul" className="flex flex-col gap-3 p-3 sm:p-4">
                <Step key={1} n={1} picture="person">
                  管理者が、スマホかパソコンで comu を開く
                </Step>
                <Step key={2} n={2} picture="phone-code">
                  「端末を追加」で、この番号と部屋を入れる
                </Step>
                <Step key={3} n={3} picture="tablet-done">
                  済むと、この画面が自動で切り替わる
                </Step>
              </Stagger>
            </Panel>
          </div>
        </div>
      )}
    </Frame>
  );
}

/**
 * 画面の枠。上に「comu」と「やめる」、下に文字サイズ。中身は、縦の真ん中に置く。
 * アプリの中では、下の帯に、アプリの版と「つなぐ先を変える」も出す（つなぐ先を間違えた時に、ここから直せる）。
 */
function Frame({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <Shell
      aside={aside}
      bottom={
        <>
          <TextSizeSwitch />
          <AppBuild />
        </>
      }
      className="flex flex-col justify-center"
    >
      {children}
    </Shell>
  );
}

/** 番号の札の形。大きさは、入れ物の幅で決まる（`@container`）。 */
const TILE =
  "flex aspect-[5/7] min-w-0 flex-1 items-center justify-center rounded-[14%] font-display font-extrabold leading-none";

/** 3 桁ずつに分ける、札の間。 */
const tileGap = (index: number) =>
  index === 0 ? undefined : index === CODE_LENGTH / 2 ? "ml-[5%]" : "ml-[1.6%]";

/**
 * 6 桁の番号。1 桁ずつ紺の札にして、3 桁ずつに分け、部屋の向こうからでも読める大きさで出す。
 * 札は、左から順に落ちてきて、はまる（数字そのものは、最初から入っている）。
 */
function Code({ code }: { code: string }) {
  return (
    <p
      role="img"
      aria-label={`番号 ${code.split("").join(" ")}`}
      className="flex w-full text-[clamp(2.25rem,14.5cqw,9rem)] tabular-nums"
    >
      {[...code].map((digit, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 桁の場所ごとの札
          key={index}
          style={{ animationDelay: `${index * 70}ms` }}
          className={cx(
            TILE,
            "animate-drop bg-plate text-on-plate shadow-ledge-plate ring-[0.03em] ring-on-plate/25 ring-inset",
            tileGap(index),
          )}
        >
          {digit}
        </span>
      ))}
    </p>
  );
}

/** 番号を待っている間の、空の札。順に、ゆっくり明るくなる。 */
function BlankCode() {
  return (
    <div aria-hidden="true" className="flex w-full">
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 桁の場所ごとの札
          key={index}
          style={{ animationDelay: `${index * 0.18}s` }}
          className={cx(TILE, "animate-voice bg-line", tileGap(index))}
        />
      ))}
    </div>
  );
}

/**
 * 番号が使える残りの時間。1 分が 1 つの灯りで、過ぎた分から消えていく（いまの 1 分は、左へ縮む）。
 * 同じことを、言葉でも言う。
 */
function TimeLeft({ remainingMs }: { remainingMs: number }) {
  const minutes = TTL_MS / MINUTE;
  const left = Math.max(0, remainingMs) / MINUTE;
  const last = left <= 1;
  return (
    <div className="flex flex-col gap-2.5">
      <div aria-hidden="true" className="flex gap-[1.2%]">
        {Array.from({ length: minutes }, (_, index) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: 1 分ごとの灯り
            key={index}
            className="relative h-3 flex-1 overflow-hidden rounded-full bg-line"
          >
            <span
              style={{ transform: `scaleX(${Math.min(1, Math.max(0, left - index))})` }}
              className="absolute inset-0 origin-left bg-lamp transition-transform duration-1000 ease-linear"
            />
          </span>
        ))}
      </div>
      <p className="flex items-center gap-2 text-ink-soft sm:text-lg md:text-xl">
        <ClockIcon className={cx("size-6 shrink-0 md:size-7", last && "animate-blink text-ink")} />
        <span>
          この番号は、あと{" "}
          <span className="whitespace-nowrap font-display font-extrabold text-ink tabular-nums">
            {remainingText(remainingMs / 1000)}
          </span>{" "}
          使えます
        </span>
      </p>
    </div>
  );
}

/** 登録の手順の 1 つ。順番の数字・小さな絵・短い言葉。順に、ばねで出る。 */
function Step({ n, picture, children }: { n: number; picture: PictureKind; children: ReactNode }) {
  return (
    <Item as="li" className="flex items-center gap-3.5 rounded-md bg-well p-2.5 pr-4 md:gap-4">
      <span className="relative flex shrink-0 items-center justify-center rounded-sm bg-surface p-1.5">
        <Picture kind={picture} className="h-12 w-auto sm:h-14" />
        <span
          aria-hidden="true"
          className="absolute -top-2 -left-2 flex size-8 items-center justify-center rounded-full bg-frame font-display text-base font-extrabold text-on-frame"
        >
          {n}
        </span>
      </span>
      <span className="min-w-0 font-bold leading-snug md:text-xl md:leading-snug">{children}</span>
    </Item>
  );
}

/** 番号を出せない・期限が切れた時。絵と理由と、次にすることを 1 つ出す。 */
function Stopped({
  picture,
  title,
  action,
  onAction,
  children,
}: {
  picture: PictureKind;
  title: string;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        CARD,
        "mx-auto flex w-full max-w-2xl animate-pop flex-col items-center gap-5 px-5 py-8 text-center sm:px-10 sm:py-10",
      )}
    >
      <span className="flex items-center justify-center rounded-lg bg-well px-9 py-6">
        <Picture kind={picture} lit={false} className="h-24 w-auto md:h-28" />
      </span>
      <h1 className="font-display text-2xl font-extrabold md:text-4xl">{title}</h1>
      <p className="max-w-[30em] text-lg text-ink-soft md:text-xl">{children}</p>
      <Button
        variant="primary"
        size="xl"
        shine
        onClick={onAction}
        className="max-md:min-h-touch-lg max-md:text-xl"
      >
        <RetryIcon className="size-8 shrink-0" />
        {action}
      </Button>
    </div>
  );
}

/** 紙ふぶきの 1 枚ずつ: 飛ぶ先（rem）・回る角度・色・形。 */
const CONFETTI: Array<{ dx: number; dy: number; turn: number; color: string; round?: boolean }> = [
  { dx: -15, dy: -8, turn: -220, color: "bg-sun" },
  { dx: -11, dy: -12, turn: 160, color: "bg-frame", round: true },
  { dx: -7, dy: -15, turn: -140, color: "bg-lamp" },
  { dx: -3, dy: -11, turn: 260, color: "bg-frame" },
  { dx: 2, dy: -16, turn: -200, color: "bg-sun", round: true },
  { dx: 6, dy: -12, turn: 180, color: "bg-lamp" },
  { dx: 10, dy: -14, turn: -160, color: "bg-frame" },
  { dx: 14, dy: -9, turn: 240, color: "bg-sun" },
  { dx: -17, dy: 1, turn: 150, color: "bg-lamp", round: true },
  { dx: -13, dy: 6, turn: -240, color: "bg-frame" },
  { dx: 13, dy: 5, turn: 200, color: "bg-lamp" },
  { dx: 17, dy: 0, turn: -180, color: "bg-frame", round: true },
  { dx: -8, dy: 9, turn: 220, color: "bg-sun" },
  { dx: 8, dy: 10, turn: -150, color: "bg-sun", round: true },
];

/** 紙ふぶき。真ん中から 1 度だけ弾けて、消える。動きを減らす設定の端末では、出さない。 */
function Confetti() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2">
      {CONFETTI.map((piece, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びの変わらない飾り
          key={index}
          style={
            {
              "--dx": `${piece.dx}rem`,
              "--dy": `${piece.dy}rem`,
              "--turn": `${piece.turn}deg`,
              animationDelay: `${120 + (index % 5) * 45}ms`,
            } as CSSProperties
          }
          className={cx(
            "absolute -top-1.5 -left-1.5 animate-confetti opacity-0",
            piece.round ? "size-3.5 rounded-full" : "h-3.5 w-5.5 rounded-[0.2rem]",
            piece.color,
          )}
        />
      ))}
    </span>
  );
}

/**
 * 登録できた時の画面。印の付いたタブレットが跳ねて出て、紙ふぶきが弾ける。
 * 少しすると、ひとりでにホームへ移る（下の線が、その残り）。待たずに、ボタンで進める。
 */
function Paired({ name, onDone }: { name?: string; onDone: () => void }) {
  // 親は 1 秒ごとに描き直すので、時間は、出した時から 1 度だけ数える
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setTimeout(() => done.current(), CELEBRATE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 py-4 text-center">
      <span className="relative flex">
        <Confetti />
        <span
          className={cx(
            "relative flex animate-pop items-center justify-center rounded-lg px-10 py-8 md:px-14 md:py-10",
            WARM_WELL,
          )}
        >
          <span className="flex animate-hop [animation-delay:260ms]">
            <Picture kind="tablet-done" className="h-28 w-auto sm:h-32 md:h-40" />
          </span>
        </span>
      </span>
      <h1 className="font-display text-3xl font-extrabold md:text-5xl">登録できました</h1>
      <p className="max-w-[26em] text-lg text-ink-soft md:text-2xl">
        {name ? `この端末は「${name}」として使えます。` : "この端末を、タブレットとして使えます。"}
      </p>
      <div className="flex flex-col items-center gap-3">
        <Button
          variant="primary"
          size="xl"
          onClick={onDone}
          className="max-md:min-h-touch-lg max-md:text-xl"
        >
          <HomeIcon className="size-8 shrink-0" />
          ホームへ進む
        </Button>
        <span aria-hidden="true" className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
          <span
            style={{ animationDuration: `${CELEBRATE_MS}ms` }}
            className="block size-full origin-left animate-countdown bg-frame"
          />
        </span>
      </div>
    </div>
  );
}
