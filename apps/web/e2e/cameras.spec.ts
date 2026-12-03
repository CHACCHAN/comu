// カメラ: 管理の「端末を追加」→「Home Assistant の機器」で、Home Assistant（HA）にあるカメラを部屋に置くと、
// 部屋の面に、カメラのカードが出て、「映す」を押すと、カメラの面になり、映像が出る。
// HA は作り物（@comu/fake-home-assistant。e2e/stack/support.ts が起こす）。映像は、試験のブラウザで開く
// 「作り物のカメラ」のページ（openCameraPeer）が、WebRTC で、見ている画面へ直に送る（api は、つなぎを取り次ぐだけ）。
import type { Locator, Page } from "@playwright/test";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  cameraRows,
  closeCamera,
  closeDialog,
  deviceCard,
  deviceCards,
  expect,
  expectNoManage,
  failHomeAssistantServices,
  failHomeAssistantSessions,
  fakeHomeAssistant,
  homeAssistantServiceCalls,
  login,
  openAddDevice,
  openCamera,
  openCameraPeer,
  openManage,
  openPage,
  openRoom,
  openTablet,
  places,
  roomHeading,
  roomPanel,
  seedRoom,
  setHomeAssistantCameraState,
  startCallDialog,
  test,
  watchButton,
} from "./support";

const LIVING = FAKE_HOME_ASSISTANT.cameras.living;
const ENTRANCE = FAKE_HOME_ASSISTANT.cameras.entrance;
const HLS_ONLY = FAKE_HOME_ASSISTANT.cameras.hlsOnly;
const SWITCHES = Object.values(FAKE_HOME_ASSISTANT.switches);
const OTHER_DEVICES = Object.values(FAKE_HOME_ASSISTANT.otherDevices);
/** WebRTC がつながって、映像が流れ始めるまで。 */
const LIVE = { timeout: 15_000 };

/** 「Home Assistant の機器を追加」・「カメラの変更」の中の、HA の機器の一覧。 */
function deviceList(dialog: Locator): Locator {
  return dialog.getByRole("group", { name: "Home Assistant の機器" });
}

/** カメラの面の中の、映像。 */
function cameraView(scope: Page | Locator, name: string = LIVING.name): Locator {
  return scope.getByRole("figure", { name: `カメラ「${name}」` });
}

/** 映っている: 作り物のカメラの大きさの絵が届いていて、映っていない時の言葉が無く、絵が一色ではない。 */
async function expectLive(view: Locator): Promise<void> {
  const video = view.getByLabel(/の映像$/);
  await expect
    .poll(
      () =>
        video.evaluate((element: HTMLVideoElement) => [element.videoWidth, element.videoHeight]),
      LIVE,
    )
    .toEqual([FAKE_HOME_ASSISTANT.width, FAKE_HOME_ASSISTANT.height]);
  // 映っている間は、映像に何も重ねない（「つないでいます」などの言葉も、印も）
  await expect(view.getByRole("status")).toHaveCount(0);
  const colors = await video.evaluate((element: HTMLVideoElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    const context = canvas.getContext("2d");
    if (context === null) return 0;
    context.drawImage(element, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const seen = new Set<string>();
    for (let index = 0; index < data.length; index += 4 * 97) {
      seen.add(
        `${(data[index] ?? 0) >> 4},${(data[index + 1] ?? 0) >> 4},${(data[index + 2] ?? 0) >> 4}`,
      );
    }
    return seen.size;
  });
  expect(colors).toBeGreaterThan(1);
}

/** 管理者としてログイン済みのページから、api で直にカメラを置く。 */
async function seedCamera(
  admin: Page,
  roomId: string,
  camera: { entityId: string; name: string } = LIVING,
): Promise<void> {
  const response = await admin.request.post("/api/cameras", {
    headers: { Origin: ORIGIN },
    data: { name: camera.name, roomId, entityId: camera.entityId },
  });
  expect(response.status()).toBe(201);
}

test("管理者が、HA にあるカメラを選んで部屋に置くと、部屋の面にカメラが出て、「映す」で映像が出る", async ({
  page,
  browser,
}) => {
  const peer = await openCameraPeer(browser);
  /** 映す側のページが、これまでに作ったつなぎの数（つなぎ直すと増える） */
  const peerSessions = () =>
    peer.evaluate(() => (window as unknown as { fakeCamera: { total: number } }).fakeCamera.total);
  await login(page, "admin");
  await seedRoom(page, "リビング");
  const dialog = await openAddDevice(page, "Home Assistant の機器");
  const devices = deviceList(dialog);

  await test.step("足りない所は、欄ごとに理由が出る（部屋が 1 つなら、もう選んである）", async () => {
    await expect(dialog.getByLabel("置く部屋")).toHaveValue(/.+/);
    await dialog.getByRole("button", { name: "登録する" }).click();
    // 何も選ぶ前は、カメラに限らない言い方（照明・スイッチも置ける）
    await expect(dialog).toContainText("置く物を、一覧から選んでください。");
    await expect(dialog).toContainText("名前を、40 文字までで入れてください。");
  });

  await test.step("HA の機器は、初めから一覧で出る。カメラ・照明・スイッチは選べ、どれも無い機器は、グレーで選べない", async () => {
    // カメラ 3 台・照明とスイッチ 2 つと、どれも無い機器 2 つ。サービスと止めてある機器は出ない
    await expect(devices.getByRole("radio")).toHaveCount(7);
    for (const source of [LIVING, HLS_ONLY, ENTRANCE, ...SWITCHES]) {
      const row = devices.getByRole("radio", { name: source.name, exact: true });
      await expect(row).toBeEnabled();
      await expect(row).toHaveAccessibleDescription(source.entityId);
    }
    for (const device of OTHER_DEVICES) {
      const row = devices.getByRole("radio", { name: device.name, exact: true });
      await expect(row).toBeDisabled();
      await expect(row).toHaveAccessibleDescription(
        new RegExp(`^${device.detail}\\s*カメラ・照明・スイッチが無いので、置けません$`),
      );
    }
    for (const hidden of Object.values(FAKE_HOME_ASSISTANT.hiddenDevices)) {
      await expect(devices.getByRole("radio", { name: hidden })).toHaveCount(0);
    }
  });

  await test.step("カメラを選び、出てきた名前の候補を押して、登録する", async () => {
    await devices.getByRole("radio", { name: LIVING.name, exact: true }).check();
    await dialog.getByRole("button", { name: `「${LIVING.name}」にする` }).click();
    await dialog.getByRole("button", { name: "登録する" }).click();
    await expect(page.getByText(`カメラ「${LIVING.name}」を登録しました`)).toBeVisible();
    await expect(dialog).toBeHidden();
    const cameras = cameraRows(page, "リビング");
    await expect(cameras).toContainText(LIVING.name);
    await expect(cameras).toContainText(LIVING.entityId);
  });

  await test.step("置いたカメラは、もう選べない", async () => {
    const again = await openAddDevice(page, "Home Assistant の機器");
    const placed = deviceList(again).getByRole("radio", { name: LIVING.name, exact: true });
    await expect(placed).toBeDisabled();
    await expect(placed).toHaveAccessibleDescription(/ほかの部屋に置いてあります$/);
    await closeDialog(page);
  });

  await test.step("部屋の面に、カメラのカードが出て、「映す」を押すと、カメラの面になり、映像が映る", async () => {
    await openRoom(page, "リビング");
    await expect(deviceCard(page, LIVING.name)).toHaveAccessibleDescription(/^映せる/);
    // 映すまでは、映像を受けない
    expect((await fakeHomeAssistant()).openSessions).toBe(0);
    const opened = await openCamera(page, "リビング", LIVING.name);
    // カメラの面に、置いてある部屋（表札）も出る。レールは、「部屋」を選んだまま
    await expect(opened.getByText("リビング", { exact: true })).toBeVisible();
    await expect(places(page).getByRole("button", { name: "部屋", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expectLive(cameraView(opened));
    expect((await fakeHomeAssistant()).openSessions).toBe(1);
  });

  await test.step("カメラの音が届くと「音を出す」が出て、押すと鳴る（初めは鳴らさない）。もう 1 度押すと消える", async () => {
    const view = cameraView(page);
    const video = view.getByLabel(/の映像$/);
    const stage = page.getByRole("main");
    await expect(stage.getByText("音は聞こえません")).toHaveCount(0);
    // 届いた流れに、映像と音の両方がある。鳴らすまでは、消してある
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) =>
          (element.srcObject as MediaStream | null)
            ?.getTracks()
            .map((track) => track.kind)
            .sort(),
        ),
      )
      .toEqual(["audio", "video"]);
    expect(await video.evaluate((element: HTMLVideoElement) => element.muted)).toBe(true);
    await stage.getByRole("button", { name: "音を出す", exact: true }).click();
    await expect
      .poll(() => video.evaluate((element: HTMLVideoElement) => element.muted))
      .toBe(false);
    await stage.getByRole("button", { name: "音を消す", exact: true }).click();
    await expect
      .poll(() => video.evaluate((element: HTMLVideoElement) => element.muted))
      .toBe(true);
    await expect(stage.getByRole("button", { name: "音を出す", exact: true })).toBeVisible();
  });

  await test.step("「大きく映す」で、見出しを外して映像を広げ、「元の大きさに戻す」か Esc で戻る。つなぎ直さない", async () => {
    const view = cameraView(page);
    const width = () => view.evaluate((element) => element.getBoundingClientRect().width);
    const before = await width();
    const sessions = await peerSessions();
    await page.getByRole("button", { name: "大きく映す", exact: true }).click();
    const wide = page.getByRole("region", {
      name: `カメラ「${LIVING.name}」（大きく映しています）`,
    });
    await expect(wide).toBeVisible();
    await expect(page.getByRole("heading", { name: LIVING.name, level: 1 })).toHaveCount(0);
    await expect.poll(width).toBeGreaterThan(before);
    await page.keyboard.press("Escape");
    await expect(wide).toHaveCount(0);
    await expect(page.getByRole("heading", { name: LIVING.name, level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "大きく映す", exact: true }).click();
    await wide.getByRole("button", { name: "元の大きさに戻す", exact: true }).click();
    await expect(wide).toHaveCount(0);
    await expect.poll(width).toBe(before);
    // 広げても戻しても、映像は止まらず、つなぎ直さない
    await expectLive(view);
    expect(await peerSessions()).toBe(sessions);
    expect((await fakeHomeAssistant()).openSessions).toBe(1);
  });

  await test.step("HA が、つなぎを終えたら、そのことと「もう一度」が出て、押すと、また映る", async () => {
    await failHomeAssistantSessions();
    const view = cameraView(page);
    await expect(view.getByRole("status")).toContainText("映像が止まりました", LIVE);
    await view.getByRole("button", { name: "もう一度" }).click();
    await expectLive(view);
  });

  await test.step("「閉じる」で部屋の面に戻ると、HA の側のつなぎも閉じる", async () => {
    await closeCamera(page, "リビング");
    await expect(deviceCard(page, LIVING.name)).toBeVisible();
    await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(0);
  });
});

test("ほかの人の画面と、部屋のタブレットでも、カメラを映せる。HA でカメラが使えない間は、そう言う", async ({
  browser,
}) => {
  await openCameraPeer(browser);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedCamera(admin, living.id);

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expectNoManage(phone);
  const onPhone = cameraView(await openCamera(phone, "リビング", LIVING.name));
  await expectLive(onPhone);

  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  // タブレットの部屋の面には、自分のカードと、カメラのカードが並ぶ
  await openRoom(tablet, "リビング");
  await expect(deviceCards(tablet)).toHaveCount(2);
  await expectLive(cameraView(await openCamera(tablet, "リビング", LIVING.name)));
  expect((await fakeHomeAssistant()).openSessions).toBe(2);
  // タブレットは、部屋の面に戻る（映しているのは、スマホだけになる）
  await closeCamera(tablet, "リビング");
  await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(1);

  await test.step("HA でカメラが使えなくなると、映すのをやめて、そう言う。戻ると、自分で映し始める", async () => {
    const card = deviceCard(tablet, LIVING.name);
    await setHomeAssistantCameraState(LIVING.entityId, "unavailable");
    await expect(onPhone.getByRole("status")).toContainText("いまは映せません");
    await expect(onPhone.getByRole("status")).toContainText(
      "Home Assistant で、このカメラが使えません。",
    );
    // 部屋の面のカードも、そう言い、「映す」は押せない
    await expect(card).toHaveAccessibleDescription("映せない");
    await expect(watchButton(tablet, LIVING.name)).toBeDisabled();
    await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(0);
    await setHomeAssistantCameraState(LIVING.entityId, "idle");
    await expectLive(onPhone);
    await expect(card).toHaveAccessibleDescription(/^映せる/);
    await expect(watchButton(tablet, LIVING.name)).toBeEnabled();
  });

  await test.step("その部屋に呼べるタブレットがあれば、カメラの面から、その部屋を呼べる。呼ぶと、カメラの面は閉じる", async () => {
    const callRoom = phone.getByRole("button", { name: "「リビング」を呼び出す", exact: true });
    await expect(callRoom).toBeVisible();
    await expect(phone.getByRole("button", { name: "ほかの部屋に知らせる" })).toHaveCount(0);
    await callRoom.click();
    const ringing = tablet.getByRole("dialog", { name: /から、呼び出しです/ });
    await expect(ringing).toBeVisible();
    await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(0);
    await phone
      .getByRole("dialog", { name: /呼び出しています/ })
      .getByRole("button", { name: "やめる" })
      .click();
    await expect(ringing).toHaveCount(0);
    await expect(phone.getByRole("dialog")).toHaveCount(0);
    await expect(roomHeading(phone, "リビング")).toBeVisible();
  });

  await test.step("呼べるタブレットが無い部屋のカメラでは、代わりに「ほかの部屋に知らせる」（放送・まとめて呼ぶ）", async () => {
    await tablet.close();
    await expect(deviceCard(phone, "リビングのタブレット")).toHaveAccessibleDescription(
      /^つながらない/,
    );
    await watchButton(phone, LIVING.name).click();
    await expect(phone.getByRole("button", { name: "「リビング」を呼び出す" })).toHaveCount(0);
    await phone.getByRole("button", { name: "ほかの部屋に知らせる" }).click();
    await expect(startCallDialog(phone)).toBeVisible();
  });
});

test("HA が WebRTC で映せないカメラは、映せないと言う", async ({ page }) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id, HLS_ONLY);
  const view = cameraView(await openCamera(page, "リビング", HLS_ONLY.name), HLS_ONLY.name);
  await expect(view.getByRole("status")).toContainText(
    "Home Assistant が、このカメラの映像を出せませんでした。",
    LIVE,
  );
  await expect(view.getByRole("button", { name: "もう一度" })).toBeVisible();
});

test("カメラの名前と HA のカメラを変え、削除する。カメラが残っている部屋は、消せない", async ({
  page,
}) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id);
  await openManage(page);
  const panel = roomPanel(page, "リビング");

  await test.step("カメラが残っている部屋は、消せない", async () => {
    await panel.getByRole("button", { name: "部屋「リビング」を変更" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "端末（タブレット・カメラ・照明など）が 1 台あるので、削除できません",
    );
    await closeDialog(page);
  });

  const edit = () => panel.getByRole("button", { name: /^カメラ「.+」を変更$/ }).click();
  const dialog = page.getByRole("dialog", { name: "カメラの変更" });

  await test.step("名前と HA のカメラを変える", async () => {
    await edit();
    const devices = deviceList(dialog);
    // いま置いてあるカメラは、自分の物なので選べる（選んである）
    await expect(devices.getByRole("radio", { name: LIVING.name, exact: true })).toBeChecked();
    await devices.getByRole("radio", { name: ENTRANCE.name, exact: true }).check();
    await dialog.getByLabel("カメラの名前").fill("玄関の見張り");
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(page.getByText("カメラの変更を保存しました")).toBeVisible();
    await expect(cameraRows(page, "リビング")).toContainText("玄関の見張り");
    await expect(cameraRows(page, "リビング")).toContainText(ENTRANCE.entityId);
  });

  await test.step("削除すると、管理の面からも、部屋の面からも消える", async () => {
    await edit();
    await dialog.getByRole("button", { name: "このカメラを削除する" }).click();
    const confirm = page.getByRole("dialog", { name: "カメラ「玄関の見張り」を削除しますか？" });
    await confirm.getByRole("button", { name: "削除する" }).click();
    await expect(page.getByText("カメラ「玄関の見張り」を削除しました")).toBeVisible();
    await expect(cameraRows(page, "リビング")).toHaveCount(0);
    await openRoom(page, "リビング");
    await expect(page.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
    await expect(deviceCard(page, "玄関の見張り")).toHaveCount(0);
  });
});

test("首振りできるカメラは、カメラの面の十字のボタンで、向きを変えられ、元の向きに戻せる。首振りできないカメラには出ない", async ({
  browser,
}) => {
  await openCameraPeer(browser);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedCamera(admin, living.id);
  await seedCamera(admin, living.id, ENTRANCE);
  await seedCamera(admin, living.id, HLS_ONLY);

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRoom(phone, "リビング");
  await expect(deviceCard(phone, LIVING.name)).toHaveAccessibleDescription(/^映せる\s*首振り$/);
  await expect(deviceCard(phone, ENTRANCE.name)).toHaveAccessibleDescription("映せる");

  const screen = await openCamera(phone, "リビング", LIVING.name);
  await expectLive(cameraView(screen));
  const pad = screen.getByRole("group", { name: "カメラの向き" });
  for (const label of ["右へ向ける", "上へ向ける", "左へ向ける", "下へ向ける"]) {
    await pad.getByRole("button", { name: label }).click();
    await expect(pad.getByRole("button", { name: label })).toBeEnabled();
  }
  const step = { move_mode: "RelativeMove", distance: 0.1, speed: 0.5 };
  const target = { entity_id: LIVING.entityId };
  const moves = [{ pan: "RIGHT" }, { tilt: "UP" }, { pan: "LEFT" }, { tilt: "DOWN" }].map(
    (move) => ({ domain: "onvif", service: "ptz", serviceData: { ...move, ...step }, target }),
  );
  await expect.poll(homeAssistantServiceCalls).toEqual(moves);

  await test.step("「元の向きに戻す」で、HA に、真ん中へ戻す（AbsoluteMove）ように頼む", async () => {
    const home = screen.getByRole("button", { name: "元の向きに戻す" });
    await expect(home).toHaveText("元の向き");
    await home.click();
    await expect(home).toBeEnabled();
    await expect.poll(homeAssistantServiceCalls).toEqual([
      ...moves,
      {
        domain: "onvif",
        service: "ptz",
        serviceData: { move_mode: "AbsoluteMove", speed: 1 },
        target,
      },
    ]);
  });

  await test.step("HA が動かせなかった時は、そう言う。HA でカメラが使えない間は、押せない", async () => {
    await failHomeAssistantServices(true);
    await pad.getByRole("button", { name: "右へ向ける" }).click();
    await expect(screen.getByRole("alert")).toContainText("カメラを動かせませんでした。");
    await failHomeAssistantServices(false);
    await setHomeAssistantCameraState(LIVING.entityId, "unavailable");
    await expect(pad.getByRole("button", { name: "右へ向ける" })).toBeDisabled();
    await expect(screen.getByRole("button", { name: "元の向きに戻す" })).toBeDisabled();
    await setHomeAssistantCameraState(LIVING.entityId, "idle");
    await expect(pad.getByRole("button", { name: "右へ向ける" })).toBeEnabled();
    await closeCamera(phone, "リビング");
  });

  await test.step("首振りできないカメラには、十字のボタンも「元の向き」も出ない", async () => {
    const entrance = await openCamera(phone, "リビング", ENTRANCE.name);
    await expectLive(cameraView(entrance, ENTRANCE.name));
    await expect(entrance.getByRole("group", { name: "カメラの向き" })).toHaveCount(0);
    await expect(entrance.getByRole("button", { name: "元の向きに戻す" })).toHaveCount(0);
    await closeCamera(phone, "リビング");
  });

  await test.step("押している間だけ動くカメラ（ContinuousMove だけ）は、十字のボタンは出るが、元の向きには戻せない", async () => {
    const old = await openCamera(phone, "リビング", HLS_ONLY.name);
    const oldPad = old.getByRole("group", { name: "カメラの向き" });
    await expect(oldPad).toBeVisible();
    await expect(old.getByRole("button", { name: "元の向きに戻す" })).toHaveCount(0);
    const before = (await homeAssistantServiceCalls()).length;
    await oldPad.getByRole("button", { name: "右へ向ける" }).click();
    await expect
      .poll(async () => (await homeAssistantServiceCalls()).slice(before))
      .toEqual([
        expect.objectContaining({
          domain: "onvif",
          service: "ptz",
          serviceData: expect.objectContaining({ move_mode: "ContinuousMove", pan: "RIGHT" }),
          target: { entity_id: HLS_ONLY.entityId },
        }),
      ]);
  });
});
