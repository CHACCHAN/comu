// realtime: 合図（WebSocket）と在席。テーブルは持たない（Redis の `realtime:*` だけ）。
export { websocket } from "hono/bun";
export {
  type Audience,
  listOnlineDeviceIds,
  listOnlineUserIds,
  sendRealtime,
  startRealtime,
  stopRealtime,
} from "./hub";
export { realtimeRoutes } from "./routes";
