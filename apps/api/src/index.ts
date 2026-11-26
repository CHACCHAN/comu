import { app } from "./app";
import { env } from "./platform/env";

export default {
  port: env.PORT,
  hostname: "0.0.0.0",
  fetch: app.fetch,
};
