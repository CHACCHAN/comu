-- CreateTable
CREATE TABLE "car_watch" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "cameraId" UUID,
    "regionX" DOUBLE PRECISION,
    "regionY" DOUBLE PRECISION,
    "regionWidth" DOUBLE PRECISION,
    "regionHeight" DOUBLE PRECISION,
    "state" TEXT NOT NULL DEFAULT 'unknown',
    "stateSince" TIMESTAMPTZ(3),
    "pendingState" TEXT,
    "pendingCount" INTEGER NOT NULL DEFAULT 0,
    "failCount" INTEGER NOT NULL DEFAULT 0,
    "lastState" TEXT,
    "lastHomeScore" DOUBLE PRECISION,
    "lastAwayScore" DOUBLE PRECISION,
    "lastCheckedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "car_watch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "car_references" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "embedding" REAL[],
    "modelName" TEXT NOT NULL,
    "thumbnail" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "car_references_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "car_references_label_idx" ON "car_references"("label");

-- AddForeignKey
ALTER TABLE "car_watch" ADD CONSTRAINT "car_watch_cameraId_fkey" FOREIGN KEY ("cameraId") REFERENCES "cameras"("id") ON DELETE SET NULL ON UPDATE CASCADE;
