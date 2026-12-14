// 画面の枠: 行き先（クライアントは上の帯、キオスクは左のレール）・文字サイズと画面の色（クライアントは「設定」、キオスクは「その他」）・キオスクの「いまの様子」。
import {
  closeDialog,
  closeMore,
  expect,
  isPhone,
  login,
  moreDialog,
  nowPill,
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

test("管理者は、上の帯で、ホーム・部屋・人・設定を行き来する。変える操作は「設定」にだけ出る。読み込み直しても、選んでいた所のまま", async ({
  page,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();
  const nav = places(page);
  const home = nav.getByRole("button", { name: "ホーム", exact: true });
  const rooms = nav.getByRole("button", { name: "部屋", exact: true });
  const people = nav.getByRole("button", { name: /^人/ });
  const settings = nav.getByRole("button", { name: "設定", exact: true });

  // ログインすると、ホームから始まる。行き先は 4 つ（部屋は 1 つずつ並ばない。「管理」と「その他」は、「設定」の中）
  await expect(nav.getByRole("button")).toHaveText([/^ホーム$/, /^部屋$/, /^人/, /^設定$/]);
  await expect(home).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);

  await test.step("「部屋」の一覧から部屋を押すと、その部屋の面になる。端末の無い部屋には、管理者にだけ、追加する所を案内する", async () => {
    await openRooms(page);
    await expect(rooms).toHaveAttribute("aria-current", "page");
    await expect(roomPlace(page, "リビング")).toHaveAccessibleDescription("端末なし");
    await roomPlace(page, "リビング").click();
    await expect(roomHeading(page, "リビング")).toBeVisible();
    // 部屋の面も、「部屋」の中
    await expect(rooms).toHaveAttribute("aria-current", "page");
    await expect(home).not.toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
    await expect(page.getByRole("main")).toContainText("設定で、端末を追加できます");
    await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
  });

  await test.step("読み込み直しても、同じ部屋のまま。「部屋」で、一覧に戻れる", async () => {
    await page.reload();
    await expect(roomHeading(page, "リビング")).toBeVisible();
    await expect(rooms).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "部屋の一覧に戻る" }).click();
    await expect(page.getByRole("heading", { name: "部屋", exact: true, level: 1 })).toBeVisible();
    await expect(roomPlace(page, "リビング")).toBeVisible();
  });

  await test.step("「設定」にだけ、変える操作が出る", async () => {
    await openManage(page);
    await expect(settings).toHaveAttribute("aria-current", "page");
    await expect(rooms).not.toHaveAttribute("aria-current", "page");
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

test("スマホでも、上の帯の同じ 4 つで行き先を選ぶ。部屋は、「部屋」の一覧から開き、戻るで一覧に戻る", async ({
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
  // 管理者でない人にも、同じ 4 つ（「設定」の中身が違う）
  await expect(tabs.getByRole("button")).toHaveText([/^ホーム$/, /^部屋$/, /^人/, /^設定$/]);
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

test("タブレットでは、左のレールに、ホーム・部屋（1 つずつ）・人と、いちばん下に「その他」が並ぶ。「設定」は無い", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedRoom(admin, "書斎");
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  const nav = places(tablet);

  await expect(nav.getByRole("button")).toHaveText([
    /^ホーム$/,
    /^リビング/,
    /^書斎/,
    /^人/,
    /^その他$/,
  ]);
  await expect(nav.getByRole("button", { name: "ホーム", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(roomPlace(tablet, "リビング")).toContainText("ここ");
  await expect(roomPlace(tablet, "書斎")).toContainText("端末なし");

  await test.step("レールの部屋を押すと、その部屋の面になる。一覧へ戻るボタンは無い（部屋は、レールに並んでいる）", async () => {
    await openRoom(tablet, "書斎");
    await expect(roomPlace(tablet, "書斎")).toHaveAttribute("aria-current", "page");
    await expect(tablet.getByRole("main")).toContainText("この部屋には、まだ端末がありません");
    // 追加する所の案内は、管理者の画面にだけ（タブレットからは、変えられない）
    await expect(tablet.getByRole("main")).not.toContainText("設定で、端末を追加できます");
    await expect(tablet.getByRole("button", { name: "部屋の一覧に戻る" })).toHaveCount(0);
    await expect(tablet.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
  });

  await test.step("読み込み直しても、同じ部屋のまま", async () => {
    await tablet.reload();
    await expect(roomHeading(tablet, "書斎")).toBeVisible();
    await expect(roomPlace(tablet, "書斎")).toHaveAttribute("aria-current", "page");
  });
});

test("キオスクは、縦に置いたタブレットでも、スマホの幅でも、左のレールのまま。狭い幅では、枠ごと横に送れる", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedRoom(admin, "書斎");
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  const nav = places(tablet);
  const main = tablet.getByRole("main");
  const rail = [/^ホーム$/, /^リビング/, /^書斎/, /^人/, /^その他$/];
  /** 面（main）の右の端。画面の幅より右なら、枠が横にはみ出している（送れる）。 */
  const mainRight = async () => {
    const box = await main.boundingBox();
    return (box?.x ?? 0) + (box?.width ?? 0);
  };
  /** ページそのものが、横に送れるか（送れるのは、枠の中だけ）。 */
  const pageScrolls = () =>
    tablet.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth > root.clientWidth;
    });

  await test.step("縦に置いたタブレット（800×1280）: レールと面が、幅に収まる。ホームは、縦に積む", async () => {
    await tablet.setViewportSize({ width: 800, height: 1280 });
    await expect(nav.getByRole("button")).toHaveText(rail);
    await expect(nav).toBeInViewport({ ratio: 1 });
    expect(await mainRight()).toBeLessThanOrEqual(800);
    expect(await pageScrolls()).toBe(false);
    // 縦に積んだホームは、「いまの様子」が、いちばん上の札になる
    await expect(nowPill(tablet)).toBeVisible();

    await openRoom(tablet, "リビング");
    await expect(roomPlace(tablet, "リビング")).toHaveAttribute("aria-current", "page");
    expect(await mainRight()).toBeLessThanOrEqual(800);
    await openPeople(tablet);
    expect(await mainRight()).toBeLessThanOrEqual(800);
  });

  await test.step("スマホの幅（360×640）: 下のタブにはならず、同じレール。面は、横に送ると出て、押せる", async () => {
    await tablet.setViewportSize({ width: 360, height: 640 });
    await expect(nav.getByRole("button")).toHaveText(rail);
    await expect(nav.getByRole("button", { name: "部屋", exact: true })).toHaveCount(0);
    await expect(nav.getByRole("button", { name: /^人/ })).toHaveAttribute("aria-current", "page");
    // 面は、画面の右へはみ出すが、ページそのものは横に送れない（送れるのは、キオスクの枠）
    expect(await mainRight()).toBeGreaterThan(360);
    expect(await pageScrolls()).toBe(false);

    await openRoom(tablet, "書斎");
    await expect(main).toContainText("この部屋には、まだ端末がありません");
    const pill = nowPill(tablet);
    await pill.scrollIntoViewIfNeeded();
    await expect(pill).toBeInViewport({ ratio: 1 });
    const now = await openNow(tablet);
    await expect(now).toBeInViewport({ ratio: 1 });
    await closeDialog(tablet);

    const more = await openMore(tablet);
    await expect(more).toBeInViewport({ ratio: 1 });
    await expect(more).toContainText("リビングのタブレット");
    await closeMore(tablet);
  });

  await test.step("幅を戻すと、枠は、また幅に収まる", async () => {
    await tablet.setViewportSize({ width: 1280, height: 800 });
    await expect(nav).toBeInViewport({ ratio: 1 });
    expect(await mainRight()).toBeLessThanOrEqual(1280);
  });
});

test("「設定」の文字サイズを「大」にすると、画面の全部が大きくなり、開き直しても覚えている", async ({
  page,
}) => {
  await login(page, "member");
  const rootSize = () =>
    page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  const heading = page.getByRole("heading", { name: "設定", exact: true, level: 1 });
  const headingHeight = async () => (await heading.boundingBox())?.height ?? 0;

  const standard = await rootSize();
  const sizes = (await openMore(page)).getByRole("radiogroup", { name: "文字サイズ" });
  const standardHeading = await headingHeight();
  await expect(sizes.getByRole("radio")).toHaveCount(2);
  await expect(sizes.getByRole("radio", { name: "標準" })).toBeChecked();

  await sizes.getByRole("radio", { name: "大" }).check();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  expect(await headingHeight()).toBeGreaterThan(standardHeading * 1.1);

  await test.step("ほかの行き先（人）も、大きい", async () => {
    await openPeople(page);
    expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  });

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

test("「設定」の画面の色で、「暗」「明」を選べる。開き直しても覚えている。「自動」は、端末の明暗の設定に従う", async ({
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

test("「設定」の色合いで、茶・紺・紫・灰と、20 種のグラデーションの色合いを選べる。開き直しても覚えている。明るい時も、暗い時も、その色合いになる", async ({
  browser,
}) => {
  const page = await openPage(browser, "phone", "light");
  await login(page, "member");
  const html = page.locator("html");
  const stored = () => page.evaluate(() => localStorage.getItem("comu.palette"));
  // 地は、`html` の、うすいグラデーション（地の色 → 少し濃い地の色）。初めの色が、地の色
  const ground = () =>
    page.evaluate(
      () =>
        getComputedStyle(document.documentElement).backgroundImage.match(/rgba?\([^)]*\)/)?.[0] ??
        "",
    );
  const bar = page.locator('meta[name="theme-color"]').first();
  const palettes = async () => (await openMore(page)).getByRole("radiogroup", { name: "色合い" });

  // 初めは「茶」（クリームの地）
  let palette = await palettes();
  await expect(palette.getByRole("radio")).toHaveCount(24);
  await expect(palette.getByRole("radio", { name: "茶" })).toBeChecked();
  expect(await ground()).toBe("rgb(255, 248, 236)");

  await test.step("「紺」を選ぶと、すぐに色が替わり、読み込み直しても、そのまま", async () => {
    await palette.getByRole("radio", { name: "紺" }).check();
    await expect(html).toHaveAttribute("data-palette", "navy");
    expect(await stored()).toBe("navy");
    const navy = await ground();
    expect(navy).not.toBe("rgb(255, 248, 236)");
    // スマホのブラウザの帯も、同じ色になる
    await expect(bar).toHaveAttribute("content", /^#/);
    await expect(bar).not.toHaveAttribute("content", "#fff8ec");

    await page.reload();
    await expect(html).toHaveAttribute("data-palette", "navy");
    expect(await ground()).toBe(navy);
    palette = await palettes();
    await expect(palette.getByRole("radio", { name: "紺" })).toBeChecked();
  });

  await test.step("暗い時も、その色合いの、暗い色になる（茶の暗い色とは違う）", async () => {
    const theme = moreDialog(page).getByRole("radiogroup", { name: "画面の色" });
    await theme.getByRole("radio", { name: "暗" }).check();
    await expect(html).toHaveAttribute("data-theme", "dark");
    const navyDark = await ground();
    await palette.getByRole("radio", { name: "茶" }).check();
    await expect(html).not.toHaveAttribute("data-palette");
    expect(await ground()).toBe("rgb(30, 25, 20)");
    expect(navyDark).not.toBe("rgb(30, 25, 20)");
    await theme.getByRole("radio", { name: "明" }).check();
  });

  await test.step("グラデーションの色合い（「宵の藍」「茜」）も選べる。読み込み直しても、そのまま", async () => {
    await palette.getByRole("radio", { name: "宵の藍" }).check();
    await expect(html).toHaveAttribute("data-palette", "indigo-hour");
    expect(await stored()).toBe("indigo-hour");
    const indigo = await ground();
    expect(indigo).not.toBe("rgb(255, 248, 236)");
    await page.reload();
    await expect(html).toHaveAttribute("data-palette", "indigo-hour");
    expect(await ground()).toBe(indigo);
    palette = await palettes();
    await expect(palette.getByRole("radio", { name: "宵の藍" })).toBeChecked();
    await expect(palette.getByRole("radio", { name: "茶" })).not.toBeChecked();
    await palette.getByRole("radio", { name: "茜" }).check();
    await expect(html).toHaveAttribute("data-palette", "red-horizon");
    expect(await ground()).not.toBe(indigo);
  });

  await test.step("「紫」「灰」も選べる。「茶」に戻すと、初めの色に戻る", async () => {
    await palette.getByRole("radio", { name: "紫" }).check();
    await expect(html).toHaveAttribute("data-palette", "plum");
    await palette.getByRole("radio", { name: "灰" }).check();
    await expect(html).toHaveAttribute("data-palette", "gray");
    await palette.getByRole("radio", { name: "茶" }).check();
    await expect(html).not.toHaveAttribute("data-palette");
    expect(await stored()).toBe("cocoa");
    expect(await ground()).toBe("rgb(255, 248, 236)");
  });
});

test("タブレットの「その他」でも、文字サイズ・画面の色・色合いを選べる。開き直しても覚えている。ログアウトは無い", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  const html = tablet.locator("html");
  const rootSize = () =>
    tablet.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  const standard = await rootSize();

  const more = await openMore(tablet);
  await expect(more).toContainText("この端末");
  await expect(more).toContainText("リビングのタブレット");
  await expect(more.getByRole("button", { name: "ログアウト" })).toHaveCount(0);

  await more
    .getByRole("radiogroup", { name: "文字サイズ" })
    .getByRole("radio", { name: "大" })
    .check();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  await more
    .getByRole("radiogroup", { name: "画面の色" })
    .getByRole("radio", { name: "暗" })
    .check();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await more
    .getByRole("radiogroup", { name: "色合い" })
    .getByRole("radio", { name: "苔の光" })
    .check();
  await expect(html).toHaveAttribute("data-palette", "moss-light");
  await closeMore(tablet);

  await tablet.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-palette", "moss-light");
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  const again = await openMore(tablet);
  await expect(
    again.getByRole("radiogroup", { name: "文字サイズ" }).getByRole("radio", { name: "大" }),
  ).toBeChecked();
  await expect(
    again.getByRole("radiogroup", { name: "画面の色" }).getByRole("radio", { name: "暗" }),
  ).toBeChecked();
  await expect(
    again.getByRole("radiogroup", { name: "色合い" }).getByRole("radio", { name: "苔の光" }),
  ).toBeChecked();
});

test("キオスクの「いまの様子」に、つながっている端末が出る。ホームには面で、部屋の面では、札を押すと、端末ごとの様子が開く", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  const kitchen = await seedRoom(admin, "キッチン");
  const study = await seedRoom(admin, "書斎");
  await seedDevice(admin, { name: "キッチンのタブレット", room: kitchen });
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });

  await test.step("ホームでは、「いまの様子」の面に、つながっている台数が出る", async () => {
    await expect(tablet.getByRole("region", { name: "いまの様子" })).toContainText(
      "2 台のうち 1 台",
    );
  });

  await test.step("部屋の面の下の帯の札を押すと、端末ごとの様子が開く", async () => {
    await openRoom(tablet, "キッチン");
    const dialog = await openNow(tablet);
    const devices = dialog.getByRole("region", { name: "端末の様子" });
    await expect(devices).toContainText("2 台のうち 1 台");
    await expect(
      devices.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");
    await expect(
      devices.getByRole("listitem").filter({ hasText: "キッチンのタブレット" }),
    ).toContainText("つながっていません");

    await test.step("ほかのタブレットがつながる・閉じると、開き直さなくても変わる", async () => {
      const other = await openTablet(browser, admin, { name: "書斎のタブレット", room: study });
      const row = devices.getByRole("listitem").filter({ hasText: "書斎のタブレット" });
      await expect(row).toContainText("つながっています");
      await expect(devices).toContainText("3 台のうち 2 台");
      await other.close();
      await expect(row).toContainText("つながっていません");
      await expect(devices).toContainText("3 台のうち 1 台");
    });
  });
});

test("タブレットの「その他」で、「ガラスの見た目」を「なし」にできる。画面を読み込み直して、開き直しても覚えている", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  const html = tablet.locator("html");
  const glass = async () =>
    (await openMore(tablet)).getByRole("radiogroup", { name: "ガラスの見た目" });

  const first = await glass();
  await expect(first.getByRole("radio")).toHaveCount(2);
  await expect(first.getByRole("radio", { name: "あり" })).toBeChecked();
  await expect(html).not.toHaveAttribute("data-glass", "off");

  await test.step("「なし」を選ぶと、読み込み直して、登録したタブレットのまま、ホームに戻る", async () => {
    await Promise.all([
      tablet.waitForEvent("load"),
      first.getByRole("radio", { name: "なし" }).click(),
    ]);
    await expect(roomPlace(tablet, "リビング")).toContainText("ここ");
    await expect(html).toHaveAttribute("data-glass", "off");
    await expect((await glass()).getByRole("radio", { name: "なし" })).toBeChecked();
    await closeMore(tablet);
  });

  await test.step("「なし」の間も、行き先を選んで、部屋の面を開ける", async () => {
    await openRoom(tablet, "リビング");
    await expect(roomHeading(tablet, "リビング")).toBeVisible();
  });

  await test.step("開き直しても、「なし」のまま。「あり」で戻る", async () => {
    await tablet.reload();
    await expect(html).toHaveAttribute("data-glass", "off");
    const again = await glass();
    await expect(again.getByRole("radio", { name: "なし" })).toBeChecked();
    await Promise.all([
      tablet.waitForEvent("load"),
      again.getByRole("radio", { name: "あり" }).click(),
    ]);
    await expect(roomPlace(tablet, "リビング")).toContainText("ここ");
    await expect(html).not.toHaveAttribute("data-glass", "off");
    await expect((await glass()).getByRole("radio", { name: "あり" })).toBeChecked();
  });
});
