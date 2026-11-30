// 家の音: 管理者が音のファイルを入れると、家じゅうの画面で、その音が鳴る。
// 音そのものは聞けないので、画面が「どの音を鳴らし始めたか」を、ブラウザの中で数える（下の `LISTEN`）。
import type { Page } from "@playwright/test";
import { MEDIA_BROWSER_ARGS } from "./stack/env";
import {
  callTablet,
  expect,
  login,
  makeWav,
  openManage,
  openRooms,
  openTablet,
  seedRoom,
  tabletTile,
  test,
} from "./support";

// 壁のタブレット（アプリ）は、人が触らなくても音を鳴らせる。試験のブラウザも、同じにする
test.use({
  launchOptions: { args: [...MEDIA_BROWSER_ARGS, "--autoplay-policy=no-user-gesture-required"] },
});

type Heard = { kind: "file"; seconds: number } | { kind: "built-in" };

/** 鳴らし始めた音を、ページの中に書き留める: ファイルの音（長さ）か、初めから入っている音（その場で作る音）か。 */
const LISTEN = `
  window.comuHeard = [];
  const startFile = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.comuHeard.push({ kind: "file", seconds: this.buffer ? this.buffer.duration : 0 });
    return startFile.apply(this, args);
  };
  const startTone = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.comuHeard.push({ kind: "built-in" });
    return startTone.apply(this, args);
  };
`;

const heard = (page: Page) =>
  page.evaluate(() => (window as unknown as { comuHeard: Heard[] }).comuHeard);
const forget = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { comuHeard: Heard[] }).comuHeard = [];
  });
/** 鳴らし始めた、ファイルの音の長さ（0.1 秒まで）。 */
const filesHeard = async (page: Page) =>
  (await heard(page)).flatMap((sound) =>
    sound.kind === "file" ? [Math.round(sound.seconds * 10) / 10] : [],
  );

const TABLET = { name: "リビングのタブレット", room: "リビング" };

async function openSounds(admin: Page) {
  await admin.getByRole("button", { name: "音を変える" }).click();
  const dialog = admin.getByRole("dialog", { name: "音を変える" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** 「音を変える」の中の、1 つの音の行。 */
const soundRow = (admin: Page, name: string) =>
  admin
    .getByRole("dialog", { name: "音を変える" })
    .getByRole("listitem")
    .filter({ has: admin.getByRole("heading", { name, exact: true }) });

async function chooseSound(
  admin: Page,
  name: string,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = admin.waitForEvent("filechooser");
  await admin.getByRole("button", { name: `「${name}」の音を選ぶ` }).click();
  await (await chooser).setFiles(file);
}

const wav = (seconds: number) => ({
  name: "sound.wav",
  mimeType: "audio/wav",
  buffer: makeWav(seconds),
});

test("管理者が呼び出し音を入れると、呼び出されたタブレットで、その音が繰り返し鳴る。初めの音に戻すと、元の音が鳴る", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    {
      prepare: (page) => page.addInitScript(LISTEN),
    },
  );
  const call = () => callTablet(admin, TABLET.room, TABLET.name);
  const ringing = tablet.getByRole("dialog", { name: /から、呼び出しです/ });
  const cancel = async () => {
    await admin
      .getByRole("dialog", { name: /呼び出しています/ })
      .getByRole("button", { name: "やめる" })
      .click();
    await expect(ringing).toHaveCount(0);
  };

  await test.step("初めは、どの音も「初めの音」", async () => {
    await openManage(admin);
    const dialog = await openSounds(admin);
    await expect(dialog.getByRole("listitem")).toHaveCount(5);
    await expect(dialog.getByText("初めの音", { exact: true })).toHaveCount(5);
    await expect(dialog.getByRole("button", { name: /初めの音に戻す/ })).toHaveCount(0);
  });

  await test.step("呼び出し音を入れると、その行だけが「入れた音」になる", async () => {
    await chooseSound(admin, "呼び出し音", wav(0.4));
    await expect(admin.getByText("「呼び出し音」を変えました")).toBeVisible();
    await expect(soundRow(admin, "呼び出し音")).toContainText("入れた音");
    await expect(admin.getByRole("dialog").getByText("入れた音", { exact: true })).toHaveCount(1);
    await admin.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
  });

  await test.step("呼び出されたタブレットは、入れた音を、繰り返し鳴らす", async () => {
    await openRooms(admin);
    await expect(tabletTile(admin, TABLET.room, TABLET.name)).toHaveAccessibleDescription(
      "つながっています",
    );
    // ここまでに鳴った音（タブを押した音）は、数えない
    await forget(tablet);
    await call();
    await expect(ringing).toBeVisible();
    await expect.poll(async () => (await filesHeard(tablet)).slice(0, 2)).toEqual([0.4, 0.4]);
    // 初めから入っている音は、鳴らしていない
    expect((await heard(tablet)).filter((sound) => sound.kind === "built-in")).toEqual([]);
    await cancel();
  });

  await test.step("初めの音に戻すと、読み込み直さなくても、元の音が鳴る", async () => {
    await openManage(admin);
    await openSounds(admin);
    await admin.getByRole("button", { name: "「呼び出し音」を初めの音に戻す" }).click();
    await expect(admin.getByText("「呼び出し音」を、初めの音に戻しました")).toBeVisible();
    await expect(soundRow(admin, "呼び出し音")).toContainText("初めの音");
    await admin.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();

    await openRooms(admin);
    // 終わりの音（さっきの取り消し）が鳴り終わるのを待ってから、数え直す
    await expect(tablet.getByText("呼び出しは、取り消されました。")).toHaveCount(0);
    await forget(tablet);
    await call();
    await expect(ringing).toBeVisible();
    await expect.poll(async () => (await heard(tablet)).at(-1)?.kind).toBe("built-in");
    expect(await filesHeard(tablet)).toEqual([]);
    await cancel();
  });
});

test("入れた音は、読み込み直しても残る。「聞く」で、その場で確かめられる", async ({
  page: admin,
}) => {
  await admin.addInitScript(LISTEN);
  await login(admin, "admin");
  await openManage(admin);
  await openSounds(admin);

  await test.step("入れる前は、初めから入っている音が鳴る。鳴っている間は「止める」になる", async () => {
    await admin.getByRole("button", { name: "「放送の始まりの音」を聞く" }).click();
    // 押した音（1 つ）のほかに、放送の始まりの音（いくつかの音）が鳴る
    await expect
      .poll(async () => (await heard(admin)).filter((sound) => sound.kind === "built-in").length)
      .toBeGreaterThan(1);
    await admin.getByRole("button", { name: "「放送の始まりの音」を止める" }).click();
    await expect(admin.getByRole("button", { name: "「放送の始まりの音」を聞く" })).toBeVisible();
  });

  await chooseSound(admin, "放送の始まりの音", wav(0.3));
  await expect(admin.getByText("「放送の始まりの音」を変えました")).toBeVisible();

  await test.step("入れた直後から、入れた音が鳴り、鳴り終わると「聞く」に戻る", async () => {
    await forget(admin);
    await admin.getByRole("button", { name: "「放送の始まりの音」を聞く" }).click();
    await expect.poll(() => filesHeard(admin)).toEqual([0.3]);
    await expect(admin.getByRole("button", { name: "「放送の始まりの音」を聞く" })).toBeVisible();
  });

  await test.step("読み込み直しても、入れた音のまま", async () => {
    await admin.reload();
    await openManage(admin);
    await openSounds(admin);
    await expect(soundRow(admin, "放送の始まりの音")).toContainText("入れた音");
    await expect(soundRow(admin, "呼び出し音")).toContainText("初めの音");
    await forget(admin);
    await admin.getByRole("button", { name: "「放送の始まりの音」を聞く" }).click();
    await expect.poll(() => filesHeard(admin)).toEqual([0.3]);
  });
});

test("音として開けないファイル・大きすぎるファイルは、その場で断る。音は変わらない", async ({
  page: admin,
}) => {
  await login(admin, "admin");
  await openManage(admin);
  const dialog = await openSounds(admin);

  await chooseSound(admin, "終わりの音", {
    name: "memo.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.from("これは音ではない"),
  });
  await expect(soundRow(admin, "終わりの音").getByRole("alert")).toContainText(
    "この音は開けませんでした。",
  );

  // 2 MB を少し越える音（1 分 6 秒の WAV）
  await chooseSound(admin, "終わりの音", wav(132));
  await expect(soundRow(admin, "終わりの音").getByRole("alert")).toContainText(
    "この音は大きすぎます。",
  );

  await expect(dialog.getByText("初めの音", { exact: true })).toHaveCount(5);
  await admin.reload();
  await openManage(admin);
  await openSounds(admin);
  await expect(admin.getByRole("dialog").getByText("初めの音", { exact: true })).toHaveCount(5);
});

test("家族の利用者には、「音を変える」は出ない", async ({ page }) => {
  await login(page, "member");
  await expect(page.getByRole("tab", { name: "管理" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "音を変える" })).toHaveCount(0);
});
