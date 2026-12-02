// 家の中で続いている通話: 誰が、どことつないでいるかが、どの画面にも出て（タブレットのホームと部屋の面は「いまの様子」、
// スマホ・パソコンのホームと部屋の面は「いまの通話」）、
// 始まっている通話には、呼ばれていない端末・人も、途中から入れる。
import type { Page } from "@playwright/test";
import {
  callTablet,
  deviceCard,
  expectHome,
  hangUpButton,
  house,
  incoming,
  joinButton,
  KITCHEN,
  LIVING,
  MEMBER,
  ongoingCalls,
  openMember,
  openRoom,
  outgoing,
  STUDY,
  talking,
} from "./call-support";
import { callButton, expect, expectPlaying, openNow, roomPlace, test, videoOf } from "./support";

/** 続いている通話の 1 行。 */
const ongoing = (page: Page) => ongoingCalls(page).getByRole("listitem");

test("通話が始まると、どの画面にも、誰と誰が通話中かが出る。呼ばれていないタブレットも「参加する」で入れ、切った後で入り直せる", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const {
    tablets: [kitchen, living, study],
  } = await house(browser, [KITCHEN, LIVING, STUDY]);
  if (!kitchen || !living || !study) throw new Error("タブレットが無い");
  const phone = await openMember(browser);
  // タブレット（広い画面）のホームには、「いまの様子」の面に「いまの通話」が出る。まだ通話は無い
  await expect(study.getByRole("region", { name: "いまの様子" })).toBeVisible();
  await expect(ongoingCalls(study)).toHaveCount(0);

  await callTablet(kitchen, "リビング", LIVING.name);

  await test.step("呼び出している間は、「呼び出し中」と出る。まだ、途中からは入れない", async () => {
    await expect(incoming(living)).toBeVisible();
    await expect(ongoing(study)).toContainText("キッチン から リビング へ");
    await expect(ongoing(study)).toContainText("呼び出し中");
    await expect(joinButton(study)).toHaveCount(0);
    // レールの部屋も、かけた側は「呼び出し中」と言う
    await expect(roomPlace(study, "キッチン")).toContainText("呼び出し中");
    // 部屋の面のタブレットのカードも、かけた側は「呼び出し中」と言う
    await openRoom(phone, "キッチン");
    await expect(deviceCard(phone, KITCHEN.name)).toHaveAccessibleDescription("呼び出し中");
  });

  await incoming(living).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(kitchen, "リビング"));

  await test.step("通話が始まると、通話にいないタブレットにも、スマホにも、誰と誰が通話中かが出る", async () => {
    await expect(ongoing(study)).toHaveCount(1);
    await expect(ongoing(study)).toContainText("キッチン と リビング");
    await expect(ongoing(study)).toContainText("通話中");
    await expect(joinButton(study)).toBeVisible();
    // レールの部屋も、通話中と言う
    for (const tablet of [KITCHEN, LIVING]) {
      await expect(roomPlace(study, tablet.room)).toContainText("通話中");
    }
    await expect(roomPlace(study, "書斎")).toContainText("ここ");
    // 部屋の面のタブレットのカードも、「呼べる」の代わりに、通話中と言う
    await expect(deviceCard(phone, KITCHEN.name)).toHaveAccessibleDescription("通話中");
    await openRoom(phone, "リビング");
    await expect(deviceCard(phone, LIVING.name)).toHaveAccessibleDescription("通話中");
    await openRoom(phone, "書斎");
    await expect(deviceCard(phone, STUDY.name)).toHaveAccessibleDescription("呼べる");
    // スマホの部屋の面には、見出しの下に「いまの通話」が、そのまま出る
    await expect(ongoing(phone)).toHaveCount(1);
    await expect(ongoing(phone)).toContainText("キッチン と リビング");
    await expect(ongoing(phone)).toContainText("通話中");
    await expect(joinButton(phone)).toBeVisible();
  });

  await joinButton(study).click();

  await test.step("書斎が途中から入ると、3 つの部屋の映像が、たがいに届く", async () => {
    await expect(talking(study)).toContainText("キッチン・リビングと通話中");
    await expectPlaying(videoOf(study, "キッチン"));
    await expectPlaying(videoOf(study, "リビング"));
    await expectPlaying(videoOf(kitchen, "書斎"));
    await expectPlaying(videoOf(living, "書斎"));
    await expect(talking(kitchen)).toContainText("リビング・書斎と通話中");
    // スマホの「いまの通話」も、3 つの部屋になる
    await expect(ongoing(phone)).toContainText("キッチン と リビング と 書斎");
  });

  await test.step("かけた側が切っても、残った 2 部屋で続く。切った側は、入り直せる", async () => {
    await hangUpButton(kitchen).click();
    await expectHome(kitchen);
    await expect(videoOf(living, "キッチン")).toHaveCount(0);
    await expectPlaying(videoOf(living, "書斎"));
    // かけた側は、かけた部屋の面に戻っている。下の帯の札を押すと、続いている通話が出る
    await openNow(kitchen);
    await expect(ongoing(kitchen)).toContainText("リビング と 書斎");

    await joinButton(kitchen).click();
    await expect(talking(kitchen)).toContainText("リビング・書斎と通話中");
    await expectPlaying(videoOf(kitchen, "リビング"));
    await expectPlaying(videoOf(living, "キッチン"));
    // 入り直した相手は、1 つだけ出る（「切った」の行と、2 つにはならない）
    await expect(study.getByLabel("キッチンの映像", { exact: true })).toHaveCount(1);
    await expect(ongoing(phone)).toContainText("キッチン と リビング と 書斎");
  });

  await test.step("最後の 1 部屋になると終わり、「いまの通話」も消える", async () => {
    await hangUpButton(kitchen).click();
    await hangUpButton(study).click();
    await expect(living.getByText("通話が終わりました。")).toBeVisible();
    await expectHome(living);
    for (const page of [study, phone, living]) await expect(ongoingCalls(page)).toHaveCount(0);
    await expect(roomPlace(study, "リビング")).toContainText("呼べる");
  });
});

test("スマホの人も、タブレットどうしの通話に、途中から入れる。出ても、通話は続く", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const {
    tablets: [kitchen, living],
  } = await house(browser, [KITCHEN, LIVING]);
  if (!kitchen || !living) throw new Error("タブレットが無い");
  const phone = await openMember(browser);

  await callTablet(kitchen, "リビング", LIVING.name);
  await incoming(living).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(living, "キッチン"));

  // スマホのホームには、続いている通話と「参加する」が、そのまま出ている（札を押して開かなくてよい）
  await expect(phone.getByRole("heading", { name: "いまの通話", level: 2 })).toBeVisible();
  await expect(ongoing(phone)).toContainText("キッチン と リビング");
  await expect(ongoing(phone)).toContainText("通話中");
  // ホームのタブレットの行も、「呼べる」の代わりに、通話中と言う（呼べない）
  for (const tablet of [KITCHEN, LIVING]) {
    await expect(callButton(phone, tablet.name)).toBeDisabled();
  }
  await phone.getByRole("button", { name: "キッチン と リビング の通話に参加する" }).click();

  await test.step("スマホに、2 つの部屋の映像が届き、タブレットには、その人の映像が届く", async () => {
    await expect(talking(phone)).toContainText("キッチン・リビングと通話中");
    await expectPlaying(videoOf(phone, "キッチン"));
    await expectPlaying(videoOf(phone, "リビング"));
    await expectPlaying(videoOf(kitchen, MEMBER));
    await expectPlaying(videoOf(living, MEMBER));
  });

  await test.step("スマホが切っても、タブレットどうしの通話は続く", async () => {
    await hangUpButton(phone).click();
    await expectHome(phone);
    await expect(videoOf(kitchen, MEMBER)).toHaveCount(0);
    await expectPlaying(videoOf(kitchen, "リビング"));
    await expect(ongoing(phone)).toContainText("キッチン と リビング");
    await expect(joinButton(phone)).toBeVisible();
  });
});

test("放送は、どこからどこへかが出るが、途中からは入れない。呼び出しをやめると、消える", async ({
  browser,
}) => {
  const {
    tablets: [kitchen, living, study],
  } = await house(browser, [KITCHEN, LIVING, STUDY]);
  if (!kitchen || !living || !study) throw new Error("タブレットが無い");

  await callTablet(kitchen, "リビング", LIVING.name);
  await expect(ongoing(study)).toContainText("呼び出し中");
  await outgoing(kitchen).getByRole("button", { name: "やめる" }).click();
  await expect(ongoingCalls(study)).toHaveCount(0);
  await expectHome(living);

  await kitchen.getByRole("button", { name: "放送・まとめて呼ぶ" }).click();
  const dialog = kitchen.getByRole("dialog", { name: "放送・まとめて呼ぶ" });
  await dialog.getByRole("radio", { name: /^放送する/ }).check();
  await dialog.getByRole("checkbox", { name: "リビング" }).check();
  await dialog.getByRole("button", { name: "放送を始める" }).click();

  await expectPlaying(videoOf(living, "キッチン"));
  await expect(ongoing(study)).toContainText("キッチン から リビング へ");
  await expect(ongoing(study)).toContainText("放送中");
  await expect(joinButton(study)).toHaveCount(0);

  await kitchen.getByRole("button", { name: "放送を終える" }).click();
  await expect(ongoingCalls(study)).toHaveCount(0);
});
