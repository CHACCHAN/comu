import type { Person } from "@comu/shared";
import { useId, useState } from "react";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { ACTIVITY_WORDS } from "../calls/ongoing";
import { errorMessage } from "../messages";
import { usePeople } from "../queries";
import { useUserPresence } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { PhoneIcon } from "../ui/icons";
import { Item, Presence, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { Lamp } from "../ui/Plate";
import { Tile } from "../ui/Tile";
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
 * 人のタイルを押すと開き、そこから呼び出す。人が来た・いなくなった時は、タイルが跳ねて出て、残りが空いた所へ滑る。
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
  const [openId, setOpenId] = useState<string | null>(null);
  // かけて断られた相手は、いなくなっていても、理由を読めるように残す
  const failed = people.find((person) => calling.failure?.where === whereOf(person));
  const shown = failed && !here.includes(failed) ? [...here, failed] : here;
  const open = people.find((person) => person.id === openId);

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
        <Stagger className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-4">
          {shown.map((person) => (
            <Item key={person.id} className="flex">
              <PersonTile
                person={person}
                online={here.includes(person)}
                onOpen={() => setOpenId(person.id)}
              />
            </Item>
          ))}
        </Stagger>
      )}
      <Presence>
        {open !== undefined && (
          <PersonDialog
            key={open.id}
            person={open}
            online={here.includes(open)}
            calling={calling}
            onClose={() => setOpenId(null)}
          />
        )}
      </Presence>
    </section>
  );
}

/** いまの様子の言葉。 */
function statusText(online: boolean, activity: ReturnType<ReturnType<typeof useActivity>>): string {
  if (activity !== null) return `${ACTIVITY_WORDS[activity]}です`;
  return online ? "いま、つながっています" : "いまは、つながっていません";
}

function PersonPicture({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      className={cx(
        "flex shrink-0 items-center justify-center rounded-md transition-colors duration-500",
        online ? "bg-sun-wash" : "bg-well",
        className,
      )}
    >
      <Picture kind="person" lit={online} className="h-[70%] w-auto" />
    </span>
  );
}

/** 人のタイル。様子だけを見せ、押すと開く（「呼び出す」は、開いた先）。 */
function PersonTile({
  person,
  online,
  onOpen,
}: {
  person: Person;
  online: boolean;
  onOpen: () => void;
}) {
  const activity = useActivity()(person.id);
  return (
    <Tile
      label={`${person.name} さんを開く`}
      onOpen={onOpen}
      picture={<PersonPicture online={online} className="size-14 sm:size-16" />}
      title={
        <span className="line-clamp-2 break-words font-display text-base font-extrabold leading-snug sm:text-lg">
          {person.name} さん
        </span>
      }
      status={
        <span
          className={cx(
            "flex items-center gap-2 text-sm leading-6",
            online ? "font-bold text-ink" : "text-ink-soft",
          )}
        >
          <Lamp state={online ? "lit" : "unlit"} className="text-lg" />
          {statusText(online, activity)}
        </span>
      }
    />
  );
}

/** 開いた人。いまの様子と「呼び出す」。 */
function PersonDialog({
  person,
  online,
  calling,
  onClose,
}: {
  person: Person;
  online: boolean;
  calling: ReturnType<typeof useStartCall>;
  onClose: () => void;
}) {
  const activity = useActivity()(person.id);
  const where = whereOf(person);
  const failure = calling.failure?.where === where ? calling.failure.error : null;

  return (
    <Dialog title={`${person.name} さん`} onClose={onClose}>
      <div className="flex items-center gap-4">
        <PersonPicture online={online} className="size-24" />
        <p
          className={cx(
            "flex items-center gap-2 leading-6",
            online ? "font-bold text-ink" : "text-ink-soft",
          )}
        >
          <Lamp state={online ? "lit" : "unlit"} className="text-lg" />
          {statusText(online, activity)}
        </p>
      </div>

      {online && activity !== null && (
        <p className="flex min-h-touch items-center justify-center rounded-md bg-well px-4 py-2 text-center text-sm text-ink-soft">
          通話が終わると、呼び出せます。
        </p>
      )}
      {online && activity === null && (
        <Button
          variant="primary"
          size="lg"
          block
          aria-label={`${person.name} さんを呼び出す`}
          busy={calling.pending === where}
          disabled={calling.busy}
          onClick={async () => {
            const started = await calling.start(where, {
              kind: "call",
              target: { type: "user", userId: person.id },
            });
            if (started) onClose();
          }}
        >
          {calling.pending !== where && <PhoneIcon className="size-6 shrink-0" />}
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
    </Dialog>
  );
}
