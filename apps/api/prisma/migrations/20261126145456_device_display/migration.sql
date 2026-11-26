-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "dimAfterSeconds" INTEGER DEFAULT 180,
ADD COLUMN     "dimBrightness" INTEGER NOT NULL DEFAULT 1;
