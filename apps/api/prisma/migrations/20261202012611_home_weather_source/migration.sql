-- 天気予報は、Home Assistant の天気（weather.*）から取る。出どころ（エンティティの id）を持つ。
-- 前の「天気予報の場所」（weatherPlace）は、無くす。地震の都道府県（quakePlace）を、まだ別に決めていない家は、
-- 天気予報の場所の都道府県で絞っていたので、無くす前に、そこへ写す。

-- AlterTable
ALTER TABLE "home_board" ADD COLUMN     "weatherSource" TEXT;

UPDATE "home_board" SET "quakePlace" = "weatherPlace" WHERE "quakePlace" IS NULL AND "weatherPlace" IS NOT NULL;

-- AlterTable
ALTER TABLE "home_board" DROP COLUMN "weatherPlace";
