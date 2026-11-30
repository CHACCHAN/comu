-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "callVolume" INTEGER NOT NULL DEFAULT 80;

-- CreateTable
CREATE TABLE "sound_effects" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sound_effects_pkey" PRIMARY KEY ("id")
);
