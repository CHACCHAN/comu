import { isApiError } from "./api";

/** api の失敗の `code` を、画面に出す言葉に直す。 */
const MESSAGES: Record<string, string> = {
  room_name_taken: "同じ名前の部屋が、もうあります。別の名前にしてください。",
  room_in_use:
    "この部屋には、まだ端末があります。端末を別の部屋へ移すか削除してから、もう一度試してください。",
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
  nobody_reachable:
    "いま出られる端末がありません。ほかの通話の途中か、つながっていないようです。少し待ってから、もう一度試してください。",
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

const FALLBACK = "うまくいきませんでした。少し待ってから、もう一度試してください。";

export function errorMessage(error: unknown): string {
  return (isApiError(error) && MESSAGES[error.code]) || FALLBACK;
}

/** 失敗の `code` だけが分かっている時に、画面に出す言葉。 */
export function messageForCode(code: string): string {
  return MESSAGES[code] ?? FALLBACK;
}
