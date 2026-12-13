// 照明とスイッチ: 管理の「端末を追加」→「Home Assistant の機器」で、Home Assistant（HA）にある照明・スイッチを部屋に置くと、
// 部屋の面（キオスクは大きなカード、クライアントは細い線の行）に出て、点ける・消す（スイッチは、入れる・切る）ことができる。
// HA は作り物（@comu/fake-home-assistant。e2e/stack/support.ts が起こす）。照明 `light.living_room` とスイッチ `switch.fan` があり、
// 試験の前の片付けで、どちらも消えている形に戻る。
import type { Page } from "@playwright/test";
import { FAKE_HOME_ASSISTANT, ORIGIN } from "./stack/env";
import {
  closeDialog,
  deviceCard,
  expect,
  failHomeAssistantServices,
  homeAssistantServiceCalls,
  homeAssistantSwitches,
  login,
  openAddDevice,
  openManage,
  openPage,
  openRoom,
  openRooms,
  openTablet,
  roomPanel,
  roomPlace,
  seedRoom,
  setHomeAssistantSwitchState,
  test,
  toastOf,
  turnButton,
} from "./support";

const LIGHT = FAKE_HOME_ASSISTANT.switches.light;
const FAN = FAKE_HOME_ASSISTANT.switches.fan;

/** 作り物の HA での、いまの状態（on・off・unavailable）。 */
async function haState(entityId: string): Promise<string | undefined> {
  return (await homeAssistantSwitches()).find((each) => each.entityId === entityId)?.state;
}

/** 管理者としてログイン済みのページから、api で直に照明・スイッチを置く。 */
async function seedSwitch(
  admin: Page,
  roomId: string,
  item: { entityId: string; name: string },
): Promise<void> {
  const response = await admin.request.post("/api/switches", {
    headers: { Origin: ORIGIN },
    data: { name: item.name, roomId, entityId: item.entityId },
  });
  expect(response.status()).toBe(201);
}

test("管理者が、HA の照明を選んで部屋に置き、名前と部屋を変え、削除する。照明が残っている部屋は、消せない", async ({
  page,
}) => {
  await login(page, "admin");
  await seedRoom(page, "リビング");
  await seedRoom(page, "寝室");
  const dialog = await openAddDevice(page, "Home Assistant の機器");
  const devices = dialog.getByRole("group", { name: "Home Assistant の機器" });
  const edit = (name: string, room: string) =>
    roomPanel(page, room).getByRole("button", { name: `照明「${name}」を変更`, exact: true });

  await test.step("照明とスイッチも、カメラと同じ一覧に出て、選べる。選ぶと、欄の名前が「照明の名前」になる", async () => {
    for (const source of [LIGHT, FAN]) {
      const row = devices.getByRole("radio", { name: source.name, exact: true });
      await expect(row).toBeEnabled();
      await expect(row).toHaveAccessibleDescription(source.entityId);
    }
    await devices.getByRole("radio", { name: LIGHT.name, exact: true }).check();
    await expect(dialog.getByLabel("照明の名前")).toBeVisible();
    await dialog.getByLabel("置く部屋").selectOption({ label: "リビング" });
    await dialog.getByRole("button", { name: `「${LIGHT.name}」にする` }).click();
    await dialog.getByRole("button", { name: "登録する" }).click();
    await expect(toastOf(page, `照明「${LIGHT.name}」を登録しました`)).toBeVisible();
    await expect(dialog).toBeHidden();
    // 管理の部屋の升に、照明の行（いまの様子と、読み上げだけに HA のどの物か）
    await expect(edit(LIGHT.name, "リビング")).toHaveAccessibleDescription(
      new RegExp(`^消えている\\s*${LIGHT.entityId.replace(".", "\\.")}$`),
    );
  });

  await test.step("置いた照明は、もう選べない", async () => {
    const again = await openAddDevice(page, "Home Assistant の機器");
    const placed = again
      .getByRole("group", { name: "Home Assistant の機器" })
      .getByRole("radio", { name: LIGHT.name, exact: true });
    await expect(placed).toBeDisabled();
    await expect(placed).toHaveAccessibleDescription(/ほかの部屋に置いてあります$/);
    await closeDialog(page);
  });

  await test.step("部屋の一覧では、照明だけの部屋は「照明」（「端末なし」と言わない）。部屋の面に、照明の行が出て、「点ける」がある", async () => {
    await openRooms(page);
    await expect(roomPlace(page, "リビング")).toHaveAccessibleDescription("照明");
    await expect(roomPlace(page, "寝室")).toHaveAccessibleDescription("端末なし");
    await openRoom(page, "リビング");
    await expect(deviceCard(page, LIGHT.name)).toHaveAccessibleDescription("消えている");
    await expect(turnButton(page, LIGHT.name, "点ける")).toBeEnabled();
  });

  await test.step("照明が残っている部屋は、消せない", async () => {
    await openManage(page);
    await roomPanel(page, "リビング")
      .getByRole("button", { name: "部屋「リビング」を変更" })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "端末（タブレット・カメラ・照明など）が 1 台あるので、削除できません",
    );
    await closeDialog(page);
  });

  await test.step("名前と部屋を変える", async () => {
    await edit(LIGHT.name, "リビング").click();
    const change = page.getByRole("dialog", { name: "照明の変更" });
    await expect(change).toContainText(LIGHT.entityId);
    // 置く物そのものは替えられないので、HA の機器の一覧は出ない
    await expect(change.getByRole("group", { name: "Home Assistant の機器" })).toHaveCount(0);
    await change.getByLabel("照明の名前").fill("天井の明かり");
    await change.getByLabel("置く部屋").selectOption({ label: "寝室" });
    await change.getByRole("button", { name: "保存する" }).click();
    await expect(toastOf(page, "照明の変更を保存しました")).toBeVisible();
    await expect(edit("天井の明かり", "寝室")).toBeVisible();
    await expect(edit(LIGHT.name, "リビング")).toHaveCount(0);
  });

  await test.step("削除すると、管理の面から消える。HA の照明は、そのまま", async () => {
    await edit("天井の明かり", "寝室").click();
    await page
      .getByRole("dialog", { name: "照明の変更" })
      .getByRole("button", { name: "この照明を削除する" })
      .click();
    const confirm = page.getByRole("dialog", { name: "照明「天井の明かり」を削除しますか？" });
    await confirm.getByRole("button", { name: "削除する" }).click();
    await expect(toastOf(page, "照明「天井の明かり」を削除しました")).toBeVisible();
    await expect(edit("天井の明かり", "寝室")).toHaveCount(0);
    expect(await haState(LIGHT.entityId)).toBe("off");
  });
});

test("スマホで消すと、HA の照明が消え、部屋のタブレットにも読み込み直さずに出る。タブレットで点けられる", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const living = await seedRoom(admin, "リビング");
  await seedSwitch(admin, living.id, LIGHT);
  await seedSwitch(admin, living.id, FAN);
  await setHomeAssistantSwitchState(LIGHT.entityId, "on");

  const phone = await openPage(browser, "phone");
  await login(phone, "member");
  await openRoom(phone, "リビング");
  const tablet = await openTablet(browser, admin, { name: "リビングのタブレット", room: living });
  await openRoom(tablet, "リビング");

  await test.step("どちらの画面にも、いまの様子が出る。スイッチの言葉は「入っている」「切れている」「入れる」「切る」", async () => {
    for (const page of [phone, tablet]) {
      await expect(deviceCard(page, LIGHT.name)).toHaveAccessibleDescription("点いている");
      await expect(turnButton(page, LIGHT.name, "消す")).toBeEnabled();
      await expect(deviceCard(page, FAN.name)).toHaveAccessibleDescription("切れている");
      await expect(turnButton(page, FAN.name, "入れる")).toBeEnabled();
    }
  });

  await test.step("スマホで「消す」を押すと、HA の照明が消え、スマホの行も「消えている」になる", async () => {
    await turnButton(phone, LIGHT.name, "消す").click();
    await expect.poll(() => haState(LIGHT.entityId)).toBe("off");
    await expect(deviceCard(phone, LIGHT.name)).toHaveAccessibleDescription("消えている");
    await expect(turnButton(phone, LIGHT.name, "点ける")).toBeEnabled();
    expect(await homeAssistantServiceCalls()).toContainEqual(
      expect.objectContaining({
        domain: "light",
        service: "turn_off",
        target: { entity_id: LIGHT.entityId },
      }),
    );
  });

  await test.step("タブレットにも、読み込み直さずに出る。タブレットで「点ける」を押すと、点く", async () => {
    await expect(deviceCard(tablet, LIGHT.name)).toHaveAccessibleDescription("消えている");
    await turnButton(tablet, LIGHT.name, "点ける").click();
    await expect.poll(() => haState(LIGHT.entityId)).toBe("on");
    await expect(deviceCard(tablet, LIGHT.name)).toHaveAccessibleDescription("点いている");
    await expect(deviceCard(phone, LIGHT.name)).toHaveAccessibleDescription("点いている");
  });

  await test.step("HA の側で入れても（壁のスイッチ・HA の画面）、どちらの画面にも出る", async () => {
    await setHomeAssistantSwitchState(FAN.entityId, "on");
    for (const page of [phone, tablet]) {
      await expect(deviceCard(page, FAN.name)).toHaveAccessibleDescription("入っている");
      await expect(turnButton(page, FAN.name, "切る")).toBeEnabled();
    }
  });
});

test("HA で照明が使えない間は、押せず、訳を言う。HA が断った時も、そう言う", async ({ page }) => {
  await login(page, "admin");
  const living = await seedRoom(page, "リビング");
  await seedSwitch(page, living.id, LIGHT);
  await openRoom(page, "リビング");
  const card = deviceCard(page, LIGHT.name);

  await test.step("HA が断ると、照明は変わらず、訳が出る。もう一度押せる", async () => {
    await failHomeAssistantServices(true);
    await turnButton(page, LIGHT.name, "点ける").click();
    await expect(card.getByRole("alert")).toContainText("操作できませんでした。");
    expect(await haState(LIGHT.entityId)).toBe("off");
    await expect(card).toHaveAccessibleDescription("消えている");
    await expect(turnButton(page, LIGHT.name, "点ける")).toBeEnabled();
    await failHomeAssistantServices(false);
  });

  await test.step("HA で使えなくなると、「使えない」と、その訳を言い、押せない。戻ると、また押せる", async () => {
    await setHomeAssistantSwitchState(LIGHT.entityId, "unavailable");
    await expect(card).toHaveAccessibleDescription("使えない");
    await expect(card).toContainText("機器が応答しません");
    await expect(turnButton(page, LIGHT.name, "点ける")).toBeDisabled();
    await setHomeAssistantSwitchState(LIGHT.entityId, "off");
    await expect(card).toHaveAccessibleDescription("消えている");
    await expect(card).not.toContainText("機器が応答しません");
    await expect(turnButton(page, LIGHT.name, "点ける")).toBeEnabled();
  });
});
