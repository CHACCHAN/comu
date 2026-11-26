-- CreateTable
CREATE TABLE "sounds" (
    "slot" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sounds_pkey" PRIMARY KEY ("slot")
);
