import { GearIcon, HomeIcon, PeopleIcon, RoomsIcon } from "../ui/icons";
import { TopBar } from "../ui/TopBar";
import { Wordmark } from "../ui/Wordmark";
import type { ClientPlace } from "./place";

type TabId = "home" | "rooms" | "people" | "settings";

/** 行き先は 4 つ: ホーム・部屋・人・設定。部屋の面とカメラの面は、「部屋」の中。 */
const tabOf = (place: ClientPlace): TabId => (place.kind === "room" ? "rooms" : place.kind);

/**
 * クライアントの行き先（`ui/TopBar.tsx`。iOS の形）。ホーム・部屋・人・設定の 4 つ。
 * スマホでは、下に浮かぶガラスのタブバー（絵の下に名前）。広い画面では、上に浮かぶガラスの帯（左に「comu」、「設定」は右の端）。
 * キオスクの行き先は、別（左のサイドバー。`kiosk/KioskNav.tsx`）。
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
      brand={<Wordmark />}
      value={tabOf(place)}
      onChange={(id) => onChoose({ kind: id })}
      items={[
        { id: "home", label: "ホーム", icon: <HomeIcon /> },
        { id: "rooms", label: "部屋", icon: <RoomsIcon /> },
        {
          id: "people",
          label: "人",
          icon: <PeopleIcon />,
          badge: online,
          badgeLabel: `いま ${online} 人`,
        },
        { id: "settings", label: "設定", icon: <GearIcon />, end: true },
      ]}
    />
  );
}
