// 通話の試験（people.spec.ts・ongoing.spec.ts）で使う道具。画面の操作は、人が見るもの（役割・ラベル・文字）で書く。
import type { Browser, Locator, Page } from "@playwright/test";
import { expect, login, openPage, openTablet, places, seedRoom } from "./support";

export {
  callButton,
  callTablet,
  closeDialog,
  deviceCard,
  openRoom,
  startTogether,
} from "./support";

export const ADMIN = "管理者（試験用）";
export const MEMBER = "家族（試験用）";
export const LIVING = { name: "リビングのタブレット", room: "リビング" };
export const KITCHEN = { name: "キッチンのタブレット", room: "キッチン" };
export const STUDY = { name: "書斎のタブレット", room: "書斎" };

/** 通話の画面（どの画面の上にも、全画面で出る）。見出しの言葉で、どの場面かを見分ける。 */
const layer = (page: Page, name: RegExp) => page.getByRole("dialog", { name });
export const incoming = (page: Page) => layer(page, /から、呼び出しです/);
export const outgoing = (page: Page) => layer(page, /呼び出しています/);
export const talking = (page: Page) => layer(page, /通話中/);

export const hangUpButton = (page: Page) => page.getByRole("button", { name: "切る", exact: true });

/** 「つながっている人」の面（いま comu を開いている人の並び）。 */
export const peopleSection = (page: Page) => page.getByRole("region", { name: "つながっている人" });
/** 「つながっている人」の中の、1 人のカード（名前は「○○ さん」）。いまの様子も、この中に出る。 */
export const personCard = (page: Page, name: string) =>
  peopleSection(page).getByRole("article", { name: `${name} さん`, exact: true });
/** 人のカードの「呼ぶ」。 */
export const personCallButton = (page: Page, name: string) =>
  personCard(page, name).getByRole("button", { name: `${name} さんを呼び出す`, exact: true });
/** 「人」のカードの「呼ぶ」を押す（呼び出しが始まると、通話の画面になる）。 */
export async function callPerson(page: Page, name: string): Promise<void> {
  await personCallButton(page, name).click();
}

/**
 * 「いまの様子」の中の「いまの通話」（家の中で続いている通話の並び）。キオスクの広い画面のホームでは、ホームの面
 * 「いまの様子」に出ている。キオスクの部屋の面では、「いまの様子」の札を押して開いたダイアログの中（`openNow`）。
 * クライアントでは、ホームと部屋の面に、そのまま出ている。
 */
export const ongoingCalls = (page: Page): Locator => page.getByRole("list", { name: "いまの通話" });
/** 続いている通話の「参加する」。 */
export const joinButton = (page: Page): Locator =>
  page.getByRole("button", { name: /の通話に参加する$/ });

/** 通話の画面が片付いて、元の画面（行き先の並びのある画面）に戻っている。 */
export async function expectHome(page: Page): Promise<void> {
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(places(page)).toBeVisible();
}

/** 管理者でログインし、部屋を作り、その部屋のタブレットを開く。 */
export async function house(browser: Browser, tablets: Array<{ name: string; room: string }>) {
  const admin = await openPage(browser, "desktop");
  await login(admin, "admin");
  const pages: Page[] = [];
  for (const tablet of tablets) {
    const room = await seedRoom(admin, tablet.room);
    pages.push(await openTablet(browser, admin, { name: tablet.name, room }));
  }
  return { admin, tablets: pages };
}

/** 家族として、新しいブラウザ（スマホか、パソコン）でログインする。 */
export async function openMember(browser: Browser, size: "phone" | "desktop" = "phone") {
  const page = await openPage(browser, size);
  await login(page, "member");
  return page;
}
