// フェーズ 2 の受け入れ: 合図と在席。ほかの画面で起きたことが、読み込み直さなくても出る。
// 待つのは数秒まで（一覧は 60 秒ごとにも取り直すが、それを待っているのではない）。
import type { Page, WebSocketRoute } from "@playwright/test";
import {
  addRoom,
  closeDialog,
  deviceRow,
  expect,
  login,
  openPage,
  openTabletTile,
  registerTablet,
  roomPanel,
  roomSection,
  soundButton,
  tabletDialog,
  tabletTile,
  test,
} from "./support";

const SOON = { timeout: 5_000 };
const LOST = "サーバーとつながっていません。つなぎ直しています。";
const TABLET = { name: "リビングのタブレット", room: "リビング" };

/** いまのページに印を付ける。あとで `expectNotReloaded` が、読み込み直していないことを確かめる。 */
async function mark(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as { comuE2eMark?: boolean }).comuE2eMark = true;
  });
}

async function expectNotReloaded(page: Page): Promise<void> {
  expect(await page.evaluate(() => (window as { comuE2eMark?: boolean }).comuE2eMark)).toBe(true);
}

const REALTIME_WS = /\/api\/realtime\/ws/;

/**
 * ページが開いた合図の WebSocket を数える。ページを開く前に呼ぶ。
 * `maxOpen` は、同時に開いていた数のいちばん多かった時（2 つ以上を同時に開かないことを確かめる）。
 */
function watchSockets(page: Page) {
  let open = 0;
  const counts = { opened: 0, maxOpen: 0 };
  page.on("websocket", (ws) => {
    if (!REALTIME_WS.test(ws.url())) return;
    counts.opened++;
    counts.maxOpen = Math.max(counts.maxOpen, ++open);
    ws.on("close", () => open--);
  });
  return counts;
}

/**
 * ページとサーバーの間の、合図の WebSocket に入る。ページを開く前に呼ぶ。
 * 触るのは WebSocket だけで、ほかの api の呼び出しはそのまま通る。
 *   `cut`     いまの WebSocket を切り、`restore` まで、つながせない
 *   `freeze`  いまの WebSocket を、切らずに何も通さなくする（線が黙って切れた時と同じ）。新しい WebSocket は通す
 */
async function gateRealtime(page: Page) {
  let open = true;
  const counts = { connected: 0 };
  const live = new Set<{ page: WebSocketRoute; server: WebSocketRoute; frozen: boolean }>();
  await page.routeWebSocket(REALTIME_WS, (ws) => {
    if (!open) {
      void ws.close();
      return;
    }
    counts.connected++;
    const server = ws.connectToServer();
    const pair = { page: ws, server, frozen: false };
    live.add(pair);
    ws.onMessage((message) => {
      if (!pair.frozen) server.send(message);
    });
    server.onMessage((message) => {
      if (!pair.frozen) ws.send(message);
    });
  });
  return {
    counts,
    cut: async () => {
      open = false;
      for (const pair of live) await Promise.all([pair.page.close(), pair.server.close()]);
      live.clear();
    },
    restore: () => {
      open = true;
    },
    freeze: () => {
      for (const pair of live) pair.frozen = true;
    },
  };
}

test("タブレットがつながっている間は灯りが点き、タブレットを閉じると、管理者の画面でも消える", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  const tablet = await openPage(browser, "tablet");
  const adminSockets = watchSockets(admin);
  const tabletSockets = watchSockets(tablet);
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await addRoom(admin, "書斎");
  await mark(admin);

  await registerTablet(admin, tablet, TABLET);

  await test.step("つながっている端末と、つながる部屋が分かる", async () => {
    const row = deviceRow(admin, "リビング", TABLET.name);
    await expect(row).toContainText("つながっています", SOON);
    await expect(roomPanel(admin, "リビング")).toContainText("いま、つながります");
    // タブレット自身の画面でも（「部屋」のタブの、部屋の段の、自分のタイル）
    const own = tabletTile(tablet, "リビング", TABLET.name);
    await expect(own).toHaveAccessibleDescription("つながっています");
    await expect(own).toContainText("この端末");
    // 端末のいない部屋は、つながらない
    await expect(roomPanel(admin, "書斎")).not.toContainText("つながります");
    expect(tabletSockets).toEqual({ opened: 1, maxOpen: 1 });
  });

  await tablet.close();

  await test.step("タブレットを閉じると、読み込み直さなくても「つながっていません」に変わる", async () => {
    const row = deviceRow(admin, "リビング", TABLET.name);
    await expect(row).toContainText("さっきから、つながっていません", SOON);
    await expect(row).not.toContainText("つながっています");
    await expect(roomPanel(admin, "リビング")).toContainText("いまは、つながりません");
    await expectNotReloaded(admin);
    // 画面を開いてからずっと、同じ 1 本でつながっている
    expect(adminSockets).toEqual({ opened: 1, maxOpen: 1 });
  });
});

test("管理者が変えたことが、家族とタブレットの画面にも、読み込み直さずに出る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  const member = await openPage(browser, "phone");
  const tablet = await openPage(browser, "tablet");
  await login(admin, "admin");
  await login(member, "member");
  await expect(member.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();
  await mark(member);

  await test.step("部屋を追加すると、家族の画面に出る", async () => {
    await addRoom(admin, "リビング");
    await expect(roomSection(member, "リビング")).toContainText(
      "この部屋には、まだ端末がありません。",
      SOON,
    );
  });

  await test.step("タブレットを登録すると、家族の画面に、つながっている端末として出る", async () => {
    await registerTablet(admin, tablet, TABLET);
    await expect(tabletTile(member, "リビング", TABLET.name)).toHaveAccessibleDescription(
      "つながっています",
      SOON,
    );
    // 開いたタブレットは、開いたまま、変わったことを追いかける
    const opened = await openTabletTile(member, "リビング", TABLET.name);
    await expect(opened).toContainText("つながっています");
    await expect(opened.getByText("リビング", { exact: true })).toBeVisible();
  });
  await mark(tablet);

  await test.step("部屋の名前を変えると、家族とタブレットの画面でも変わる", async () => {
    await admin.getByRole("button", { name: "部屋「リビング」を変更" }).click();
    const dialog = admin.getByRole("dialog", { name: "部屋の変更" });
    await dialog.getByLabel("部屋の名前").fill("居間");
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("部屋の名前を変えました")).toBeVisible();

    // 家族が開いていたタブレットも、置いてある部屋の名前が変わる
    const opened = tabletDialog(member, TABLET.name);
    await expect(opened.getByText("居間", { exact: true })).toBeVisible(SOON);
    await expect(opened.getByText("リビング", { exact: true })).toHaveCount(0);
    await expect(roomSection(member, "居間")).toBeVisible();
    await expect(tablet.getByRole("banner")).toContainText("居間", SOON);
    await expect(tabletTile(tablet, "居間", TABLET.name)).toBeVisible();
  });

  await test.step("端末の名前を変えると、そのタブレットの上の帯の名前も変わる", async () => {
    await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
    const dialog = admin.getByRole("dialog", { name: "端末の変更" });
    await dialog.getByLabel("端末の名前").fill("テレビの横");
    await dialog.getByRole("button", { name: "保存する" }).click();
    await expect(admin.getByText("端末の変更を保存しました")).toBeVisible();

    await expect(tablet.getByRole("banner")).toContainText("テレビの横", SOON);
    // 家族が開いていたタブレットも、開いたまま、名前が変わる
    await expect(tabletDialog(member, "テレビの横")).toContainText("つながっています", SOON);
    await expect(tabletDialog(member, TABLET.name)).toHaveCount(0);
    await expect(tabletTile(member, "居間", "テレビの横")).toHaveAccessibleDescription(
      "つながっています",
    );
  });

  await expectNotReloaded(member);
  await expectNotReloaded(tablet);
});

test("管理者が端末を削除すると、タブレットは、ひとりでに入口の画面へ戻る", async ({ browser }) => {
  const admin = await openPage(browser, "desktop");
  const tablet = await openPage(browser, "tablet");
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await registerTablet(admin, tablet, TABLET);
  await expect(tabletTile(tablet, "リビング", TABLET.name)).toHaveAccessibleDescription(
    "つながっています",
    SOON,
  );
  await mark(tablet);

  await admin.getByRole("button", { name: `端末「${TABLET.name}」を変更` }).click();
  await admin.getByRole("button", { name: "この端末を削除する" }).click();
  await admin
    .getByRole("dialog", { name: `端末「${TABLET.name}」を削除しますか？` })
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(admin.getByText(`端末「${TABLET.name}」を削除しました`)).toBeVisible();

  await expect(
    tablet.getByRole("link", { name: /この端末をタブレットとして登録する/ }),
  ).toBeVisible(SOON);
  await expect(tablet.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await expectNotReloaded(tablet);

  // 使えなくなったトークンは捨ててある: 読み込み直しても入口のまま
  await tablet.reload();
  await expect(tablet.getByRole("link", { name: /^ログイン/ })).toBeVisible();
});

test("サーバーとの接続が切れると知らせが出て、つながり直すと消え、その間に変わったことも出る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  const member = await openPage(browser, "phone");
  const tablet = await openPage(browser, "tablet");
  const gate = await gateRealtime(member);
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await registerTablet(admin, tablet, TABLET);
  await login(member, "member");
  const tile = tabletTile(member, "リビング", TABLET.name);
  const opened = await openTabletTile(member, "リビング", TABLET.name);
  await expect(opened).toContainText("つながっています", SOON);
  await expect(member.getByRole("status")).toHaveCount(0);
  await mark(member);

  await gate.cut();

  await test.step("少し待っても戻らなければ、知らせが出て、端末の様子は「分からない」になる", async () => {
    await expect(opened).not.toContainText("つながっています", SOON);
    await expect(opened).not.toContainText("つながっていません");
    // 呼び出せるかも分からないと言い、音も鳴らせない
    await expect(opened).toContainText("いまは分かりません。");
    await expect(soundButton(opened, TABLET.name)).toBeDisabled();
    await closeDialog(member);
    await expect(member.getByRole("status")).toHaveText(LOST);
    // タイルも、つながっているとも、いないとも言わない
    await expect(tile).not.toHaveAccessibleDescription(/つながっています|つながっていません/);
  });

  await test.step("切れている間に、部屋が増え、タブレットが閉じられる", async () => {
    await addRoom(admin, "キッチン");
    await tablet.close();
    await expect(deviceRow(admin, "リビング", TABLET.name)).toContainText(
      "つながっていません",
      SOON,
    );
    // 切れている家族の画面には、まだ届いていない
    await expect(roomSection(member, "キッチン")).toHaveCount(0);
    await expect(member.getByRole("status")).toHaveText(LOST);
  });

  gate.restore();

  await test.step("つながり直すと知らせが消え、切れていた間のことも出る", async () => {
    // つなぎ直す間隔は、長くて 10 秒あまり
    await expect(member.getByRole("status")).toHaveCount(0, { timeout: 20_000 });
    await expect(roomSection(member, "キッチン")).toBeVisible(SOON);
    await expect(tile).toHaveAccessibleDescription("さっきから、つながっていません", SOON);
    const reopened = await openTabletTile(member, "リビング", TABLET.name);
    await expect(reopened).toContainText("つながると、呼び出せます。");
    await expectNotReloaded(member);
  });
});

test("一瞬切れただけなら、知らせを出さずに、つなぎ直す", async ({ browser }) => {
  const admin = await openPage(browser, "desktop");
  const tablet = await openPage(browser, "tablet");
  const gate = await gateRealtime(admin);
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await registerTablet(admin, tablet, TABLET);
  const row = deviceRow(admin, "リビング", TABLET.name);
  await expect(row).toContainText("つながっています", SOON);

  // 知らせが 1 度でも出たら分かるように、ページの中で見張る
  await admin.evaluate((text) => {
    const seen = window as { comuE2eSawLost?: boolean };
    new MutationObserver(() => {
      if (document.body.textContent?.includes(text)) seen.comuE2eSawLost = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }, LOST);

  await gate.cut();
  gate.restore();

  // つなぎ直したあとの合図が届く: タブレットを閉じると、灯りが消える
  await tablet.close();
  await expect(row).toContainText("つながっていません", SOON);
  expect(await admin.evaluate(() => (window as { comuE2eSawLost?: boolean }).comuE2eSawLost)).toBe(
    undefined,
  );
});

test("切符が使えなかった時は、新しい切符をもらって、つなぎ直す", async ({ browser }) => {
  const admin = await openPage(browser, "desktop");
  const tablet = await openPage(browser, "tablet");
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await registerTablet(admin, tablet, TABLET);

  // 家族の画面の 1 枚目の切符だけ、サーバーの知らない切符にすり替える（サーバーは 4401 で閉じる）
  const member = await openPage(browser, "phone");
  let tickets = 0;
  await member.route("**/api/realtime/ticket", async (route) => {
    tickets++;
    if (tickets > 1) return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, ticket: "A".repeat(43) } });
  });
  await login(member, "member");

  await expect(tabletTile(member, "リビング", TABLET.name)).toHaveAccessibleDescription(
    "つながっています",
    SOON,
  );
  expect(tickets).toBe(2);
  await expect(member.getByRole("status")).toHaveCount(0);
});

test("線が黙って切れた時は、返事が来ないことで気づいて、つなぎ直す", async ({ browser }) => {
  const admin = await openPage(browser, "desktop");
  const member = await openPage(browser, "phone");
  const tablet = await openPage(browser, "tablet");
  const gate = await gateRealtime(member);
  // 家族の画面の時計を進められるようにする（確かめの合図は 20 秒ごと、返事を待つのは 10 秒）
  await member.clock.install();
  await login(admin, "admin");
  await addRoom(admin, "リビング");
  await registerTablet(admin, tablet, TABLET);
  await login(member, "member");
  const row = tabletTile(member, "リビング", TABLET.name);
  await expect(row).toContainText("つながっています", SOON);
  expect(gate.counts.connected).toBe(1);

  gate.freeze();
  await tablet.close();
  await expect(deviceRow(admin, "リビング", TABLET.name)).toContainText("つながっていません", SOON);
  // 家族の画面には届かない。WebSocket は開いたままなので、まだ気づいていない
  await expect(row).toContainText("つながっています");

  await test.step("確かめの合図に返事が来ないので、つなぎ直す", async () => {
    await member.clock.fastForward(20_000);
    await member.clock.fastForward(10_000);
    await expect(row).toContainText("つながっていません", SOON);
    expect(gate.counts.connected).toBe(2);
    await expect(member.getByRole("status")).toHaveCount(0);
  });
});

test("ログインが切れていた時は、つなぎ直そうとした所で、入口の画面へ戻る", async ({ browser }) => {
  const member = await openPage(browser, "phone");
  const gate = await gateRealtime(member);
  await login(member, "member");
  await expect(member.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();
  await mark(member);

  // 同じブラウザの別のタブでログアウトする（セッションが無くなる）
  const other = await member.context().newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "ログアウト" }).click();
  await expect(other.getByRole("link", { name: /^ログイン/ })).toBeVisible();
  await other.close();
  await expect(member.getByRole("heading", { name: "まだ部屋がありません" })).toBeVisible();

  // 接続が切れて、つなぎ直そうとすると、切符をもらえない（401）
  await gate.cut();
  gate.restore();

  await expect(member.getByRole("link", { name: /^ログイン/ })).toBeVisible(SOON);
  await expectNotReloaded(member);
  // もう、つなぎ直そうとしない
  await member.waitForTimeout(3_000);
  expect(gate.counts.connected).toBe(1);
});
