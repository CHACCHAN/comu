// サウンドパネル: タブレットを開いて「音を鳴らす」を押すと、そのタブレット 1 台で、効果音が鳴る。
// 効果音は、初めから入っている物（その場で作る音）と、管理者が入れた物（ファイル）。
// 音そのものは聞けないので、画面が「どの音を鳴らし始めたか」を、ブラウザの中で数える（`HEAR_SOUNDS`）。
import type { Page } from "@playwright/test";
import { forgetHeard, HEAR_SOUNDS, heard } from "./home-support";
import { MEDIA_BROWSER_ARGS } from "./stack/env";
import {
  closeDialog,
  expect,
  login,
  makeWav,
  openManage,
  openPage,
  openTablet,
  openTabletTile,
  seedRoom,
  soundButton,
  tabletTile,
  test,
} from "./support";

// 壁のタブレット（アプリ）は、人が触らなくても音を鳴らせる。試験のブラウザも、同じにする
test.use({
  launchOptions: { args: [...MEDIA_BROWSER_ARGS, "--autoplay-policy=no-user-gesture-required"] },
});

const SOON = { timeout: 5_000 };
const MEMBER = "家族（試験用）";
const LIVING = { name: "リビングのタブレット", room: "リビング" };
const KITCHEN = { name: "キッチンのタブレット", room: "キッチン" };
/** リビングの、もう 1 台のタブレット。 */
const LIVING_2 = { name: "リビングの 2 台目", room: "リビング" };

/** 「ピンポン」の 2 つの音（E6・C6）。 */
const PINPON = [1319, 1047];
/** 鳴らし始めた音の高さ（その場で作る音だけ）。 */
const tonesHeard = async (page: Page) =>
  (await heard(page)).flatMap((sound) => (sound.kind === "tone" ? [sound.hz] : []));
/** 鳴らし始めた、ファイルの音の長さ（0.1 秒まで）。 */
const filesHeard = async (page: Page) =>
  (await heard(page)).flatMap((sound) => (sound.kind === "file" ? [sound.seconds] : []));

/**
 * 管理者のほかに、リビングとキッチンのタブレット（どれも、鳴らした音を数える）。
 * `secondInLiving` の時は、リビングに、もう 1 台（`LIVING_2`）を置く。
 */
async function house(browser: Parameters<typeof openPage>[0], secondInLiving = false) {
  const admin = await openPage(browser, "desktop");
  await admin.addInitScript(HEAR_SOUNDS);
  await login(admin, "admin");
  const open = (tablet: { name: string }, room: { id: string; name: string }) =>
    openTablet(
      browser,
      admin,
      { name: tablet.name, room },
      { prepare: (page) => page.addInitScript(HEAR_SOUNDS) },
    );
  const livingRoom = await seedRoom(admin, LIVING.room);
  const kitchenRoom = await seedRoom(admin, KITCHEN.room);
  const living = await open(LIVING, livingRoom);
  const kitchen = await open(KITCHEN, kitchenRoom);
  const living2 = secondInLiving ? await open(LIVING_2, livingRoom) : undefined;
  return { admin, living, kitchen, living2 };
}

/** 「部屋」のタブで、タブレットを開いて、サウンドパネル（効果音の並び）にする。 */
async function openSoundPanel(page: Page, tablet: { name: string; room: string }) {
  const dialog = await openTabletTile(page, tablet.room, tablet.name);
  await soundButton(dialog, tablet.name).click();
  await expect(dialog.getByRole("region", { name: "サウンドパネル" })).toBeVisible();
  await expect(dialog).toContainText("押すと、このタブレットで鳴ります。");
  return dialog;
}

test("タブレットを開いて「音を鳴らす」から選ぶと、そのタブレットで鳴り、誰が鳴らしたかが出る。同じ部屋のほかのタブレットや、ほかの部屋では鳴らない", async ({
  browser,
}) => {
  const { living, kitchen, living2 } = await house(browser, true);
  if (!living2) throw new Error("タブレットが無い");
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(tabletTile(phone, "リビング", LIVING.name)).toHaveAccessibleDescription(
    "つながっています",
  );

  const panel = await openSoundPanel(phone, LIVING);

  await test.step("初めから、4 つの効果音が入っている", async () => {
    await expect(panel.getByRole("list", { name: "効果音" }).getByRole("button")).toHaveText([
      "ピンポン",
      "チャイム",
      "ファンファーレ",
      "ブッブー",
    ]);
  });

  await forgetHeard(living);
  await forgetHeard(living2);
  await forgetHeard(kitchen);
  await panel.getByRole("button", { name: "「ピンポン」を鳴らす" }).click();

  await test.step("押した画面には、鳴らしたことが出る。リビングのタブレットで鳴り、誰からかが出る", async () => {
    await expect(phone.getByText(`「${LIVING.name}」で「ピンポン」を鳴らしました`)).toBeVisible();
    await expect.poll(() => tonesHeard(living)).toEqual(PINPON);
    await expect(living.getByText(`${MEMBER} さんが「ピンポン」を鳴らしました`)).toBeVisible();
  });

  await test.step("同じ部屋のもう 1 台と、ほかの部屋のタブレットでは鳴らない", async () => {
    for (const other of [living2, kitchen]) {
      expect(await tonesHeard(other)).toEqual([]);
      await expect(other.getByText(/を鳴らしました/)).toHaveCount(0);
    }
  });

  await test.step("「もどる」で、開いたタブレットに戻れる", async () => {
    await panel.getByRole("button", { name: "もどる" }).click();
    await expect(panel.getByRole("button", { name: `「${LIVING.name}」を呼び出す` })).toBeVisible();
  });

  await test.step("開いている間に、タブレットがつながらなくなったら、鳴らせないことを言う", async () => {
    await soundButton(panel, LIVING.name).click();
    await living.context().close();
    await expect(tabletTile(phone, "リビング", LIVING.name)).toHaveAccessibleDescription(
      "さっきから、つながっていません",
      SOON,
    );
    await panel.getByRole("button", { name: "「チャイム」を鳴らす" }).click();
    await expect(panel.getByRole("alert")).toContainText(
      "いま、このタブレットはつながっていません。",
    );
    // 同じ部屋のもう 1 台でも、鳴らさない
    expect(await tonesHeard(living2)).toEqual([]);
  });
});

test("管理者が入れた効果音を、タブレットから、ほかの部屋で鳴らせる。外すと、並びから消える", async ({
  browser,
}) => {
  const { admin, living, kitchen } = await house(browser);
  await openManage(admin);
  await admin.getByRole("button", { name: "効果音を入れる" }).click();
  const dialog = admin.getByRole("dialog", { name: "効果音" });
  const effects = dialog.getByRole("list", { name: "入っている効果音" });
  await expect(effects.getByRole("listitem")).toHaveCount(4);
  await expect(dialog.getByRole("button", { name: /を外す$/ })).toHaveCount(0);

  const choose = async (file: { name: string; mimeType: string; buffer: Buffer }) => {
    const chooser = admin.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "音のファイルを選んで足す" }).click();
    await (await chooser).setFiles(file);
  };

  await test.step("名前が無いと足せない。音として開けないファイルは、その場で断る", async () => {
    await dialog.getByRole("button", { name: "音のファイルを選んで足す" }).click();
    await expect(dialog).toContainText("音の名前を、20 文字までで入れてください。");
    await dialog.getByLabel("足す音の名前").fill("ごはんだよ");
    await choose({ name: "memo.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("音ではない") });
    await expect(dialog.getByRole("alert")).toContainText("この音は開けませんでした。");
    await expect(effects.getByRole("listitem")).toHaveCount(4);
  });

  await test.step("音のファイルを足すと、並びに出て、「聞く」で、その場で確かめられる", async () => {
    await choose({ name: "gohan.wav", mimeType: "audio/wav", buffer: makeWav(0.5) });
    await expect(admin.getByText("「ごはんだよ」を足しました")).toBeVisible();
    const row = effects.getByRole("listitem").filter({ hasText: "ごはんだよ" });
    await expect(row).toContainText("入れた音");
    await expect(dialog.getByLabel("足す音の名前")).toHaveValue("");
    await forgetHeard(admin);
    await row.getByRole("button", { name: "「ごはんだよ」を聞く" }).click();
    await expect.poll(() => filesHeard(admin)).toEqual([0.5]);
  });

  await test.step("キッチンのタブレットから、リビングのタブレットで鳴らすと、入れた音が鳴る。鳴らしたタブレットでは鳴らない", async () => {
    const panel = await openSoundPanel(kitchen, LIVING);
    await forgetHeard(living);
    await forgetHeard(kitchen);
    await panel.getByRole("button", { name: "「ごはんだよ」を鳴らす" }).click();
    await expect.poll(() => filesHeard(living)).toEqual([0.5]);
    await expect(living.getByText(`${KITCHEN.name}が「ごはんだよ」を鳴らしました`)).toBeVisible();
    expect(await filesHeard(kitchen)).toEqual([]);
  });

  await test.step("外すと、開いているサウンドパネルからも、読み込み直さずに消える", async () => {
    await dialog.getByRole("button", { name: "「ごはんだよ」を外す" }).click();
    await expect(admin.getByText("「ごはんだよ」を外しました")).toBeVisible();
    await expect(effects.getByRole("listitem")).toHaveCount(4);
    await expect(kitchen.getByRole("button", { name: "「ごはんだよ」を鳴らす" })).toHaveCount(
      0,
      SOON,
    );
    await closeDialog(kitchen);
  });
});

test("家族の利用者には、効果音を入れる所は出ない", async ({ page }) => {
  await login(page, "member");
  await expect(page.getByRole("tab", { name: "管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "効果音を入れる" })).toHaveCount(0);
});
