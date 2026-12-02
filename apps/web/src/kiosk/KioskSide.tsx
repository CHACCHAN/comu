import { useState } from "react";
import { Starting, Unreachable } from "../entry/Status";
import { useMe } from "../queries";
import { useSideMark } from "../side";
import { KioskApp } from "./KioskApp";
import { Pair } from "./Pair";

/**
 * キオスクの側（`/kiosk`）。壁のタブレットが開く所。
 *   まだ登録していない … 登録の番号（`Pair`）
 *   登録してある（端末トークンで来た） … キオスクの画面（`KioskApp`）
 * 人のログインは、ここには出さない（ログインしている人が開いても、登録の番号を出す）。
 * ここが出ている間は、`html[data-side="kiosk"]` を付ける（見た目はクライアントと同じ「ふつうの Web」の形で、大きさが壁のタブレットの物になる。`src/web.css`）。
 */
export function KioskSide() {
  useSideMark("kiosk");
  const me = useMe();
  // 登録の画面を出したら、登録できた後も、喜び終える（`onPaired`）まで、そのまま出しておく
  const [pairing, setPairing] = useState(false);
  const device = me.data?.kind === "device" ? me.data : null;
  if (me.data !== undefined && device === null && !pairing) setPairing(true);

  // 1 度分かった送り主は、確かめ直しに失敗しても（一時的に届かなくても）そのまま使う
  if (me.data === undefined) {
    if (me.isPending) return <Starting />;
    return <Unreachable error={me.error} onRetry={() => me.refetch()} />;
  }
  if (device !== null && !pairing) return <KioskApp device={device} />;
  return <Pair onPaired={() => setPairing(false)} />;
}
