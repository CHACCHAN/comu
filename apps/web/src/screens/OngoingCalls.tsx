import type { Call } from "@comu/shared";
import { useId, useMemo } from "react";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import {
  ACTIVITY_WORDS,
  type Activity,
  activitiesOf,
  describeOngoing,
  joinableBy,
  type OngoingLine,
} from "../calls/ongoing";
import { type Me, meOf } from "../calls/state";
import { errorMessage } from "../messages";
import { useMe, useOngoingCalls } from "../queries";
import { useConnectionLost } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";

/** 「いまの通話」の見出し。 */
export const ONGOING_TITLE = "いまの通話";

/** `useStartCall` に渡す「どこから始めたか」の印。 */
const whereOf = (call: Call) => `call:${call.id}`;

const NO_CALLS: Call[] = [];

/** 家の中で、いま続いている通話。サーバーとつながっていない間は、古い様子を出さない（空）。 */
function useShownCalls(): Call[] {
  const calls = useOngoingCalls().data;
  const lost = useConnectionLost();
  return lost || calls === undefined ? NO_CALLS : calls;
}

/** 端末・人の id から、いましていること（通話中・呼び出し中・放送中）を返す関数。していなければ null。 */
export function useActivity(): (id: string) => Activity | null {
  const calls = useShownCalls();
  const found = useMemo(() => activitiesOf(calls), [calls]);
  return (id) => found.get(id) ?? null;
}

/**
 * いま続いている通話を、1 行で言うための物（「いまの様子」の札）: いちばん上の通話と、ほかにいくつあるか。
 * 続いている通話が無ければ、`first` は null。
 */
export function useOngoingSummary(): { first: OngoingLine | null; more: number } {
  const calls = useShownCalls();
  const [first] = calls;
  return {
    first: first === undefined ? null : describeOngoing(first),
    more: Math.max(0, calls.length - 1),
  };
}

/**
 * 灯り（橙の丸）。通話がつながっている印。`breathe` の時は、光の輪が、息をするように、ふくらんで消える
 * （その画面で、いちばん見てほしい灯り 1 つだけに付ける）。`off` は、輪だけ（何も起きていない）。
 * 飾りなので、同じことを、必ず言葉でも近くに出す。
 */
export function LampDot({
  breathe = false,
  off = false,
  className,
}: {
  breathe?: boolean;
  off?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cx("relative inline-flex size-5 shrink-0", className)}>
      {breathe && !off && (
        <span className="absolute inset-0 animate-breathe rounded-full bg-lamp" />
      )}
      <span
        className={cx(
          "relative size-full rounded-full",
          off ? "border-[0.19rem] border-current opacity-60" : "bg-lamp ring-[0.3rem] ring-lamp/25",
        )}
      />
    </span>
  );
}

/** していることの札（「通話中」「呼び出し中」「放送中」）。灯りの色に、濃い字。 */
export function ActivityChip({ activity, className }: { activity: Activity; className?: string }) {
  const Icon = activity === "broadcast" ? MegaphoneIcon : PhoneIcon;
  return (
    <span
      className={cx(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-sm bg-lamp px-3 font-display text-xl font-extrabold leading-none whitespace-nowrap text-on-lamp",
        className,
      )}
    >
      <Icon className="size-5 shrink-0" />
      {ACTIVITY_WORDS[activity]}
    </span>
  );
}

/** つなぎの言葉（describeOngoing が、名前の間に入れる物）。 */
const JOINTS = new Set(["と", "から", "へ"]);

/**
 * 「キッチン と はるか」の「と」「から」「へ」を、うすい字にする（名前が目に入りやすいように）。
 * 名前の途中では折り返さず、「キッチン と／こども部屋」のように、つなぎの言葉の後ろで折り返す。
 */
export function WhoText({ who }: { who: string }) {
  // 名前と、その後ろのつなぎの言葉を、1 つのかたまりにする
  const groups: Array<{ name: string; joint: string | null }> = [];
  for (const word of who.split(" ")) {
    const last = groups.at(-1);
    if (JOINTS.has(word) && last !== undefined && last.joint === null) last.joint = word;
    else if (last !== undefined && last.joint === null) last.name += ` ${word}`;
    else groups.push({ name: word, joint: null });
  }
  return (
    <>
      {groups.map((group, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 同じ字の並びから、毎回同じ順に作る
        <span key={index}>
          {index > 0 && " "}
          <span className="inline-block max-w-full">
            {group.name}
            {group.joint !== null && (
              <span className="font-bold text-ink-soft"> {group.joint}</span>
            )}
          </span>
        </span>
      ))}
    </>
  );
}

/**
 * 家の中で、いま続いている通話と放送。誰が、どことつないでいるかを大きく言い、していることを札で添える。
 * 始まっている通話には「参加する」を出す（`calling` を渡した時。呼ばれていなくても、途中から入れる）。
 * 続いている通話が無い間は、何も出さない。
 * 通話が始まると、面が跳ねて出て、終わると縮んで消える。`breathe` の時は、いちばん上の通話の灯りが、息をする。
 */
export function OngoingCalls({
  calling,
  heading = "h3",
  showHeading = true,
  breathe = false,
  className,
}: {
  calling?: ReturnType<typeof useStartCall>;
  /** 見出しの段。置く場所の、上の見出しに合わせる。 */
  heading?: "h2" | "h3";
  /** 見出しを、目にも見せるか（狭い面では、読み上げにだけ出す）。 */
  showHeading?: boolean;
  breathe?: boolean;
  className?: string;
}) {
  const calls = useShownCalls();
  const me = meOf(useMe().data);
  const headingId = useId();
  const Heading = heading;
  if (calls.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2.5", className)}>
      <Heading
        id={headingId}
        className={showHeading ? "font-display text-xl font-extrabold text-ink-soft" : "sr-only"}
      >
        {ONGOING_TITLE}
      </Heading>
      <Stagger as="ul" aria-labelledby={headingId} className="flex flex-col gap-3">
        {calls.map((call, index) => (
          <Item key={call.id} as="li">
            <OngoingCall call={call} me={me} calling={calling} breathe={breathe && index === 0} />
          </Item>
        ))}
      </Stagger>
    </section>
  );
}

function OngoingCall({
  call,
  me,
  calling,
  breathe,
}: {
  call: Call;
  me: Me | null;
  calling?: ReturnType<typeof useStartCall>;
  breathe: boolean;
}) {
  const { who, activity } = describeOngoing(call);
  const joinable = joinableBy(call, me);
  const where = whereOf(call);
  const failure = calling?.failure?.where === where ? calling.failure.error : null;

  return (
    <div className="flex flex-col gap-3 rounded-md border-[0.12rem] border-lamp bg-lamp-wash p-4 [@container_(max-width:17rem)]:p-3">
      <p className="flex min-w-0 flex-col items-start gap-2.5">
        <span className="flex items-center gap-3">
          <LampDot breathe={breathe} />
          <ActivityChip activity={activity} />
        </span>
        <span className="max-w-full break-words font-display text-2xl font-extrabold leading-snug [@container_(max-width:17rem)]:text-xl">
          <WhoText who={who} />
        </span>
      </p>
      {calling && joinable === "yes" && (
        <Button
          variant="answer"
          size="lg"
          block
          // 狭い面（ホームの細い列）でも、「参加する」を 1 行に収める
          className="px-4!"
          aria-label={`${who} の通話に参加する`}
          busy={calling.pending === where}
          disabled={calling.busy}
          onClick={() => void calling.join(where, call.id)}
        >
          {calling.pending !== where && <PhoneIcon />}
          参加する
        </Button>
      )}
      {/* 同じ人が、ほかの画面（スマホ・パソコン）で入っている。この画面で通話中なら、通話の画面が上に出ている */}
      {joinable === "inside" && me?.kind === "user" && (
        <p className="text-lg leading-snug">あなたも、この通話に入っています。</p>
      )}
      {failure !== null && (
        <Notice tone="danger">
          {isApiError(failure, "call_ended") || isApiError(failure, "call_not_found")
            ? "この通話は、もう終わりました。"
            : errorMessage(failure)}
        </Notice>
      )}
    </div>
  );
}
