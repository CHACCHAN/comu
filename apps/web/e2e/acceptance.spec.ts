// フェーズ 1 の受け入れ: 管理者がログインして部屋を作り、タブレットを番号で登録し、最後に削除する。
import {
  addRoom,
  callButton,
  deviceCard,
  expect,
  expectTablet,
  login,
  openMore,
  openPage,
  openRoom,
  places,
  readCode,
  roomPanel,
  roomPlace,
  soundButton,
  startRegistration,
  submitAddDevice,
  test,
  toastOf,
  VIEWPORT,
} from "./support";

for (const adminSize of ["desktop", "phone"] as const) {
  const label = adminSize === "desktop" ? "パソコン" : "スマホ";

  test(`管理者（${label}）がタブレットを登録し、削除すると、タブレットは未登録に戻る`, async ({
    browser,
  }) => {
    const admin = await openPage(browser, adminSize);
    const tablet = await openPage(browser, "tablet");

    await test.step("管理者がログインして、部屋を追加する", async () => {
      // ログインすると「ホーム」が出る。誰の画面かは、「設定」に出る
      await login(admin, "admin");
      await expect(await openMore(admin)).toContainText("管理者（試験用） さん");
      await addRoom(admin, "リビング");
    });

    const code = await test.step("タブレットで登録を始めると、番号が出る", () =>
      startRegistration(tablet));
    // アプリの設定（つなぐ先）は、アプリの中にだけ出る。ブラウザには無い
    await expect(tablet.getByRole("button", { name: "つなぐ先を変える" })).toHaveCount(0);

    await test.step("管理者が、番号・名前・部屋を入れて登録する", async () => {
      await admin.getByRole("button", { name: "端末を追加" }).click();
      const dialog = admin.getByRole("dialog", { name: "端末を追加" });
      await expect(dialog).toBeVisible();
      if (adminSize === "phone") {
        // スマホでは、画面の下に寄せて浮かぶシートとして出る（左右と下の端から、0.5rem＝8px 離す）
        await expect
          .poll(async () => {
            const box = await dialog.boundingBox();
            return box && { width: box.width, bottom: Math.round(box.y + box.height) };
          })
          .toEqual({ width: VIEWPORT.phone.width - 16, bottom: VIEWPORT.phone.height - 8 });
      }
      await submitAddDevice(admin, { code, name: "リビングのタブレット", room: "リビング" });
      await expect(toastOf(admin, "端末「リビングのタブレット」を登録しました")).toBeVisible();
      await expect(dialog).toBeHidden();
    });

    const expectTabletHome = async () => {
      // 「その他」に、この端末の部屋（名札）と名前
      await expectTablet(tablet, /リビング.*リビングのタブレット/);
      // レールの、この端末の部屋に「ここ」と出る
      await expect(roomPlace(tablet, "リビング")).toContainText("ここ");
      // 部屋の面に、この端末のカードがあり、印が付いている。自分は呼べず、理由が出ている
      await openRoom(tablet, "リビング");
      const own = deviceCard(tablet, "リビングのタブレット");
      await expect(own).toHaveAccessibleDescription("この端末");
      await expect(own).toContainText("自分は呼べません");
      await expect(callButton(own, "リビングのタブレット")).toBeDisabled();
      await expect(soundButton(own, "リビングのタブレット")).toBeDisabled();
    };

    await test.step("タブレットは、ひとりでにホームへ切り替わる", async () => {
      await expectTabletHome();
      await expect(tablet).toHaveURL("/kiosk");
      // タブレットには、管理の操作を出さない
      await expect(tablet.getByRole("button", { name: /追加|変更|ログアウト/ })).toHaveCount(0);
      await expect(places(tablet).getByRole("button", { name: /^(管理|設定)$/ })).toHaveCount(0);
    });

    await test.step("読み込み直しても、登録されたまま", async () => {
      await tablet.reload();
      await expectTabletHome();
    });

    await test.step("管理者の一覧で、部屋の下に端末が出る", async () => {
      await expect(roomPanel(admin, "リビング").getByText("リビングのタブレット")).toBeVisible();
      // タブレットがつながっていることも、読み込み直さずに出る（フェーズ 2）
      await expect(roomPanel(admin, "リビング")).toContainText("つながっています");
    });

    await test.step("管理者が端末を削除する", async () => {
      await admin.getByRole("button", { name: "端末「リビングのタブレット」を変更" }).click();
      await admin.getByRole("button", { name: "この端末を削除する" }).click();
      const confirm = admin.getByRole("dialog", {
        name: "端末「リビングのタブレット」を削除しますか？",
      });
      await expect(confirm).toContainText("タブレットで登録をやり直します");
      await confirm.getByRole("button", { name: "削除する" }).click();
      await expect(toastOf(admin, "端末「リビングのタブレット」を削除しました")).toBeVisible();
      await expect(roomPanel(admin, "リビング")).toContainText(
        "この部屋には、まだ端末がありません。",
      );
    });

    await test.step("タブレットは未登録へ戻り、読み込み直しても、そのまま", async () => {
      // キオスクは、登録の番号に戻る
      await readCode(tablet);
      // 使えなくなったトークンを持ち続けない: 読み込み直しても、登録の番号のまま
      await tablet.reload();
      await readCode(tablet);
      await expect(tablet).toHaveURL("/kiosk");
    });
  });
}
