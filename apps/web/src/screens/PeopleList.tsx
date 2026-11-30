import type { Person } from "@comu/shared";
import { useId } from "react";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { errorMessage } from "../messages";
import { usePeople } from "../queries";
import { useUserPresence } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/EmptyState";
import { PhoneIcon } from "../ui/icons";
import { Item, Stagger, Swap } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { Lamp } from "../ui/Plate";
import { useActivity } from "./OngoingCalls";

/** `useStartCall` に渡す「どこから始めたか」の印。 */
const whereOf = (person: Person) => `user:${person.id}`;

/** いま画面を開いている人（自分のほか）。 */
function useOnlinePeople(selfUserId: string | undefined): Person[] {
  const people = usePeople().data ?? [];
  const presenceOf = useUserPresence();
  return people.filter((person) => person.id !== selfUserId && presenceOf(person.id) === "online");
}

/** いま呼び出せる人の数（「人」の行き先の肩に出す）。 */
export function useOnlinePeopleCount(selfUserId?: string): number {
  return useOnlinePeople(selfUserId).length;
}

/**
 * 「人」の行き先。いま呼び出せる人（スマホやパソコンで comu を開いている、ログインした人）の、大きなカードの並び。
 * 人は、画面を開いている間だけ呼び出せるので、開いている人だけを出す（自分は出さない）。
 * カードの上で、そのまま「呼ぶ」を押せる。人が来た・いなくなった時は、カードが跳ねて出て、残りが空いた所へ滑る。
 * はちみつ色の「呼ぶ」は、1 画面に 1 つだけ: 呼べる人が 1 人の時だけ、はちみつ色にする（2 人より多い時は、白いボタン）。
 */
export function PeopleTab({
  selfUserId,
  calling,
}: {
  /** この画面を使っている人。一覧には出さない（自分は呼べない）。 */
  selfUserId?: string;
  calling: ReturnType<typeof useStartCall>;
}) {
  const people = usePeople().data ?? [];
  const here = useOnlinePeople(selfUserId);
  const activityOf = useActivity();
  const headingId = useId();
  // かけて断られた相手は、いなくなっていても、理由を読めるように残す
  const failed = people.find((person) => calling.failure?.where === whereOf(person));
  const shown = failed && !here.includes(failed) ? [...here, failed] : here;
  const callable = here.filter((person) => activityOf(person.id) === null);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 md:gap-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <h1
          id={headingId}
          className="font-display text-2xl font-extrabold leading-snug md:text-3xl md:leading-snug"
        >
          つながっている人
        </h1>
        {here.length > 0 && (
          <span className="flex h-10 animate-pop items-center gap-2 rounded-sm bg-lamp-wash px-3.5 font-display text-lg font-extrabold md:h-12 md:text-xl">
            <Lamp state="lit" />
            <Swap id={String(here.length)}>{here.length} 人</Swap>
          </span>
        )}
      </header>
      {shown.length === 0 ? (
        <EmptyState
          title="いまは、誰もつながっていません"
          picture={<Picture kind="person" lit={false} className="h-24 w-auto md:h-28" />}
        >
          スマホやパソコンで comu を開くと、ここに出ます。
        </EmptyState>
      ) : (
        <Stagger className="grid items-stretch gap-5 sm:grid-cols-2 md:gap-6 2xl:grid-cols-3">
          {shown.map((person) => (
            <Item key={person.id} className="flex">
              <PersonCard
                person={person}
                online={here.includes(person)}
                // 呼べる人が 1 人だけの時は、その人の「呼ぶ」が、この画面の主役
                primary={callable.length === 1 && callable[0] === person}
                calling={calling}
              />
            </Item>
          ))}
        </Stagger>
      )}
    </section>
  );
}

/** いまの様子の、大きな一言。 */
function statusWord(online: boolean, activity: ReturnType<ReturnType<typeof useActivity>>) {
  if (activity !== null) return ACTIVITY_WORDS[activity];
  return online ? "いま開いています" : "いまは開いていません";
}

/**
 * 1 人のカード。上に絵（開いている間は、あたたかい窓に灯りが点く）、名前、いまの様子、「呼ぶ」。
 * 通話の途中の人は、呼べない訳を、ボタンの代わりに言う。
 */
function PersonCard({
  person,
  online,
  primary,
  calling,
}: {
  person: Person;
  online: boolean;
  primary: boolean;
  calling: ReturnType<typeof useStartCall>;
}) {
  const activity = useActivity()(person.id);
  const nameId = useId();
  const where = whereOf(person);
  const failure = calling.failure?.where === where ? calling.failure.error : null;
  const busyElsewhere = activity !== null;
  const word = statusWord(online, activity);

  return (
    <article
      aria-labelledby={nameId}
      className={cx(
        CARD,
        "flex w-full flex-col gap-4 p-4 md:p-5",
        !online && "border-dashed bg-transparent shadow-none",
      )}
    >
      <PersonWell online={online} talking={busyElsewhere} />
      <div className="flex flex-col gap-1 px-2">
        <h2
          id={nameId}
          className="line-clamp-2 break-words font-display text-2xl font-extrabold leading-snug md:text-[2.125rem] md:leading-snug"
        >
          {person.name} さん
        </h2>
        <p
          className={cx(
            "flex min-h-11 items-center gap-3 font-display text-xl font-extrabold md:text-2xl",
            !online && "text-ink-soft",
          )}
        >
          {busyElsewhere ? (
            // 通話の途中は、灯りの色の札（レールの「通話中」と同じ形）
            <span className="inline-flex h-10 animate-pop items-center gap-2 rounded-sm bg-lamp px-3.5 text-on-lamp">
              <PhoneIcon className="size-6 shrink-0" />
              {word}
            </span>
          ) : (
            <>
              <Lamp state={online ? "lit" : "unlit"} className="text-2xl" />
              <Swap id={word}>{word}</Swap>
            </>
          )}
        </p>
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {online && busyElsewhere && (
          <p className="flex min-h-touch items-center justify-center rounded-md bg-well px-4 py-2 text-center font-display font-extrabold text-ink-soft md:min-h-touch-xl md:text-xl">
            通話が終わると、呼べます
          </p>
        )}
        {online && !busyElsewhere && (
          <Button
            variant={primary ? "primary" : "secondary"}
            size="xl"
            block
            shine={primary}
            className="max-md:min-h-touch-lg max-md:text-xl"
            aria-label={`${person.name} さんを呼び出す`}
            busy={calling.pending === where}
            disabled={calling.busy}
            onClick={() =>
              calling.start(where, {
                kind: "call",
                target: { type: "user", userId: person.id },
              })
            }
          >
            {calling.pending !== where && <PhoneIcon className="size-8 shrink-0" />}
            呼ぶ
          </Button>
        )}
        {failure !== null && (
          <Notice tone="danger">
            {isApiError(failure, "nobody_reachable")
              ? `${person.name} さんは、いま出られません。`
              : errorMessage(failure)}
          </Notice>
        )}
      </div>
    </article>
  );
}

/** 人の絵の窓。開いている間は、あたたかい色になり、絵の灯りが点く。通話の途中は、声の輪が広がる。 */
function PersonWell({ online, talking }: { online: boolean; talking: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-28 items-center justify-center overflow-hidden rounded-md bg-well sm:h-36 md:h-44"
    >
      <span
        className={cx(
          "absolute inset-0 bg-lamp-wash transition-opacity duration-500",
          online ? "opacity-100" : "opacity-0",
        )}
      />
      {talking && (
        <span className="absolute top-1/2 left-1/2 size-32 -translate-x-1/2 -translate-y-1/2 animate-ring rounded-full border-[0.4rem] border-lamp sm:size-40 md:size-48" />
      )}
      <span className="relative flex animate-pop [animation-delay:160ms]">
        <Picture
          kind="person"
          lit={online}
          className={cx("h-20 w-auto sm:h-28 md:h-36", !online && "opacity-60")}
        />
      </span>
    </div>
  );
}
