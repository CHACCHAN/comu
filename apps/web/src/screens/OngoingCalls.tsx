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
import { Callout } from "../ui/Callout";
import { MegaphoneIcon, PhoneIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { StatusChip, StatusLamp } from "../ui/Status";

/** 「いまの通話」の見出し。 */
export const ONGOING_TITLE = "いまの通話";

/** 「いまの様子」の中の、小さな見出し（いまの通話・つながっている端末）。 */
export const SUBHEADING = "pb-2 font-display text-lg font-extrabold text-ink-soft md:text-xl";

/** 面に直に置く時（`h2`）の見出し。段の見出し（`PageSection`）と同じ形: 面の外の左上に、小さめの、うすい字。 */
const BAND_HEADING =
  "pb-2 pl-4 font-bold font-display text-base text-ink-soft leading-snug md:pl-5 md:text-lg";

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

/** していることの札（「通話中」「呼び出し中」「放送中」）。灯りの色に、濃い字。字の大きさは、置いた所に合わせる。 */
export function ActivityChip({ activity }: { activity: Activity }) {
  return (
    <StatusChip tone="lamp" icon={activity === "broadcast" ? <MegaphoneIcon /> : <PhoneIcon />}>
      {ACTIVITY_WORDS[activity]}
    </StatusChip>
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
            {group.joint !== null && <span className="text-ink-soft"> {group.joint}</span>}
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
    <section aria-labelledby={headingId} className={className}>
      <Heading
        id={headingId}
        className={!showHeading ? "sr-only" : heading === "h2" ? BAND_HEADING : SUBHEADING}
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
    <Callout
      tone="lamp"
      stacked
      big
      title={<WhoText who={who} />}
      status={
        <>
          {/* 息をする灯りは、その面でいちばん上の通話にだけ */}
          {breathe && <StatusLamp state="lit" breathe />}
          <ActivityChip activity={activity} />
        </>
      }
      actions={
        calling &&
        joinable === "yes" && (
          <Button
            variant="answer"
            size="lg"
            aria-label={`${who} の通話に参加する`}
            busy={calling.pending === where}
            disabled={calling.busy}
            onClick={() => void calling.join(where, call.id)}
          >
            {calling.pending !== where && <PhoneIcon />}
            参加する
          </Button>
        )
      }
    >
      {/* 同じ人が、ほかの画面（スマホ・パソコン）で入っている。この画面で通話中なら、通話の画面が上に出ている */}
      {joinable === "inside" && me?.kind === "user" && <p>あなたも、この通話に入っています。</p>}
      {failure !== null && (
        <Notice tone="danger">
          {isApiError(failure, "call_ended") || isApiError(failure, "call_not_found")
            ? "この通話は、もう終わりました。"
            : errorMessage(failure)}
        </Notice>
      )}
    </Callout>
  );
}
