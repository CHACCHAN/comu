// 画面の枠: 主なタブ・「いまの様子」・下の帯の文字サイズ。
import {
  expect,
  login,
  openManage,
  openPage,
  openTablet,
  roomPanel,
  roomSection,
  seedDevice,
  seedRoom,
  test,
} from "./support";

test("管理者は、タブで「部屋」と「管理」を行き来する。変える操作は「管理」にだけ出る", async ({
  page,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await page.reload();
  const rooms = page.getByRole("tab", { name: "部屋" });
  const people = page.getByRole("tab", { name: /^人/ });
  const manage = page.getByRole("tab", { name: "管理" });

  // 読み込み直しても、選んでいたタブのまま
  await expect(rooms).toHaveAttribute("aria-selected", "true");
  // 端末の無い部屋には、管理者にだけ、追加する所（「管理」のタブ）を案内する
  await expect(roomSection(page, "リビング")).toContainText(
    "この部屋には、まだ端末がありません。「管理」のタブで、端末を追加できます。",
  );
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);

  await openManage(page);
  await expect(manage).toHaveAttribute("aria-selected", "true");
  await expect(rooms).toHaveAttribute("aria-selected", "false");
  const panel = page.getByRole("tabpanel", { name: "管理" });
  await expect(panel.getByRole("button", { name: "部屋を追加" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "端末を追加" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "部屋「リビング」を変更" })).toBeVisible();
  await expect(roomPanel(page, "リビング")).toBeVisible();

  // キーボードでは、左右の矢印で選ぶ
  await manage.press("ArrowLeft");
  await expect(people).toHaveAttribute("aria-selected", "true");
  await expect(people).toBeFocused();
  await expect(page.getByRole("heading", { name: "つながっている人" })).toBeVisible();
  await people.press("ArrowLeft");
  await expect(rooms).toBeFocused();
  await expect(page.getByRole("heading", { name: "部屋と端末", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /追加|変更|削除/ })).toHaveCount(0);
});

test("文字サイズを「大」にすると、画面の全部が大きくなり、開き直しても覚えている", async ({
  page,
}) => {
  await login(page, "member");
  const rootSize = () =>
    page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
  const headingHeight = async () =>
    (await page.getByRole("heading", { name: "部屋と端末", exact: true }).boundingBox())?.height ??
    0;

  const sizes = page.getByRole("radiogroup", { name: "文字サイズ" });
  await expect(sizes.getByRole("radio", { name: "標準" })).toBeChecked();
  const standard = await rootSize();
  const standardHeading = await headingHeight();

  await sizes.getByRole("radio", { name: "大" }).check();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);
  expect(await headingHeight()).toBeGreaterThan(standardHeading * 1.1);

  await page.reload();
  await expect(sizes.getByRole("radio", { name: "大" })).toBeChecked();
  expect(await rootSize()).toBeCloseTo(standard * 1.2, 1);

  await sizes.getByRole("radio", { name: "標準" }).check();
  expect(await rootSize()).toBe(standard);
  await page.reload();
  await expect(sizes.getByRole("radio", { name: "標準" })).toBeChecked();
});

test("「いまの様子」に、つながっている端末が出る。スマホでは、たたんであり、押すと開く", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  const kitchen = await seedRoom(admin, "キッチン");
  await seedDevice(admin, { name: "キッチンのタブレット", room: kitchen });
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });

  await test.step("広い画面では、横に出たまま", async () => {
    await admin.reload();
    const now = admin.getByRole("complementary");
    await expect(now.getByRole("heading", { name: "いまの様子" })).toBeVisible();
    await expect(
      now.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");
    await expect(
      now.getByRole("listitem").filter({ hasText: "キッチンのタブレット" }),
    ).toContainText("つながっていません");
    await expect(now).toContainText("2 台のうち 1 台");
    // タブレットの画面にも出る
    await expect(
      tablet
        .getByRole("complementary")
        .getByRole("listitem")
        .filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");
  });

  await test.step("スマホでは、台数だけを出しておき、押すと一覧が開く", async () => {
    const phone = await openPage(browser, "phone");
    await login(phone, "member");
    const toggle = phone.getByRole("button", { name: /^いまの様子/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toContainText("2 台のうち 1 台");
    await expect(phone.getByRole("complementary")).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const list = phone.locator(`#${await toggle.getAttribute("aria-controls")}`);
    await expect(
      list.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
    ).toContainText("つながっています");

    await test.step("タブレットを閉じると、開き直さなくても変わる", async () => {
      await tablet.close();
      await expect(
        list.getByRole("listitem").filter({ hasText: "リビングのタブレット" }),
      ).toContainText("つながっていません");
      await expect(toggle).toContainText("2 台のうち 0 台");
    });
  });
});
