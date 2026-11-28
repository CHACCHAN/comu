import { z } from "zod";

/**
 * 家の人（ログインしたことのある利用者）。通話の宛先に出すための、名前だけ。
 * メールアドレスや、管理者かどうかは入れない（タブレットの画面にも出るため）。
 */
export const personSchema = z.object({
  /** 利用者の id（通話の宛先 `{ type: "user", userId }` に使う）。 */
  id: z.uuid(),
  name: z.string(),
});

/** `GET /api/users` の返事。名前の順。利用者にも、端末（タブレット）にも返す。 */
export const listPeopleResponseSchema = z.object({
  users: z.array(personSchema),
});

export type Person = z.infer<typeof personSchema>;
export type ListPeopleResponse = z.infer<typeof listPeopleResponseSchema>;
