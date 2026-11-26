/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** api のある origin。タブレットのアプリ（APK）を作る時にだけ入れる。 */
  readonly VITE_API_ORIGIN?: string;
  /** アプリ（APK）の版と、作った時。タブレットのアプリ（APK）を作る時にだけ入れる。 */
  readonly VITE_APP_BUILD?: string;
}
