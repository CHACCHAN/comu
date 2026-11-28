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
import { Lamp } from "../ui/Plate";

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
 * 家の中で、いま続いている通話と放送。誰が、どことつないでいるかを 1 行で言い、
 * 始まっている通話には「参加する」を出す（`calling` を渡した時。呼ばれていなくても、途中から入れる）。
 * 続いている通話が無い間は、見出しごと出さない。
 * 通話が始まると、面が跳ねて出て、終わると縮んで消える。
 */
export function OngoingCalls({
  calling,
  heading = "h3",
  className,
}: {
  calling?: ReturnType<typeof useStartCall>;
  /** 見出しの段。置く場所の、上の見出しに合わせる。 */
  heading?: "h2" | "h3";
  className?: string;
}) {
  const calls = useShownCalls();
  const me = meOf(useMe().data);
  const headingId = useId();
  const Heading = heading;
  if (calls.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2", className)}>
      <Heading id={headingId} className="font-display text-sm font-extrabold text-ink-soft">
        {ONGOING_TITLE}
      </Heading>
      <Stagger as="ul" aria-labelledby={headingId} className="flex flex-col gap-2">
        {calls.map((call) => (
          <Item key={call.id} as="li">
            <OngoingCall call={call} me={me} calling={calling} />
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
}: {
  call: Call;
  me: Me | null;
  calling?: ReturnType<typeof useStartCall>;
}) {
  const { who, activity } = describeOngoing(call);
  const joinable = joinableBy(call, me);
  const where = whereOf(call);
  const failure = calling?.failure?.where === where ? calling.failure.error : null;
  const Icon = activity === "broadcast" ? MegaphoneIcon : PhoneIcon;

  return (
    <div className="flex flex-col gap-2.5 rounded-md border-[0.09rem] border-lamp bg-lamp-wash p-3">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
          <Icon className="size-5 shrink-0" />
        </span>
        <p className="flex min-w-0 flex-col">
          <span className="break-words font-bold leading-snug">{who}</span>
          <span className="flex items-center gap-2 font-display text-sm font-extrabold leading-snug">
            <Lamp state="lit" />
            {ACTIVITY_WORDS[activity]}
          </span>
        </p>
      </div>
      {calling && joinable === "yes" && (
        <Button
          variant="answer"
          block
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
        <p className="text-sm leading-snug">あなたも、この通話に入っています。</p>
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
