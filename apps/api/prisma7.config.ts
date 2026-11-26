import { defineConfig } from "prisma/config";

// 接続先は環境変数から（開発では compose が入れる）。Prisma の CLI だけがこのファイルを読む。
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
