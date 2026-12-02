// 部屋の、いまの様子の 1 言（レールの項目・スマホの部屋の一覧に出す）。React にも、ブラウザにも頼らない。
import type { Camera, Device, Switch } from "@comu/shared";
import type { Activity } from "../../calls/ongoing";

type Presence = "online" | "offline" | "unknown";

/**
 * - `activity`: 部屋の端末が、通話中・呼び出し中・放送中（いちばん大事なので、先に言う）
 * - `self`:     この画面を出しているタブレットの部屋（「ここ」）
 * - `callable`: 呼べる（自分のほかに、つながっているタブレットがある）
 * - `offline`:  タブレットはあるが、どれもつながっていない
 * - `camera`:   タブレットは無く、カメラがある
 * - `switch`:   タブレットもカメラも無く、照明・スイッチだけ（`light` は、照明が 1 つでもあるか）
 * - `empty`:    端末が無い
 * - `unknown`:  サーバーとつながっていないので、分からない
 */
export type RoomStatus =
  | { kind: "activity"; activity: Activity }
  | { kind: "self" }
  | { kind: "callable" }
  | { kind: "offline" }
  | { kind: "camera" }
  | { kind: "switch"; light: boolean }
  | { kind: "empty" }
  | { kind: "unknown" };

export function roomStatusOf({
  devices,
  cameras,
  switches = [],
  presenceOf,
  activityOf,
  selfDeviceId,
}: {
  /** その部屋のタブレット。 */
  devices: readonly Device[];
  /** その部屋のカメラ。 */
  cameras: readonly Camera[];
  /** その部屋の照明・スイッチ（無ければ渡さなくてよい）。 */
  switches?: readonly Pick<Switch, "kind">[];
  presenceOf: (deviceId: string) => Presence;
  activityOf: (id: string) => Activity | null;
  selfDeviceId?: string;
}): RoomStatus {
  for (const device of devices) {
    const activity = activityOf(device.id);
    if (activity !== null) return { kind: "activity", activity };
  }
  if (selfDeviceId !== undefined && devices.some((device) => device.id === selfDeviceId)) {
    return { kind: "self" };
  }
  if (devices.length === 0) {
    if (cameras.length > 0) return { kind: "camera" };
    if (switches.length > 0) {
      return { kind: "switch", light: switches.some((item) => item.kind === "light") };
    }
    return { kind: "empty" };
  }
  const presences = devices.map((device) => presenceOf(device.id));
  if (presences.includes("online")) return { kind: "callable" };
  return presences.includes("unknown") ? { kind: "unknown" } : { kind: "offline" };
}
