// ホーム（家の入口の画面）: 時計・天気予報・ニュース・写真・いまの様子。配置と中身は、管理者が決める。
// 家の外のサービスには、試験では尋ねない（home-support.ts）。
import type { Locator, Page } from "@playwright/test";
import {
  COUNT_TONES,
  eew,
  eewScreen,
  expectQuakeFeedOpen,
  forgetHeard,
  forgetTones,
  HEAR_SOUNDS,
  heard,
  japanHour,
  mockOutside,
  quakeInfo,
  seedHomeSettings,
  sendQuake,
  tones,
} from "./home-support";
import { MEDIA_BROWSER_ARGS, ORIGIN } from "./stack/env";
import {
  closeDialog,
  drawPng,
  expect,
  expectPhotoShown,
  login,
  makeWav,
  nowPill,
  openHome,
  openManage,
  openMore,
  openPage,
  openPeople,
  openRoom,
  openTablet,
  places,
  roomHeading,
  seedRoom,
  test,
} from "./support";

// 壁のタブレット（アプリ）は、人が触らなくても音を鳴らせる。試験のブラウザも、同じにする
test.use({
  launchOptions: { args: [...MEDIA_BROWSER_ARGS, "--autoplay-policy=no-user-gesture-required"] },
});

const TABLET = { name: "リビングのタブレット", room: "リビング" };
const SOON = { timeout: 5_000 };

/** ホームに置いた面（時計・天気予報・ニュース・写真）。 */
const tile = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
/** ホームに置いた「いまの様子」（広い画面の面）。 */
const nowTile = (page: Page) => page.getByRole("heading", { name: "いまの様子" });

/** 画面を送らずに、全部が見えている（縦にも、横にも、はみ出さない）。 */
async function expectNoScroll(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.documentElement;
        return Math.max(root.scrollHeight - root.clientHeight, root.scrollWidth - root.clientWidth);
      }),
    )
    .toBeLessThanOrEqual(0);
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("場所が分からない");
  return box;
}

/** 管理の「ホームの画面」の札から、ダイアログを開く。 */
async function openHomeDialog(admin: Page, name: string) {
  await openManage(admin);
  await admin.getByRole("button", { name }).click();
  const dialog = admin.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("ホームは、広い画面では、送らずに全部が見える。スマホでは、縦に並ぶ", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(browser, admin, { name: TABLET.name, room });

  await test.step("ログインすると、ホームから始まる。時計・天気予報・ニュース・写真・いまの様子が、1 画面に収まる", async () => {
    await expect(places(admin).getByRole("button", { name: "ホーム" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(tile(admin, "時計")).toContainText("管理者（試験用） さん");
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(admin, name)).toBeInViewport({ ratio: 1 });
    }
    await expect(nowTile(admin)).toBeInViewport();
    await expectNoScroll(admin);
  });

  await test.step("選ぶまでは、天気予報もニュースも出さない（家の外には、何も尋ねない）", async () => {
    await expect(tile(admin, "天気予報")).toContainText("天気予報は、まだ出していません");
    await expect(tile(admin, "天気予報")).toContainText("「管理」の「天気・ニュース」");
    await expect(tile(admin, "ニュース")).toContainText("ニュースは、まだ出していません");
    await expect(tile(admin, "写真")).toContainText("写真は、まだありません");
  });

  await test.step("タブレットでも、1 画面に収まる。時計の面に、どの部屋の端末かが出る", async () => {
    await expect(tile(tablet, "時計")).toContainText(TABLET.room);
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(tablet, name)).toBeInViewport({ ratio: 1 });
    }
    await expect(nowTile(tablet)).toBeInViewport();
    await expectNoScroll(tablet);
    // 管理者でない画面には、管理の案内を出さない
    await expect(tile(tablet, "天気予報")).toContainText("管理者が場所を選ぶと、ここに出ます。");
    // 文字サイズを「大」にしても、収まったまま
    await (await openMore(tablet)).getByRole("radio", { name: "大" }).check();
    await closeDialog(tablet);
    await expectNoScroll(tablet);
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(tablet, name)).toBeInViewport({ ratio: 1 });
    }
  });

  await test.step("スマホでは、「いまの様子」が上に 1 行の札になり、面は縦に並ぶ", async () => {
    const phone = await openPage(browser, "phone");
    await login(phone, "member");
    await expect(nowPill(phone)).toBeVisible();
    await expect(nowPill(phone)).toHaveAttribute("aria-haspopup", "dialog");
    await expect(nowTile(phone)).toHaveCount(0);
    const clock = await boxOf(tile(phone, "時計"));
    const weather = await boxOf(tile(phone, "天気予報"));
    const news = await boxOf(tile(phone, "ニュース"));
    expect(weather.y).toBeGreaterThanOrEqual(clock.y + clock.height);
    expect(news.y).toBeGreaterThanOrEqual(weather.y + weather.height);
    // 横には、はみ出さない
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

test("管理者が、家のある所とニュースの分野を選ぶと、家じゅうのホームに、天気予報とニュースが出る", async ({
  page: admin,
  browser,
}) => {
  const askedByAdmin = await mockOutside(admin);
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  let askedByTablet = { weather: 0, news: 0 };
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    {
      prepare: async (page) => {
        askedByTablet = await mockOutside(page);
      },
    },
  );
  await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません");
  expect(askedByAdmin).toEqual({ weather: 0, news: 0 });
  expect(askedByTablet).toEqual({ weather: 0, news: 0 });

  await test.step("場所と分野を選んで、保存する", async () => {
    const dialog = await openHomeDialog(admin, "天気・ニュース");
    await expect(dialog.getByLabel("家のある所（天気予報）")).toHaveValue("none");
    await dialog.getByLabel("家のある所（天気予報）").selectOption({ label: "千葉" });
    await dialog.getByRole("checkbox", { name: "主なニュース" }).check();
    await dialog.getByRole("checkbox", { name: "スポーツ" }).check();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("ホームに出す物を保存しました")).toBeVisible();
  });

  await test.step("タブレットのホームに、読み込み直さなくても出る", async () => {
    const weather = tile(tablet, "天気予報");
    await expect(weather.getByRole("heading", { name: "千葉の天気" })).toBeVisible(SOON);
    await expect(weather).toContainText("いまの気温 18°");
    // きょうの最高・最低（「20° / 11°」。読み上げでは「最高」「最低」と言う）と、雨の確率
    await expect(weather).toContainText("最高 20° / 最低 11°");
    await expect(weather).toContainText("雨 10%");
    await expect(weather.getByRole("list", { name: "これからの予報" })).toContainText("あす");

    const news = tile(tablet, "ニュース");
    await expect(news).toContainText("駅前の図書館が、あす開館", SOON);
    await expect(news).toContainText("主なニュース・まちの新聞");
    await expect(news).toContainText("Google ニュース");
    await expect(news.getByRole("list", { name: "続きの見出し" })).toContainText(
      "地元の高校が、全国大会へ",
    );
  });

  await test.step("管理者のホームにも出る。開き直すと、選んだ物が入っている", async () => {
    await openHome(admin);
    await expect(tile(admin, "天気予報")).toContainText("千葉の天気");
    await expect(tile(admin, "ニュース")).toContainText("駅前の図書館が、あす開館");

    const dialog = await openHomeDialog(admin, "天気・ニュース");
    await expect(dialog.getByLabel("家のある所（天気予報）")).toHaveValue("chiba");
    await expect(dialog.getByRole("checkbox", { name: "主なニュース" })).toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: "スポーツ" })).toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: "国際" })).not.toBeChecked();
  });

  await test.step("選ぶのをやめると、出なくなる", async () => {
    const dialog = admin.getByRole("dialog", { name: "天気・ニュース" });
    await dialog
      .getByLabel("家のある所（天気予報）")
      .selectOption({ label: "選ばない（天気予報を出さない）" });
    await dialog.getByRole("checkbox", { name: "主なニュース" }).uncheck();
    await dialog.getByRole("checkbox", { name: "スポーツ" }).uncheck();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません", SOON);
    await expect(tile(tablet, "ニュース")).toContainText("ニュースは、まだ出していません");
  });
});

test("管理者は、ホームの配置を、つかんで動かせる。大きさも変えられ、家じゅうの画面が、その配置になる", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(browser, admin, { name: TABLET.name, room });

  await test.step("初めは、時計が左上、写真がその右", async () => {
    const clock = await boxOf(tile(tablet, "時計"));
    const photos = await boxOf(tile(tablet, "写真"));
    expect(clock.x).toBeLessThan(photos.x);
  });

  const dialog = await openHomeDialog(admin, "ホームの配置を変える");
  const board = dialog.getByRole("group", { name: "ホームの配置" });
  const said = dialog.getByRole("status");
  const piece = (name: string) => board.getByRole("button", { name: new RegExp(`^${name}（`) });
  const handle = (name: string) =>
    board.getByRole("button", { name: new RegExp(`^${name}の大きさを変える`) });

  await test.step("盤には、いまの配置が出ている", async () => {
    await expect(piece("時計")).toHaveAccessibleName(/左から 1・上から 1、幅 4・高さ 3/);
    await expect(piece("写真")).toHaveAccessibleName(/左から 5・上から 1、幅 5・高さ 5/);
    await expect(board.getByRole("button", { name: /を外す$/ })).toHaveCount(5);
  });

  await test.step("時計をつかんで、写真の上に置くと、場所が入れ替わる", async () => {
    const from = await boxOf(piece("時計"));
    const to = await boxOf(piece("写真"));
    await admin.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await admin.mouse.down();
    await admin.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await admin.mouse.up();
    await expect(said).toHaveText("「時計」: 左から 5・上から 1、幅 5・高さ 5");
    await expect(piece("写真")).toHaveAccessibleName(/左から 1・上から 1、幅 4・高さ 3/);
  });

  await test.step("右下のつまみを引くと、大きさが変わる。隣は、その分だけ縮む", async () => {
    // 写真（左上・幅 4）を、右へ 1 ます分 → 幅 5。右の時計は、幅 4 に縮む
    const grip = await boxOf(handle("写真"));
    const cell = (await boxOf(board)).width / 12;
    const x = grip.x + grip.width / 2;
    const y = grip.y + grip.height / 2;
    await admin.mouse.move(x, y);
    await admin.mouse.down();
    await admin.mouse.move(x + cell, y, { steps: 6 });
    await admin.mouse.up();
    await expect(said).toHaveText("「写真」: 左から 1・上から 1、幅 5・高さ 3");
    await expect(piece("時計")).toHaveAccessibleName(/左から 6・上から 1、幅 4・高さ 5/);
  });

  await test.step("キーボードでも、動かせる・大きさを変えられる。置けない所は、そう言う", async () => {
    await handle("写真").press("ArrowLeft");
    await expect(said).toHaveText("「写真」: 左から 1・上から 1、幅 4・高さ 3");
    // 空いた 1 列へ、時計を左に動かす
    await piece("時計").press("ArrowLeft");
    await expect(said).toHaveText("「時計」: 左から 5・上から 1、幅 4・高さ 5");
    // 写真は、幅 2 までしか縮められない
    await handle("写真").press("ArrowLeft");
    await handle("写真").press("ArrowLeft");
    await expect(said).toHaveText("「写真」: 左から 1・上から 1、幅 2・高さ 3");
    await handle("写真").press("ArrowLeft");
    await expect(said).toHaveText("「写真」: 左から 1・上から 1、幅 2・高さ 3");
  });

  await test.step("外した物は、「置いていない物」から、置き直せる", async () => {
    await board.getByRole("button", { name: "いまの様子を外す" }).click();
    await expect(said).toHaveText("「いまの様子」を外しました");
    await expect(piece("いまの様子")).toHaveCount(0);
    await dialog.getByRole("button", { name: "いまの様子を置く" }).click();
    await expect(piece("いまの様子")).toHaveCount(1);
    await expect(dialog.getByRole("button", { name: "いまの様子を置く" })).toHaveCount(0);
  });

  await test.step("保存するまで、家の画面は変わらない。保存すると、読み込み直さなくても変わる", async () => {
    const before = await boxOf(tile(tablet, "時計"));
    expect(before.x).toBeLessThan((await boxOf(tile(tablet, "写真"))).x);

    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("ホームの配置を保存しました")).toBeVisible();
    await expect
      .poll(
        async () => (await boxOf(tile(tablet, "時計"))).x - (await boxOf(tile(tablet, "写真"))).x,
        SOON,
      )
      .toBeGreaterThan(0);
    await expectNoScroll(tablet);

    await openHome(admin);
    expect((await boxOf(tile(admin, "時計"))).x).toBeGreaterThan(
      (await boxOf(tile(admin, "写真"))).x,
    );
    await expectNoScroll(admin);
  });

  await test.step("「初めの配置に戻す」で、元の並びに戻せる", async () => {
    const again = await openHomeDialog(admin, "ホームの配置を変える");
    await again.getByRole("button", { name: "初めの配置に戻す" }).click();
    await again.getByRole("button", { name: "保存する" }).click();
    await expect(again).toHaveCount(0);
    await expect
      .poll(
        async () => (await boxOf(tile(tablet, "時計"))).x - (await boxOf(tile(tablet, "写真"))).x,
        SOON,
      )
      .toBeLessThan(0);
  });
});

test("ホームの面を押すと、その面だけが、ホームいっぱいに広がる。行き先（レール・下のタブ）は、そのまま", async ({
  page: admin,
  browser,
}) => {
  await mockOutside(admin);
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  await seedHomeSettings(admin, {
    weatherPlace: "chiba",
    newsTopics: ["google-top", "google-sports"],
  });
  for (const [width, height] of [
    [640, 480],
    [480, 640],
    [800, 600],
  ] as const) {
    const posted = await admin.request.post("/api/home/photos", {
      headers: { Origin: ORIGIN, "content-type": "image/png" },
      data: await drawPng(admin, width, height),
    });
    expect(posted.status()).toBe(201);
  }
  const back = (page: Page) => page.getByRole("button", { name: "ホームに戻る" });
  const opened = (page: Page, name: string) =>
    page.getByRole("region", { name: `${name}（広げています）` });
  /** 広げた面が、ホームの広さを、ほぼ使い切っている（上の帯と下の帯の間）。 */
  const expectFills = async (page: Page, name: string) => {
    const box = await boxOf(tile(page, name));
    const main = await boxOf(page.getByRole("main"));
    expect(box.width).toBeGreaterThan(main.width * 0.9);
    expect(box.height).toBeGreaterThan(main.height * 0.7);
  };
  const expectBoard = async (page: Page) => {
    await expect(back(page)).toBeHidden();
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(page, name)).toBeVisible();
    }
  };

  await test.step("天気予報を押すと、天気予報だけになる。レールは、出たまま", async () => {
    await expect(tile(admin, "天気予報")).toContainText("千葉");
    await tile(admin, "天気予報").click();
    await expect(opened(admin, "天気予報")).toBeVisible();
    for (const name of ["時計", "ニュース", "写真"]) {
      await expect(tile(admin, name)).toBeHidden();
    }
    await expect(nowTile(admin)).toBeHidden();
    await expectFills(admin, "天気予報");
    await expectNoScroll(admin);
    await expect(places(admin)).toBeVisible();
    await expect(tile(admin, "天気予報")).toContainText("Open-Meteo の予報");
  });

  await test.step("広げた天気予報では、日を選んで、時間ごとの予報を見られる", async () => {
    const weather = tile(admin, "天気予報");
    const days = weather.getByRole("group", { name: "日を選ぶ" });
    await expect(days.getByRole("button")).toHaveCount(4);
    await expect(days.getByRole("button", { name: /^きょう/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // きょうは、いまの時間から先だけ
    const today = weather.getByRole("table", { name: "きょうの、時間ごとの予報" });
    const hour = japanHour();
    await expect(today.getByRole("columnheader")).toHaveCount(24 - hour);
    await expect(today.getByRole("columnheader").first()).toHaveText(`${hour} 時`);
    for (const name of ["時刻", "天気", "気温", "雨の確率", /^雨の量/, /^風/]) {
      await expect(today.getByRole("rowheader", { name })).toBeVisible();
    }
    await expect(today.getByRole("row", { name: /^雨の確率/ })).toContainText("10%");

    // あすを選ぶと、あすの 24 時間
    await days.getByRole("button", { name: /^あす/ }).click();
    await expect(days.getByRole("button", { name: /^あす/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const tomorrow = weather.getByRole("table", { name: "あすの、時間ごとの予報" });
    await expect(tomorrow.getByRole("columnheader")).toHaveCount(24);
    await expect(tomorrow.getByRole("columnheader").first()).toHaveText("0 時");
    await expect(tomorrow.getByRole("row", { name: /^気温/ })).toContainText("16°");
    await expect(tomorrow.getByRole("row", { name: /^雨の確率/ })).toContainText("80%");
    await expect(tomorrow.getByRole("row", { name: /^雨の量/ })).toContainText("1.2");
    await expect(tomorrow.getByRole("cell", { name: "弱い雨" }).first()).toBeAttached();
    await expect(weather).toContainText("あすの日の出 6:30・日の入り 16:28");
    // 広げたままで、画面は送らない。いまの気温から、表の下の行まで、送らずに見える
    await expectNoScroll(admin);
    await expect(weather.getByText("晴れ", { exact: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(tomorrow.getByRole("rowheader", { name: /^風/ })).toBeInViewport({ ratio: 1 });
    await expect(weather.getByText(/Open-Meteo の予報/)).toBeInViewport({ ratio: 1 });
    await expect(places(admin)).toBeInViewport();
  });

  await test.step("「ホームに戻る」で、元の配置に戻る", async () => {
    await back(admin).click();
    await expectBoard(admin);
    await expectNoScroll(admin);
  });

  await test.step("ニュースを広げると、見出しの全部が並び、分野で絞れる", async () => {
    await tile(admin, "ニュース").click();
    await expect(opened(admin, "ニュース")).toBeVisible();
    await expectFills(admin, "ニュース");
    const list = tile(admin, "ニュース").getByRole("list", { name: "見出し", exact: true });
    const headlines = list.locator(":scope > li");
    await expect(headlines).toHaveCount(3);
    const topics = admin.getByRole("group", { name: "分野で絞る" });
    await expect(topics.getByRole("button", { name: "すべて" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await topics.getByRole("button", { name: "スポーツ" }).click();
    await expect(headlines).toHaveText([/地元の高校が、全国大会へ/]);
    await expect(headlines).toContainText(["スポーツ通信"]);
    await topics.getByRole("button", { name: "主なニュース" }).click();
    await expect(headlines).toHaveCount(2);
    await topics.getByRole("button", { name: "すべて" }).click();
    await expect(headlines).toHaveCount(3);

    // 見出しを押すと、その下に、同じ出来事を、ほかの所が伝えた見出しが開く
    const library = list.getByRole("button", { name: /駅前の図書館が、あす開館/ });
    await expect(library).toHaveAttribute("aria-expanded", "false");
    await library.click();
    await expect(library).toHaveAttribute("aria-expanded", "true");
    const others = list.getByRole("list", { name: "ほかの所の見出し" }).getByRole("listitem");
    await expect(others).toHaveText([
      "新しい図書館、あす午前 9 時に開館（ひがし放送）",
      "駅前に図書館 本は 30 万冊",
    ]);
    // 記事のページへは、行けない（外のページは開かない）
    await expect(tile(admin, "ニュース").getByRole("link")).toHaveCount(0);
    // ほかの見出しを押すと、そちらが開き、前のは閉じる
    const sunny = list.getByRole("button", { name: /週末は、広い範囲で晴れ/ });
    await sunny.click();
    await expect(sunny).toHaveAttribute("aria-expanded", "true");
    await expect(library).toHaveAttribute("aria-expanded", "false");
    await expect(others).toHaveCount(0);
    await expect(list).toContainText("この見出しについて、ほかに届いている事は、ありません。");
    // もう一度押すと、閉じる
    await sunny.click();
    await expect(sunny).toHaveAttribute("aria-expanded", "false");
    // Esc でも、戻る
    await admin.keyboard.press("Escape");
    await expectBoard(admin);
  });

  await test.step("写真を広げると、写真の全体が出て、前・次へ、自分で送れる", async () => {
    await tile(admin, "写真").click();
    await expect(opened(admin, "写真")).toBeVisible();
    await expectFills(admin, "写真");
    const shown = tile(admin, "写真").getByRole("img", { name: /^写真（3 枚のうち/ });
    await expect(shown).toHaveAccessibleName("写真（3 枚のうち 1 枚目）");
    await expect(tile(admin, "写真")).toContainText("1 / 3");
    await admin.getByRole("button", { name: "次の写真" }).click();
    await expect(tile(admin, "写真")).toContainText("2 / 3");
    await expect(shown).toHaveAccessibleName("写真（3 枚のうち 2 枚目）");
    await admin.getByRole("button", { name: "前の写真" }).click();
    await admin.getByRole("button", { name: "前の写真" }).click();
    await expect(tile(admin, "写真")).toContainText("3 / 3");
    await expectNoScroll(admin);
    await back(admin).click();
    await expectBoard(admin);
  });

  await test.step("キーボードでも、広げられる（面の中の「…を広げる」）", async () => {
    await admin.getByRole("button", { name: "時計を広げる" }).focus();
    await admin.keyboard.press("Enter");
    await expect(opened(admin, "時計")).toBeVisible();
    await expectFills(admin, "時計");
    // 「ホームに戻る」から続けられ、戻ると、元いた所に戻る
    await expect(back(admin)).toBeFocused();
    await admin.keyboard.press("Escape");
    await expectBoard(admin);
    await expect(admin.getByRole("button", { name: "時計を広げる" })).toBeFocused();
  });

  await test.step("「いまの様子」の中のボタンは、その働きをする（面は広がらない）。ほかの所を押すと、広がる", async () => {
    await nowTile(admin).click();
    await expect(opened(admin, "いまの様子")).toBeVisible();
    await expect(admin.getByText("つながっている端末")).toBeVisible();
    await back(admin).click();
    await expectBoard(admin);
  });

  await test.step("ほかの行き先へ行って戻ると、元の配置から始まる", async () => {
    await tile(admin, "天気予報").click();
    await expect(opened(admin, "天気予報")).toBeVisible();
    await openPeople(admin);
    await openHome(admin);
    await expectBoard(admin);
  });

  await test.step("タブレットでも広げられる。スマホでは、広げた面が、見えている高さを使う", async () => {
    const tablet = await openTablet(
      browser,
      admin,
      { name: TABLET.name, room },
      { prepare: mockOutside },
    );
    await tile(tablet, "ニュース").click();
    await expect(opened(tablet, "ニュース")).toBeVisible();
    await expectFills(tablet, "ニュース");
    await expectNoScroll(tablet);
    await expect(places(tablet)).toBeVisible();
    await back(tablet).click();
    await expectBoard(tablet);

    const phone = await openPage(browser, "phone");
    await mockOutside(phone);
    await login(phone, "member");
    // 下の方にある面を広げても、広げた面は、上から見える。戻ると、元の所に戻る（送られるのは、中身の所）
    const scrolled = () => phone.getByRole("main").evaluate((main) => main.scrollTop);
    await tile(phone, "ニュース").scrollIntoViewIfNeeded();
    await phone.getByRole("main").hover();
    await phone.mouse.wheel(0, 400);
    await expect.poll(scrolled).toBeGreaterThan(100);
    const before = await scrolled();
    await tile(phone, "ニュース").click();
    await expect(opened(phone, "ニュース")).toBeVisible();
    await expect(tile(phone, "時計")).toBeHidden();
    await expect(back(phone)).toBeInViewport({ ratio: 1 });
    const box = await boxOf(tile(phone, "ニュース"));
    expect(box.height).toBeGreaterThanOrEqual(24 * 16 - 1);
    await expect(places(phone)).toBeVisible();
    await back(phone).click();
    await expect(tile(phone, "時計")).toBeAttached();
    await expect.poll(scrolled).toBe(before);
  });
});

test("管理者が写真を入れると、家じゅうのホームの写真立てに出る。削除すると、消える", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(browser, admin, { name: TABLET.name, room });
  const dialog = await openHomeDialog(admin, "写真を入れる");
  await expect(dialog).toContainText("まだ写真がありません。");

  const choose = async (files: Array<{ name: string; mimeType: string; buffer: Buffer }>) => {
    const chooser = admin.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "写真を追加" }).click();
    await (await chooser).setFiles(files);
  };

  await test.step("いくつかを、まとめて入れられる。開けないファイルは、数だけ言って飛ばす", async () => {
    await choose([
      { name: "a.png", mimeType: "image/png", buffer: await drawPng(admin, 640, 480) },
      { name: "memo.png", mimeType: "image/png", buffer: Buffer.from("これは写真ではない") },
      { name: "b.png", mimeType: "image/png", buffer: await drawPng(admin, 480, 640) },
    ]);
    await expect(admin.getByText("写真を 2 枚、入れました")).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("開けない写真が 1 枚ありました。");
    await expect(dialog).toContainText("いま 2 枚");
    const photos = dialog.getByRole("list", { name: "入っている写真" }).getByRole("img");
    await expect(photos).toHaveCount(2);
    await expectPhotoShown(photos.first());
  });

  await test.step("タブレットの写真立てに、読み込み直さなくても出る", async () => {
    const shown = tile(tablet, "写真").getByRole("img", { name: /^写真（2 枚のうち/ });
    expect(await expectPhotoShown(shown)).toEqual({ width: 640, height: 480 });
  });

  await test.step("替える間隔を、変えられる", async () => {
    await dialog.getByLabel("写真を替える間隔").selectOption({ label: "10 秒" });
    await expect(admin.getByText("写真を替える間隔を変えました")).toBeVisible();
    await expect(dialog.getByLabel("写真を替える間隔")).toHaveValue("10");
  });

  await test.step("写真ごとの削除のボタンは無い。「選んで削除」で写真を押して選び、やめれば何も消えない", async () => {
    await expect(dialog.getByRole("button", { name: /削除$/ })).toHaveCount(1);
    await dialog.getByRole("button", { name: "選んで削除" }).click();
    // 選ぶまでは、削除できない。追加もできない（する事を 1 つにする）
    await expect(dialog.getByRole("button", { name: "削除", exact: true })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "写真を追加" })).toHaveCount(0);
    const first = dialog.getByRole("button", { name: "写真 1", exact: true });
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(dialog).toContainText("1 枚を選んでいます");
    // もう 1 度押すと、選ぶのをやめる
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "false");
    await first.click();
    await dialog.getByRole("button", { name: "やめる" }).click();
    await expect(dialog).toContainText("いま 2 枚");
    await expect(dialog.getByRole("button", { name: "写真 1", exact: true })).toHaveCount(0);
  });

  await test.step("選んだ写真を、まとめて削除すると、写真立てからも消える", async () => {
    await dialog.getByRole("button", { name: "選んで削除" }).click();
    await dialog.getByRole("button", { name: "写真 1", exact: true }).click();
    await dialog.getByRole("button", { name: "写真 2", exact: true }).click();
    await dialog.getByRole("button", { name: "2 枚を削除" }).click();
    await expect(admin.getByText("写真を 2 枚、削除しました")).toBeVisible();
    await expect(dialog).toContainText("まだ写真がありません。");
    await expect(dialog.getByRole("button", { name: "写真を追加" })).toBeVisible();
    await expect(tile(tablet, "写真")).toContainText("写真は、まだありません", SOON);
  });
});

test("押した時に、小さな音が鳴る。タブレットは、端末の設定で切れる", async ({ browser }) => {
  const admin = await openPage(browser, "desktop");
  await admin.addInitScript(COUNT_TONES);
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    { prepare: (page) => page.addInitScript(COUNT_TONES) },
  );

  await test.step("行き先やボタンを押すと、鳴る。押せない所では、鳴らない", async () => {
    await forgetTones(tablet);
    await openRoom(tablet, TABLET.room);
    await expect.poll(() => tones(tablet)).toBeGreaterThan(0);
    await forgetTones(tablet);
    await roomHeading(tablet, TABLET.room).click();
    await tablet.waitForTimeout(300);
    expect(await tones(tablet)).toBe(0);

    await forgetTones(admin);
    await openManage(admin);
    await expect.poll(() => tones(admin)).toBeGreaterThan(0);
  });

  await test.step("「端末の変更」で切ると、そのタブレットでは鳴らなくなる", async () => {
    await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
    const dialog = admin.getByRole("dialog", { name: "端末の変更" });
    const tap = dialog.getByRole("switch", { name: "押した時に、音を鳴らす" });
    await expect(tap).toBeChecked();
    const refreshed = tablet.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/devices",
    );
    await tap.uncheck();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog).toHaveCount(0);
    await refreshed;
    await tablet.waitForTimeout(300);

    await forgetTones(tablet);
    await openHome(tablet);
    await openRoom(tablet, TABLET.room);
    await tablet.waitForTimeout(300);
    expect(await tones(tablet)).toBe(0);

    // 開き直しても、切ったまま
    await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
    await expect(tap).not.toBeChecked();
  });
});

test("緊急地震速報を受けると、タブレットの画面が赤くなって、音が鳴る。取り消し・地震情報も届く。人の画面には、どれも出ない", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    { prepare: (page) => page.addInitScript(COUNT_TONES) },
  );

  await test.step("地震の知らせは、天気やニュースとは別の画面で決める。警報の代わりにはならない、と書いてある", async () => {
    // 「天気・ニュース」には、地震の事は無い
    const other = await openHomeDialog(admin, "天気・ニュース");
    await expect(other.getByLabel("緊急地震速報")).toHaveCount(0);
    await other.getByRole("button", { name: "やめる" }).click();

    const dialog = await openHomeDialog(admin, "地震の知らせを決める");
    await expect(dialog).toContainText(
      "スマホやテレビの緊急地震速報の代わりには、しないでください。",
    );
    await expect(dialog.getByLabel("緊急地震速報", { exact: true })).toHaveValue("off");
    await dialog
      .getByLabel("緊急地震速報", { exact: true })
      .selectOption({ label: "選んだ都道府県の物だけ、受ける" });
    // 都道府県で絞るには、都道府県が要る（天気予報の場所とは、別に選ぶ）
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog).toContainText("都道府県を選んでください。");
    await dialog.getByLabel("都道府県").selectOption({ label: "千葉県" });
    await dialog.getByLabel("地震情報（起きた地震の震度）").selectOption({ label: "震度 3 から" });
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("地震の知らせを保存しました")).toBeVisible();
    await expectQuakeFeedOpen();
    // 天気予報の場所は、選んでいないまま
    await openHome(admin);
    await expect(tile(admin, "天気予報")).toContainText("天気予報は、まだ出していません");
  });

  const event = `e2e-${Date.now()}`;

  await test.step("ほかの都道府県だけの速報は、出さない。家のある都道府県が入っていると、出る", async () => {
    await forgetTones(tablet);
    await sendQuake(
      eew({
        eventId: `${event}-far`,
        hypocenter: "大阪府北部",
        areas: [{ pref: "大阪", name: "大阪府北部", scaleFrom: 50, scaleTo: 50 }],
      }),
    );
    await sendQuake(
      eew({
        eventId: event,
        areas: [
          { pref: "茨城", name: "茨城県南部", scaleFrom: 40, scaleTo: 45 },
          { pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 99 },
        ],
      }),
    );
    {
      const screen = eewScreen(tablet);
      await expect(screen).toBeVisible(SOON);
      await expect(screen).toContainText("強い揺れに、警戒してください");
      await expect(screen).toContainText("千葉県北東部　震度 5 弱 程度以上");
      await expect(screen).toContainText("震源: 千葉県東方沖");
      const areas = screen.getByRole("list", { name: "強い揺れが予想される地域" });
      // 家のある都道府県の地域が、先
      // この家のある地域には、「ここ」の印が付く
      await expect(areas.getByRole("listitem")).toHaveText([/^ここ\s*千葉県北東部$/, "茨城県南部"]);
      await expect(screen).not.toContainText("大阪");
      await expect(screen).toContainText("P2P地震情報");
    }
    // 音が鳴っている（その場で作る、くり返しの音）
    await expect.poll(() => tones(tablet)).toBeGreaterThan(0);
    // 速報は、タブレットだけ。スマホやパソコンで開いている画面には、出ない
    await expect(eewScreen(admin)).toHaveCount(0);
  });

  await test.step("取り消しが届くと、そのことを言う。閉じると、元の画面に戻る", async () => {
    await sendQuake(eew({ eventId: event, cancelled: true }));
    await expect(eewScreen(tablet)).toContainText(
      "さきほどの緊急地震速報は、取り消されました。",
      SOON,
    );
    await expect(eewScreen(tablet)).not.toContainText("警戒してください");
    await eewScreen(tablet).getByRole("button", { name: "閉じる" }).click();
    await expect(eewScreen(tablet)).toHaveCount(0);
    await expect(tile(tablet, "時計")).toBeVisible();
    await expect(eewScreen(admin)).toHaveCount(0);
  });

  await test.step("地震情報は、決めた震度から、画面の上に出る。小さい揺れは、出さない", async () => {
    await sendQuake(
      quakeInfo({
        hypocenter: "茨城県沖",
        magnitude: 3.9,
        maxScale: 30,
        points: [{ pref: "千葉県", scale: 20 }],
      }),
    );
    await sendQuake(
      quakeInfo({
        hypocenter: "千葉県東方沖",
        magnitude: 6.1,
        maxScale: 50,
        points: [
          { pref: "千葉県", scale: 30 },
          { pref: "千葉県", scale: 40 },
          { pref: "茨城県", scale: 50 },
        ],
      }),
    );
    const banner = tablet.getByRole("status").filter({ hasText: "地震情報" });
    await expect(banner).toContainText("千葉県東方沖で地震がありました", SOON);
    await expect(banner).toContainText("千葉は 震度 4・最大 震度 5 強・マグニチュード 6.1");
    await expect(banner).toContainText("この地震による津波の心配は、ありません。");
    await expect(banner).not.toContainText("茨城県沖");
    // 地震情報も、タブレットだけ。スマホやパソコンで開いている画面には、出ない
    await expect(admin.getByRole("button", { name: "地震情報を閉じる" })).toHaveCount(0);
    // 下の画面は、そのまま使える
    await openRoom(tablet, TABLET.room);
    await tablet.getByRole("button", { name: "地震情報を閉じる" }).click();
    await expect(banner).toHaveCount(0);
  });

  await test.step("「受けない」に戻すと、出なくなる", async () => {
    const dialog = await openHomeDialog(admin, "地震の知らせを決める");
    await expect(dialog.getByLabel("都道府県")).toHaveValue("chiba");
    await dialog.getByLabel("緊急地震速報", { exact: true }).selectOption({ label: "受けない" });
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog).toHaveCount(0);
    await sendQuake(
      eew({
        eventId: `${event}-off`,
        areas: [{ pref: "千葉", name: "千葉県南部", scaleFrom: 50, scaleTo: 55 }],
      }),
    );
    await tablet.waitForTimeout(1_500);
    await expect(eewScreen(tablet)).toHaveCount(0);
  });
});

test("管理者は、緊急地震速報の音を、聞き比べて選べる。自分で入れた音があれば、その音が鳴る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await admin.addInitScript(HEAR_SOUNDS);
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    { prepare: (page) => page.addInitScript(HEAR_SOUNDS) },
  );
  const BUZZER = "ブザー（強く短い音）";
  const FIRST = "ピポッ（高い 2 つの音）";
  const OWN = "自分で入れた音";
  /** 速報を 1 つ送り、タブレットで鳴った音を返す。画面は閉じる。 */
  const ring = async (id: string) => {
    await forgetHeard(tablet);
    await sendQuake(
      eew({
        eventId: `${id}-${Date.now()}`,
        areas: [{ pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 50 }],
      }),
    );
    await expect(eewScreen(tablet)).toBeVisible(SOON);
    await expect.poll(async () => (await heard(tablet)).length).toBeGreaterThan(0);
    const sounds = await heard(tablet);
    await eewScreen(tablet).getByRole("button", { name: "閉じる" }).click();
    await expect(eewScreen(tablet)).toHaveCount(0);
    // 速報は、タブレットだけ（管理者の画面には、出ない）
    await expect(eewScreen(admin)).toHaveCount(0);
    return sounds;
  };
  /** 保存して、タブレットが、新しい設定を取り直すまで待つ。 */
  const saveAndWait = async (dialog: Locator) => {
    const refetched = tablet.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/home" && response.request().method() === "GET",
    );
    await dialog.getByRole("button", { name: "保存する" }).click();
    // 前の知らせが、まだ出ていることがある
    await expect(admin.getByText("地震の知らせを保存しました").last()).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await refetched;
  };

  await test.step("初めの音が選んである。「聞く」で、この画面だけで鳴る（家じゅうには、鳴らない）", async () => {
    const dialog = await openHomeDialog(admin, "地震の知らせを決める");
    // comu の音 4 つと、自分で入れた音
    await expect(dialog.getByRole("radio")).toHaveCount(5);
    await expect(dialog.getByRole("radio", { name: FIRST })).toBeChecked();
    await expect(dialog).toContainText("まだ入っていません");
    // 決まった報知音は入っていないこと・自分で入れられることを、書いてある
    await expect(dialog).toContainText(
      "権利を持つ所への申し込みが要るので、comu には入っていません",
    );

    await forgetHeard(admin);
    await forgetHeard(tablet);
    await dialog.getByRole("button", { name: `「${BUZZER}」を聞く` }).click();
    const stop = dialog.getByRole("button", { name: `「${BUZZER}」を止める` });
    await expect(stop).toBeVisible();
    await expect
      .poll(async () => (await heard(admin)).filter((sound) => sound.kind === "tone"))
      .toContainEqual({ kind: "tone", wave: "square", hz: 520 });
    await stop.click();
    await expect(dialog.getByRole("button", { name: `「${BUZZER}」を聞く` })).toBeVisible();
    // ほかの音を聞くと、その音に替わる。しばらくすると、ひとりでに止まる
    await forgetHeard(admin);
    await dialog.getByRole("button", { name: `「${FIRST}」を聞く` }).click();
    await expect
      .poll(async () => (await heard(admin)).some((s) => s.kind === "tone" && s.wave === "sine"))
      .toBe(true);
    await expect(dialog.getByRole("button", { name: `「${FIRST}」を聞く` })).toBeVisible({
      timeout: 8_000,
    });
    expect(await heard(tablet)).toEqual([]);
  });

  await test.step("地震が来た時の画面を、試しに出せる。この画面だけに出て、選びかけの音が鳴る", async () => {
    const dialog = admin.getByRole("dialog", { name: "地震の知らせを決める" });
    await dialog.getByRole("radio", { name: BUZZER }).check();
    await dialog
      .getByLabel("緊急地震速報", { exact: true })
      .selectOption({ label: "選んだ都道府県の物だけ、受ける" });
    await dialog.getByLabel("都道府県").selectOption({ label: "千葉県" });

    // 速報: 赤い画面が、いちばん前に出る。試しだと、書いてある
    await forgetHeard(admin);
    await dialog.getByRole("button", { name: "緊急地震速報を試す" }).click();
    const screen = eewScreen(admin);
    await expect(screen).toBeVisible();
    await expect(screen).toContainText("これは、試しの表示です。地震は、起きていません。");
    await expect(screen).toContainText("強い揺れに、警戒してください");
    await expect(screen).toContainText("千葉（試し）　震度 5 弱 から 5 強");
    await expect
      .poll(async () => (await heard(admin)).some((s) => s.kind === "tone" && s.wave === "square"))
      .toBe(true);
    await screen.getByRole("button", { name: "閉じる" }).click();
    await expect(screen).toHaveCount(0);
    // 元の画面に戻る。選びかけの物は、そのまま
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("radio", { name: BUZZER })).toBeChecked();

    // 地震情報: 設定の画面は、いったん引っ込み、上の帯の下に、知らせが出る
    await dialog.getByRole("button", { name: "地震情報を試す" }).click();
    // （設定の画面の注意書きにも「地震情報」とあるので、帯は、試しの言葉で見分ける）
    const banner = admin.getByRole("status").filter({ hasText: "これは、試しの表示です" });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("これは、試しの表示です。地震は、起きていません。");
    await expect(banner).toContainText("試しの震源で地震がありました");
    await expect(banner).toContainText("千葉は 震度 4");
    await expect(dialog).toBeHidden();
    await admin.getByRole("button", { name: "地震情報を閉じる" }).click();
    await expect(banner).toHaveCount(0);
    await expect(admin.getByRole("button", { name: "地震情報を閉じる" })).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("都道府県")).toHaveValue("chiba");

    // 家じゅうには、出ない・鳴らない
    await expect(eewScreen(tablet)).toHaveCount(0);
    await expect(tablet.getByRole("status").filter({ hasText: "地震情報" })).toHaveCount(0);
    expect(await heard(tablet)).toEqual([]);
  });

  await test.step("選んで保存すると、家じゅうの速報の音が、その音になる", async () => {
    const dialog = admin.getByRole("dialog", { name: "地震の知らせを決める" });
    await saveAndWait(dialog);
    await expectQuakeFeedOpen();
    const sounds = await ring("buzzer");
    expect(sounds.every((s) => s.kind === "tone" && s.wave === "square" && s.hz === 520)).toBe(
      true,
    );
  });

  await test.step("音のファイルを入れると、「自分で入れた音」を選べる。保存すると、その音が、くり返し鳴る", async () => {
    const dialog = await openHomeDialog(admin, "地震の知らせを決める");
    await expect(dialog.getByRole("radio", { name: BUZZER })).toBeChecked();
    // ファイルを入れずに選んで保存しようとすると、止める
    await dialog.getByRole("radio", { name: OWN }).check();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog.getByRole("alert")).toContainText("音のファイルを入れてください。");
    // 開けないファイルは、断る
    let chooser = admin.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "音のファイルを入れる" }).click();
    await (await chooser).setFiles({
      name: "memo.mp3",
      mimeType: "audio/mpeg",
      buffer: Buffer.from("これは音ではない"),
    });
    await expect(dialog.getByRole("alert")).toContainText("この音は開けませんでした。");
    await dialog.getByRole("radio", { name: BUZZER }).check();

    chooser = admin.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "音のファイルを入れる" }).click();
    await (await chooser).setFiles({
      name: "alarm.wav",
      mimeType: "audio/wav",
      buffer: makeWav(0.5),
    });
    await expect(admin.getByText("音のファイルを入れました")).toBeVisible();
    await expect(dialog).toContainText("ファイルが入っています");
    // 入れると、「自分で入れた音」が選ばれる。聞いて確かめられる
    await expect(dialog.getByRole("radio", { name: OWN })).toBeChecked();
    await forgetHeard(admin);
    await dialog.getByRole("button", { name: `「${OWN}」を聞く` }).click();
    await expect.poll(() => heard(admin)).toContainEqual({ kind: "file", seconds: 0.5 });
    await dialog.getByRole("button", { name: `「${OWN}」を止める` }).click();

    // 保存するまでは、前に選んだ音のまま
    const before = await ring("not-yet");
    expect(before.every((sound) => sound.kind === "tone")).toBe(true);
    await saveAndWait(dialog);
    // タブレットが、入れた音を取って来てから、速報を送る
    await expect
      .poll(async () => {
        const sounds = await ring("custom");
        return sounds.some((sound) => sound.kind === "file" && sound.seconds === 0.5);
      })
      .toBe(true);
  });

  await test.step("入れた音を外すと、comu の音に戻る", async () => {
    const dialog = await openHomeDialog(admin, "地震の知らせを決める");
    await expect(dialog.getByRole("radio", { name: OWN })).toBeChecked();
    await dialog.getByRole("button", { name: "入れた音を外す" }).click();
    await expect(admin.getByText("入れた音を外しました")).toBeVisible();
    await expect(dialog).toContainText("まだ入っていません");
    await expect(dialog.getByRole("button", { name: `「${OWN}」を聞く` })).toHaveCount(0);
    await expect(dialog.getByRole("radio", { name: FIRST })).toBeChecked();
    await saveAndWait(dialog);
    await expect
      .poll(async () => {
        const sounds = await ring("back");
        return sounds.every((s) => s.kind === "tone" && s.wave === "sine");
      })
      .toBe(true);
  });
});

test("家族の利用者には、ホームの設定は出ない。api も断る", async ({ page }) => {
  await login(page, "member");
  await expect(places(page).getByRole("button", { name: "管理" })).toHaveCount(0);
  await expect(tile(page, "写真")).toContainText("管理者が写真を入れると、ここに順に出ます。");
  const origin = new URL(page.url()).origin;
  const refused = await page.request.patch("/api/home/settings", {
    headers: { Origin: origin },
    data: { quakeScope: "all" },
  });
  expect(refused.status()).toBe(403);
  const layout = await page.request.put("/api/home/layout", {
    headers: { Origin: origin },
    data: { layout: [] },
  });
  expect(layout.status()).toBe(403);
});
