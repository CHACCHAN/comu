-- 端末のアプリ（APK）が、最後に名乗った版
ALTER TABLE "devices" ADD COLUMN "appVersion" TEXT;
