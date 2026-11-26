// 部屋を、いま呼び出せるか。合図で分かる「つながっている端末」から決める。
import type { Device } from "@comu/shared";

type Presence = "online" | "offline" | "unknown";

/**
 * - `ok`: 呼び出せる（自分のほかに、つながっている端末がある）
 * - `empty`: 端末が無い
 * - `self`: あるのは、この端末だけ（自分は呼べない）
 * - `offline`: つながっている端末が無い
 * - `unknown`: サーバーとつながっていないので、分からない
 */
export type CallReach = "ok" | "empty" | "self" | "offline" | "unknown";

/** `devices` は、その部屋の端末。`selfDeviceId` は、この画面を出しているタブレット。 */
export function callReachOf(
  devices: Device[],
  presenceOf: (deviceId: string) => Presence,
  selfDeviceId?: string,
): CallReach {
  if (devices.length === 0) return "empty";
  const others = devices.filter((device) => device.id !== selfDeviceId);
  if (others.length === 0) return "self";
  const presences = others.map((device) => presenceOf(device.id));
  if (presences.includes("online")) return "ok";
  return presences.includes("unknown") ? "unknown" : "offline";
}

/** 呼び出せない理由を、部屋の面に出す言葉。言わなくても分かる時（呼び出せる・端末が無い）は null。 */
export const CALL_REACH_REASON: Record<CallReach, string | null> = {
  ok: null,
  empty: null,
  self: "この端末のある部屋です。",
  offline: "端末がつながると、呼び出せます。",
  unknown: null,
};
