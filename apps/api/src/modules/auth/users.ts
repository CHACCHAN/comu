// 家の人（ログインしたことのある利用者）の一覧。通話の宛先に出すためのもの。app.ts が `/api/users` に載せる。
import type { ListPeopleResponse, Person } from "@comu/shared";
import { Hono } from "hono";
import { db } from "../../platform/db";
import { type AppEnv, requirePrincipal } from "../../platform/principal";

/** 全部の利用者（名前の順）。出すのは、id と名前だけ。 */
export async function listUsers(): Promise<Person[]> {
  return await db.user.findMany({
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export const userRoutes = new Hono<AppEnv>()
  // タブレットからも、人を呼び出せるように、端末にも返す
  .get("/", requirePrincipal, async (c) => {
    return c.json({ users: await listUsers() } satisfies ListPeopleResponse, 200);
  });
