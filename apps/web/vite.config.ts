import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// 既定は開発（`bun dev`）の値。e2e（playwright.config.ts）は、開発と重ならないポートを環境変数で渡す。
const port = Number(process.env.COMU_WEB_PORT ?? 5173);
const hmrClientPort = Number(process.env.COMU_WEB_HMR_CLIENT_PORT ?? 8443);
const apiTarget = process.env.COMU_WEB_API_TARGET ?? "http://localhost:3000";
const oidcTarget = process.env.COMU_WEB_OIDC_TARGET ?? "http://localhost:3001";

/**
 * ビルドのたびに変わる、画面の版。入口の HTML に入れる（開発の時は入れない）。
 * api が、配っている画面からこれを読んで、合図の `hello` で知らせ、壁のタブレットが新しい画面に気づく
 * （api は `platform/web-dist.ts`、画面は `src/web-build.ts`）。
 */
function buildStamp(): Plugin {
  const build = Date.now().toString(36);
  return {
    name: "comu-build",
    apply: "build",
    transformIndexHtml: () => [
      { tag: "meta", attrs: { name: "comu-build", content: build }, injectTo: "head" },
    ],
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), buildStamp()],
  server: {
    host: true,
    port,
    strictPort: true,
    // 開発の入口は Caddy（https://<COMU_DEV_HOST_IP>:8443）。HMR の WebSocket もそこを通す
    hmr: { clientPort: hmrClientPort },
    // 試験が書き出す物（記録・写真）で、開いている画面を読み込み直さない
    watch: { ignored: ["**/playwright-report/**", "**/test-results/**", "**/e2e/real-shots/**"] },
    // Caddy を通さず、このポートに直接つないだ時も、api と試験用の IdP に届くようにする。
    // api には合図の WebSocket（/api/realtime/ws）もあるので、それも通す
    proxy: { "/api": { target: apiTarget, ws: true }, "/dev-oidc": oidcTarget },
  },
});
