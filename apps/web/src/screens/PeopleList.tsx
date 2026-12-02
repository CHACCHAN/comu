import type { Person } from "@comu/shared";
import { useId } from "react";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { errorMessage } from "../messages";
import { usePeople } from "../queries";
import { useUserPresence } from "../realtime/RealtimeProvider";
import { STATUS_WORDS } from "../status-words";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PhoneIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { ObjectCard } from "../ui/ObjectCard";
import { Picture } from "../ui/Picture";
import { StatusChip, StatusLamp, StatusWord } from "../ui/Status";
import { useActivity } from "./OngoingCalls";

/** `useStartCall` に渡す「どこから始めたか」の印。 */
export const whereOf = (person: Person) => `user:${person.id}`;

/** いま画面を開いている人（自分のほか）。 */
export function useOnlinePeople(selfUserId: string | undefined): Person[] {
  const people = usePeople().data ?? [];
  const presenceOf = useUserPresence();
  return people.filter((person) => person.id !== selfUserId && presenceOf(person.id) === "online");
}

/** いま呼び出せる人の数（「人」の行き先の肩に出す）。 */
export function useOnlinePeopleCount(selfUserId?: string): number {
  return useOnlinePeople(selfUserId).length;
}

/**
 * キオスクの「人」の行き先。いま呼び出せる人（スマホやパソコンで comu を開いている、ログインした人）の、カードの並び（`ObjectCard`）。
 * 人は、画面を開いている間だけ呼び出せるので、開いている人だけを出す。クライアントの「人」は、別（`client/ClientPeople.tsx`）。
 * カードの上で、そのまま「呼ぶ」を押せる。人が来た・いなくなった時は、カードが跳ねて出て、残りが空いた所へ滑る。
 * はちみつ色の「呼ぶ」は、1 画面に 1 つだけ: 呼べる人が 1 人の時だけ、はちみつ色にする（2 人より多い時は、白いボタン）。
 */
export function PeopleTab({ calling }: { calling: ReturnType<typeof useStartCall> }) {
  const people = usePeople().data ?? [];
  const here = useOnlinePeople(undefined);
  const activityOf = useActivity();
  const headingId = useId();
  // かけて断られた相手は、いなくなっていても、理由を読めるように残す
  const failed = people.find((person) => calling.failure?.where === whereOf(person));
  const shown = failed && !here.includes(failed) ? [...here, failed] : here;
  const callable = here.filter((person) => activityOf(person.id) === null);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4 md:gap-6">
      <h1 id={headingId} className="font-display text-2xl font-extrabold leading-snug md:text-3xl">
        つながっている人
      </h1>
      {shown.length === 0 ? (
        <EmptyState
          title="いまは、誰もつながっていません"
          picture={<Picture kind="person" lit={false} className="h-24 w-auto md:h-28" />}
        >
          スマホやパソコンで comu を開くと、ここに出ます。
        </EmptyState>
      ) : (
        <Stagger className="grid items-stretch gap-3 md:grid-cols-2 md:gap-6 2xl:grid-cols-3">
          {shown.map((person) => (
            <Item key={person.id}>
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

/**
 * 1 人のカード（部屋の面のタブレットと同じ形）。絵・名前・いまの様子・「呼ぶ」。
 * 呼べない時（通話の途中・いなくなった）も、「呼ぶ」は同じ所に置いたまま押せなくし、訳を言う。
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
  const statusId = useId();
  const where = whereOf(person);
  const failure = calling.failure?.where === where ? calling.failure.error : null;
  const pending = calling.pending === where;

  return (
    <ObjectCard
      nameId={nameId}
      statusId={statusId}
      // 「さん」だけが、次の行に落ちないように（切れない空き）
      name={`${person.name}\u00a0さん`}
      lit={online}
      window={false}
      picture={<Picture kind="person" lit={online} className="h-[68%] w-auto" />}
      status={
        activity !== null ? (
          <StatusWord id={activity}>
            <StatusChip tone="lamp" icon={<PhoneIcon />}>
              {ACTIVITY_WORDS[activity]}
            </StatusChip>
          </StatusWord>
        ) : online ? (
          <StatusWord id="callable">
            <StatusLamp state="lit" />
            {STATUS_WORDS.callable}
          </StatusWord>
        ) : (
          <StatusWord id="offline" quiet>
            <StatusLamp state="off" />
            {STATUS_WORDS.offline}
          </StatusWord>
        )
      }
      note={activity !== null ? "終わると、呼べます" : online ? undefined : "つながると、呼べます"}
      actions={
        <Button
          variant={primary ? "primary" : "secondary"}
          size="big"
          block
          shine={primary}
          aria-label={`${person.name} さんを呼び出す`}
          busy={pending}
          disabled={!online || activity !== null || calling.busy}
          onClick={() =>
            calling.start(where, {
              kind: "call",
              target: { type: "user", userId: person.id },
            })
          }
        >
          {!pending && <PhoneIcon />}
          呼ぶ
        </Button>
      }
      alert={
        failure !== null && (
          <Notice tone="danger">
            {isApiError(failure, "nobody_reachable")
              ? `${person.name} さんは、いま出られません。`
              : errorMessage(failure)}
          </Notice>
        )
      }
    />
  );
}
