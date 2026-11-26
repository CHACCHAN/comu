-- CreateEnum
CREATE TYPE "CallKind" AS ENUM ('call', 'broadcast');

-- CreateEnum
CREATE TYPE "CallStatus" AS ENUM ('ringing', 'active', 'ended');

-- CreateEnum
CREATE TYPE "CallEndReason" AS ENUM ('hung_up', 'cancelled', 'declined', 'no_answer', 'failed');

-- CreateEnum
CREATE TYPE "CallRole" AS ENUM ('caller', 'callee');

-- CreateEnum
CREATE TYPE "CallParticipantState" AS ENUM ('ringing', 'joined', 'declined', 'missed', 'left');

-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "autoAnswer" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "calls" (
    "id" UUID NOT NULL,
    "kind" "CallKind" NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'ringing',
    "endReason" "CallEndReason",
    "ringUntil" TIMESTAMPTZ(3) NOT NULL,
    "answeredAt" TIMESTAMPTZ(3),
    "endedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_participants" (
    "id" UUID NOT NULL,
    "callId" UUID NOT NULL,
    "role" "CallRole" NOT NULL,
    "deviceId" UUID,
    "userId" UUID,
    "name" TEXT NOT NULL,
    "roomId" UUID,
    "roomName" TEXT,
    "state" "CallParticipantState" NOT NULL,
    "autoJoin" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMPTZ(3),
    "leftAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "call_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "calls_status_idx" ON "calls"("status");

-- CreateIndex
CREATE INDEX "call_participants_callId_idx" ON "call_participants"("callId");

-- CreateIndex
CREATE INDEX "call_participants_deviceId_state_idx" ON "call_participants"("deviceId", "state");

-- CreateIndex
CREATE INDEX "call_participants_userId_state_idx" ON "call_participants"("userId", "state");

-- AddForeignKey
ALTER TABLE "call_participants" ADD CONSTRAINT "call_participants_callId_fkey" FOREIGN KEY ("callId") REFERENCES "calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
