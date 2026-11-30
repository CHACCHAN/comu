// カメラ: 管理の「端末を追加」→「Home Assistant の機器」で、Home Assistant（HA）にあるカメラを部屋に置くと、
// 「部屋」のタブの部屋の段に、カメラのタイルが出て、開くと映像が出る。
// HA は作り物（@comu/fake-home-assistant。e2e/stack/support.ts が起こす）。映像は、試験のブラウザで開く
// 「作り物のカメラ」のページ（openCameraPeer）が、WebRTC で、見ている画面へ直に送る（api は、つなぎを取り次ぐだけ）。
import type { Locator, Page } from "@playwright/test";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  cameraTile,
  closeDialog,
  expect,
  failHomeAssistantServices,
  failHomeAssistantSessions,
  fakeHomeAssistant,
  homeAssistantServiceCalls,
  login,
  openAddDevice,
  openCameraPeer,
  openCameraTile,
  openManage,
  openPage,
  openRooms,
  openTablet,
  roomPanel,
  roomSection,
  seedRoom,
  setHomeAssistantCameraState,
  test,
} from "./support";

const LIVING = FAKE_HOME_ASSISTANT.cameras.living;
const ENTRANCE = FAKE_HOME_ASSISTANT.cameras.entrance;
const HLS_ONLY = FAKE_HOME_ASSISTANT.cameras.hlsOnly;
const OTHER_DEVICES = Object.values(FAKE_HOME_ASSISTANT.otherDevices);
/** WebRTC がつながって、映像が流れ始めるまで。 */
const LIVE = { timeout: 15_000 };

/** 「Home Assistant の機器を追加」・「カメラの変更」の中の、HA の機器の一覧。 */
function deviceList(dialog: Locator): Locator {
  return dialog.getByRole("group", { name: "Home Assistant の機器" });
}

/** 開いたカメラの中の、映像。 */
function cameraView(scope: Page | Locator, name: string = LIVING.name): Locator {
  return scope.getByRole("figure", { name: `カメラ「${name}」` });
}

/** 映っている: 「いま」が出て、作り物のカメラの大きさの絵が届いていて、一色ではない。 */
async function expectLive(view: Locator): Promise<void> {
  await expect(view.getByText("いま", { exact: true })).toBeVisible(LIVE);
  const video = view.getByLabel(/の映像$/);
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => [element.videoWidth, element.videoHeight]),
    )
    .toEqual([FAKE_HOME_ASSISTANT.width, FAKE_HOME_ASSISTANT.height]);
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

test("管理者が、HA にあるカメラを選んで部屋に置くと、部屋の段にカメラが出て、開くと映像が出る", async ({
  page,
  browser,
}) => {
  await openCameraPeer(browser);
  await login(page, "admin");
  await seedRoom(page, "リビング");
  const dialog = await openAddDevice(page, "Home Assistant の機器");
  const devices = deviceList(dialog);

  await test.step("足りない所は、欄ごとに理由が出る（部屋が 1 つなら、もう選んである）", async () => {
    await expect(dialog.getByLabel("置く部屋")).toHaveValue(/.+/);
    await dialog.getByRole("button", { name: "登録する" }).click();
    await expect(dialog).toContainText("置くカメラを、一覧から選んでください。");
    await expect(dialog).toContainText("カメラの名前を、40 文字までで入れてください。");
  });

  await test.step("HA の機器は、初めから一覧で出る。カメラは選べ、カメラの無い機器は、グレーで選べない", async () => {
    // カメラ 3 台と、カメラの無い機器 2 つ。サービスと止めてある機器は出ない
    await expect(devices.getByRole("radio")).toHaveCount(5);
    for (const source of [LIVING, HLS_ONLY, ENTRANCE]) {
      const row = devices.getByRole("radio", { name: source.name, exact: true });
      await expect(row).toBeEnabled();
      await expect(row).toHaveAccessibleDescription(source.entityId);
    }
    for (const device of OTHER_DEVICES) {
      const row = devices.getByRole("radio", { name: device.name, exact: true });
      await expect(row).toBeDisabled();
      await expect(row).toHaveAccessibleDescription(
        new RegExp(`^${device.detail}\\s*カメラではないので、いまは置けません$`),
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
    const cameras = roomPanel(page, "リビング").getByRole("list", { name: "カメラ" });
    await expect(cameras.getByRole("listitem")).toContainText(LIVING.name);
    await expect(cameras.getByRole("listitem")).toContainText(LIVING.entityId);
  });

  await test.step("置いたカメラは、もう選べない", async () => {
    const again = await openAddDevice(page, "Home Assistant の機器");
    const placed = deviceList(again).getByRole("radio", { name: LIVING.name, exact: true });
    await expect(placed).toBeDisabled();
    await expect(placed).toHaveAccessibleDescription(/ほかの部屋に置いてあります$/);
    await closeDialog(page);
  });

  await test.step("「部屋」のタブの部屋の段に、カメラのタイルが出て、開くと映像が映る", async () => {
    await openRooms(page);
    await expect(cameraTile(page, "リビング", LIVING.name)).toHaveAccessibleDescription(
      /^映せます/,
    );
    // 開くまでは、映像を受けない
    expect((await fakeHomeAssistant()).openSessions).toBe(0);
    const opened = await openCameraTile(page, "リビング", LIVING.name);
    // 開いた所に、置いてある部屋（表札）も出る
    await expect(opened.getByText("リビング", { exact: true })).toBeVisible();
    await expectLive(cameraView(opened));
    expect((await fakeHomeAssistant()).openSessions).toBe(1);
  });

  await test.step("HA が、つなぎを終えたら、そのことと「もう一度」が出て、押すと、また映る", async () => {
    await failHomeAssistantSessions();
    const view = cameraView(page);
    await expect(view.getByRole("status")).toContainText("映像が止まりました。", LIVE);
    await view.getByRole("button", { name: "もう一度" }).click();
    await expectLive(view);
  });

  await test.step("閉じると、HA の側のつなぎも閉じる", async () => {
    await closeDialog(page);
    await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(0);
  });
});

test("ほかの人の画面と、部屋のタブレットでも、カメラを開くと映像が出る。HA でカメラが使えない間は、そう言う", async ({
  browser,
}) => {
  await openCameraPeer(browser);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedCamera(admin, living.id);

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(phone.getByRole("tab", { name: "管理" })).toHaveCount(0);
  const onPhone = cameraView(await openCameraTile(phone, "リビング", LIVING.name));
  await expectLive(onPhone);

  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  // タブレットの部屋の段には、自分のタイルと、カメラのタイルが並ぶ
  await expect(roomSection(tablet, "リビング").getByRole("button")).toHaveCount(2);
  await expectLive(cameraView(await openCameraTile(tablet, "リビング", LIVING.name)));
  expect((await fakeHomeAssistant()).openSessions).toBe(2);

  await test.step("HA でカメラが使えなくなると、映すのをやめて、そう言う。戻ると、自分で映し始める", async () => {
    const tile = cameraTile(phone, "リビング", LIVING.name);
    await setHomeAssistantCameraState(LIVING.entityId, "unavailable");
    await expect(onPhone.getByRole("status")).toContainText(
      "いまは映せません（Home Assistant で、このカメラが使えません）。",
    );
    await expect(tile).toHaveAccessibleDescription("いまは映せません");
    await expect.poll(async () => (await fakeHomeAssistant()).openSessions).toBe(0);
    await setHomeAssistantCameraState(LIVING.entityId, "idle");
    await expectLive(onPhone);
    await expect(tile).toHaveAccessibleDescription(/^映せます/);
  });
});

test("HA が WebRTC で映せないカメラは、映せないと言う", async ({ page }) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id, HLS_ONLY);
  await openRooms(page);
  const view = cameraView(await openCameraTile(page, "リビング", HLS_ONLY.name), HLS_ONLY.name);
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
      "端末（タブレット・カメラ）が 1 台あるので、削除できません",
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
    await expect(panel.getByRole("list", { name: "カメラ" })).toContainText("玄関の見張り");
    await expect(panel.getByRole("list", { name: "カメラ" })).toContainText(ENTRANCE.entityId);
  });

  await test.step("削除すると、管理の面からも、「部屋」のタブの部屋の段からも消える", async () => {
    await edit();
    await dialog.getByRole("button", { name: "このカメラを削除する" }).click();
    const confirm = page.getByRole("dialog", { name: "カメラ「玄関の見張り」を削除しますか？" });
    await confirm.getByRole("button", { name: "削除する" }).click();
    await expect(page.getByText("カメラ「玄関の見張り」を削除しました")).toBeVisible();
    await expect(panel.getByRole("list", { name: "カメラ" })).toHaveCount(0);
    await openRooms(page);
    await expect(roomSection(page, "リビング")).toContainText(
      "この部屋には、まだ端末がありません。",
    );
    await expect(cameraTile(page, "リビング", "玄関の見張り")).toHaveCount(0);
  });
});

test("首振りできるカメラは、開いた所の十字のボタンで、向きを変えられる。首振りできないカメラには出ない", async ({
  browser,
}) => {
  await openCameraPeer(browser);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedCamera(admin, living.id);
  await seedCamera(admin, living.id, ENTRANCE);

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await expect(cameraTile(phone, "リビング", LIVING.name)).toHaveAccessibleDescription(
    "映せます・首振り",
  );
  await expect(cameraTile(phone, "リビング", ENTRANCE.name)).toHaveAccessibleDescription(
    "映せます",
  );

  const dialog = await openCameraTile(phone, "リビング", LIVING.name);
  await expectLive(cameraView(dialog));
  const pad = dialog.getByRole("group", { name: "カメラの向き" });
  for (const label of ["右へ向ける", "上へ向ける", "左へ向ける", "下へ向ける"]) {
    await pad.getByRole("button", { name: label }).click();
    await expect(pad.getByRole("button", { name: label })).toBeEnabled();
  }
  const step = { move_mode: "RelativeMove", distance: 0.1, speed: 0.5 };
  await expect.poll(homeAssistantServiceCalls).toEqual(
    [{ pan: "RIGHT" }, { tilt: "UP" }, { pan: "LEFT" }, { tilt: "DOWN" }].map((move) => ({
      domain: "onvif",
      service: "ptz",
      serviceData: { ...move, ...step },
      target: { entity_id: LIVING.entityId },
    })),
  );

  await test.step("HA が動かせなかった時は、そう言う。HA でカメラが使えない間は、押せない", async () => {
    await failHomeAssistantServices(true);
    await pad.getByRole("button", { name: "右へ向ける" }).click();
    await expect(dialog).toContainText("カメラを動かせませんでした。");
    await failHomeAssistantServices(false);
    await setHomeAssistantCameraState(LIVING.entityId, "unavailable");
    await expect(pad.getByRole("button", { name: "右へ向ける" })).toBeDisabled();
    await setHomeAssistantCameraState(LIVING.entityId, "idle");
    await expect(pad.getByRole("button", { name: "右へ向ける" })).toBeEnabled();
    await closeDialog(phone);
  });

  await test.step("首振りできないカメラには、十字のボタンが出ない", async () => {
    const entrance = await openCameraTile(phone, "リビング", ENTRANCE.name);
    await expectLive(cameraView(entrance, ENTRANCE.name));
    await expect(entrance.getByRole("group", { name: "カメラの向き" })).toHaveCount(0);
  });
});
