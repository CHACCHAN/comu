// サウンドパネル: 部屋を開いて「音を鳴らす」を押すと、その部屋のタブレットで、効果音が鳴る。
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
  openRoom,
  openTablet,
  roomTile,
  seedRoom,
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

/** 「ピンポン」の 2 つの音（E6・C6）。 */
const PINPON = [1319, 1047];
/** 鳴らし始めた音の高さ（その場で作る音だけ）。 */
const tonesHeard = async (page: Page) =>
  (await heard(page)).flatMap((sound) => (sound.kind === "tone" ? [sound.hz] : []));
/** 鳴らし始めた、ファイルの音の長さ（0.1 秒まで）。 */
const filesHeard = async (page: Page) =>
  (await heard(page)).flatMap((sound) => (sound.kind === "file" ? [sound.seconds] : []));

/** 管理者のほかに、リビングとキッチンのタブレット（どちらも、鳴らした音を数える）。 */
async function house(browser: Parameters<typeof openPage>[0]) {
  const admin = await openPage(browser, "desktop");
  await admin.addInitScript(HEAR_SOUNDS);
  await login(admin, "admin");
  const tablets: Page[] = [];
  for (const tablet of [LIVING, KITCHEN]) {
    const room = await seedRoom(admin, tablet.room);
    tablets.push(
      await openTablet(
        browser,
        admin,
        { name: tablet.name, room },
        { prepare: (page) => page.addInitScript(HEAR_SOUNDS) },
      ),
    );
  }
  const [living, kitchen] = tablets;
  if (!living || !kitchen) throw new Error("タブレットが無い");
  return { admin, living, kitchen };
}

/** 部屋を開いて、サウンドパネル（効果音の並び）にする。 */
async function openSoundPanel(page: Page, room: string) {
  const dialog = await openRoom(page, room);
  await dialog.getByRole("button", { name: `「${room}」で音を鳴らす` }).click();
  await expect(dialog.getByRole("region", { name: "サウンドパネル" })).toBeVisible();
  return dialog;
}

test("部屋を開いて「音を鳴らす」から選ぶと、その部屋のタブレットで鳴り、誰が鳴らしたかが出る。ほかの部屋では鳴らない", async ({
  browser,
}) => {
  const { living, kitchen } = await house(browser);
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(roomTile(phone, "リビング")).toContainText("いま、つながります");

  const panel = await openSoundPanel(phone, "リビング");

  await test.step("初めから、4 つの効果音が入っている", async () => {
    await expect(panel.getByRole("list", { name: "効果音" }).getByRole("button")).toHaveText([
      "ピンポン",
      "チャイム",
      "ファンファーレ",
      "ブッブー",
    ]);
  });

  await forgetHeard(living);
  await forgetHeard(kitchen);
  await panel.getByRole("button", { name: "「ピンポン」を鳴らす" }).click();

  await test.step("押した画面には、鳴らしたことが出る。リビングのタブレットで鳴り、誰からかが出る", async () => {
    await expect(phone.getByText("「リビング」で「ピンポン」を鳴らしました")).toBeVisible();
    await expect.poll(() => tonesHeard(living)).toEqual(PINPON);
    await expect(living.getByText(`${MEMBER} さんが「ピンポン」を鳴らしました`)).toBeVisible();
  });

  await test.step("ほかの部屋のタブレットでは鳴らない", async () => {
    expect(await tonesHeard(kitchen)).toEqual([]);
    await expect(kitchen.getByText(/を鳴らしました/)).toHaveCount(0);
  });

  await test.step("「もどる」で、部屋に戻れる", async () => {
    await panel.getByRole("button", { name: "もどる" }).click();
    await expect(panel.getByRole("button", { name: "「リビング」を呼び出す" })).toBeVisible();
  });

  await test.step("開いている間に、タブレットがつながらなくなったら、鳴らせないことを言う", async () => {
    await panel.getByRole("button", { name: "「リビング」で音を鳴らす" }).click();
    await living.context().close();
    await expect(roomTile(phone, "リビング")).toContainText("いまは、つながりません", SOON);
    await panel.getByRole("button", { name: "「チャイム」を鳴らす" }).click();
    await expect(panel.getByRole("alert")).toContainText(
      "いま、この部屋に、鳴らせるタブレットがつながっていません。",
    );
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

  await test.step("キッチンのタブレットから、リビングで鳴らすと、入れた音が鳴る。鳴らしたタブレットでは鳴らない", async () => {
    const panel = await openSoundPanel(kitchen, "リビング");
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
