// 管理者が端末を管理する・登録の番号を入れる。
import {
  addRoom,
  expect,
  expirePairings,
  login,
  openManage,
  openPage,
  readCode,
  roomPanel,
  seedDevice,
  seedRoom,
  startRegistration,
  submitAddDevice,
  test,
} from "./support";

const NOT_FOUND = "番号が違うか、期限が切れています。タブレットに出ている番号を確かめてください。";

test("端末の名前を変え、別の部屋へ移す", async ({ page }) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedRoom(page, "キッチン");
  await seedDevice(page, { name: "タブレット 1", room: living });
  await page.reload();
  await expect(roomPanel(page, "リビング").getByText("タブレット 1")).toBeVisible();
  await expect(roomPanel(page, "リビング")).toContainText("まだ使われていません");

  await openManage(page);
  await page.getByRole("button", { name: "端末「タブレット 1」を変更" }).click();
  const dialog = page.getByRole("dialog", { name: "端末の変更" });
  await dialog.getByLabel("端末の名前").fill("キッチンのタブレット");
  await dialog.getByLabel("置いてある部屋").selectOption({ label: "キッチン" });
  await dialog.getByRole("button", { name: "保存する" }).click();

  await expect(page.getByText("端末の変更を保存しました")).toBeVisible();
  await expect(roomPanel(page, "キッチン").getByText("キッチンのタブレット")).toBeVisible();
  await expect(roomPanel(page, "リビング")).toContainText("この部屋には、まだ端末がありません。");

  await page.reload();
  await expect(roomPanel(page, "キッチン").getByText("キッチンのタブレット")).toBeVisible();
});

test("違う番号を入れると理由が出て、正しい番号に直せば登録できる", async ({ page, browser }) => {
  await login(page, "admin");
  await addRoom(page, "リビング");
  const tablet = await openPage(browser, "tablet");
  const code = await startRegistration(tablet);
  const wrong = code === "000000" ? "111111" : "000000";

  await submitAddDevice(page, { code: wrong, name: "リビングのタブレット", room: "リビング" });
  const dialog = page.getByRole("dialog", { name: "端末を追加" });
  await expect(dialog).toContainText(NOT_FOUND);
  // 入れた名前と部屋は残っている
  await expect(dialog.getByLabel("端末の名前")).toHaveValue("リビングのタブレット");

  await dialog.getByLabel("タブレットに出ている番号").fill(code);
  await dialog.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByText("端末「リビングのタブレット」を登録しました")).toBeVisible();
  await expect(tablet.getByRole("heading", { level: 1 })).toContainText("リビングのタブレット");
});

test("番号・名前・部屋が足りないと、欄ごとに理由が出る", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await seedRoom(page, "キッチン");
  await page.reload();

  await openManage(page);
  await page.getByRole("button", { name: "端末を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "端末を追加" });
  await dialog.getByLabel("タブレットに出ている番号").fill("12");
  await dialog.getByRole("button", { name: "登録する" }).click();

  await expect(dialog).toContainText("タブレットに出ている 6 桁の数字を入れてください。");
  await expect(dialog).toContainText("端末の名前を、40 文字までで入れてください。");
  await expect(dialog).toContainText("端末を置く部屋を選んでください。");
});

test("期限が切れた番号は使えず、タブレットで取り直した番号なら登録できる", async ({
  page,
  browser,
}) => {
  await login(page, "admin");
  await addRoom(page, "リビング");
  const tablet = await openPage(browser, "tablet");
  const expired = await startRegistration(tablet);

  await expirePairings();

  await test.step("タブレットは、期限が切れたことを知らせる", async () => {
    await expect(tablet.getByRole("heading", { name: "番号の期限が切れました" })).toBeVisible();
  });

  await test.step("管理者が古い番号を入れると、理由が出る", async () => {
    await submitAddDevice(page, { code: expired, name: "リビングのタブレット", room: "リビング" });
    await expect(page.getByRole("dialog", { name: "端末を追加" })).toContainText(NOT_FOUND);
  });

  await test.step("タブレットで番号を取り直し、その番号で登録する", async () => {
    await tablet.getByRole("button", { name: "番号を取り直す" }).click();
    const renewed = await readCode(tablet);
    await submitAddDevice(page, { code: renewed, name: "リビングのタブレット", room: "リビング" });
    await expect(page.getByText("端末「リビングのタブレット」を登録しました")).toBeVisible();
    await expect(tablet.getByRole("heading", { level: 1 })).toContainText("リビングのタブレット");
  });
});
