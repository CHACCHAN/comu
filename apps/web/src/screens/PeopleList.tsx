import type { Person } from "@comu/shared";
import { usePeople } from "../queries";
import { useUserPresence } from "../realtime/RealtimeProvider";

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
