-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "tapSound" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "home_board" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "layout" JSONB NOT NULL,
    "weatherPlace" TEXT,
    "newsSource" TEXT,
    "photoSeconds" INTEGER NOT NULL DEFAULT 20,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "home_board_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "home_photos" (
    "id" UUID NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "home_photos_pkey" PRIMARY KEY ("id")
);
