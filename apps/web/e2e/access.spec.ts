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

test("入口には、ログインとタブレットの登録の 2 つが出る", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /この端末をタブレットとして登録する/ }),
  ).toBeVisible();
  await expect(page.getByText("ログインできませんでした")).toHaveCount(0);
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
  await expect(page).toHaveURL("/");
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

test("知らない場所を開いても、入口に戻る", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(page).toHaveURL("/");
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
  await expect(page.getByText("家族（試験用） さん")).toBeVisible();
  // 部屋の面に、その部屋のタブレットのカードが並び、呼べる
  await openRoom(page, "リビング");
  const card = deviceCard(page, "リビングのタブレット");
  await expect(card).toBeVisible();
  await expect(callButton(card, "リビングのタブレット")).toBeVisible();
  await openRoom(page, "書斎");
  await expect(page.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
  // 端末の追加の案内（管理）は、家族には出さない
  await expect(page.getByRole("main")).not.toContainText("管理で、端末を追加できます");

  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
  // 変える操作の入口（「管理」）も、家族には出ない。ログアウトは「その他」にある
  await expect(places(page).getByRole("button", { name: "ホーム" })).toBeVisible();
  await expect(places(page).getByRole("button", { name: "管理" })).toHaveCount(0);
  await expect((await openMore(page)).getByRole("button", { name: "ログアウト" })).toBeVisible();
});

test("家族には、部屋がまだ無い時に、待つように伝える（スマホの「部屋」のタブ）", async ({
  browser,
}) => {
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRooms(phone);
  await expect(phone.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();
  await expect(phone.getByRole("button", { name: /追加/ })).toHaveCount(0);
});

test("ログアウトすると入口に戻り、一覧には届かなくなる", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();
  await openRoom(page, "リビング");

  await logout(page);

  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(moreDialog(page)).toHaveCount(0);
  await expect(roomHeading(page, "リビング")).toHaveCount(0);
  await expect(roomPlace(page, "リビング")).toHaveCount(0);

  // 開き直しても入口のまま。api も、もう一覧を返さない
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expect(places(page)).toHaveCount(0);
  expect((await page.request.get("/api/rooms")).status()).toBe(401);
  expect((await page.request.get("/api/devices")).status()).toBe(401);
});

test("登録済みのタブレットで登録の画面を開いても、ホームに戻る", async ({ page, browser }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();

  // 登録の画面は、入口を通らずに直接開いても使える
  const tablet = await openPage(browser, "tablet");
  await tablet.goto("/pair");
  const code = await readCode(tablet);
  await submitAddDevice(page, { code, name: "リビングのタブレット", room: "リビング" });
  await expectTablet(tablet, "リビングのタブレット");

  await tablet.goto("/pair");
  await expect(tablet).toHaveURL("/");
  await expectTablet(tablet, "リビングのタブレット");
});
