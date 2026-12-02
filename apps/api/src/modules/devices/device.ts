// devices テーブルの行を返事の形に直すところと、Prisma のエラーコード。
import type { Device } from "@comu/shared";

// Prisma のエラーコード。driver adapter（@prisma/adapter-pg）でも、このコードで届く（device-routes.test.ts が確かめる）
/** 外部キーが断った。devices の外部キーは roomId だけなので、作る・変える時は「その部屋は無い」。 */
export const FOREIGN_KEY_VIOLATION = "P2003";
export const RECORD_NOT_FOUND = "P2025";

/** 返事に出す端末。`tokenHash` は出さない。 */
export function toDevice(row: {
  id: string;
  name: string;
  roomId: string;
  autoAnswer: boolean;
  dimAfterSeconds: number | null;
  dimBrightness: number;
  tapSound: boolean;
  callVolume: number;
  lastSeenAt: Date | null;
  appVersion: string | null;
  createdAt: Date;
}): Device {
  return {
    id: row.id,
    name: row.name,
    roomId: row.roomId,
    autoAnswer: row.autoAnswer,
    dimAfterSeconds: row.dimAfterSeconds,
    dimBrightness: row.dimBrightness,
    tapSound: row.tapSound,
    callVolume: row.callVolume,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    appVersion: row.appVersion,
    createdAt: row.createdAt.toISOString(),
  };
}
