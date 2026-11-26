/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** api のある origin。タブレットのアプリ（APK）を作る時にだけ入れる。 */
  readonly VITE_API_ORIGIN?: string;
}
