// 管理者が部屋を管理する。
import { addRoom, expect, login, roomPanel, seedDevice, seedRoom, test } from "./support";

test("部屋を追加し、名前を変える", async ({ page }) => {
  await login(page, "admin");
  await expect(page.getByRole("heading", { name: "まず、部屋を追加しましょう" })).toBeVisible();

  await addRoom(page, "リビング");

  await page.getByRole("button", { name: "部屋「リビング」を変更" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋の変更" });
  await expect(dialog.getByLabel("部屋の名前")).toHaveValue("リビング");
  await dialog.getByLabel("部屋の名前").fill("居間");
  await dialog.getByRole("button", { name: "保存する" }).click();

  await expect(page.getByText("部屋の名前を変えました")).toBeVisible();
  await expect(roomPanel(page, "居間")).toBeVisible();
  await expect(roomPanel(page, "リビング")).toHaveCount(0);

  // 読み込み直しても残っている（画面の中だけの変更ではない）
  await page.reload();
  await expect(roomPanel(page, "居間")).toBeVisible();
});

test("同じ名前の部屋は作れず、名前を変えれば続けられる", async ({ page }) => {
  await login(page, "admin");
  await addRoom(page, "リビング");

  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill("リビング");
  await dialog.getByRole("button", { name: "追加する" }).click();

  await expect(dialog).toContainText("同じ名前の部屋が、もうあります。別の名前にしてください。");
  await expect(roomPanel(page, "リビング")).toHaveCount(1);

  await dialog.getByLabel("部屋の名前").fill("キッチン");
  await dialog.getByRole("button", { name: "追加する" }).click();
  await expect(page.getByText("部屋「キッチン」を追加しました")).toBeVisible();
  await expect(roomPanel(page, "キッチン")).toBeVisible();
});

test("名前が空のままでは追加できない", async ({ page }) => {
  await login(page, "admin");
  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill("   ");
  await dialog.getByRole("button", { name: "追加する" }).click();
  await expect(dialog).toContainText("部屋の名前を、40 文字までで入れてください。");
});

test("端末がある部屋は、削除できない理由が出る", async ({ page }) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedDevice(page, { name: "リビングのタブレット", room: living });
  await page.reload();

  await page.getByRole("button", { name: "部屋「リビング」を変更" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋の変更" });
  await expect(dialog).toContainText("この部屋には端末が 1 台あるので、削除できません。");
  await expect(dialog.getByRole("button", { name: "この部屋を削除する" })).toHaveCount(0);
});

test("端末が無い部屋は、確かめてから削除できる", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await seedRoom(page, "書斎");
  await page.reload();

  await page.getByRole("button", { name: "部屋「書斎」を変更" }).click();
  await page.getByRole("button", { name: "この部屋を削除する" }).click();
  const confirm = page.getByRole("dialog", { name: "部屋「書斎」を削除しますか？" });

  // 「やめる」で戻れる
  await confirm.getByRole("button", { name: "やめる" }).click();
  await expect(page.getByRole("dialog", { name: "部屋の変更" })).toBeVisible();

  await page.getByRole("button", { name: "この部屋を削除する" }).click();
  await confirm.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText("部屋「書斎」を削除しました")).toBeVisible();
  await expect(roomPanel(page, "書斎")).toHaveCount(0);
  await expect(roomPanel(page, "リビング")).toBeVisible();

  await page.reload();
  await expect(roomPanel(page, "リビング")).toBeVisible();
  await expect(roomPanel(page, "書斎")).toHaveCount(0);
});
