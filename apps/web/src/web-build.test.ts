import { expect, test } from "bun:test";
import { compareAppVersions, isTabletAppOutdated, tabletAppBuildOf } from "@comu/shared";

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

test("アプリの版を比べる。比べられない版は null", () => {
  expect(compareAppVersions("1.2.3", "1.2.3")).toBe(0);
  expect(compareAppVersions("1.2.3", "1.10.0")).toBeLessThan(0);
  expect(compareAppVersions("2.0", "1.9.9")).toBeGreaterThan(0);
  expect(compareAppVersions("1.2", "1.2.0")).toBe(0);
  expect(compareAppVersions("1.2.3-rc.1", "1.2.3")).toBeNull();
  expect(compareAppVersions("", "1.2.3")).toBeNull();
});

test("要る版より古いアプリだけを、古いと言う。版が分からない時は、言わない", () => {
  expect(isTabletAppOutdated("0.9.0", "1.0.0")).toBe(true);
  expect(isTabletAppOutdated("1.0.0", "1.0.0")).toBe(false);
  expect(isTabletAppOutdated("1.0.1", "1.0.0")).toBe(false);
  expect(isTabletAppOutdated(null, "1.0.0")).toBe(false);
  expect(isTabletAppOutdated(undefined, "1.0.0")).toBe(false);
  expect(isTabletAppOutdated("dev", "1.0.0")).toBe(false);
  // いまの決まり（0.1.0）では、いま配っている APK は、古くない
  expect(isTabletAppOutdated("0.1.0")).toBe(false);
});
