/**
 * 端末トークンの置き場所。
 * いまはブラウザの localStorage。タブレットのアプリ（フェーズ 4）では、ここだけを Capacitor の保存先に替える。
 */
const KEY = "comu.deviceToken";

export function getDeviceToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    // 保存先が使えないブラウザ（プライベートモードなど）では、登録していない扱いにする
    return null;
  }
}

export function setDeviceToken(token: string): void {
  localStorage.setItem(KEY, token);
}

export function clearDeviceToken(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 消せない時は、もともと保存もできていない
  }
}
