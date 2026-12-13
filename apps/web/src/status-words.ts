import type { SwitchKind } from "@comu/shared";

/**
 * いまの様子の 1 言（灯りの横・行・札に出す、短い形）。同じ様子は、どの画面でも、ここの言葉で言う。
 * 文で言う所（知らせ・押せない訳）は「です・ます」で、それぞれの所に書く。
 * 通話の様子（通話中・呼び出し中・放送中）は `calls/ongoing.ts` の `ACTIVITY_WORDS`。
 */
export const STATUS_WORDS = {
  /** つながっていて、通話していない（タブレット・人・部屋）。 */
  callable: "呼べる",
  /** つながっていない。 */
  offline: "つながらない",
  /** サーバーとつながらず、分からない。 */
  unknown: "分からない",
  /** この画面を出しているタブレットの部屋。 */
  here: "ここ",
  /** この画面を出しているタブレット。 */
  thisDevice: "この端末",
  /** 部屋に端末が無い。 */
  empty: "端末なし",
  /** カメラが、いま映せる。 */
  watchable: "映せる",
  /** カメラが、いまは映せない。 */
  unwatchable: "映せない",
  /** タブレットのアプリ（APK）が、画面が要る版より古い。 */
  appOutdated: "アプリが古い",
  /** 照明が点いている・消えている（`SWITCH_WORDS` の `light`）。 */
  lightOn: "点いている",
  lightOff: "消えている",
  /** スイッチ（扇風機など）が入っている・切れている（`SWITCH_WORDS` の `switch`）。 */
  switchOn: "入っている",
  switchOff: "切れている",
  /** 照明・スイッチが、いまは操作できない（訳は、文で添える）。 */
  unusable: "使えない",
  /** 車が、家にある・ない（カメラの絵から、api が決める）。分からない時は `unknown`。 */
  carHome: "ある",
  carAway: "ない",
} as const;

/**
 * 照明とスイッチの、種類ごとの言葉（キオスクのカードと、クライアントの行で同じ）。
 * 様子の 1 言（`on`・`off`）と、ボタンの言葉（`turnOn`・`turnOff`）、押して返事を待っている間の言葉（`turningOn`・`turningOff`）。
 * ボタンは、押すと何が起きるかを言う（いまの様子は、様子の 1 言が言う）。
 */
export const SWITCH_WORDS: Record<
  SwitchKind,
  {
    /** 物の呼び方（「照明の変更」「照明「…」を登録しました」）。 */
    noun: string;
    on: string;
    off: string;
    turnOn: string;
    turnOff: string;
    turningOn: string;
    turningOff: string;
  }
> = {
  light: {
    noun: "照明",
    on: STATUS_WORDS.lightOn,
    off: STATUS_WORDS.lightOff,
    turnOn: "点ける",
    turnOff: "消す",
    turningOn: "点けています",
    turningOff: "消しています",
  },
  switch: {
    noun: "スイッチ",
    on: STATUS_WORDS.switchOn,
    off: STATUS_WORDS.switchOff,
    turnOn: "入れる",
    turnOff: "切る",
    turningOn: "入れています",
    turningOff: "切っています",
  },
};
