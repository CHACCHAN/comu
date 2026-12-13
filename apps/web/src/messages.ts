import { isApiError } from "./api";

/** api の失敗の `code` を、画面に出す言葉に直す。 */
const MESSAGES: Record<string, string> = {
  room_name_taken: "同じ名前の部屋が、もうあります。別の名前にしてください。",
  room_in_use:
    "この部屋には、まだ端末（タブレット・カメラ・照明など）があります。別の部屋へ移すか削除してから、もう一度試してください。",
  camera_not_found: "そのカメラが見つかりません。もう削除されているかもしれません。",
  home_assistant_unavailable:
    "Home Assistant につながっていません。Home Assistant が動いているかと、comu に入れたトークンを確かめてください。",
  camera_not_in_home_assistant:
    "Home Assistant に、そのカメラがありません。Home Assistant で消されたか、名前（エンティティ）が変わったかもしれません。",
  camera_stream_failed:
    "Home Assistant が、このカメラの映像を出せませんでした。Home Assistant で、カメラが映るかを確かめてください。",
  camera_unreachable:
    "カメラの映像に、つながりませんでした。Home Assistant の映像の口（WebRTC）に、この端末から届くかを確かめてください。",
  camera_changed: "カメラが変えられました。もう一度、開いてください。",
  home_assistant_disconnected: "Home Assistant とのつながりが切れました。",
  camera_already_placed: "そのカメラは、もうほかの部屋に置いてあります。",
  camera_busy: "いま、映像を見ている画面が多すぎます。少し待ってから、もう一度試してください。",
  camera_cannot_pan_tilt: "このカメラは、首振りできません。",
  camera_pan_tilt_failed:
    "カメラを動かせませんでした。Home Assistant で、カメラが動くかを確かめてください。",
  vision_unavailable:
    "車を見る働きは、いま使えません。サーバーに、絵を見るモデルが入っていません。",
  car_camera_not_chosen: "車を見るカメラを、先に選んでください。",
  car_camera_not_found: "そのカメラが見つかりません。もう削除されているかもしれません。",
  car_camera_unavailable:
    "カメラの絵を取れませんでした。カメラが映るかを確かめてから、もう一度試してください。",
  car_reference_limit: "見本が、もういっぱいです。どれかを外してから、もう一度試してください。",
  car_reference_not_found: "その見本が見つかりません。ほかの人が外したかもしれません。",
  switch_not_found: "その照明・スイッチが見つかりません。もう削除されているかもしれません。",
  switch_not_in_home_assistant:
    "Home Assistant に、その照明・スイッチがありません。Home Assistant で消されたか、名前（エンティティ）が変わったかもしれません。",
  switch_failed: "操作できませんでした。Home Assistant で、その機器が動くかを確かめてください。",
  switch_already_placed: "その照明・スイッチは、もうほかの部屋に置いてあります。",
  llm_unavailable: "絵を作る働きは、いま使えません。サーバーに、LLM の接続先が入っていません。",
  llm_failed: "絵を作れませんでした。サーバーの、LLM の設定を確かめてください。",
  llm_timeout: "絵を作るのに、時間がかかりすぎました。少し待ってから、もう一度試してください。",
  llm_too_many: "絵を作る回数が、1 時間の上限になりました。しばらく待ってから、試してください。",
  llm_no_picture: "使える絵が、できませんでした。もう一度「作り直す」を押してください。",
  llm_no_layout: "使える配置の案が、できませんでした。もう一度「作り直す」を押してください。",
  room_not_found: "その部屋が見つかりません。ほかの人が削除したかもしれません。",
  file_too_large: "ファイルが大きすぎます。もっと小さい物を選んでください。",
  unsupported_sound: "この音は使えません。MP3 か WAV の音を選んでください。",
  unsupported_image: "この画像は使えません。写真（JPEG）か PNG・WebP の画像を選んでください。",
  too_many_photos: "写真が、もういっぱいです。どれかを外してから、もう一度試してください。",
  too_many_sound_effects:
    "効果音が、もういっぱいです。どれかを外してから、もう一度試してください。",
  sound_effect_not_found: "その効果音が見つかりません。ほかの人が外したかもしれません。",
  photo_not_found: "その写真が見つかりません。ほかの人が外したかもしれません。",
  device_not_found: "その端末が見つかりません。もう削除されているかもしれません。",
  pairing_not_found:
    "番号が違うか、期限が切れています。タブレットに出ている番号を確かめてください。",
  pairing_already_approved:
    "この番号は、もう登録に使われています。タブレットの画面を確かめてください。",
  too_many_pairings: "番号を取りすぎました。少し待ってから、もう一度試してください。",
  nobody_reachable: "いま出られる端末がありません。少したってから、もう一度呼んでください。",
  already_in_call:
    "いま、ほかの通話に入っています。その通話が終わってから、もう一度試してください。",
  target_not_found: "呼ぶ相手が見つかりません。部屋や端末が、変わったか削除されたようです。",
  media_unavailable: "映像と音声の準備ができませんでした。少し待ってから、もう一度試してください。",
  call_not_found: "この呼び出しは、もう終わっています。",
  call_ended: "この呼び出しは、もう終わっています。",
  not_ringing: "この呼び出しは、もう終わっています。",
  not_joinable: "この通話には、いまは入れません。",
  forbidden: "この操作は、管理者だけができます。",
  invalid_request: "入力した内容を確かめてください。",
  unauthenticated: "ログインが切れました。もう一度ログインしてください。",
  network: "サーバーに届きません。Wi-Fi を確かめて、もう一度試してください。",
};

/**
 * 同じ `code` でも、所によって言い方を変える物（上の `MESSAGES` より先に見る）。
 * LLM の失敗（`llm_*`）は、上では、部屋の絵を作る所の言葉。ホームの配置の案を作る所（`home-layout`）では、案の言葉にする。
 */
const IN_CONTEXT = {
  "home-layout": {
    llm_unavailable:
      "配置の案を作る働きは、いま使えません。サーバーに、LLM の接続先が入っていません。",
    llm_failed: "配置の案を作れませんでした。サーバーの、LLM の設定を確かめてください。",
    llm_timeout:
      "配置の案を作るのに、時間がかかりすぎました。少し待ってから、もう一度試してください。",
    llm_too_many:
      "LLM に頼める回数（絵と配置の案を合わせて）が、1 時間の上限になりました。しばらく待ってから、試してください。",
  },
} satisfies Record<string, Record<string, string>>;

/** 言い方を変える所の名前（`errorMessage` の 2 つ目）。 */
export type MessageContext = keyof typeof IN_CONTEXT;

const FALLBACK = "うまくいきませんでした。少し待ってから、もう一度試してください。";

/** api の失敗を、画面に出す言葉に直す。`context` を渡すと、その所の言い方があれば、そちらを使う。 */
export function errorMessage(error: unknown, context?: MessageContext): string {
  if (!isApiError(error)) return FALLBACK;
  const local: Record<string, string> | undefined = context && IN_CONTEXT[context];
  return local?.[error.code] ?? MESSAGES[error.code] ?? FALLBACK;
}

/** 失敗の `code` だけが分かっている時に、画面に出す言葉。 */
export function messageForCode(code: string): string {
  return MESSAGES[code] ?? FALLBACK;
}
