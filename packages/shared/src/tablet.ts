/**
 * タブレットのアプリ（APK）の中に入れてある 1 枚のページ（「つながりません」）の origin。
 * アプリは、サーバーの画面を開く（origin は、サーバーと同じ）。サーバーに届かない時だけ、Capacitor がこのページを出す。
 * このページが、サーバーが戻ったかを確かめられるように、api は `GET /api/health` だけ、ここからの呼び出しを CORS で許す。
 */
export const TABLET_APP_ORIGIN = "https://localhost";

/**
 * タブレットのアプリが、ブラウザの名乗り（User-Agent）の後ろに足す印。例: `ComuTablet/1.2.3 (11/28 12:30)`。
 * 版と、APK を作った時。画面は、これを読んで、どの APK が入っているかを出す。
 */
export const TABLET_APP_USER_AGENT = "ComuTablet";

/** 名乗り（User-Agent）から、アプリの版と作った時を読む。アプリでなければ null。 */
export function tabletAppBuildOf(userAgent: string): { version: string; builtAt: string } | null {
  const found = userAgent.match(new RegExp(`\\b${TABLET_APP_USER_AGENT}/(\\S+) \\(([^)]*)\\)`));
  if (!found) return null;
  const [, version = "", builtAt = ""] = found;
  return { version, builtAt };
}

/**
 * 画面が動くのに要る、アプリ（APK）のいちばん古い版。これより古いアプリには、画面が「アプリを更新してください」を出す。
 * 画面が、新しいプラグイン（APK の中の物）を使い始めた時に、その版へ上げる（APK は、画面と違って、ひとりでには新しくならない）。
 */
export const TABLET_APP_MIN_VERSION = "0.1.0";

/**
 * 2 つの版（`1.2.3` の形）を比べる。`a` が古ければ負、同じなら 0、新しければ正。
 * 数でない所がある版（`1.2.3-rc.1` の後ろ・壊れた名乗り）は、比べられない（null）。
 */
export function compareAppVersions(a: string, b: string): number | null {
  const parts = (version: string) => {
    const numbers = version
      .split(".")
      .map((part) => (/^\d+$/.test(part) ? Number(part) : Number.NaN));
    return numbers.some(Number.isNaN) ? null : numbers;
  };
  const left = parts(a);
  const right = parts(b);
  if (left === null || right === null) return null;
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** アプリの版が、画面の要る版（`TABLET_APP_MIN_VERSION`）より古いか。版が分からない時・比べられない時は、古いと言わない。 */
export function isTabletAppOutdated(
  version: string | null | undefined,
  minimum: string = TABLET_APP_MIN_VERSION,
): boolean {
  if (!version) return false;
  const compared = compareAppVersions(version, minimum);
  return compared !== null && compared < 0;
}
