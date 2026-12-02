-- ニュースを、Home Assistant の feedreader から取るようにする。
-- 前の版の「ニュースの分野」（Google ニュースの分野の id）は、HA のフィードには写せないので、消す（管理者が選び直す）。
ALTER TABLE "home_board" ADD COLUMN "newsSources" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "home_board" DROP COLUMN "newsTopics";
