// 画面の枠: 行き先（広い画面は左のレール、スマホは下のタブ）・「その他」（文字サイズ・画面の色）・「いまの様子」。
import {
  expect,
  isPhone,
  login,
  openManage,
  openMore,
  openNow,
  openPage,
  openPeople,
  openRoom,
  openRooms,
  openTablet,
  places,
  roomHeading,
  roomPlace,
  seedDevice,
  seedRoom,
  test,
} from "./support";

test("管理者は、左のレールで、ホーム・部屋・人・管理を行き来する。変える操作は「管理」にだけ出る。読み込み直しても、選んでいた所のまま", async ({
  page,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();
  const nav = places(page);
  const home = nav.getByRole("button", { name: "ホーム", exact: true });
  const living = roomPlace(page, "リビング");
  const people = nav.getByRole("button", { name: /^人/ });
  const manage = nav.getByRole("button", { name: "管理", exact: true });

  // ログインすると、ホームから始まる。レールには、ホーム・部屋・人・管理と、いちばん下に「その他」
  await expect(home).toHaveAttribute("aria-current", "page");
  await expect(living).toContainText("端末なし");
  await expect(nav.getByRole("button", { name: "その他", exact: true })).toBeVisible();

  await test.step("部屋を押すと、その部屋の面になる。端末の無い部屋には、管理者にだけ、追加する所を案内する", async () => {
    await openRoom(page, "リビング");
    await expect(living).toHaveAttribute("aria-current", "page");
    await expect(home).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
    await expect(page.getByRole("main")).toContainText("管理で、端末を追加できます");
    await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
    // 広い画面には、部屋の一覧へ戻るボタンは無い（部屋は、レールに並んでいる）
    await expect(page.getByRole("button", { name: "部屋の一覧に戻る" })).toHaveCount(0);
  });

  await test.step("読み込み直しても、同じ部屋のまま", async () => {
    await page.reload();
    await expect(roomHeading(page, "リビング")).toBeVisible();
    await expect(living).toHaveAttribute("aria-current", "page");
  });

  await test.step("「管理」にだけ、変える操作が出る", async () => {
    await openManage(page);
    await expect(manage).toHaveAttribute("aria-current", "page");
    await expect(living).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "部屋を追加" })).toBeVisible();
    await expect(page.getByRole("button", { name: "端末を追加" })).toBeVisible();
    await expect(page.getByRole("button", { name: "部屋「リビング」を変更" })).toBeVisible();
  });

  await test.step("「人」には、変える操作は出ない", async () => {
    await openPeople(page);
    await expect(people).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
  });

  await test.step("新しいタブで開くと、ホームから始まる", async () => {
    const other = await page.context().newPage();
    await other.goto("/");
    await expect(
      places(other).getByRole("button", { name: "ホーム", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(other.getByRole("heading", { name: "ホーム", level: 1 })).toBeAttached();
  });
});

test("スマホでは、下のタブで行き先を選ぶ。部屋は、「部屋」のタブの一覧から開き、戻るで一覧に戻る", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedRoom(admin, "書斎");
  await seedDevice(admin, { name: "リビングのタブレット", room: living });

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  expect(isPhone(phone)).toBe(true);
  const tabs = places(phone);
  // 管理者でない人には、「管理」は無い
  await expect(tabs.getByRole("button")).toHaveText([/^ホーム$/, /^部屋$/, /^人/, /^その他$/]);
  await expect(tabs.getByRole("button", { name: "ホーム" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await openRooms(phone);
  const list = phone.getByRole("list", { name: "部屋" });
  await expect(list.getByRole("button")).toHaveCount(2);
  // 行の説明が、その部屋のいまの様子
  await expect(roomPlace(phone, "リビング")).toHaveAccessibleDescription("つながらない");
  await expect(roomPlace(phone, "書斎")).toHaveAccessibleDescription("端末なし");

  await roomPlace(phone, "リビング").click();
  await expect(roomHeading(phone, "リビング")).toBeVisible();
  await expect(tabs.getByRole("button", { name: "部屋" })).toHaveAttribute("aria-current", "page");
  await phone.getByRole("button", { name: "部屋の一覧に戻る" }).click();
  await expect(phone.getByRole("heading", { name: "部屋", exact: true, level: 1 })).toBeVisible();
});

test("文字サイズを「大」にすると、画面の全部が大きくなり、開き直しても覚えている", async ({
  page,
}) => {
  await login(page, "member");
  await openPeople(page);
  const rootSize = () =>
    page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  const headingHeight = async () =>
    (await page.getByRole("heading", { name: "つながっている人", level: 1 }).boundingBox())
      ?.height ?? 0;

  const standard = await rootSize();
  const standardHeading = await headingHeight();
  const sizes = (await openMore(page)).getByRole("radiogroup", { name: "文字サイズ" });
  await expect(sizes.getByRole("radio", { name: "標準" })).toBeChecked();

  await sizes.getByRole("radio", { name: "大" }).check();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  expect(await headingHeight()).toBeGreaterThan(standardHeading * 1.1);

  await page.reload();
  // 選んでいた行き先（人）のまま、大きいまま
  await expect(page.getByRole("heading", { name: "つながっている人", level: 1 })).toBeVisible();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  const again = (await openMore(page)).getByRole("radiogroup", { name: "文字サイズ" });
  await expect(again.getByRole("radio", { name: "大" })).toBeChecked();

  await again.getByRole("radio", { name: "標準" }).check();
  expect(await rootSize()).toBe(standard);
  await page.reload();
  const last = (await openMore(page)).getByRole("radiogroup", { name: "文字サイズ" });
  await expect(last.getByRole("radio", { name: "標準" })).toBeChecked();
});

test("「その他」の画面の色で、「暗」「明」を選べる。開き直しても覚えている。「自動」は、端末の明暗の設定に従う", async ({
  browser,
}) => {
  const page = await openPage(browser, "desktop", "light");
  await login(page, "member");
  const html = page.locator("html");
  const stored = () => page.evaluate(() => localStorage.getItem("comu.theme"));
  const colors = async () => (await openMore(page)).getByRole("radiogroup", { name: "画面の色" });

  // 初めは「自動」で、端末（明るい設定）に従う
  let theme = await colors();
  await expect(theme.getByRole("radio")).toHaveCount(3);
  await expect(theme.getByRole("radio", { name: "自動" })).toBeChecked();
  await expect(html).toHaveAttribute("data-theme", "light");

  await test.step("「暗」を選ぶと、すぐに暗くなり、読み込み直しても暗いまま", async () => {
    await theme.getByRole("radio", { name: "暗" }).check();
    await expect(html).toHaveAttribute("data-theme", "dark");
    expect(await stored()).toBe("dark");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    theme = await colors();
    await expect(theme.getByRole("radio", { name: "暗" })).toBeChecked();
  });

  await test.step("「明」を選ぶと、明るくなり、読み込み直しても明るいまま", async () => {
    await theme.getByRole("radio", { name: "明" }).check();
    await expect(html).toHaveAttribute("data-theme", "light");
    expect(await stored()).toBe("light");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    theme = await colors();
    await expect(theme.getByRole("radio", { name: "明" })).toBeChecked();
  });

  await test.step("「自動」に戻すと、端末の明暗の設定に従う（端末を暗い設定にすると、暗くなる）", async () => {
    await theme.getByRole("radio", { name: "自動" }).check();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html).toHaveAttribute("data-theme", "light");
  });
});

test("「いまの様子」に、つながっている端末が出る。部屋の面とスマホでは、札を押すと、端末ごとの様子が開く", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  const kitchen = await seedRoom(admin, "キッチン");
  await seedDevice(admin, { name: "キッチンのタブレット", room: kitchen });
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });

  await test.step("広い画面のホームでは、「いまの様子」の面に、つながっている台数が出る", async () => {
    await admin.reload();
    const now = admin.getByRole("region", { name: "いまの様子" });
    await expect(now).toContainText("2 台のうち 1 台");
    // タブレットのホームにも出る
    await expect(tablet.getByRole("region", { name: "いまの様子" })).toContainText(
      "2 台のうち 1 台",
    );
  });

  await test.step("部屋の面の下の帯の札を押すと、端末ごとの様子が開く", async () => {
    await openRoom(admin, "リビング");
    const dialog = await openNow(admin);
    const devices = dialog.getByRole("region", { name: "端末の様子" });
    await expect(devices).toContainText("2 台のうち 1 台");
    await expect(
      devices.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");
    await expect(
      devices.getByRole("listitem").filter({ hasText: "キッチンのタブレット" }),
    ).toContainText("つながっていません");
  });

  await test.step("スマホでは、ホームの上に札があり、押すと開く", async () => {
    const phone = await openPage(browser, "phone");
    await login(phone, "member");
    const dialog = await openNow(phone);
    const devices = dialog.getByRole("region", { name: "端末の様子" });
    await expect(
      devices.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");

    await test.step("タブレットを閉じると、開き直さなくても変わる", async () => {
      await tablet.close();
      await expect(
        devices.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
      ).toContainText("つながっていません");
      await expect(devices).toContainText("2 台のうち 0 台");
    });
  });
});
