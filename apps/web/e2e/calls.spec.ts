// フェーズ 3 の受け入れ: 通話と放送。本物の api と LiveKit を相手に、Chromium の作り物のカメラとマイクで、
// 映像が本当に届く所まで確かめる。見るのは、人に見えるもの（役割・ラベル・文字）と、映像が動いていること。
import type { Browser, Page } from "@playwright/test";
import { E2E_RING_SECONDS } from "./stack/env";
import {
  callButton,
  callTablet,
  deviceCard,
  deviceCards,
  drawPng,
  expect,
  expectPhotoShown,
  expectPlaying,
  login,
  MEDIA,
  openManage,
  openPage,
  openRoom,
  openStartCall,
  openTablet,
  places,
  roomPhoto,
  seedRoom,
  seedRoomImage,
  soundButton,
  startTogether,
  test,
  toastOf,
  videoOf,
} from "./support";

/** 呼び出しの期限（誰も出ない時に、api が通話を終える）まで待つ長さ。 */
const RING_OUT = { timeout: (E2E_RING_SECONDS + 8) * 1_000 };

const MEMBER = "家族（試験用）";
const LIVING = { name: "リビングのタブレット", room: "リビング" };
const KITCHEN = { name: "キッチンのタブレット", room: "キッチン" };
const STUDY = { name: "書斎のタブレット", room: "書斎" };
/** リビングの、もう 1 台のタブレット。 */
const LIVING_2 = { name: "リビングの 2 台目", room: "リビング" };

// --- 道具 ---

/** 通話の画面（どの画面の上にも、全画面で出る）。見出しの言葉で、どの場面かを見分ける。 */
const layer = (page: Page, name: RegExp) => page.getByRole("dialog", { name });
const incoming = (page: Page) => layer(page, /から、呼び出しです/);
const outgoing = (page: Page) => layer(page, /呼び出しています/);
const talking = (page: Page) => layer(page, /通話中/);
const broadcasting = (page: Page) => layer(page, /放送しています/);
const listening = (page: Page) => layer(page, /からの放送です/);

const hangUpButton = (page: Page) => page.getByRole("button", { name: "切る", exact: true });

/** 通話の画面が片付いて、元の画面（行き先の並びのある画面）に戻っている。 */
async function expectHome(page: Page, _kind: "user" | "tablet"): Promise<void> {
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(places(page)).toBeVisible();
}

/** 終わった知らせが出て、ひとりでに消える。 */
async function expectNoteThenHome(page: Page, note: string, kind: "user" | "tablet") {
  await expect(page.getByText(note)).toBeVisible();
  await expectHome(page, kind);
}

/** 管理者でログインし、部屋を作り、その部屋のタブレットを開く。 */
async function house(browser: Browser, tablets: Array<{ name: string; room: string }>) {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const pages: Page[] = [];
  for (const tablet of tablets) {
    const room = await seedRoom(admin, tablet.room);
    pages.push(await openTablet(browser, admin, { name: tablet.name, room }));
  }
  return { admin, tablets: pages };
}

/** 出られなかった呼び出し（ホームのいちばん上）。 */
const missedCalls = (page: Page) => page.getByRole("region", { name: "出られなかった呼び出し" });

/** 家族として、スマホでログインし、そのタブレットの部屋を開いて、呼べると出るまで待つ。 */
async function openMember(browser: Browser, tablet: { name: string; room: string }): Promise<Page> {
  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRoom(phone, tablet.room);
  await expect(deviceCard(phone, tablet.name)).toHaveAccessibleDescription("呼べる");
  return phone;
}

// --- 通話 ---

test("スマホからリビングのタブレットを呼び出し、タブレットで出ると、おたがいの映像が届く。切ると、両方ともホームに戻る", async ({
  browser,
}) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);

  await test.step("かけた側は、誰を呼んでいるかが分かり、タブレットは、誰からかが分かる", async () => {
    await expect(outgoing(phone)).toBeVisible();
    await expect(outgoing(phone)).toContainText("リビング");
    await expectPlaying(videoOf(phone, "こちら"));
    await expect(incoming(tablet)).toContainText(`${MEMBER} さん`);
    await expect(incoming(tablet).getByRole("button", { name: "出ない" })).toBeVisible();
  });

  await incoming(tablet).getByRole("button", { name: "出る" }).click();

  await test.step("両方で、相手の映像が本当に流れる", async () => {
    await expect(talking(phone)).toContainText("リビングと通話中");
    await expect(talking(tablet)).toContainText(`${MEMBER}と通話中`);
    await expectPlaying(videoOf(phone, "リビング"));
    await expectPlaying(videoOf(tablet, MEMBER));
    // 自分の映り方も出ていて、カメラとマイクが入っていることが、言葉で分かる
    await expectPlaying(videoOf(tablet, "こちら"));
    await expect(talking(tablet)).toContainText("マイク 入");
    await expect(talking(tablet)).toContainText("カメラ 入");
  });

  await hangUpButton(phone).click();

  await test.step("切った側はすぐに、切られた側は知らせのあとで、ホームに戻る", async () => {
    await expectHome(phone, "user");
    await expectNoteThenHome(tablet, "通話が終わりました。", "tablet");
  });
});

test("タブレットから、別の部屋のタブレットを呼び出せる。自分は呼び出せない", async ({
  browser,
}) => {
  const {
    tablets: [kitchen, living],
  } = await house(browser, [KITCHEN, LIVING]);
  if (!kitchen || !living) throw new Error("タブレットが無い");

  await openRoom(kitchen, "リビング");
  await expect(deviceCard(kitchen, LIVING.name)).toHaveAccessibleDescription("呼べる");
  // 自分（この端末）には、印が付いている。「呼ぶ」は押せず、理由が出ている。音も鳴らせない
  await openRoom(kitchen, "キッチン");
  const own = deviceCard(kitchen, KITCHEN.name);
  await expect(own).toHaveAccessibleDescription("この端末");
  await expect(own).toContainText("自分は呼べません");
  await expect(callButton(own, KITCHEN.name)).toBeDisabled();
  await expect(soundButton(own, KITCHEN.name)).toBeDisabled();

  await callTablet(kitchen, "リビング", LIVING.name);
  await expect(outgoing(kitchen)).toBeVisible();
  // どの部屋からの呼び出しかが、名札で分かる
  await expect(incoming(living)).toContainText("キッチン");
  await expect(incoming(living)).toContainText(KITCHEN.name);

  await incoming(living).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(kitchen, "リビング"));
  await expectPlaying(videoOf(living, "キッチン"));

  // 受けた側から切る
  await hangUpButton(living).click();
  await expectHome(living, "tablet");
  await expectNoteThenHome(kitchen, "通話が終わりました。", "tablet");
});

test("「出ない」を押すと、かけた側に、出られないと伝わる", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出ない" }).click();

  await expectHome(tablet, "tablet");
  await expectNoteThenHome(phone, "リビングは、いまは出られないそうです。", "user");
  // 「出ない」を押した呼び出しは、出られなかった呼び出しには数えない
  await expect(tablet.getByRole("region", { name: "時計" })).toBeVisible();
  await expect(missedCalls(tablet)).toHaveCount(0);
});

test("ダイアログを開いている時に呼び出されても、「出る」は、1 度で効く", async ({ browser }) => {
  const {
    tablets: [living, kitchen],
  } = await house(browser, [LIVING, KITCHEN]);
  if (!living || !kitchen) throw new Error("タブレットが無い");
  const phone = await openMember(browser, KITCHEN);

  // キッチンのタブレットで、「音を鳴らす」を開いたままにしておく
  await openRoom(kitchen, "リビング");
  await soundButton(kitchen, LIVING.name).click();
  await expect(kitchen.getByRole("dialog", { name: "音を鳴らす" })).toBeVisible();

  // 呼び出しの画面は、開いているダイアログの上に出る。押した事が、下のダイアログに取られない
  await callTablet(phone, "キッチン", KITCHEN.name);
  await expect(incoming(kitchen)).toContainText(`${MEMBER} さん`);
  await incoming(kitchen).getByRole("button", { name: "出る" }).click();
  await expect(talking(kitchen)).toContainText(`${MEMBER}と通話中`);
  await expect(talking(phone)).toContainText("キッチンと通話中");

  // 「切る」も、1 度で効く
  await hangUpButton(kitchen).click();
  await expect(talking(kitchen)).toHaveCount(0);
  await expectNoteThenHome(phone, "通話が終わりました。", "user");
});

test("部屋に画像が入っていると、選ぶ所にも、呼び出しの画面にも、その画像が出る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const kitchenRoom = await seedRoom(admin, KITCHEN.room);
  const livingRoom = await seedRoom(admin, LIVING.room);
  await seedRoomImage(admin, kitchenRoom.id, await drawPng(admin, 320, 240));
  const kitchen = await openTablet(browser, admin, { name: KITCHEN.name, room: kitchenRoom });
  const living = await openTablet(browser, admin, { name: LIVING.name, room: livingRoom });

  // 部屋の面には、画像を出さない（端末のカードが並ぶ所）
  await openRoom(living, "キッチン");
  await expect(deviceCard(living, KITCHEN.name)).toBeVisible();
  await expect(living.getByRole("main").locator("img")).toHaveCount(0);

  // まとめて呼ぶ時の、部屋を選ぶ所（画像のある部屋だけ）
  const picker = await openStartCall(living);
  await expectPhotoShown(roomPhoto(living, "キッチン"));
  await expect(roomPhoto(living, "リビング")).toHaveCount(0);
  await expect(picker.locator("img")).toHaveCount(1);
  await picker.getByRole("button", { name: "やめる" }).click();

  // 呼び出しの画面: かけてきた部屋（キッチン）の皿に、画像が載る
  await openRoom(kitchen, "リビング");
  await expect(deviceCard(kitchen, LIVING.name)).toHaveAccessibleDescription("呼べる");
  await callTablet(kitchen, "リビング", LIVING.name);
  await expectPhotoShown(incoming(living).locator("img"));
  // かけた側の画面の、相手（リビング）には画像が無いので、絵のまま
  await expect(outgoing(kitchen)).toBeVisible();
  await expect(outgoing(kitchen).locator("img")).toHaveCount(0);

  await outgoing(kitchen).getByRole("button", { name: "やめる" }).click();
  await expectHome(kitchen, "tablet");
  await expectNoteThenHome(living, "呼び出しは、取り消されました。", "tablet");
});

test("出る前に、かけた側がやめると、タブレットは鳴りやむ", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);
  await expect(incoming(tablet)).toBeVisible();
  await outgoing(phone).getByRole("button", { name: "やめる" }).click();

  await expectHome(phone, "user");
  await expect(incoming(tablet)).toHaveCount(0);
  await expectNoteThenHome(tablet, "呼び出しは、取り消されました。", "tablet");
});

test("誰も出ないと、呼び出しの期限で、両方とも終わる", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);
  await expect(incoming(tablet)).toBeVisible();

  await expect(phone.getByText("リビングは、出ませんでした。")).toBeVisible(RING_OUT);
  await expect(incoming(tablet)).toHaveCount(0);
  await expectHome(phone, "user");
  await expectHome(tablet, "tablet");
  // タブレットのホームのいちばん上に、出られなかった呼び出しが出る（かけてきた人の名前）
  await expect(missedCalls(tablet)).toContainText(`${MEMBER} さんから 呼び出しがありました`);
});

test("出られなかった呼び出しは、ホームのいちばん上に出る。「見ました」で片付き、「呼び返す」で、かけてきた部屋を呼ぶ", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const {
    tablets: [kitchen, living],
  } = await house(browser, [KITCHEN, LIVING]);
  if (!kitchen || !living) throw new Error("タブレットが無い");
  const missed = missedCalls(living);
  await expect(living.getByRole("region", { name: "時計" })).toBeVisible();
  await expect(missed).toHaveCount(0);

  await test.step("誰も出ないまま、呼び出しの期限が来ると、出られなかった呼び出しとして出る", async () => {
    await callTablet(kitchen, "リビング", LIVING.name);
    await expect(incoming(living)).toBeVisible();
    await expect(kitchen.getByText("リビングは、出ませんでした。")).toBeVisible(RING_OUT);
    await expectHome(living, "tablet");
    // かけてきた部屋（表札）と、いつか
    await expect(missed).toBeVisible();
    await expect(missed).toContainText("キッチンから 呼び出しがありました");
    await expect(missed).toContainText(/きょう \d{1,2}:\d{2}/);
    await expect(missed).not.toContainText("ほかに");
  });

  await test.step("「見ました」で消え、読み込み直しても出ない", async () => {
    await missed.getByRole("button", { name: "見ました" }).click();
    await expect(missed).toHaveCount(0);
    await living.reload();
    await expect(living.getByRole("region", { name: "時計" })).toBeVisible();
    await expect(missed).toHaveCount(0);
  });

  await test.step("かけた側が、しばらく鳴らしてからやめた時も出る。「呼び返す」で、かけてきた部屋を呼び、知らせは片付く", async () => {
    await callTablet(kitchen, "リビング", LIVING.name);
    await expect(incoming(living)).toBeVisible();
    // すぐにやめた呼び出しは数えない（3 秒より長く鳴らした物だけ）
    await kitchen.waitForTimeout(3_500);
    await outgoing(kitchen).getByRole("button", { name: "やめる" }).click();
    await expectNoteThenHome(living, "呼び出しは、取り消されました。", "tablet");
    await expect(missed).toContainText("キッチンから 呼び出しがありました");

    await missed.getByRole("button", { name: "呼び返す" }).click();
    await expect(outgoing(living)).toBeVisible();
    await expect(incoming(kitchen)).toContainText("リビング");
    await outgoing(living).getByRole("button", { name: "やめる" }).click();
    await expectHome(living, "tablet");
    await expect(missed).toHaveCount(0);
  });
});

test("マイクとカメラを切ると、相手の画面に、言葉で出る", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);
  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(tablet, MEMBER));
  const memberTile = tablet.getByRole("figure", { name: MEMBER });

  await test.step("マイク", async () => {
    await expect(memberTile).not.toContainText("マイクは入っていません");
    await phone.getByRole("button", { name: "マイクを止める" }).click();
    await expect(phone.getByRole("button", { name: "マイクを入れる" })).toBeVisible();
    await expect(memberTile).toContainText("マイクは入っていません");
    await phone.getByRole("button", { name: "マイクを入れる" }).click();
    await expect(memberTile).not.toContainText("マイクは入っていません");
  });

  await test.step("カメラ", async () => {
    await phone.getByRole("button", { name: "映像を止める" }).click();
    await expect(memberTile).toContainText("カメラは入っていません");
    await expect(videoOf(tablet, MEMBER)).toHaveCount(0);
    await phone.getByRole("button", { name: "カメラを入れる" }).click();
    await expectPlaying(videoOf(tablet, MEMBER));
  });

  await test.step("タブレットの側で切ったことも、自分の画面と相手の画面に出る", async () => {
    await tablet.getByRole("button", { name: "マイクを止める" }).click();
    await expect(talking(tablet)).toContainText("マイク 切");
    await expect(phone.getByRole("figure", { name: "リビング" })).toContainText(
      "マイクは入っていません",
    );
  });
});

test("鳴っている間に読み込み直しても、呼び出しの画面が戻り、出られる", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);
  await expect(incoming(tablet)).toBeVisible();
  await tablet.reload();

  await expect(incoming(tablet)).toContainText(`${MEMBER} さん`);
  // かけた側は、ずっと呼び出しを続けている
  await expect(outgoing(phone)).toBeVisible();
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(phone, "リビング"));
});

test("同じ部屋にタブレットが 2 台あっても、タブレットを呼び出すと、そのタブレットだけが鳴る。部屋をまとめて呼ぶと、両方が鳴る", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const room = await seedRoom(admin, LIVING.room);
  const first = await openTablet(browser, admin, { name: LIVING.name, room });
  const second = await openTablet(browser, admin, { name: LIVING_2.name, room });
  const phone = await openMember(browser, LIVING_2);

  await test.step("部屋の面に、2 台のカードが並ぶ", async () => {
    await expect(deviceCards(phone)).toHaveCount(2);
    await expect(deviceCard(phone, LIVING.name)).toHaveAccessibleDescription("呼べる");
  });

  await test.step("2 台目を呼び出すと、2 台目だけが鳴る", async () => {
    await openRoom(first, LIVING.room);
    await callTablet(phone, LIVING.room, LIVING_2.name);
    await expect(outgoing(phone)).toBeVisible();
    await expect(incoming(second)).toContainText(`${MEMBER} さん`);
    // 同じ部屋の、もう 1 台は鳴らない（その画面には、2 台目が呼び出し中と出るだけ）
    await expect(deviceCard(first, LIVING_2.name)).toHaveAccessibleDescription("呼び出し中");
    await expect(first.getByRole("dialog")).toHaveCount(0);
    await expect(deviceCard(first, LIVING.name)).toHaveAccessibleDescription("この端末");
  });

  await test.step("出ると、2 台目とだけ話す。1 台目は、空いたまま", async () => {
    await incoming(second).getByRole("button", { name: "出る" }).click();
    await expectPlaying(videoOf(phone, LIVING.room));
    await expectPlaying(videoOf(second, MEMBER));
    await expect(phone.getByLabel(/の映像$/)).toHaveCount(2);
    await expect(first.getByRole("dialog")).toHaveCount(0);
    await expect(deviceCard(first, LIVING_2.name)).toHaveAccessibleDescription("通話中");
    await expect(deviceCard(first, LIVING.name)).toHaveAccessibleDescription("この端末");
    await hangUpButton(phone).click();
    await expectHome(phone, "user");
    await expectNoteThenHome(second, "通話が終わりました。", "tablet");
  });

  await test.step("部屋をまとめて呼ぶと、その部屋のタブレットの全部が鳴る", async () => {
    await startTogether(phone, "通話する", [LIVING.room]);
    await expect(incoming(first)).toContainText(`${MEMBER} さん`);
    await expect(incoming(second)).toContainText(`${MEMBER} さん`);
    await outgoing(phone).getByRole("button", { name: "やめる" }).click();
    await expectHome(phone, "user");
    await expect(incoming(first)).toHaveCount(0);
    await expect(incoming(second)).toHaveCount(0);
  });

  await test.step("呼べるタブレットが 2 台ある部屋は、部屋の面の「〈部屋〉を呼ぶ」でも、両方が鳴る", async () => {
    await expectHome(first, "tablet");
    await expectHome(second, "tablet");
    await phone
      .getByRole("button", { name: `部屋「${LIVING.room}」を呼び出す`, exact: true })
      .click();
    await expect(incoming(first)).toContainText(`${MEMBER} さん`);
    await expect(incoming(second)).toContainText(`${MEMBER} さん`);
    await outgoing(phone).getByRole("button", { name: "やめる" }).click();
    await expectHome(phone, "user");
    await expect(incoming(first)).toHaveCount(0);
    await expect(incoming(second)).toHaveCount(0);
  });
});

test("同じ部屋にタブレットが 2 台ある時、タブレットの画面では、自分のタイルが先頭に来て、印が付いている", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const room = await seedRoom(admin, LIVING.room);
  const first = await openTablet(browser, admin, { name: LIVING.name, room });
  const second = await openTablet(browser, admin, { name: LIVING_2.name, room });
  // 先に登録した 1 台目の画面でも、あとから登録した 2 台目の画面でも、自分が先頭
  for (const [page, self, other] of [
    [first, LIVING, LIVING_2],
    [second, LIVING_2, LIVING],
  ] as const) {
    await openRoom(page, LIVING.room);
    const cards = deviceCards(page);
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toHaveAccessibleName(self.name);
    await expect(deviceCard(page, self.name)).toHaveAccessibleDescription("この端末");
    await expect(deviceCard(page, other.name)).toHaveAccessibleDescription("呼べる");
    // 呼べるのは 1 台だけなので、部屋をまとめて呼ぶボタンは出ない
    await expect(
      page.getByRole("button", { name: `部屋「${LIVING.room}」を呼び出す` }),
    ).toHaveCount(0);
  }
});

// --- 放送・いくつもの部屋 ---

test("家じゅうへ放送すると、どのタブレットでも、ひとりでに流れ始める。終えると、片付く", async ({
  browser,
}) => {
  const {
    tablets: [living, kitchen],
  } = await house(browser, [LIVING, KITCHEN]);
  if (!living || !kitchen) throw new Error("タブレットが無い");
  const phone = await openMember(browser, KITCHEN);

  await startTogether(phone, "放送する", "家じゅう");

  await test.step("送る側は、自分の映り方と、どこで聞いているかが分かる", async () => {
    await expect(broadcasting(phone)).toContainText("放送中");
    await expectPlaying(videoOf(phone, "こちら"));
    const where = broadcasting(phone).getByRole("list", { name: "相手の様子" });
    await expect(where).toContainText("リビング聞いています", MEDIA);
    await expect(where).toContainText("キッチン聞いています", MEDIA);
  });

  for (const tablet of [living, kitchen]) {
    await test.step("受ける側は、誰も触らなくても、放送中と分かり、映像が流れる", async () => {
      await expect(listening(tablet)).toContainText("放送中");
      await expect(listening(tablet)).toContainText(`${MEMBER} さん`);
      await expectPlaying(videoOf(tablet, MEMBER));
    });

    await test.step("受ける側からは、何も送らない", async () => {
      await expect(listening(tablet)).toContainText("この端末のカメラとマイクは、使っていません。");
      await expect(tablet.getByRole("button", { name: /マイク|カメラ/ })).toHaveCount(0);
      await expect(videoOf(tablet, "こちら")).toHaveCount(0);
      await expect(listening(tablet).getByRole("button", { name: "聞くのをやめる" })).toBeVisible();
    });
  }
  // 送る側には、受ける側の映像は届かない
  await expect(phone.getByLabel(/の映像$/)).toHaveCount(1);

  await phone.getByRole("button", { name: "放送を終える" }).click();
  await expectHome(phone, "user");
  await expectNoteThenHome(living, "放送が終わりました。", "tablet");
  await expectHome(kitchen, "tablet");
});

test("放送を聞くのをやめても、ほかの部屋では続く", async ({ browser }) => {
  const {
    tablets: [living, kitchen],
  } = await house(browser, [LIVING, KITCHEN]);
  if (!living || !kitchen) throw new Error("タブレットが無い");
  const phone = await openMember(browser, KITCHEN);
  await startTogether(phone, "放送する", "家じゅう");
  await expectPlaying(videoOf(living, MEMBER));
  await expectPlaying(videoOf(kitchen, MEMBER));

  await living.getByRole("button", { name: "聞くのをやめる" }).click();

  await expectHome(living, "tablet");
  await expect(broadcasting(phone).getByRole("list", { name: "相手の様子" })).toContainText(
    "リビング聞くのをやめました",
  );
  await expectPlaying(videoOf(kitchen, MEMBER));
});

test("部屋をいくつか選んで呼び出すと、選んだ部屋だけが鳴り、出た部屋どうしで話せる", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const {
    tablets: [living, kitchen, study],
  } = await house(browser, [LIVING, KITCHEN, STUDY]);
  if (!living || !kitchen || !study) throw new Error("タブレットが無い");
  const phone = await openMember(browser, STUDY);

  await startTogether(phone, "通話する", ["リビング", "キッチン"]);

  await test.step("選んだ部屋だけが鳴る", async () => {
    await expect(incoming(living)).toBeVisible();
    await expect(incoming(kitchen)).toBeVisible();
    await expect(incoming(living)).toContainText("キッチンも、呼び出されています。");
    await expect(study.getByRole("dialog")).toHaveCount(0);
  });

  await incoming(living).getByRole("button", { name: "出る" }).click();

  await test.step("1 部屋が出ると通話が始まり、まだ出ていない部屋は「呼び出しています」と出る", async () => {
    await expectPlaying(videoOf(phone, "リビング"));
    await expect(talking(phone).getByRole("list", { name: "相手の様子" })).toContainText(
      "キッチン呼び出しています",
    );
    await expect(incoming(kitchen)).toBeVisible();
  });

  await incoming(kitchen).getByRole("button", { name: "出る" }).click();

  await test.step("あとから出た部屋も加わり、全員の映像が並ぶ", async () => {
    await expectPlaying(videoOf(phone, "キッチン"));
    await expectPlaying(videoOf(phone, "リビング"));
    await expectPlaying(videoOf(kitchen, "リビング"));
    await expectPlaying(videoOf(kitchen, MEMBER));
    await expectPlaying(videoOf(living, "キッチン"));
  });

  await test.step("1 人が切っても、残った部屋どうしの通話は続き、最後の 1 部屋になると終わる", async () => {
    await hangUpButton(phone).click();
    await expectHome(phone, "user");
    await expect(videoOf(living, MEMBER)).toHaveCount(0);
    await expectPlaying(videoOf(living, "キッチン"));

    await hangUpButton(living).click();
    await expectNoteThenHome(kitchen, "通話が終わりました。", "tablet");
  });
  await expect(study.getByRole("dialog")).toHaveCount(0);
});

test("自動で出るタブレットは、呼び出されると、ひとりでに入り、そのことが画面に出る", async ({
  browser,
}) => {
  const {
    admin,
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");

  await test.step("管理者が、端末を「自動で出る」にする", async () => {
    await admin.reload();
    await openManage(admin);
    await admin.getByRole("button", { name: `端末「${LIVING.name}」を変更` }).click();
    const dialog = admin.getByRole("dialog", { name: "端末の変更" });
    const auto = dialog.getByRole("switch", { name: "呼び出しに、自動で出る" });
    await expect(auto).not.toBeChecked();
    await expect(dialog).toContainText("この端末のカメラとマイクが、ひとりでに入ります。");
    await auto.check();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(toastOf(admin, "端末の変更を保存しました")).toBeVisible();
  });

  const phone = await openMember(browser, LIVING);
  await callTablet(phone, "リビング", LIVING.name);

  await test.step("誰も触らないのに、通話が始まる", async () => {
    await expectPlaying(videoOf(phone, "リビング"));
    await expectPlaying(videoOf(tablet, MEMBER));
  });

  await test.step("ひとりでに入ったことと、カメラとマイクが入っていることが、タブレットの画面に出ている", async () => {
    await expect(talking(tablet)).toContainText("呼び出しに、自動で出ました。");
    await expect(talking(tablet)).toContainText("マイク 入");
    await expect(talking(tablet)).toContainText("カメラ 入");
    await expect(hangUpButton(tablet)).toBeVisible();
  });

  await test.step("設定は残っている", async () => {
    await admin.getByRole("button", { name: `端末「${LIVING.name}」を変更` }).click();
    await expect(
      admin.getByRole("dialog", { name: "端末の変更" }).getByRole("switch", {
        name: "呼び出しに、自動で出る",
      }),
    ).toBeChecked();
  });
});

// --- 切れた時・使えない時 ---

test("通話の途中でページを閉じると（切ると伝えられなくても）、相手の側は、ひとりでに終わる", async ({
  browser,
}) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);
  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(tablet, MEMBER));

  // 「切る」の知らせ（/leave）を、この画面から出せないようにする。残るのは、LiveKit から api への知らせ（webhook）だけ
  await phone.evaluate(() => {
    window.fetch = new Proxy(window.fetch, {
      apply(real, self, args: Parameters<typeof fetch>) {
        const [input] = args;
        const url = input instanceof Request ? input.url : String(input);
        if (!/\/api\/calls\/[^/]+\/leave$/.test(url)) return Reflect.apply(real, self, args);
        return Promise.reject(new TypeError("試験が止めた"));
      },
    });
  });
  // 同じ入口の、画面ではない所へ移る（画面は閉じられる）。
  // 閉じる時に画面が /leave を出すかどうかは、その時の順番で変わる（LiveKit から切れた知らせが先に api へ届き、
  // 「終わった」が画面へ戻る方が早いこともある）。どちらでも、/leave は api に届かない。
  await phone.goto("/api/health");
  await phone.close();

  await expect(tablet.getByText("通話が終わりました。")).toBeVisible(MEDIA);
  await expectHome(tablet, "tablet");
});

test("通話の途中で読み込み直すと、その通話は終わり、ホームに戻る", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);
  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(phone, "リビング"));

  await phone.reload();

  await expectHome(phone, "user");
  await expectNoteThenHome(tablet, "通話が終わりました。", "tablet");
  // もう一度、かけられる
  await callTablet(phone, "リビング", LIVING.name);
  await expect(incoming(tablet)).toBeVisible();
});

test("通話の途中で端末が削除されると、タブレットは登録の番号へ戻り、相手の通話も終わる", async ({
  browser,
}) => {
  const {
    admin,
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser, LIVING);
  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(phone, "リビング"));

  await admin.reload();
  await openManage(admin);
  await admin.getByRole("button", { name: `端末「${LIVING.name}」を変更` }).click();
  await admin.getByRole("button", { name: "この端末を削除する" }).click();
  await admin
    .getByRole("dialog", { name: `端末「${LIVING.name}」を削除しますか？` })
    .getByRole("button", { name: "削除する" })
    .click();

  await expect(tablet.getByRole("heading", { name: /この番号を入れてください/ })).toBeVisible();
  await expect(tablet.getByRole("dialog")).toHaveCount(0);
  await expect(phone.getByText("通話が終わりました。")).toBeVisible(MEDIA);
  await expectHome(phone, "user");
});

test("カメラとマイクが許されていなくても、見る・聞くだけで通話に入り、そのことが両方に出る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const room = await seedRoom(admin, "リビング");
  const tablet = await openTablet(
    browser,
    admin,
    { name: LIVING.name, room },
    {
      // このタブレットでは、カメラとマイクの許可が断られる
      prepare: (page) =>
        page.addInitScript(() => {
          navigator.mediaDevices.getUserMedia = () =>
            Promise.reject(new DOMException("許可されていない", "NotAllowedError"));
        }),
    },
  );
  const phone = await openMember(browser, LIVING);

  await callTablet(phone, "リビング", LIVING.name);
  await incoming(tablet).getByRole("button", { name: "出る" }).click();

  await expectPlaying(videoOf(tablet, MEMBER));
  await expect(talking(tablet)).toContainText(
    "カメラとマイクが使えません。見ることと聞くことは、できます。",
  );
  const livingTile = phone.getByRole("figure", { name: "リビング" });
  await expect(livingTile).toContainText("カメラは入っていません");
  await expect(livingTile).toContainText("マイクは入っていません");
});

test("つながっていないタブレット・通話中のタブレットは呼び出せず、理由が出る。端末の無い部屋は、そう言う", async ({
  browser,
}) => {
  const {
    admin,
    tablets: [living, kitchen],
  } = await house(browser, [LIVING, KITCHEN]);
  if (!living || !kitchen) throw new Error("タブレットが無い");
  await seedRoom(admin, "書斎");
  const phone = await openMember(browser, LIVING);

  await test.step("つながっていないタブレットは、「呼ぶ」を押せず、理由が出ている", async () => {
    await kitchen.close();
    await openRoom(phone, "キッチン");
    const card = deviceCard(phone, KITCHEN.name);
    // つながらなくなった時刻も添える
    await expect(card).toHaveAccessibleDescription(/^つながらない\s*\d{1,2}:\d{2} から$/);
    await expect(card).toContainText("つながると、呼べます");
    await expect(callButton(card, KITCHEN.name)).toBeDisabled();
    // 音も鳴らせない
    await expect(soundButton(card, KITCHEN.name)).toBeDisabled();
    // 端末の無い部屋には、カードが無く、そう言う（管理者でない人には、追加の案内を出さない）
    await openRoom(phone, "書斎");
    const study = phone.getByRole("main");
    await expect(study).toContainText("この部屋には、まだ端末がありません");
    await expect(study).not.toContainText("設定で、端末を追加できます");
    await expect(deviceCards(phone)).toHaveCount(0);
    // つながっているタブレットは、呼び出せる
    await openRoom(phone, "リビング");
    await expect(callButton(phone, LIVING.name)).toBeEnabled();
    await expect(soundButton(phone, LIVING.name)).toBeEnabled();
  });

  await test.step("まとめて呼ぶ時も、つながらない部屋は選べず、理由が出ている", async () => {
    await phone.getByRole("button", { name: "放送・まとめて呼ぶ" }).click();
    const dialog = phone.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
    await expect(dialog.getByRole("checkbox", { name: "キッチン" })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: "書斎" })).toBeDisabled();
    await expect(dialog).toContainText("いまは、つながりません");
    await expect(dialog).toContainText("端末がありません");
    await expect(dialog.getByRole("checkbox", { name: "リビング" })).toBeEnabled();
    // 選ばずに始めようとすると、選ぶように言われる
    await dialog.getByRole("button", { name: "放送を始める" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("部屋を 1 つ以上、選んでください。");
    await dialog.getByRole("button", { name: "やめる" }).click();
  });

  await test.step("ほかの人と通話中のタブレットは、呼び出すボタンの代わりに、理由が出る。まとめて呼んでも、出られないと分かる", async () => {
    await callTablet(phone, "リビング", LIVING.name);
    await incoming(living).getByRole("button", { name: "出る" }).click();
    await expectPlaying(videoOf(phone, "リビング"));

    await admin.reload();
    await openRoom(admin, "リビング");
    const card = deviceCard(admin, LIVING.name);
    await expect(card).toHaveAccessibleDescription("通話中");
    await expect(card).toContainText("終わると、呼べます");
    await expect(callButton(card, LIVING.name)).toBeDisabled();
    // 音は、通話の途中でも鳴らせる
    await expect(soundButton(card, LIVING.name)).toBeEnabled();
    await startTogether(admin, "通話する", ["リビング"]);
    const picker = admin.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
    await expect(picker.getByRole("alert")).toContainText("いま出られる端末がありません。");
    await expect(admin.getByRole("dialog")).toHaveCount(1);
    // 通話は、じゃまされずに続いている
    await expectPlaying(videoOf(living, MEMBER));
  });
});

test("同じ人が 2 つのタブを開いていても、通話が出るのは、かけたタブだけ", async ({ browser }) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const first = await openMember(browser, LIVING);
  const second = await first.context().newPage();
  await second.goto("/");
  await openRoom(second, "リビング");
  await expect(deviceCard(second, LIVING.name)).toHaveAccessibleDescription("呼べる");

  await callTablet(first, "リビング", LIVING.name);
  await expect(outgoing(first)).toBeVisible();
  await incoming(tablet).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(first, "リビング"));

  await test.step("もう 1 つのタブには、何も出ない", async () => {
    await expect(second.getByRole("dialog")).toHaveCount(0);
    await expect(second.getByRole("heading", { name: "リビング", level: 1 })).toBeVisible();
  });

  await test.step("もう 1 つのタブを読み込み直しても、通話は切れず、そのタブには何も出ない", async () => {
    await second.reload();
    // 読み込み直したタブにも（同じ部屋の面のまま）、タブレットが通話中だと出る
    await expect(deviceCard(second, LIVING.name)).toHaveAccessibleDescription("通話中");
    // 読み込み直したタブが「いまの通話」を確かめ終わるまで待ってから、続いていることを見る
    await second.waitForTimeout(1_500);
    await expect(second.getByRole("dialog")).toHaveCount(0);
    await expectPlaying(videoOf(first, "リビング"));
    await expectPlaying(videoOf(tablet, MEMBER));
  });

  await test.step("通話中は、もう 1 つのタブからは、かけられない", async () => {
    // 通話中のタブレットの「呼ぶ」は、押せない
    const card = deviceCard(second, LIVING.name);
    await expect(card).toContainText("終わると、呼べます");
    await expect(callButton(card, LIVING.name)).toBeDisabled();
    // まとめて呼ぼうとしても、断られる
    await startTogether(second, "通話する", ["リビング"]);
    const picker = second.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
    await expect(picker.getByRole("alert")).toBeVisible();
    await expect(second.getByRole("dialog")).toHaveCount(1);
  });
});
