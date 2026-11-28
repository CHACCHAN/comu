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
