import { expect, test } from "bun:test";
import { tabletAppBuildOf } from "@comu/shared";

// web-build.ts は、読み込んだ時に document を見るので、ここでは作り物を置いてから読む
(globalThis as { document?: unknown }).document ??= { querySelector: () => null };
const { newerBuild } = await import("./web-build");

test("サーバーが配っている版が、開いている画面と違う時だけ、新しい版がある", () => {
  expect(newerBuild("a", "b")).toBe("b");
  expect(newerBuild("a", "a")).toBeNull();
});

test("どちらかの版が分からない時（開発・古いサーバー）は、読み込み直さない", () => {
  expect(newerBuild(null, "b")).toBeNull();
  expect(newerBuild("a", null)).toBeNull();
  expect(newerBuild("a", undefined)).toBeNull();
});

test("アプリの名乗り（User-Agent）から、版と作った時を読む", () => {
  const webView =
    "Mozilla/5.0 (Linux; Android 14; Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  expect(tabletAppBuildOf(`${webView} ComuTablet/1.2.3 (11/28 12:30)`)).toEqual({
    version: "1.2.3",
    builtAt: "11/28 12:30",
  });
  expect(tabletAppBuildOf(webView)).toBeNull();
});
