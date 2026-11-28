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
import { Item, Stagger } from "../ui/motion";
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

/** いま呼び出せる人の数（「人」のタブの肩に出す）。 */
export function useOnlinePeopleCount(selfUserId?: string): number {
  return useOnlinePeople(selfUserId).length;
}

/**
 * 「人」のタブ。いま呼び出せる人（スマホやパソコンで comu を開いている、ログインした人）の並び。
 * 人は、画面を開いている間だけ呼び出せるので、開いている人だけを出す（自分は出さない）。
 * 人が来た・いなくなった時は、カードが跳ねて出て、残りが空いた所へ滑る。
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
  const headingId = useId();
  // かけて断られた相手は、いなくなっていても、理由を読めるように残す
  const failed = people.find((person) => calling.failure?.where === whereOf(person));
  const shown = failed && !here.includes(failed) ? [...here, failed] : here;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <h1 id={headingId} className="font-display text-2xl font-extrabold">
          つながっている人
        </h1>
        <p className="text-sm text-ink-soft">
          スマホやパソコンで comu を開いている人を、呼び出せます。
        </p>
      </div>
      {shown.length === 0 ? (
        <EmptyState
          title="いまは、誰もつながっていません"
          picture={<Picture kind="person" lit={false} className="h-20 w-auto" />}
        >
          ほかの人が、スマホやパソコンで comu にログインして画面を開くと、ここに出て、呼び出せます。
        </EmptyState>
      ) : (
        <Stagger className="grid items-stretch gap-4 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
          {shown.map((person) => (
            <Item key={person.id} className="flex">
              <PersonCard person={person} online={here.includes(person)} calling={calling} />
            </Item>
          ))}
        </Stagger>
      )}
    </section>
  );
}

function PersonCard({
  person,
  online,
  calling,
}: {
  person: Person;
  online: boolean;
  calling: ReturnType<typeof useStartCall>;
}) {
  const headingId = useId();
  const activity = useActivity()(person.id);
  const where = whereOf(person);
  const failure = calling.failure?.where === where ? calling.failure.error : null;

  return (
    <section
      aria-labelledby={headingId}
      className={cx(CARD, "flex w-full flex-col gap-3 p-3.5 sm:p-4")}
    >
      <div className="flex items-center gap-3.5">
        <span
          className={cx(
            "flex size-16 shrink-0 items-center justify-center rounded-md transition-colors duration-500",
            online ? "bg-sun-wash" : "bg-well",
          )}
        >
          <Picture kind="person" lit={online} className="h-12 w-auto" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3
            id={headingId}
            className="break-words font-display text-lg font-extrabold leading-snug"
          >
            {person.name} さん
          </h3>
          <p
            className={cx(
              "flex items-center gap-2 text-sm leading-6",
              online ? "font-bold text-ink" : "text-ink-soft",
            )}
          >
            <Lamp state={online ? "lit" : "unlit"} className="text-lg" />
            {activity !== null
              ? `${ACTIVITY_WORDS[activity]}です`
              : online
                ? "いま、つながっています"
                : "いまは、つながっていません"}
          </p>
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-3 pt-1">
        {online && activity !== null && (
          <p className="flex min-h-touch items-center justify-center rounded-md bg-well px-4 py-2 text-center text-sm text-ink-soft">
            通話が終わると、呼び出せます。
          </p>
        )}
        {online && activity === null && (
          <Button
            variant="primary"
            block
            aria-label={`${person.name} さんを呼び出す`}
            busy={calling.pending === where}
            disabled={calling.busy}
            onClick={() =>
              void calling.start(where, {
                kind: "call",
                target: { type: "user", userId: person.id },
              })
            }
          >
            {calling.pending !== where && <PhoneIcon />}
            呼び出す
          </Button>
        )}
        {failure !== null && (
          <Notice tone="danger">
            {isApiError(failure, "nobody_reachable")
              ? `${person.name} さんは、いま出られません。ほかの通話の途中か、画面を閉じたようです。`
              : errorMessage(failure)}
          </Notice>
        )}
      </div>
    </section>
  );
}
