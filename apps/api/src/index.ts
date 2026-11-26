import { app, startApp, stopApp } from "./app";
import { websocket } from "./modules/realtime";
import { env } from "./platform/env";

await startApp();

// 止まる時は、つながっている端末を在席から外してから終わる（残すと、しばらく「つながっている」に見える）
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await stopApp();
    process.exit(0);
  });
}

export default {
  port: env.PORT,
  hostname: "0.0.0.0",
  fetch: app.fetch,
  websocket,
};
