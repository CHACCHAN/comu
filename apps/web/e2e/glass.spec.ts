// ガラス（Liquid Glass UI）を、WebGL2 で描いた時の振る舞い。
// ほかの spec は、WebGL を切って、CSS だけの形（WebGL2 の無い端末と同じ形）で確かめている（`stack/env.ts` の `MEDIA_BROWSER_ARGS`）。
// ここだけは、ソフトウェアの WebGL2 でガラスを描かせ、描いた時にも、押す・行き来する・ダイアログを開いて閉じる事ができるのを確かめる。
// 重いので、確かめる事は少しだけにする（見た目は、design-preview/shoot.ts の写真で確かめる）。
import { GLASS_BROWSER_ARGS } from "./stack/env";
import {
  addRoom,
  expect,
  login,
  openManage,
  openPage,
  openRooms,
  openSettings,
  places,
  roomPlace,
  test,
} from "./support";

test.use({ launchOptions: { args: GLASS_BROWSER_ARGS } });

test("ガラスを描く端末でも、行き先を行き来でき、ダイアログで部屋を追加できる", async ({ page }) => {
  test.slow();
  await login(page, "admin");
  expect(
    await page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null),
  ).toBe(true);
  // ガラスの部品が、描き終えている（ライブラリが付ける印。ここだけは、人が見る物ではなく、印で確かめる）
  await expect(page.locator("[data-glass-host][data-glass-ready]").first()).toBeAttached();

  await openManage(page);
  await addRoom(page, "リビング");
  await openRooms(page);
  await expect(roomPlace(page, "リビング")).toBeVisible();
  await expect(places(page).getByRole("button", { name: "部屋", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("スマホの幅でも、下に浮かぶ行き先で、行き来できる", async ({ page, browser }) => {
  test.slow();
  await login(page, "admin");
  await openManage(page);
  await addRoom(page, "リビング");

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRooms(phone);
  await roomPlace(phone, "リビング").click();
  await expect(phone.getByRole("heading", { name: "リビング", level: 1 })).toBeVisible();
});

test("「設定」の「ガラスの見た目」を「なし」にすると、ガラスを描かなくなり、開き直しても覚えている。「あり」で戻る", async ({
  page,
}) => {
  test.slow();
  await login(page, "member");
  // 描き終えたガラス（ライブラリが付ける印。ここだけは、人が見る物ではなく、印で確かめる）
  const drawn = page.locator("[data-glass-host][data-glass-ready]");
  const canDraw = () =>
    page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null);
  const glass = async () =>
    (await openSettings(page)).getByRole("radiogroup", { name: "ガラスの見た目" });

  await expect(drawn.first()).toBeAttached();
  await expect((await glass()).getByRole("radio", { name: "あり" })).toBeChecked();

  await test.step("「なし」を選ぶと、画面を読み込み直して、ガラスを描かない形になる", async () => {
    const off = (await glass()).getByRole("radio", { name: "なし" });
    await Promise.all([page.waitForEvent("load"), off.click()]);
    await expect((await glass()).getByRole("radio", { name: "なし" })).toBeChecked();
    expect(await canDraw()).toBe(false);
    // ガラスの部品は、CSS だけの形で出ている（描き終えた印は、付かない）
    await expect(page.locator("[data-glass-host]").first()).toBeAttached();
    await expect(drawn).toHaveCount(0);
    // 部屋の画像を縮める・色を読むのに使う、2D の絵は、そのまま使える
    expect(
      await page.evaluate(() => document.createElement("canvas").getContext("2d") !== null),
    ).toBe(true);
  });

  await test.step("開き直しても、「なし」のまま", async () => {
    await page.reload();
    await expect((await glass()).getByRole("radio", { name: "なし" })).toBeChecked();
    expect(await canDraw()).toBe(false);
    await expect(drawn).toHaveCount(0);
  });

  await test.step("「あり」に戻すと、また、ガラスを描く", async () => {
    const on = (await glass()).getByRole("radio", { name: "あり" });
    await Promise.all([page.waitForEvent("load"), on.click()]);
    await expect((await glass()).getByRole("radio", { name: "あり" })).toBeChecked();
    expect(await canDraw()).toBe(true);
    await expect(drawn.first()).toBeAttached();
  });
});
