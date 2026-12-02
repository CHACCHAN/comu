import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadDeviceToken } from "./device-token";
// 丸ゴシック（本文 500・強め 700・見出しとボタンと数字 800）。字の範囲ごとに分かれていて、使う字のファイルだけを自分のサーバーから読む
import "@fontsource/m-plus-rounded-1c/500.css";
import "@fontsource/m-plus-rounded-1c/700.css";
import "@fontsource/m-plus-rounded-1c/800.css";
// 角のあるゴシック（クライアント＝`/ui` の字。本文 400・強め 500・見出し 700）。丸ゴシックの兄弟で、字の幅が同じ。読むのは、使う側だけ
import "@fontsource/m-plus-1p/400.css";
import "@fontsource/m-plus-1p/500.css";
import "@fontsource/m-plus-1p/700.css";
import "./index.css";
import { isTabletApp } from "./tablet-app";
import { applyStoredTextSize } from "./ui/TextSize";
import { applyStoredTheme } from "./ui/Theme";

// アプリの中だけの見た目（スクロールの棒を出さない）を、index.css が見分けるための印
if (isTabletApp) document.documentElement.dataset.tabletApp = "";

// 覚えてある文字サイズと画面の色を、最初の描画の前に当てる
applyStoredTextSize();
applyStoredTheme();

const root = document.getElementById("root");
if (!root) throw new Error("#root が無い");

// タブレットのアプリでは、端末トークンを保存先から読んでから描く（読む前に描くと、登録していない端末に見える）
loadDeviceToken().then(() => {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
