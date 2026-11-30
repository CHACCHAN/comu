// 管理者が部屋を管理する。
import type { Page } from "@playwright/test";
import {
  addRoom,
  drawPng,
  expect,
  expectPhotoShown,
  login,
  openManage,
  openPage,
  openRooms,
  openStartCall,
  roomPanel,
  roomPhoto,
  roomPlace,
  seedDevice,
  seedRoom,
  test,
} from "./support";

/** 「部屋の変更」を開いて、「画像を選ぶ」から、ファイルを選ぶ。 */
async function chooseRoomImage(
  page: Page,
  room: string,
  file: { name: string; mimeType: string; buffer: Buffer },
  button = "画像を選ぶ",
) {
  await page.getByRole("button", { name: `部屋「${room}」を変更` }).click();
  const dialog = page.getByRole("dialog", { name: "部屋の変更" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: button }).click();
  await (await chooser).setFiles(file);
  return dialog;
}

test("部屋を追加し、名前を変える", async ({ browser }) => {
  const page = await openPage(browser, "phone");
  await login(page, "admin");
  await openRooms(page);
  await expect(page.getByRole("heading", { name: "まず、部屋を追加しましょう" })).toBeVisible();

  // 部屋がまだ無い時は、スマホの「部屋」のタブの案内から、そのまま追加できる
  await addRoom(page, "リビング", "here");

  await openManage(page);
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
  await openManage(page);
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

  await openManage(page);
  await page.getByRole("button", { name: "部屋「リビング」を変更" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋の変更" });
  await expect(dialog).toContainText(
    "この部屋には端末（タブレット・カメラ）が 1 台あるので、削除できません。",
  );
  await expect(dialog.getByRole("button", { name: "この部屋を削除する" })).toHaveCount(0);
});

test("端末が無い部屋は、確かめてから削除できる", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await seedRoom(page, "書斎");
  await page.reload();

  await openManage(page);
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

test("部屋に画像を入れると、絵の代わりに、管理の面と、まとめて呼ぶ時の部屋の札に出る。ほかの画面にも、すぐ出る", async ({
  page,
  browser,
}) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  // 「放送・まとめて呼ぶ」は、端末がある時だけ出る
  await seedDevice(page, { name: "リビングのタブレット", room: living });
  const member = await openPage(browser, "phone");
  await login(member, "member");
  // 家族の画面（スマホ）で、部屋を選ぶ所を開いておく（まだ、名前から選んだ絵）
  const picker = await openStartCall(member);
  await expect(roomPhoto(member, "リビング")).toHaveCount(0);

  await openManage(page);
  // スマホで撮った写真くらいの、大きな画像
  const photo = {
    name: "living.png",
    mimeType: "image/png",
    buffer: await drawPng(page, 3000, 2000),
  };
  const dialog = await chooseRoomImage(page, "リビング", photo);
  // 保存する前に、どう出るかが見える。外すボタンも出る
  await expectPhotoShown(dialog.locator("img"));
  await expect(dialog.getByRole("button", { name: "画像を外す" })).toBeVisible();
  await expect(roomPhoto(page, "リビング")).toHaveCount(0);
  await dialog.getByRole("button", { name: "保存する" }).click();

  await expect(page.getByText("部屋の画像を変えました")).toBeVisible();
  // 送る前に縮めている（長い辺は 1280px まで。縦横の比はそのまま）
  expect(await expectPhotoShown(roomPhoto(page, "リビング"))).toEqual({ width: 1280, height: 853 });
  // 家族の画面（開いていた、部屋を選ぶ所）にも、読み込み直さなくても出る
  await expectPhotoShown(roomPhoto(member, "リビング"));
  // スマホの「部屋」のタブの一覧の行にも、絵の代わりに出る
  await picker.getByRole("button", { name: "やめる" }).click();
  await expectPhotoShown(roomPlace(member, "リビング").locator("img"));
  // 部屋の面（端末のカードが並ぶ所）には、画像は出さない
  await roomPlace(member, "リビング").click();
  await expect(member.getByRole("main").locator("img")).toHaveCount(0);

  // 読み込み直しても残っていて、管理者の、部屋を選ぶ所にも出る
  await page.reload();
  await expectPhotoShown(roomPhoto(page, "リビング"));
  await openStartCall(page, "リビング");
  await expectPhotoShown(roomPhoto(page, "リビング"));
});

test("部屋の画像は、入れ替えたり、外したりできる。外すと、名前から選んだ絵に戻る", async ({
  page,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await openManage(page);
  const wide = { name: "wide.png", mimeType: "image/png", buffer: await drawPng(page, 400, 200) };
  const tall = { name: "tall.png", mimeType: "image/png", buffer: await drawPng(page, 200, 400) };

  let dialog = await chooseRoomImage(page, "リビング", wide);
  await dialog.getByRole("button", { name: "保存する" }).click();
  // 小さい画像は、引き伸ばさない
  expect(await expectPhotoShown(roomPhoto(page, "リビング"))).toEqual({ width: 400, height: 200 });
  await expect(dialog).toHaveCount(0);

  dialog = await chooseRoomImage(page, "リビング", tall, "ほかの画像にする");
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect
    .poll(() => roomPhoto(page, "リビング").evaluate((img: HTMLImageElement) => img.naturalHeight))
    .toBe(400);
  await expect(dialog).toHaveCount(0);

  // 外すのをやめれば、画像は残る
  await page.getByRole("button", { name: "部屋「リビング」を変更" }).click();
  await dialog.getByRole("button", { name: "画像を外す" }).click();
  await expect(dialog.locator("img")).toHaveCount(0);
  await dialog.getByRole("button", { name: "やめる" }).click();
  await expectPhotoShown(roomPhoto(page, "リビング"));

  await page.getByRole("button", { name: "部屋「リビング」を変更" }).click();
  await dialog.getByRole("button", { name: "画像を外す" }).click();
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("部屋の画像を外しました")).toBeVisible();
  await expect(roomPhoto(page, "リビング")).toHaveCount(0);
  await page.reload();
  await expect(roomPanel(page, "リビング")).toBeVisible();
  await expect(roomPhoto(page, "リビング")).toHaveCount(0);
});

test("新しい部屋を追加する時にも、画像を一緒に入れられる", async ({ page }) => {
  await login(page, "admin");
  await openManage(page);
  await page.getByRole("button", { name: "部屋を追加" }).click();
  const dialog = page.getByRole("dialog", { name: "部屋を追加" });
  await dialog.getByLabel("部屋の名前").fill("書斎");
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "画像を選ぶ" }).click();
  await (await chooser).setFiles({
    name: "study.png",
    mimeType: "image/png",
    buffer: await drawPng(page, 320, 240),
  });
  await expectPhotoShown(dialog.locator("img"));
  await dialog.getByRole("button", { name: "追加する" }).click();

  await expect(page.getByText("部屋「書斎」を追加しました")).toBeVisible();
  await openManage(page);
  await expectPhotoShown(roomPhoto(page, "書斎"));
});

test("画像として開けないファイルは、その場で断る。前の画像は変わらない", async ({ page }) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await openManage(page);

  const notImage = {
    name: "memo.png",
    mimeType: "image/png",
    buffer: Buffer.from("これは画像ではない"),
  };
  const dialog = await chooseRoomImage(page, "リビング", notImage);
  await expect(dialog.getByRole("alert")).toContainText("この画像は開けませんでした。");
  await expect(dialog.locator("img")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "画像を外す" })).toHaveCount(0);

  // 名前も画像も変えていないので、保存を押しても、何も変わらずに閉じる
  await dialog.getByRole("button", { name: "保存する" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(roomPhoto(page, "リビング")).toHaveCount(0);
});
