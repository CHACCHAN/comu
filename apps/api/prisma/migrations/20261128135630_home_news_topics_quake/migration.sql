/*
  Warnings:

  - You are about to drop the column `newsSource` on the `home_board` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "home_board" DROP COLUMN "newsSource",
ADD COLUMN     "newsTopics" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "quakeInfoMinScale" INTEGER,
ADD COLUMN     "quakeScope" TEXT NOT NULL DEFAULT 'off';
