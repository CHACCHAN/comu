import { Navigate, useLocation } from "react-router";
import { Starting, Unreachable } from "../entry/Status";
import { useMe } from "../queries";
import { useSideMark } from "../side";
import { isTabletApp } from "../tablet-app";
import { ClientApp } from "./ClientApp";
import { Login } from "./Login";

/**
 * クライアントの側（`/ui`）。スマホ・パソコンが開く所。
 *   まだログインしていない … ログインの画面（`Login`）
 *   ログインした人 … クライアントの画面（`ClientApp`。管理も、ここ）
 * タブレット（アプリ・登録してある端末）が開いた時は、キオスク（`/kiosk`）へ送る。
 * ここが出ている間は、`html[data-side="client"]` を付ける（見た目はキオスクと同じ「ふつうの Web」の形で、大きさがクライアントの物になる。`src/web.css`）。
 */
export function ClientSide() {
  const me = useMe();
  const location = useLocation();
  useSideMark("client");
  // 1 度分かった送り主は、確かめ直しに失敗しても（一時的に届かなくても）そのまま使う
  if (me.data === undefined) {
    if (me.isPending) return <Starting />;
    return <Unreachable error={me.error} onRetry={() => me.refetch()} />;
  }
  if (me.data?.kind === "user") return <ClientApp user={me.data} />;
  // タブレットのアプリは、部屋に置く端末にしかならない。人のログインは出さない
  if (me.data?.kind === "device" || isTabletApp) {
    return <Navigate to={{ pathname: "/kiosk", hash: location.hash }} replace />;
  }
  return <Login />;
}
