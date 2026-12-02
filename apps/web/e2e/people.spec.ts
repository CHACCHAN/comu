// 人を呼び出す: ログインして comu を開いている人（スマホ・パソコン）を、タブレットやほかの人から呼び出せる。
// 本物の api と LiveKit を相手に、Chromium の作り物のカメラとマイクで、映像が届く所まで確かめる。
import {
  ADMIN,
  callPerson,
  expectHome,
  hangUpButton,
  house,
  incoming,
  LIVING,
  MEMBER,
  ongoingCalls,
  openMember,
  outgoing,
  peopleSection,
  personCard,
  talking,
} from "./call-support";
import {
  expect,
  expectPlaying,
  login,
  openPage,
  openPeople,
  places,
  test,
  videoOf,
} from "./support";

/** 行き先の「人」。いま開いている人の数の札が付く（読み上げは「いま 2 人」。誰もいなければ、札は出ない）。 */
const peoplePlace = (page: Parameters<typeof places>[0]) =>
  places(page).getByRole("button", { name: /^人/ });

test("タブレットから、スマホで comu を開いている人を呼び出せる。出ると映像が届き、画面を閉じると、並びから消える", async ({
  browser,
}) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");

  await test.step("画面を開いている人だけが、「人」の「つながっている人」に並ぶ。行き先の「人」に、人数が出る", async () => {
    await expect(peoplePlace(tablet)).toContainText("いま 1 人");
    await openPeople(tablet);
    // 管理者は、パソコンで開いている。家族は、まだ開いていない
    await expect(personCard(tablet, ADMIN)).toContainText("呼べる");
    await expect(personCard(tablet, MEMBER)).toHaveCount(0);
  });

  const phone = await openMember(browser);
  await openPeople(phone);

  await test.step("スマホで開くと、タブレットの並びに出る。自分の画面には、自分は出ない", async () => {
    await expect(peoplePlace(tablet)).toContainText("いま 2 人");
    await expect(personCard(tablet, MEMBER)).toContainText("呼べる");
    await expect(personCard(phone, ADMIN)).toBeVisible();
    await expect(personCard(phone, MEMBER)).toHaveCount(0);
  });

  await callPerson(tablet, MEMBER);

  await test.step("スマホが鳴り、どの部屋からかが分かる", async () => {
    await expect(outgoing(tablet)).toContainText(MEMBER);
    await expect(incoming(phone)).toContainText("リビング");
    await expect(incoming(phone).getByRole("button", { name: "出ない" })).toBeVisible();
  });

  await incoming(phone).getByRole("button", { name: "出る" }).click();

  await test.step("両方で、相手の映像が本当に流れる", async () => {
    await expect(talking(tablet)).toContainText(`${MEMBER}と通話中`);
    await expect(talking(phone)).toContainText("リビングと通話中");
    await expectPlaying(videoOf(tablet, MEMBER));
    await expectPlaying(videoOf(phone, "リビング"));
  });

  await test.step("切ると、両方ともホームに戻る", async () => {
    await hangUpButton(tablet).click();
    await expectHome(tablet);
    await expect(phone.getByText("通話が終わりました。")).toBeVisible();
    await expectHome(phone);
  });

  await test.step("スマホの画面を閉じると、タブレットの並びから消える", async () => {
    await phone.context().close();
    await expect(personCard(tablet, MEMBER)).toHaveCount(0);
    await expect(personCard(tablet, ADMIN)).toBeVisible();
    await expect(peoplePlace(tablet)).toContainText("いま 1 人");
  });
});

test("人から人へも呼び出せる。「出ない」を押すと、かけた側に伝わる。誰も開いていなければ、そのことを言う", async ({
  browser,
}) => {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  await openPeople(admin);
  await expect(peopleSection(admin)).toContainText("いまは、誰もつながっていません");
  // 上の帯の「人」には、誰もいない間、数が付かない
  await expect(peoplePlace(admin)).toHaveText("人");

  const phone = await openMember(browser);
  // 開くと、読み込み直さなくても、カードが出る
  await expect(personCard(admin, MEMBER)).toContainText("呼べる");
  await callPerson(admin, MEMBER);
  await expect(outgoing(admin)).toContainText(MEMBER);
  await expect(incoming(phone)).toContainText(`${ADMIN} さん`);

  await incoming(phone).getByRole("button", { name: "出ない" }).click();
  await expect(admin.getByText(`${MEMBER}は、いまは出られないそうです。`)).toBeVisible();
  await expectHome(admin);
  await expectHome(phone);
});

test("同じ人が、スマホとパソコンで開いていると、両方が鳴る。片方で出ると、もう片方は黙って鳴りやみ、通話は続く", async ({
  browser,
}) => {
  const {
    tablets: [tablet],
  } = await house(browser, [LIVING]);
  if (!tablet) throw new Error("タブレットが無い");
  const phone = await openMember(browser);
  const desktop = await openMember(browser, "desktop");

  await openPeople(tablet);
  await callPerson(tablet, MEMBER);
  await expect(incoming(phone)).toBeVisible();
  await expect(incoming(desktop)).toBeVisible();

  await incoming(phone).getByRole("button", { name: "出る" }).click();
  await expectPlaying(videoOf(tablet, MEMBER));

  await test.step("パソコンは、知らせも出さずに鳴りやむ。誰と通話中かは、「いまの様子」で分かる", async () => {
    await expect(desktop.getByRole("dialog")).toHaveCount(0);
    const call = ongoingCalls(desktop).getByRole("listitem");
    await expect(call).toContainText(`リビング と ${MEMBER} さん`);
    await expect(call).toContainText("通話中");
    await expect(call).toContainText("あなたも、この通話に入っています。");
    await expect(call.getByRole("button")).toHaveCount(0);
  });

  await test.step("パソコンを読み込み直しても、スマホの通話は切れない", async () => {
    await desktop.reload();
    await expect(ongoingCalls(desktop)).toContainText("通話中");
    // 読み込み直した画面が「いまの通話」を確かめ終わるまで待ってから、続いていることを見る
    await desktop.waitForTimeout(1_500);
    await expect(desktop.getByRole("dialog")).toHaveCount(0);
    await expectPlaying(videoOf(tablet, MEMBER));
    await expectPlaying(videoOf(phone, "リビング"));
  });

  await hangUpButton(phone).click();
  await expectHome(phone);
  await expect(tablet.getByText("通話が終わりました。")).toBeVisible();
  await expect(ongoingCalls(desktop)).toHaveCount(0);
});
