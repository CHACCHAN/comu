// 部屋の面の、並べ方と主役の決め方（キオスクの大きなカードの面も、クライアントの一覧の面も、同じ決め方にする）。
// React にも、ブラウザにも頼らない。
import type { Camera, Device } from "@comu/shared";
import type { Activity } from "../../calls/ongoing";
import { type TabletState, tabletStateOf } from "./tablet-state";

type Presence = "online" | "offline" | "unknown";

export type RoomPlan = {
  /** その部屋のタブレットと、いまの様子。この画面のタブレット自身が、先頭。 */
  tablets: { device: Device; state: TabletState }[];
  /** 部屋ごと呼ぶ（「<部屋> を呼ぶ」）を出すか。呼べるタブレットが 2 台以上ある時で、これが、その面の主役になる。 */
  roomCall: boolean;
  /** 「呼ぶ」が主役になるタブレット（呼べるタブレットが、1 台だけの時）。 */
  primaryTablet: string | undefined;
  /** 「映す」が主役になるカメラ（タブレットの無い部屋の、映せる最初のカメラ）。 */
  primaryCamera: string | undefined;
  /** いちばん見てほしい灯り（1 つだけ）: 呼べる最初のタブレット。無ければ、映せる最初のカメラ。 */
  lampTablet: string | undefined;
  lampCamera: string | undefined;
};

/**
 * 主役（その面でいちばんしてほしい事）は、1 つの面に 1 つ:
 * 呼べるタブレットが 1 台だけなら、その「呼ぶ」。何台もあれば、部屋ごと呼ぶ。タブレットが無ければ、カメラの「映す」。
 */
export function roomPlanOf({
  devices,
  cameras,
  selfDeviceId,
  presenceOf,
  activityOf,
  lost,
}: {
  /** その部屋のタブレット。 */
  devices: readonly Device[];
  /** その部屋のカメラ。 */
  cameras: readonly Camera[];
  /** この画面を出しているタブレット（キオスク）。 */
  selfDeviceId?: string;
  presenceOf: (deviceId: string) => Presence;
  activityOf: (deviceId: string) => Activity | null;
  /** サーバーとの合図が切れている。古い様子は言わない。 */
  lost: boolean;
}): RoomPlan {
  // この画面のタブレット自身を先頭に（並び替えは安定なので、ほかは元の順のまま）
  const tablets = [...devices]
    .sort((a, b) => Number(b.id === selfDeviceId) - Number(a.id === selfDeviceId))
    .map((device) => ({
      device,
      state: tabletStateOf({
        self: device.id === selfDeviceId,
        presence: presenceOf(device.id),
        activity: activityOf(device.id),
        lost,
      }),
    }));
  const callable = tablets.filter((tablet) => tablet.state.kind === "callable");
  const firstAvailable = cameras.find((camera) => camera.available)?.id;
  const lampTablet = callable[0]?.device.id;
  return {
    tablets,
    roomCall: callable.length >= 2,
    primaryTablet: callable.length === 1 ? lampTablet : undefined,
    primaryCamera: devices.length === 0 ? firstAvailable : undefined,
    lampTablet,
    lampCamera: lampTablet === undefined ? firstAvailable : undefined,
  };
}
