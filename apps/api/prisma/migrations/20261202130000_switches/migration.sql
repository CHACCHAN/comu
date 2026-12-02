-- 部屋に置いた照明とスイッチ（Home Assistant のエンティティ）
CREATE TABLE "switches" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "roomId" UUID NOT NULL,
    "entityId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "switches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "switches_entityId_key" ON "switches"("entityId");

CREATE INDEX "switches_roomId_idx" ON "switches"("roomId");

ALTER TABLE "switches" ADD CONSTRAINT "switches_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
