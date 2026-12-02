import { useLayoutEffect } from "react";
import { Navigate, useLocation } from "react-router";
import { Starting, Unreachable } from "../entry/Status";
import { useMe } from "../queries";
import { isTabletApp } from "../tablet-app";
import { ClientApp } from "./ClientApp";
import { Login } from "./Login";

/**
 * クライアントの側（`/ui`）。スマホ・パソコンが開く所。
 *   まだログインしていない … ログインの画面（`Login`）
 *   ログインした人 … クライアントの画面（`ClientApp`。管理も、ここ）
 * タブレット（アプリ・登録してある端末）が開いた時は、キオスク（`/kiosk`）へ送る。
 * ここが出ている間は、`html[data-side="client"]` を付ける（クライアントの見た目＝ふつうの Web の形。`src/client.css`）。
 */
export function ClientSide() {
  const me = useMe();
  const location = useLocation();
  // 最初の描画の前に付ける（`index.html` も、道が `/ui` の時に付けている）。ほかの側へ移る時は、外す
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.side = "client";
    return () => {
      delete root.dataset.side;
    };
  }, []);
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
