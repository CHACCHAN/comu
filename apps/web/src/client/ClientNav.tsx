import { TopBar } from "../ui/TopBar";
import { Wordmark } from "../ui/Wordmark";
import type { ClientPlace } from "./place";

type TabId = "home" | "rooms" | "people" | "settings";

/** 行き先は 4 つ: ホーム・部屋・人・設定。部屋の面とカメラの面は、「部屋」の中。 */
const tabOf = (place: ClientPlace): TabId => (place.kind === "room" ? "rooms" : place.kind);

/**
 * クライアントの行き先。上の帯（ふつうの Web のヘッダーの形）に、「comu」と、ホーム・部屋・人・設定が並ぶ。
 * スマホでも、パソコンでも、同じ帯（幅で、行き先や場所を変えない）。「設定」は、広い画面では、右の端。
 * キオスクの行き先は、別（左のレールと、下のタブ。`kiosk/`）。
 */
export function ClientNav({
  place,
  onChoose,
  online,
}: {
  place: ClientPlace;
  onChoose: (place: ClientPlace) => void;
  /** いま comu を開いている、ほかの人の数。 */
  online: number;
}) {
  return (
    <TopBar<TabId>
      label="行き先"
      brand={<Wordmark className="text-xl md:text-2xl" />}
      value={tabOf(place)}
      onChange={(id) => onChoose({ kind: id })}
      items={[
        { id: "home", label: "ホーム" },
        { id: "rooms", label: "部屋" },
        { id: "people", label: "人", badge: online, badgeLabel: `いま ${online} 人` },
        { id: "settings", label: "設定", end: true },
      ]}
    />
  );
}
