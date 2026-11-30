// compose の camera（開発の作り物の ONVIF のカメラ）の入口。Home Assistant の ONVIF の連携が camera:8080 につなぎ、
// go2rtc が /video.y4m の映像を H.264 にする。
//
//   PORT            待つ所（省けば 8080）
//   ONVIF_USERNAME  ONVIF のアカウント（省けば、下の開発専用の値）
//   ONVIF_PASSWORD
//   STREAM_URI      GetStreamUri が返す URL（省けば、このカメラの /video.y4m）
import { startFakeOnvifCamera } from "./index";

/** 開発専用のアカウント（.devcontainer/homeassistant/setup.ts も同じ値を使う） */
const DEV_USERNAME = "comu-dev";
const DEV_PASSWORD = "comu-dev-camera-not-for-production";

const camera = await startFakeOnvifCamera({
  port: Number(process.env.PORT ?? 8080),
  hostname: "0.0.0.0",
  username: process.env.ONVIF_USERNAME ?? DEV_USERNAME,
  password: process.env.ONVIF_PASSWORD ?? DEV_PASSWORD,
  streamUri: process.env.STREAM_URI || undefined,
  log: (message) => console.log(`[camera] ${message}`),
});
console.log(
  `[camera] 作り物の ONVIF のカメラ: ${camera.url}（ONVIF は /onvif/device_service、映像は /video.y4m）`,
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void camera.stop().finally(() => process.exit(0));
  });
}
