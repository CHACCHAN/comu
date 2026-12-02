import { useId } from "react";
import type { useStartCall } from "../calls/CallProvider";
import { usePeople } from "../queries";
import { EmptyState } from "../ui/EmptyState";
import { LineList } from "../ui/LineList";
import { Picture } from "../ui/Picture";
import { PageBody, PageHead, PageSection } from "../ui/WebPage";
import { useActivity } from "./OngoingCalls";
import { useOnlinePeople, whereOf } from "./PeopleList";
import { PersonRow } from "./rows";

/**
 * 「人」の面（キオスクも、クライアントも、この形）。いま呼び出せる人（スマホやパソコンで comu を開いている、ログインした人。
 * 自分は出さない）の、細い線で区切った行。人は、画面を開いている間だけ呼び出せるので、開いている人だけを出す。
 * 行の上で、そのまま「呼ぶ」を押せる。
 * 主役（黄の印）は、呼べる人が 1 人だけの時の、その人の「呼ぶ」（何人もいれば、どれも主役にしない）。
 * かけて断られた相手は、いなくなっていても、訳を読めるように、行を残す。
 */
export function PeopleFace({
  userId,
  calling,
}: {
  /** この画面を使っている人（クライアント）。一覧には出さない（自分は呼べない）。キオスクは、渡さない。 */
  userId?: string;
  calling: ReturnType<typeof useStartCall>;
}) {
  const people = usePeople().data ?? [];
  const here = useOnlinePeople(userId);
  const activityOf = useActivity();
  const headingId = useId();
  const failed = people.find((person) => calling.failure?.where === whereOf(person));
  const shown = failed && !here.includes(failed) ? [...here, failed] : here;
  const callable = here.filter((person) => activityOf(person.id) === null);
  return (
    <section aria-labelledby={headingId}>
      <PageHead id={headingId} title="つながっている人" />
      {shown.length === 0 ? (
        <PageBody>
          <EmptyState
            title="いまは、誰もつながっていません"
            picture={<Picture kind="person" lit={false} className="h-24 w-auto md:h-28" />}
          >
            スマホやパソコンで comu を開くと、ここに出ます。
          </EmptyState>
        </PageBody>
      ) : (
        <PageSection>
          <LineList>
            {shown.map((person) => (
              <PersonRow
                key={person.id}
                person={person}
                activity={activityOf(person.id)}
                online={here.includes(person)}
                primary={callable.length === 1 && callable[0] === person}
                calling={calling}
                full
              />
            ))}
          </LineList>
        </PageSection>
      )}
    </section>
  );
}
