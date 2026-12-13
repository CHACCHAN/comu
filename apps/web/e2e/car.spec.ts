// 車が家にあるか: 管理の「車を見るカメラ」で、部屋に置いたカメラを選び、車がある時・ない時の絵を見本として覚えさせると、
// api が、カメラの絵を見本と比べて、車があるかを決める。決めた様子は、クライアントのホームの「家の様子」と、
// キオスクの「いまの様子」に出る。
// HA は作り物（@comu/fake-home-assistant）。カメラの 1 枚は `setCameraSnapshot` で決める。e2e の api の絵のモデルは、
// 色の平均を出すだけの小さい物なので、「車がある時」は、灰色の地に赤い四角、「ない時」は、灰色だけの絵にする。
// api は、1 秒ごとに確かめ、同じ答えが 2 回続くと、様子を変える（`CAR_CHECK_SECONDS=1`）。
import type { Locator, Page } from "@playwright/test";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  closeDialog,
  expect,
  login,
  openHome,
  openManage,
  openPage,
  openTablet,
  seedRoom,
  setCameraSnapshot,
  settingsFace,
  test,
  toastOf,
} from "./support";

const LIVING = FAKE_HOME_ASSISTANT.cameras.living;
const GROUND = [120, 120, 115] as const;
/** 車がある時の絵（灰色の地に、赤い四角）と、ない時の絵（灰色だけ）。 */
const WITH_CAR = {
  color: GROUND,
  box: { x: 0.2, y: 0.3, width: 0.6, height: 0.5, color: [200, 30, 30] as const },
};
const WITHOUT_CAR = { color: GROUND };

/** 様子が変わるのを待つ長さ（1 秒ごとに確かめ、2 回続いてから変わる）。 */
const SETTLE = { timeout: 15_000 };

/** 管理者としてログイン済みのページから、api で直にカメラを置く。 */
async function seedCamera(admin: Page, roomId: string): Promise<void> {
  const response = await admin.request.post("/api/cameras", {
    headers: { Origin: ORIGIN },
    data: { name: LIVING.name, roomId, entityId: LIVING.entityId },
  });
  expect(response.status()).toBe(201);
}

/** 管理の「車を見るカメラ」の行。 */
function carRow(page: Page): Locator {
  return settingsFace(page).getByRole("button", { name: "車を見るカメラ" });
}

/** 管理の「車を見るカメラ」を開く。 */
async function openCarDialog(page: Page): Promise<Locator> {
  await carRow(page).click();
  const dialog = page.getByRole("dialog", { name: "車を見るカメラ" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** カメラを選んで決め、ある時・ない時の見本を 1 枚ずつ覚えさせる（ダイアログは、開いたまま）。 */
async function setUpWatch(page: Page): Promise<Locator> {
  const dialog = await openCarDialog(page);
  await dialog
    .getByRole("combobox", { name: "見るカメラ" })
    .selectOption({ label: "リビング・リビングのカメラ" });
  await expect(
    dialog.getByRole("img", { name: `カメラ「${LIVING.name}」のいまの絵` }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "決める" }).click();
  await expect(toastOf(page, "車を見るカメラを決めました")).toBeVisible();

  await setCameraSnapshot(LIVING.entityId, WITH_CAR);
  await dialog.getByRole("button", { name: "車がある時の見本に、いまの絵を覚える" }).click();
  await expect(
    dialog.getByRole("list", { name: "車がある時の見本" }).getByRole("listitem"),
  ).toHaveCount(1);
  await setCameraSnapshot(LIVING.entityId, WITHOUT_CAR);
  await dialog.getByRole("button", { name: "車がない時の見本に、いまの絵を覚える" }).click();
  await expect(
    dialog.getByRole("list", { name: "車がない時の見本" }).getByRole("listitem"),
  ).toHaveCount(1);
  return dialog;
}

test("管理者が、車を見るカメラを決めて見本を覚えさせると、車があるかが、管理とホームに出て、絵が変わると変わる", async ({
  page,
}) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id);
  await openManage(page);
  await expect(carRow(page)).toBeVisible();
  await expect(settingsFace(page).getByText("まだ見張っていません")).toBeVisible();

  const dialog = await openCarDialog(page);
  // 見本がそろうまでは、見張らない
  await dialog
    .getByRole("combobox", { name: "見るカメラ" })
    .selectOption({ label: "リビング・リビングのカメラ" });
  await dialog.getByRole("button", { name: "決める" }).click();
  await expect(
    dialog.getByText("ある時とない時の見本が、1 枚ずつ以上そろうと、見張りを始めます。"),
  ).toBeVisible();
  await setCameraSnapshot(LIVING.entityId, WITH_CAR);
  await dialog.getByRole("button", { name: "車がある時の見本に、いまの絵を覚える" }).click();
  await expect(
    dialog.getByRole("list", { name: "車がある時の見本" }).getByRole("listitem"),
  ).toHaveCount(1);
  await setCameraSnapshot(LIVING.entityId, WITHOUT_CAR);
  await dialog.getByRole("button", { name: "車がない時の見本に、いまの絵を覚える" }).click();
  await expect(
    dialog.getByRole("list", { name: "車がない時の見本" }).getByRole("listitem"),
  ).toHaveCount(1);

  // いまの絵は「ない時」。2 回続けて確かめた後で、「ない」になる
  await expect(dialog.getByText("車は、ない")).toBeVisible(SETTLE);
  // 車が戻る
  await setCameraSnapshot(LIVING.entityId, WITH_CAR);
  await expect(dialog.getByText("車は、ある")).toBeVisible(SETTLE);
  // 「いま確かめる」で、その 1 枚の答えと、見本との近さが出る
  await dialog.getByRole("button", { name: "いま確かめる" }).click();
  await expect(
    dialog.getByText(/の 1 枚は「ある」。見本との近さは、ある時 \d\.\d\d・ない時 -?\d\.\d\d/),
  ).toBeVisible();
  await closeDialog(page);

  // 管理の行と、ホームの「家の様子」にも出る
  await expect(settingsFace(page).getByText("車は、ある")).toBeVisible();
  await openHome(page);
  const house = page.getByRole("region", { name: "家の様子" });
  await expect(house.getByRole("listitem").filter({ hasText: "車" })).toContainText("ある");
  // 車が出ると、開いたままの画面も変わる
  await setCameraSnapshot(LIVING.entityId, WITHOUT_CAR);
  await expect(house.getByRole("listitem").filter({ hasText: "車" })).toContainText("ない", SETTLE);
});

test("見本を選んで削除できる。「見ない」に決めると、見本が消え、ホームから「家の様子」が消える", async ({
  page,
}) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id);
  await openManage(page);
  const dialog = await setUpWatch(page);

  // 見本を押して選び、まとめて削除する
  const away = dialog.getByRole("list", { name: "車がない時の見本" });
  await away.getByRole("button", { name: "車がない時の見本 1" }).click();
  await dialog.getByRole("button", { name: "1 枚を削除" }).click();
  await expect(toastOf(page, "見本を 1 枚、削除しました")).toBeVisible();
  await expect(away).toHaveCount(0);
  await expect(
    dialog.getByText("ある時とない時の見本が、1 枚ずつ以上そろうと、見張りを始めます。"),
  ).toBeVisible();

  // 「見ない」にする前に、見本が消える事を知らせる
  await dialog.getByRole("combobox", { name: "見るカメラ" }).selectOption({ label: "見ない" });
  await expect(
    dialog.getByText("カメラか範囲を変えると、覚えた見本（1 枚）は、全部消えます。"),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "決める" }).click();
  await expect(toastOf(page, "車を見るのを、やめました")).toBeVisible();
  await closeDialog(page);
  await expect(settingsFace(page).getByText("まだ見張っていません")).toBeVisible();
  await openHome(page);
  await expect(page.getByRole("region", { name: "家の様子" })).toHaveCount(0);
});

test("家族とタブレットには、決めた様子だけが出る（管理の「車を見るカメラ」は出ない）", async ({
  page,
  browser,
}) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedCamera(page, living.id);
  await openManage(page);
  const dialog = await setUpWatch(page);
  await setCameraSnapshot(LIVING.entityId, WITH_CAR);
  await expect(dialog.getByText("車は、ある")).toBeVisible(SETTLE);
  await closeDialog(page);

  // 家族（管理者でない人）のホーム
  const member = await openPage(browser, "phone");
  await login(member, "member");
  const house = member.getByRole("region", { name: "家の様子" });
  await expect(house.getByRole("listitem").filter({ hasText: "車" })).toContainText("ある");
  const snapshot = await member.request.get("/api/car/snapshot");
  expect(snapshot.status()).toBe(403);
  const watch = await member.request.get("/api/car/watch");
  expect(watch.status()).toBe(403);

  // 壁のタブレットの「いまの様子」
  const tablet = await openTablet(browser, page, { room: living, name: "リビングのタブレット" });
  const now = tablet.getByRole("region", { name: "いまの様子" });
  await expect(now.getByRole("listitem").filter({ hasText: "車" })).toContainText("ある");
  await setCameraSnapshot(LIVING.entityId, WITHOUT_CAR);
  await expect(now.getByRole("listitem").filter({ hasText: "車" })).toContainText("ない", SETTLE);
});
