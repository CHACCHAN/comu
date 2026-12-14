-- 車が家にあるか（car）の働きを、やめた（2026-12-14。利用者が「不要」と決めた）。表を消す。

-- DropForeignKey
ALTER TABLE "car_watch" DROP CONSTRAINT "car_watch_cameraId_fkey";

-- DropTable
DROP TABLE "car_references";

-- DropTable
DROP TABLE "car_watch";
