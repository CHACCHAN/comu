// クライアント（スマホ・パソコン。`/ui`）のホーム: すぐ呼べる一覧。
// 上から、出られなかった呼び出し → いまの通話 → 部屋ごとのタブレット（呼ぶ）とカメラ（映す） → つながっている人（呼ぶ）
// → 「放送・まとめて呼ぶ」。掲示板（時計・天気・ニュース・写真）は、タブレットだけ（home.spec.ts）。
import type { Locator, Page } from "@playwright/test";
import {
  ADMIN,
  expectHome,
  hangUpButton,
  house,
  incoming,
  KITCHEN,
  LIVING,
  MEMBER,
  openMember,
  outgoing,
  talking,
} from "./call-support";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  callButton,
  closeCamera,
  closeDialog,
  expect,
  expectPlaying,
  openCameraPeer,
  openHome,
  openPeople,
  openRoom,
  places,
  roomHeading,
  seedDevice,
  seedRoom,
  setHomeAssistantCameraState,
  soundButton,
  startCallDialog,
  test,
  videoOf,
  watchButton,
} from "./support";

const CAMERA = FAKE_HOME_ASSISTANT.cameras.living;
const SOON = { timeout: 5_000 };

/** ホームの、1 つの部屋の組（表札の下に、その部屋のタブレットとカメラの行）。 */
const roomDial = (page: Page, room: string) =>
  page.getByRole("region", { name: room, exact: true });
/** 組の中の 1 行（タブレット・カメラ・人）。名前と、いまの様子と、ボタンが入っている。 */
const row = (scope: Locator, name: string) => scope.getByRole("listitem").filter({ hasText: name });
/** ホームの「つながっている人」の組。 */
const peopleDial = (page: Page) => page.getByRole("region", { name: "つながっている人" });
/** ホームの、人の行の「呼ぶ」。 */
const personButton = (page: Page, name: string) =>
  peopleDial(page).getByRole("button", { name: `${name} さんを呼び出す`, exact: true });
/** 出られなかった呼び出し（ホームのいちばん上）。 */
const missedCalls = (page: Page) => page.getByRole("region", { name: "出られなかった呼び出し" });

async function noSideScroll(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test("ホームに、部屋ごとのタブレットとカメラが並ぶ。いまの様子と、「呼ぶ」「映す」が、行ごとに出る", async ({
  browser,
}) => {
  const {
    admin,
    tablets: [living],
  } = await house(browser, [LIVING]);
  if (!living) throw new Error("タブレットが無い");
  const kitchen = await seedRoom(admin, KITCHEN.room);
  await seedDevice(admin, { name: KITCHEN.name, room: kitchen });
  await seedRoom(admin, "書斎");
  const rooms = (await (await admin.request.get("/api/rooms")).json()).rooms as Array<{
    id: string;
    name: string;
  }>;
  const livingRoom = rooms.find((room) => room.name === LIVING.room);
  if (!livingRoom) throw new Error("部屋が無い");
  const placed = await admin.request.post("/api/cameras", {
    headers: { Origin: ORIGIN },
    data: { name: CAMERA.name, roomId: livingRoom.id, entityId: CAMERA.entityId },
  });
  expect(placed.status()).toBe(201);
  const phone = await openMember(browser);

  for (const page of [admin, phone]) {
    await test.step(page === admin ? "パソコン" : "スマホ", async () => {
      await openHome(page);
      await expect(
        places(page).getByRole("button", { name: "ホーム", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      // 部屋ごとの組（見出しは、部屋の表札。並びは、部屋の一覧と同じ）。その下に、人の組
      await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
        KITCHEN.room,
        LIVING.room,
        "書斎",
        "つながっている人",
      ]);

      // つながっているタブレットは、「呼べる」と出て、呼べる
      const tablet = row(roomDial(page, LIVING.room), LIVING.name);
      await expect(tablet).toContainText("呼べる");
      await expect(callButton(tablet, LIVING.name)).toBeEnabled();
      await expect(callButton(tablet, LIVING.name)).toHaveText("呼ぶ");
      // カメラは、「映せる」と出て、映せる
      const camera = row(roomDial(page, LIVING.room), CAMERA.name);
      await expect(camera).toContainText("映せる");
      await expect(watchButton(camera, CAMERA.name)).toBeEnabled();
      await expect(watchButton(camera, CAMERA.name)).toHaveText("映す");

      // つながっていないタブレットは、そう言って、押せない（様子の言葉が、押せない訳）
      const off = row(roomDial(page, KITCHEN.room), KITCHEN.name);
      await expect(off).toContainText("つながらない");
      await expect(callButton(off, KITCHEN.name)).toBeDisabled();
      // 端末の無い部屋も、組は出て、そう言う
      await expect(roomDial(page, "書斎")).toContainText("端末なし");
      await expect(roomDial(page, "書斎").getByRole("button")).toHaveCount(0);

      // 音を鳴らす・変える操作は、ホームには無い（音は部屋の面、変えるのは「設定」）
      await expect(soundButton(page, LIVING.name)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
      await noSideScroll(page);
    });
  }

  await test.step("「放送・まとめて呼ぶ」は、ホームからも開ける", async () => {
    await phone.getByRole("button", { name: "放送・まとめて呼ぶ" }).click();
    const dialog = startCallDialog(phone);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("checkbox", { name: LIVING.room })).toBeVisible();
    await closeDialog(phone);
  });

  await test.step("HA でカメラが使えなくなると、読み込み直さなくても、「映せない」になり、押せない", async () => {
    await setHomeAssistantCameraState(CAMERA.entityId, "unavailable");
    const camera = row(roomDial(phone, LIVING.room), CAMERA.name);
    await expect(camera).toContainText("映せない", SOON);
    await expect(watchButton(camera, CAMERA.name)).toBeDisabled();
    await setHomeAssistantCameraState(CAMERA.entityId, "idle");
    await expect(camera).toContainText("映せる", SOON);
  });

  await test.step("タブレットを閉じると、読み込み直さなくても、「つながらない」になり、呼べなくなる", async () => {
    await living.context().close();
    for (const page of [admin, phone]) {
      const tablet = row(roomDial(page, LIVING.room), LIVING.name);
      await expect(tablet).toContainText("つながらない");
      await expect(callButton(tablet, LIVING.name)).toBeDisabled();
    }
  });
});

test("ホームのタブレットの「呼ぶ」で、そのまま呼び出せる。出ると、おたがいの映像が届き、切ると、ホームに戻る", async ({
  browser,
}) => {
  const {
    tablets: [living],
  } = await house(browser, [LIVING]);
  if (!living) throw new Error("タブレットが無い");
  const phone = await openMember(browser);
  const tablet = row(roomDial(phone, LIVING.room), LIVING.name);
  await expect(tablet).toContainText("呼べる");

  // 部屋を開かずに、ホームの行から呼ぶ
  await callButton(tablet, LIVING.name).click();
  await expect(outgoing(phone)).toContainText(LIVING.room);
  await expect(incoming(living)).toContainText(`${MEMBER} さん`);
  await incoming(living).getByRole("button", { name: "出る" }).click();

  await expect(talking(phone)).toContainText(`${LIVING.room}と通話中`);
  await expectPlaying(videoOf(phone, LIVING.room));
  await expectPlaying(videoOf(living, MEMBER));

  await hangUpButton(phone).click();
  await expectHome(phone);
  await expect(living.getByText("通話が終わりました。")).toBeVisible();
  // 元いた所（ホーム）に戻っていて、また呼べる
  await expect(places(phone).getByRole("button", { name: "ホーム", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(tablet).toContainText("呼べる");
  await expect(callButton(tablet, LIVING.name)).toBeEnabled();
});

test("通話中のタブレットは、ホームの行に「通話中」と出て、呼べない。ホームの「いまの通話」から、参加できる", async ({
  browser,
}) => {
  const {
    admin,
    tablets: [kitchen, living],
  } = await house(browser, [KITCHEN, LIVING]);
  if (!kitchen || !living) throw new Error("タブレットが無い");
  await openHome(admin);
  await expect(admin.getByRole("heading", { name: "いまの通話" })).toHaveCount(0);

  await openRoom(kitchen, LIVING.room);
  await callButton(kitchen, LIVING.name).click();
  await incoming(living).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(kitchen, LIVING.room));

  for (const each of [KITCHEN, LIVING]) {
    const tablet = row(roomDial(admin, each.room), each.name);
    await expect(tablet).toContainText("通話中");
    await expect(tablet).not.toContainText("呼べる");
    await expect(callButton(tablet, each.name)).toBeDisabled();
  }
  // 「いまの通話」は、部屋の組より上に出る
  const heading = admin.getByRole("heading", { name: "いまの通話", level: 2 });
  await expect(heading).toBeVisible();
  const headingBox = await heading.boundingBox();
  const firstRoom = await roomDial(admin, KITCHEN.room).boundingBox();
  expect(headingBox?.y ?? 0).toBeLessThan(firstRoom?.y ?? 0);

  await admin.getByRole("button", { name: "キッチン と リビング の通話に参加する" }).click();
  await expect(talking(admin)).toContainText("キッチン・リビングと通話中");
  await expectPlaying(videoOf(kitchen, ADMIN));
  await hangUpButton(admin).click();
  await expectHome(admin);
  await hangUpButton(kitchen).click();
  await expect(admin.getByRole("heading", { name: "いまの通話" })).toHaveCount(0);
  await expect(row(roomDial(admin, LIVING.room), LIVING.name)).toContainText("呼べる");
});

test("ホームのカメラの「映す」で、カメラの面が開く。閉じると、その部屋の面に戻る", async ({
  browser,
}) => {
  await openCameraPeer(browser);
  const { admin } = await house(browser, []);
  const living = await seedRoom(admin, LIVING.room);
  const placed = await admin.request.post("/api/cameras", {
    headers: { Origin: ORIGIN },
    data: { name: CAMERA.name, roomId: living.id, entityId: CAMERA.entityId },
  });
  expect(placed.status()).toBe(201);
  const phone = await openMember(browser);

  await watchButton(roomDial(phone, LIVING.room), CAMERA.name).click();
  await expect(
    phone.getByRole("heading", { name: CAMERA.name, exact: true, level: 1 }),
  ).toBeVisible();
  // カメラの面は、「部屋」の中
  await expect(places(phone).getByRole("button", { name: "部屋", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const view = phone.getByRole("figure", { name: `カメラ「${CAMERA.name}」` });
  await expect(view.getByText("いま", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(() => view.getByLabel(/の映像$/).evaluate((video: HTMLVideoElement) => video.videoWidth))
    .toBe(FAKE_HOME_ASSISTANT.width);

  await closeCamera(phone, LIVING.room);
  await expect(roomHeading(phone, LIVING.room)).toBeVisible();
  await openHome(phone);
  await expect(row(roomDial(phone, LIVING.room), CAMERA.name)).toContainText("映せる");
});

test("ホームの「つながっている人」の「呼ぶ」で、人を呼び出せる。誰もいなければ、そう言う。自分は出ない", async ({
  browser,
}) => {
  const { admin } = await house(browser, []);
  await expect(peopleDial(admin)).toContainText("いまは、誰もつながっていません");
  await expect(peopleDial(admin).getByRole("button")).toHaveCount(0);

  const phone = await openMember(browser);
  // 開くと、読み込み直さなくても、行が出る
  await expect(row(peopleDial(admin), `${MEMBER} さん`)).toContainText("呼べる");
  await expect(row(peopleDial(phone), `${ADMIN} さん`)).toContainText("呼べる");
  await expect(row(peopleDial(phone), `${MEMBER} さん`)).toHaveCount(0);
  await expect(peopleDial(admin).getByRole("listitem")).toHaveCount(1);

  await personButton(admin, MEMBER).click();
  await expect(outgoing(admin)).toContainText(MEMBER);
  await expect(incoming(phone)).toContainText(`${ADMIN} さん`);
  await incoming(phone).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(admin, MEMBER));
  await expectPlaying(videoOf(phone, ADMIN));

  await hangUpButton(admin).click();
  await expectHome(admin);
  await expect(phone.getByText("通話が終わりました。")).toBeVisible();
  await expectHome(phone);
  await expect(personButton(admin, MEMBER)).toBeEnabled();

  // 画面を閉じると、並びから消える
  await phone.context().close();
  await expect(peopleDial(admin)).toContainText("いまは、誰もつながっていません");
});

test("出られなかった呼び出しは、スマホのホームのいちばん上に出る。「見ました」で片付き、「呼び返す」で、かけてきた部屋を呼ぶ", async ({
  browser,
}) => {
  const {
    tablets: [living],
  } = await house(browser, [LIVING]);
  if (!living) throw new Error("タブレットが無い");
  const phone = await openMember(browser);
  const missed = missedCalls(phone);
  await expect(row(roomDial(phone, LIVING.room), LIVING.name)).toContainText("呼べる");
  await expect(missed).toHaveCount(0);

  /** タブレットから、スマホの人を呼び、しばらく鳴らしてから、やめる。 */
  const ringAndStop = async () => {
    await openPeople(living);
    await living
      .getByRole("region", { name: "つながっている人" })
      .getByRole("button", { name: `${MEMBER} さんを呼び出す`, exact: true })
      .click();
    await expect(incoming(phone)).toContainText(LIVING.room);
    // すぐにやめた呼び出しは数えない（3 秒より長く鳴らした物だけ）
    await living.waitForTimeout(3_500);
    await outgoing(living).getByRole("button", { name: "やめる" }).click();
    await expect(phone.getByText("呼び出しは、取り消されました。")).toBeVisible();
    await expectHome(phone);
  };

  await test.step("出ないうちに、相手がやめると、ホームのいちばん上（部屋の組より上）に出る", async () => {
    await ringAndStop();
    await expect(missed).toBeVisible();
    await expect(missed).toContainText("リビングから 呼び出しがありました");
    await expect(missed).toContainText(/きょう \d{1,2}:\d{2}/);
    const box = await missed.boundingBox();
    const firstRoom = await roomDial(phone, LIVING.room).boundingBox();
    expect(box?.y ?? 0).toBeLessThan(firstRoom?.y ?? 0);
  });

  await test.step("「見ました」で消え、読み込み直しても出ない", async () => {
    await missed.getByRole("button", { name: "見ました" }).click();
    await expect(missed).toHaveCount(0);
    await phone.reload();
    await expect(row(roomDial(phone, LIVING.room), LIVING.name)).toContainText("呼べる");
    await expect(missed).toHaveCount(0);
  });

  await test.step("「呼び返す」で、かけてきた部屋を呼び、知らせは片付く", async () => {
    await ringAndStop();
    await missed.getByRole("button", { name: "呼び返す" }).click();
    await expect(outgoing(phone)).toContainText(LIVING.room);
    await expect(incoming(living)).toContainText(`${MEMBER} さん`);
    await outgoing(phone).getByRole("button", { name: "やめる" }).click();
    await expectHome(phone);
    await expect(missed).toHaveCount(0);
  });
});
