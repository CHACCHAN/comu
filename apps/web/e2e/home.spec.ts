// タブレットのホーム（家の入口の画面。掲示板）: 時計・天気予報・ニュース・写真・いまの様子。配置と中身は、管理者が決める。
// スマホ・パソコン（クライアント）のホームは、すぐ呼べる一覧で、掲示板は出さない（client-home.spec.ts）。
// 天気予報は、画面が api に尋ねた所で代える（home-support.ts）。ニュースは、作り物の HA の feedreader から、api を通して届ける。
import { fakeLayout } from "@comu/fake-llm";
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
  limitQuakeListeners,
  mockOutside,
  publishFeed,
  quakeInfo,
  quakeListeners,
  seedHomeSettings,
  sendQuake,
  tones,
} from "./home-support";
import { FAKE_HOME_ASSISTANT, FAKE_LLM, MEDIA_BROWSER_ARGS, ORIGIN } from "./stack/env";
import {
  callButton,
  closeDialog,
  drawPng,
  expect,
  expectNoManage,
  expectPhotoShown,
  fakeLlmRequests,
  login,
  makeWav,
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
  setFakeLlmReply,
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

/** 管理の「キオスクのホーム」（と「地震の知らせ」）の行と、開くダイアログの名前。クライアントのホームと取り違えないように、ホームの物は、名前に「キオスク」が入る。 */
const HOME_DIALOGS = {
  配置を変える: "キオスクのホームの配置",
  "天気・ニュース": "キオスクの天気・ニュース",
  写真を入れる: "キオスクのホームの写真",
  地震の知らせを決める: "地震の知らせを決める",
} as const;

/** 管理の「キオスクのホーム」「地震の知らせ」の行から、ダイアログを開く。 */
async function openHomeDialog(admin: Page, row: keyof typeof HOME_DIALOGS) {
  await openManage(admin);
  const cell = admin.getByRole("heading", { name: "キオスクのホーム", exact: true });
  await expect(cell).toBeVisible();
  await admin.getByRole("button", { name: row }).click();
  const dialog = admin.getByRole("dialog", { name: HOME_DIALOGS[row], exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("タブレットのホームは、送らずに全部が見える。スマホ・パソコンのホームには、掲示板を出さない", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(browser, admin, { name: TABLET.name, room });

  await test.step("タブレットは、ホームから始まる。時計・天気予報・ニュース・写真・いまの様子が、1 画面に収まる。時計の面に、どの部屋の端末かが出る", async () => {
    await expect(places(tablet).getByRole("button", { name: "ホーム" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(tile(tablet, "時計")).toContainText(TABLET.room);
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(tablet, name)).toBeInViewport({ ratio: 1 });
    }
    await expect(nowTile(tablet)).toBeInViewport();
    await expectNoScroll(tablet);
  });

  await test.step("選ぶまでは、天気予報もニュースも出さない（家の外には、何も尋ねない）", async () => {
    await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません");
    // タブレットからは変えられないので、管理の案内ではなく、待つように言う
    await expect(tile(tablet, "天気予報")).toContainText("管理者が天気を選ぶと、ここに出ます。");
    await expect(tile(tablet, "ニュース")).toContainText("ニュースは、まだ出していません");
    await expect(tile(tablet, "写真")).toContainText("写真は、まだありません");
    await expect(tile(tablet, "写真")).toContainText("管理者が写真を入れると、ここに順に出ます。");
  });

  await test.step("文字サイズを「大」にしても、収まったまま", async () => {
    await (await openMore(tablet)).getByRole("radio", { name: "大" }).check();
    await closeDialog(tablet);
    await expectNoScroll(tablet);
    for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
      await expect(tile(tablet, name)).toBeInViewport({ ratio: 1 });
    }
  });

  await test.step("パソコンとスマホのホームは、すぐ呼べる一覧。掲示板（時計・天気予報・ニュース・写真）は出ない", async () => {
    const phone = await openPage(browser, "phone");
    await login(phone, "member");
    for (const page of [admin, phone]) {
      await openHome(page);
      await expect(callButton(page, TABLET.name)).toBeVisible();
      for (const name of ["時計", "天気予報", "ニュース", "写真"]) {
        await expect(tile(page, name)).toHaveCount(0);
      }
      await expect(nowTile(page)).toHaveCount(0);
    }
    // 横には、はみ出さない
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

test("管理者が、Home Assistant の天気とニュースのフィードを選ぶと、タブレットのホームに、天気予報とニュースが出る", async ({
  page: admin,
  browser,
}) => {
  const askedByAdmin = await mockOutside(admin, { realNews: true });
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  let askedByTablet = { weather: 0, news: 0 };
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    {
      prepare: async (page) => {
        askedByTablet = await mockOutside(page, { realNews: true });
      },
    },
  );
  await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません");
  expect(askedByAdmin).toEqual({ weather: 0, news: 0 });
  expect(askedByTablet).toEqual({ weather: 0, news: 0 });

  await test.step("Home Assistant にある天気と、ニュースのフィードを選んで、保存する", async () => {
    const dialog = await openHomeDialog(admin, "天気・ニュース");
    const source = dialog.getByLabel("天気の出どころ");
    await expect(source).toHaveValue("none");
    // HA にある天気が並ぶ。HA で使えない物は、そう言う
    await expect(source.getByRole("option")).toHaveText([
      "選ばない（天気予報を出さない）",
      "千葉",
      "庭の観測所（いまは使えません）",
    ]);
    await source.selectOption({ label: "千葉" });
    // ニュースは、HA にあるフィード（feedreader）が並ぶ
    const feeds = dialog.getByRole("group", { name: "ニュースのフィード" });
    await expect(feeds.getByRole("checkbox")).toHaveCount(3);
    await dialog.getByRole("checkbox", { name: "主なニュース" }).check();
    await dialog.getByRole("checkbox", { name: "スポーツ" }).check();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("キオスクのホームに出す物を保存しました")).toBeVisible();
  });

  await test.step("ニュースは、HA から見出しが届くまでは、まだ届いていないと言う。届くと、読み込み直さなくても出る", async () => {
    const news = tile(tablet, "ニュース");
    await expect(news).toContainText("見出しは、まだ届いていません", SOON);
    await publishFeed("event.top_news", [
      {
        title: "駅前の図書館が、あす開館 - まちの新聞",
        source: "まちの新聞",
        summary:
          '<ol><li><a href="https://news.example.test/a">駅前の図書館が、あす開館</a>&nbsp;&nbsp;<font color="#6f6f6f">まちの新聞</font></li><li><a href="https://news.example.test/b">新しい図書館、あす午前 9 時に開館</a>&nbsp;&nbsp;<font color="#6f6f6f">ひがし放送</font></li></ol>',
        published: new Date(Date.now() - 30 * 60_000).toISOString(),
      },
    ]);
    await publishFeed("event.sports_news", [
      { title: "地元の高校が、全国大会へ", source: "スポーツ通信" },
    ]);
    // 選んでいないフィードの記事は、出ない
    await publishFeed("event.world_news", [{ title: "遠い国の選挙" }]);
    await expect(news).toContainText("駅前の図書館が、あす開館", SOON);
    await expect(news).toContainText("主なニュース・まちの新聞");
    await expect(news.getByRole("list", { name: "続きの見出し" })).toContainText(
      "地元の高校が、全国大会へ",
    );
    await expect(news).not.toContainText("遠い国の選挙");
  });

  await test.step("タブレットのホームに、天気予報も、読み込み直さなくても出る", async () => {
    const weather = tile(tablet, "天気予報");
    // 見出しの右に、どこの天気か
    await expect(weather.getByRole("heading", { name: "天気予報" })).toBeVisible();
    await expect(weather).toContainText("千葉", SOON);
    await expect(weather).toContainText("いまの気温 18°");
    // きょうの最高・最低（「20° / 11°」。読み上げでは「最高」「最低」と言う）と、雨の確率
    await expect(weather).toContainText("最高 20° / 最低 11°");
    await expect(weather).toContainText("雨 10%");
    await expect(weather.getByRole("list", { name: "これからの予報" })).toContainText("あす");
  });

  await test.step("管理者の画面は、家の外には尋ねない（掲示板が無い）。開き直すと、選んだ物が入っている", async () => {
    await openHome(admin);
    await admin.reload();
    await expect(admin.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
    expect(askedByAdmin).toEqual({ weather: 0, news: 0 });

    const dialog = await openHomeDialog(admin, "天気・ニュース");
    await expect(dialog.getByLabel("天気の出どころ")).toHaveValue("weather.chiba");
    await expect(dialog.getByRole("checkbox", { name: "主なニュース" })).toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: "スポーツ" })).toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: "国際" })).not.toBeChecked();
  });

  await test.step("選ぶのをやめると、出なくなる", async () => {
    const dialog = admin.getByRole("dialog", { name: HOME_DIALOGS["天気・ニュース"], exact: true });
    await dialog
      .getByLabel("天気の出どころ")
      .selectOption({ label: "選ばない（天気予報を出さない）" });
    await dialog.getByRole("checkbox", { name: "主なニュース" }).uncheck();
    await dialog.getByRole("checkbox", { name: "スポーツ" }).uncheck();
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません", SOON);
    await expect(tile(tablet, "ニュース")).toContainText("ニュースは、まだ出していません");
  });
});

test("管理者は、ホームの配置を、つかんで動かせる。大きさも変えられ、タブレットの画面が、その配置になる", async ({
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

  const dialog = await openHomeDialog(admin, "配置を変える");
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
    await expect(admin.getByText("キオスクのホームの配置を保存しました")).toBeVisible();
    await expect
      .poll(
        async () => (await boxOf(tile(tablet, "時計"))).x - (await boxOf(tile(tablet, "写真"))).x,
        SOON,
      )
      .toBeGreaterThan(0);
    await expectNoScroll(tablet);
  });

  await test.step("「初めの配置に戻す」で、元の並びに戻せる", async () => {
    const again = await openHomeDialog(admin, "配置を変える");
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

/** 作り物の LLM が返す、ホームの配置の案（`@comu/fake-llm` の `fakeLayout`）。 */
type FakeLayout = ReturnType<typeof fakeLayout>;
/** ホームに置ける物の名前（盤の上と、タブレットのホームで同じ）。 */
const WIDGET_NAMES = {
  clock: "時計",
  weather: "天気予報",
  news: "ニュース",
  photos: "写真",
  now: "いまの様子",
} as const;
/** 盤の上の物の、読み上げの名前（場所の言い方は、盤の下の 1 行と同じ）。 */
const pieceName = (widget: FakeLayout[number]) =>
  `${WIDGET_NAMES[widget.kind]}（左から ${widget.x + 1}・上から ${widget.y + 1}、幅 ${widget.w}・高さ ${widget.h}）。矢印のキーで動かせます`;

/**
 * タブレットのホームが、その配置になっている: 面どうしの左右・上下と、幅・高さの大小が、配置と同じ。
 * 「いまの様子」は、面ではなく見出しで出るので、比べない。
 */
async function expectHomeArrangement(tablet: Page, layout: FakeLayout): Promise<void> {
  const tiles = layout.filter((widget) => widget.kind !== "now");
  const sign = (difference: number) => (Math.abs(difference) < 4 ? 0 : Math.sign(difference));
  await expect
    .poll(async () => {
      const boxes = await Promise.all(
        tiles.map((widget) => tile(tablet, WIDGET_NAMES[widget.kind]).boundingBox()),
      );
      const wrong: string[] = [];
      for (const [i, a] of tiles.entries()) {
        for (const [j, b] of tiles.entries()) {
          const boxA = boxes[i];
          const boxB = boxes[j];
          if (j <= i) continue;
          if (!boxA || !boxB) return ["見えない面がある"];
          const pair = `${a.kind}・${b.kind}`;
          if (sign(boxA.x - boxB.x) !== Math.sign(a.x - b.x)) wrong.push(`${pair} の左右`);
          if (sign(boxA.y - boxB.y) !== Math.sign(a.y - b.y)) wrong.push(`${pair} の上下`);
          if (sign(boxA.width - boxB.width) !== Math.sign(a.w - b.w)) wrong.push(`${pair} の幅`);
          if (sign(boxA.height - boxB.height) !== Math.sign(a.h - b.h))
            wrong.push(`${pair} の高さ`);
        }
      }
      return wrong;
    }, SOON)
    .toEqual([]);
}

test("管理者は、LLM に、ホームの配置の案を作らせ、選んだ案を盤に置いて保存できる。希望も伝えられる", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  const tablet = await openTablet(browser, admin, { name: TABLET.name, room });
  await setFakeLlmReply("layouts");

  const dialog = await openHomeDialog(admin, "配置を変える");
  // 開いただけでは、頼まない（頼むたびに、LLM の費用がかかる）
  expect(await fakeLlmRequests()).toHaveLength(0);
  await dialog.getByRole("button", { name: "配置の案を作る", exact: true }).click();
  const proposing = admin.getByRole("dialog", { name: "配置の案を作る" });
  const choices = proposing.getByRole("radiogroup", { name: "配置の案" });

  await test.step("案が 3 つ並び、1 つ目が選んである。api が、案ごとに頼んでいる", async () => {
    await expect(choices.getByRole("radio")).toHaveCount(3);
    await expect(choices.getByRole("radio", { name: "案 1" })).toBeChecked();
    // 案の中身（物の名前と場所）は、読み上げでも分かる
    await expect(choices.getByRole("radio", { name: "案 1" })).toHaveAccessibleDescription(
      /写真（左から \d+・上から \d+、幅 \d+・高さ \d+）/,
    );
    const asked = await fakeLlmRequests();
    expect(asked).toHaveLength(3);
    for (const request of asked) {
      // モデルと鍵は、api が付ける
      expect(request.model).toBe(FAKE_LLM.model);
      expect(request.authorization).toMatch(/^Bearer /);
      expect(request.messages.at(-1)?.content).not.toContain("希望");
    }
  });

  await test.step("希望を書いて作り直すと、希望が LLM に届く", async () => {
    await proposing.getByLabel("どんな配置にしますか").fill("写真を大きく");
    await proposing.getByRole("button", { name: "作り直す" }).click();
    await expect.poll(async () => (await fakeLlmRequests()).length).toBe(6);
    for (const request of (await fakeLlmRequests()).slice(3)) {
      expect(request.messages.at(-1)?.content).toContain("希望: 写真を大きく");
    }
    await expect(choices.getByRole("radio")).toHaveCount(3);
  });

  let chosen: FakeLayout = [];
  await test.step("案を選ぶと、盤に置かれる。保存するまで、家の画面は変わらない", async () => {
    await choices.getByRole("radio", { name: "案 2" }).check();
    await proposing.getByRole("button", { name: "これにする" }).click();
    await expect(dialog.getByRole("status")).toHaveText(
      "案 2 を、盤に置きました（保存するまで、家の画面は変わりません）",
    );
    // 盤に置かれたのは、作り物の LLM が返した配置の 1 つ（どれが「案 2」になるかは、頼みの届いた順で決まる）
    const board = dialog.getByRole("group", { name: "ホームの配置" });
    const placed = await board
      .getByRole("button", { name: /矢印のキーで動かせます$/ })
      .evaluateAll((pieces) => pieces.map((piece) => piece.getAttribute("aria-label")));
    chosen =
      [0, 1, 2]
        .map(fakeLayout)
        .find(
          (layout) =>
            layout.length === placed.length &&
            layout.every((widget) => placed.includes(pieceName(widget))),
        ) ?? [];
    expect(chosen).toHaveLength(5);
    // タブレットは、まだ初めの配置（時計が、写真の左）
    expect((await boxOf(tile(tablet, "時計"))).x).toBeLessThan(
      (await boxOf(tile(tablet, "写真"))).x,
    );
  });

  await test.step("保存すると、タブレットのホームが、選んだ案の配置になる", async () => {
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("キオスクのホームの配置を保存しました")).toBeVisible();
    await expectHomeArrangement(tablet, chosen);
    await expectNoScroll(tablet);
  });
});

test("配置の案ができなかった時は、訳を言い、作り直せる。戻れば、盤は元のまま", async ({
  page: admin,
}) => {
  await login(admin, "admin");
  // LLM が失敗する
  await setFakeLlmReply("error");
  const dialog = await openHomeDialog(admin, "配置を変える");
  await dialog.getByRole("button", { name: "配置の案を作る", exact: true }).click();
  const proposing = admin.getByRole("dialog", { name: "配置の案を作る" });
  await expect(
    proposing.getByText("配置の案を作れませんでした。サーバーの、LLM の設定を確かめてください。"),
  ).toBeVisible();
  await expect(proposing.getByRole("radiogroup", { name: "配置の案" })).toHaveCount(0);
  await expect(proposing.getByRole("button", { name: "これにする" })).toHaveCount(0);

  // 決まりに合わない配置（重なっている）しか返ってこない
  await setFakeLlmReply("bad-layouts");
  await proposing.getByRole("button", { name: "作り直す" }).click();
  await expect(proposing.getByText("使える配置の案が、できませんでした。")).toBeVisible();
  await expect(proposing.getByRole("button", { name: "これにする" })).toHaveCount(0);

  // 戻ると、盤は元のまま
  await proposing.getByRole("button", { name: "戻る" }).click();
  await expect(
    dialog.getByRole("group", { name: "ホームの配置" }).getByRole("button", { name: /^時計（/ }),
  ).toHaveAccessibleName(/左から 1・上から 1、幅 4・高さ 3/);
  await expect(dialog.getByRole("status")).toHaveText("");
});

test("LLM の接続先が無い時は、「配置の案を作る」を出さない", async ({ page: admin }) => {
  // api が「使えない」と答える（接続先を入れていないサーバーと同じ）
  let asked = false;
  await admin.route("**/api/llm", (route) => {
    asked = true;
    return route.fulfill({ json: { llm: { available: false } } });
  });
  await login(admin, "admin");
  const dialog = await openHomeDialog(admin, "配置を変える");
  await expect.poll(() => asked).toBe(true);
  await expect(dialog.getByRole("group", { name: "ホームの配置" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "配置の案を作る" })).toHaveCount(0);
});

test("タブレットのホームの面を押すと、その面だけが、ホームいっぱいに広がる。行き先（レール）は、そのまま", async ({
  page: admin,
  browser,
}) => {
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  await seedHomeSettings(admin, {
    weatherSource: FAKE_HOME_ASSISTANT.weather.entityId,
    newsSources: ["event.top_news", "event.sports_news"],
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
  const tablet = await openTablet(
    browser,
    admin,
    { name: TABLET.name, room },
    { prepare: mockOutside },
  );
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
    await expect(tile(tablet, "天気予報")).toContainText("千葉");
    await tile(tablet, "天気予報").click();
    await expect(opened(tablet, "天気予報")).toBeVisible();
    for (const name of ["時計", "ニュース", "写真"]) {
      await expect(tile(tablet, name)).toBeHidden();
    }
    await expect(nowTile(tablet)).toBeHidden();
    await expectFills(tablet, "天気予報");
    await expectNoScroll(tablet);
    await expect(places(tablet)).toBeVisible();
    await expect(tile(tablet, "天気予報")).toContainText("Home Assistant の予報");
  });

  await test.step("広げた天気予報では、日を選んで、時間ごとの予報を見られる", async () => {
    const weather = tile(tablet, "天気予報");
    const days = weather.getByRole("radiogroup", { name: "日を選ぶ" });
    await expect(days.getByRole("radio")).toHaveCount(4);
    await expect(days.getByRole("radio", { name: "きょう" })).toBeChecked();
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
    await days.getByRole("radio", { name: "あす" }).check();
    await expect(days.getByRole("radio", { name: "あす" })).toBeChecked();
    const tomorrow = weather.getByRole("table", { name: "あすの、時間ごとの予報" });
    await expect(tomorrow.getByRole("columnheader")).toHaveCount(24);
    await expect(tomorrow.getByRole("columnheader").first()).toHaveText("0 時");
    await expect(tomorrow.getByRole("row", { name: /^気温/ })).toContainText("16°");
    await expect(tomorrow.getByRole("row", { name: /^雨の確率/ })).toContainText("80%");
    await expect(tomorrow.getByRole("row", { name: /^雨の量/ })).toContainText("1.2");
    await expect(tomorrow.getByRole("cell", { name: "弱い雨" }).first()).toBeAttached();
    await expect(weather).toContainText("あすの日の出 6:30・日の入り 16:28");
    // 広げたままで、画面は送らない。いまの気温から、表の下の行まで、送らずに見える
    await expectNoScroll(tablet);
    await expect(weather.getByText("晴れ", { exact: true }).first()).toBeInViewport({ ratio: 1 });
    await expect(tomorrow.getByRole("rowheader", { name: /^風/ })).toBeInViewport({ ratio: 1 });
    await expect(weather.getByText(/Home Assistant の予報/)).toBeInViewport({ ratio: 1 });
    await expect(places(tablet)).toBeInViewport();
  });

  await test.step("「ホームに戻る」で、元の配置に戻る", async () => {
    await back(tablet).click();
    await expectBoard(tablet);
    await expectNoScroll(tablet);
  });

  await test.step("ニュースを広げると、見出しの全部が並び、分野で絞れる", async () => {
    await tile(tablet, "ニュース").click();
    await expect(opened(tablet, "ニュース")).toBeVisible();
    await expectFills(tablet, "ニュース");
    const list = tile(tablet, "ニュース").getByRole("list", { name: "見出し", exact: true });
    const headlines = list.locator(":scope > li");
    await expect(headlines).toHaveCount(3);
    // 見出しの右に、出どころ
    await expect(tile(tablet, "ニュース")).toContainText("Home Assistant");
    const topics = tablet.getByRole("radiogroup", { name: "分野で絞る" });
    await expect(topics.getByRole("radio", { name: "すべて" })).toBeChecked();
    await topics.getByRole("radio", { name: "スポーツ" }).check();
    await expect(headlines).toHaveText([/地元の高校が、全国大会へ/]);
    await expect(headlines).toContainText(["スポーツ通信"]);
    await topics.getByRole("radio", { name: "主なニュース" }).check();
    await expect(headlines).toHaveCount(2);
    await topics.getByRole("radio", { name: "すべて" }).check();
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
    await expect(tile(tablet, "ニュース").getByRole("link")).toHaveCount(0);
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
    await tablet.keyboard.press("Escape");
    await expectBoard(tablet);
  });

  await test.step("写真を広げると、写真の全体が出て、前・次へ、自分で送れる", async () => {
    await tile(tablet, "写真").click();
    await expect(opened(tablet, "写真")).toBeVisible();
    await expectFills(tablet, "写真");
    const shown = tile(tablet, "写真").getByRole("img", { name: /^写真（3 枚のうち/ });
    await expect(shown).toHaveAccessibleName("写真（3 枚のうち 1 枚目）");
    await expect(tile(tablet, "写真")).toContainText("1 / 3");
    await tablet.getByRole("button", { name: "次の写真" }).click();
    await expect(tile(tablet, "写真")).toContainText("2 / 3");
    await expect(shown).toHaveAccessibleName("写真（3 枚のうち 2 枚目）");
    await tablet.getByRole("button", { name: "前の写真" }).click();
    await tablet.getByRole("button", { name: "前の写真" }).click();
    await expect(tile(tablet, "写真")).toContainText("3 / 3");
    await expectNoScroll(tablet);
    await back(tablet).click();
    await expectBoard(tablet);
  });

  await test.step("キーボードでも、広げられる（面の中の「…を広げる」）", async () => {
    await tablet.getByRole("button", { name: "時計を広げる" }).focus();
    await tablet.keyboard.press("Enter");
    await expect(opened(tablet, "時計")).toBeVisible();
    await expectFills(tablet, "時計");
    // 「ホームに戻る」から続けられ、戻ると、元いた所に戻る
    await expect(back(tablet)).toBeFocused();
    await tablet.keyboard.press("Escape");
    await expectBoard(tablet);
    await expect(tablet.getByRole("button", { name: "時計を広げる" })).toBeFocused();
  });

  await test.step("「いまの様子」の中のボタンは、その働きをする（面は広がらない）。ほかの所を押すと、広がる", async () => {
    await nowTile(tablet).click();
    await expect(opened(tablet, "いまの様子")).toBeVisible();
    await expect(tablet.getByText("つながっている端末")).toBeVisible();
    await back(tablet).click();
    await expectBoard(tablet);
  });

  await test.step("ほかの行き先へ行って戻ると、元の配置から始まる", async () => {
    await tile(tablet, "天気予報").click();
    await expect(opened(tablet, "天気予報")).toBeVisible();
    await openPeople(tablet);
    await openHome(tablet);
    await expectBoard(tablet);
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

test("キオスクでは、押した時に、小さな音が鳴る（端末の設定で切れる）。クライアントでは、鳴らない", async ({
  browser,
}) => {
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
  });

  await test.step("スマホ・パソコン（クライアント）では、押しても鳴らない", async () => {
    await forgetTones(admin);
    await openManage(admin);
    await admin.waitForTimeout(300);
    expect(await tones(admin)).toBe(0);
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
    // P2P地震情報（の作り物）へは、タブレットが直につなぐ。人の画面（管理者のパソコン）は、つながない
    await expectQuakeFeedOpen(1);
    // 天気予報の場所は、選んでいないまま
    await expect(tile(tablet, "天気予報")).toContainText("天気予報は、まだ出していません");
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
    // 受けない間は、タブレットも、家の外へ、つながない
    await expect.poll(quakeListeners).toBe(0);
  });
});

test("P2P地震情報につなげなかったタブレットにも、ほかのタブレットが受けた緊急地震速報が、api から届く", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const room = await seedRoom(admin, TABLET.room);
  // 本物は、同じ IP から 2 本までしか受けない。ここでは 1 本にして、2 台目を断らせる
  await limitQuakeListeners(1);
  const first = await openTablet(browser, admin, { name: TABLET.name, room });
  const second = await openTablet(browser, admin, { name: "台所のタブレット", room });
  await seedHomeSettings(admin, { quakeScope: "all" });
  await expectQuakeFeedOpen(1);

  await sendQuake(
    eew({
      eventId: `e2e-relay-${Date.now()}`,
      areas: [{ pref: "千葉", name: "千葉県北東部", scaleFrom: 45, scaleTo: 50 }],
    }),
  );
  for (const tablet of [first, second]) {
    await expect(eewScreen(tablet)).toContainText("千葉県北東部", SOON);
  }
  // 2 台目は、断られたまま（つなぎ直しても、受けるのは 1 本）。人の画面には、出ない
  expect(await quakeListeners()).toBe(1);
  await expect(eewScreen(admin)).toHaveCount(0);

  // 1 台目には、同じ知らせが、自分の口と api の両方から届く。閉じた後に、もう 1 度は出さない
  await first.getByRole("button", { name: "閉じる" }).click();
  await expect(eewScreen(first)).toHaveCount(0);
  await first.waitForTimeout(1_000);
  await expect(eewScreen(first)).toHaveCount(0);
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

test("管理者でない利用者には、キオスクのホームの設定は出ない。api も断る", async ({ page }) => {
  await login(page, "member");
  await expectNoManage(page);
  await expect(page.getByRole("heading", { name: "キオスクのホーム" })).toHaveCount(0);
  for (const name of ["天気・ニュース", "配置を変える", "写真を入れる", "地震の知らせを決める"]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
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
