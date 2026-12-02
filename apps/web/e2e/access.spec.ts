// だれに何が見えるか: 入口・家族（管理者でない人）・ログアウト。
import {
  callButton,
  deviceCard,
  expect,
  expectTablet,
  login,
  logout,
  moreDialog,
  openMore,
  openPage,
  openRoom,
  openRooms,
  places,
  readCode,
  roomHeading,
  roomPlace,
  seedDevice,
  seedRoom,
  submitAddDevice,
  test,
} from "./support";

test("まだ誰でもない時に開くと、クライアント（/ui）のログインが出る。タブレットの登録（/kiosk）へも行ける", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(page).toHaveURL("/ui");
  await expect(page.getByText("ログインできませんでした")).toHaveCount(0);

  await page.getByRole("link", { name: "タブレットとして登録する" }).click();
  await readCode(page);
  await expect(page).toHaveURL("/kiosk");
  // キオスクには、人のログインを出さない
  await expect(page.getByRole("link", { name: /^ログイン/ })).toHaveCount(0);

  await page.getByRole("link", { name: "やめる" }).click();
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(page).toHaveURL("/ui");
});

test("ログインに失敗して戻ってくると、知らせが出て、やり直せる", async ({ page }) => {
  await page.goto("/?login=failed");
  await expect(page.getByRole("alert")).toHaveText(
    "ログインできませんでした。もう一度試してください。",
  );

  await page.getByRole("link", { name: /^ログイン/ }).click();
  await page.getByRole("link", { name: "管理者（試験用）" }).click();
  await expect(places(page).getByRole("button", { name: "ホーム" })).toBeVisible();
  // ログインのあとに、失敗の知らせを持ち越さない
  await expect(page).toHaveURL("/ui");
});

test("ログインのセッションは、ページから読めない Cookie で持つ", async ({ page, context }) => {
  await login(page, "admin");
  const session = (await context.cookies()).find((cookie) => cookie.name === "comu_session");
  // Secure の Cookie を、http://localhost（e2e の入口）でもブラウザが受け取っている
  expect(session).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("comu_session");
  // ログインの途中だけ使う Cookie は、残さない
  expect((await context.cookies()).map((cookie) => cookie.name)).not.toContain("comu_login");
});

test("知らない場所を開いても、ログインの画面に戻る", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(page).toHaveURL("/ui");
});

test("家族（管理者でない人）は、一覧を見られるが、変える操作は出ない", async ({
  page,
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedRoom(admin, "書斎");
  await seedDevice(admin, { name: "リビングのタブレット", room: living });

  await login(page, "member");
  // ホームに、すぐ呼べる一覧（部屋ごとのタブレットと「呼ぶ」）が出る。変える操作は無い
  await expect(
    page.getByRole("heading", { name: "リビング", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(callButton(page, "リビングのタブレット")).toBeVisible();
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
  // 部屋の面に、その部屋のタブレットのカードが並び、呼べる
  await openRoom(page, "リビング");
  const card = deviceCard(page, "リビングのタブレット");
  await expect(card).toBeVisible();
  await expect(callButton(card, "リビングのタブレット")).toBeVisible();
  await openRoom(page, "書斎");
  await expect(page.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
  // 端末の追加の案内（設定）は、家族には出さない
  await expect(page.getByRole("main")).not.toContainText("設定で、端末を追加できます");
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);

  // 「設定」は、家族にもある（この画面の見え方と、ログアウト）。変える操作（部屋と端末の管理）は、出ない
  await expect(places(page).getByRole("button")).toHaveText([
    /^ホーム$/,
    /^部屋$/,
    /^人/,
    /^設定$/,
  ]);
  const settings = await openMore(page);
  await expect(settings.getByRole("radiogroup", { name: "文字サイズ" })).toBeVisible();
  await expect(settings).toContainText("家族（試験用） さん");
  await expect(settings.getByRole("button", { name: "ログアウト" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "部屋と端末の管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
});

test("家族には、部屋がまだ無い時に、待つように伝える（ホームと、「部屋」のタブ）", async ({
  browser,
}) => {
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(phone.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();
  await expect(phone.getByRole("button", { name: /追加/ })).toHaveCount(0);
  await openRooms(phone);
  await expect(phone.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();
  await expect(phone.getByRole("button", { name: /追加/ })).toHaveCount(0);
});

test("ログアウトするとログインの画面に戻り、一覧には届かなくなる", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();
  await openRoom(page, "リビング");

  await logout(page);

  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(moreDialog(page)).toHaveCount(0);
  await expect(roomHeading(page, "リビング")).toHaveCount(0);
  await expect(roomPlace(page, "リビング")).toHaveCount(0);

  // 開き直してもログインの画面のまま。api も、もう一覧を返さない
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(places(page)).toHaveCount(0);
  expect((await page.request.get("/api/rooms")).status()).toBe(401);
  expect((await page.request.get("/api/devices")).status()).toBe(401);
});

test("登録済みのタブレットは、どの道を開いても、キオスク（/kiosk）のホームになる", async ({
  page,
  browser,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();

  // 登録の番号は、キオスクを直に開くと出る
  const tablet = await openPage(browser, "tablet");
  await tablet.goto("/kiosk");
  const code = await readCode(tablet);
  await submitAddDevice(page, { code, name: "リビングのタブレット", room: "リビング" });
  await expectTablet(tablet, "リビングのタブレット");

  // 振り分け（/）・クライアント（/ui）・前の道（/pair）
  for (const path of ["/", "/ui", "/pair"]) {
    await tablet.goto(path);
    await expect(tablet).toHaveURL("/kiosk");
    await expectTablet(tablet, "リビングのタブレット");
  }
});
