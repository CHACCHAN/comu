import { isApiError } from "./api";

/** api の失敗の `code` を、画面に出す言葉に直す。 */
const MESSAGES: Record<string, string> = {
  room_name_taken: "同じ名前の部屋が、もうあります。別の名前にしてください。",
  room_in_use:
    "この部屋には、まだ端末があります。端末を別の部屋へ移すか削除してから、もう一度試してください。",
  room_not_found: "その部屋が見つかりません。ほかの人が削除したかもしれません。",
  device_not_found: "その端末が見つかりません。もう削除されているかもしれません。",
  pairing_not_found:
    "番号が違うか、期限が切れています。タブレットに出ている番号を確かめてください。",
  pairing_already_approved:
    "この番号は、もう登録に使われています。タブレットの画面を確かめてください。",
  too_many_pairings: "番号を取りすぎました。少し待ってから、もう一度試してください。",
  forbidden: "この操作は、管理者だけができます。",
  invalid_request: "入力した内容を確かめてください。",
  unauthenticated: "ログインが切れました。もう一度ログインしてください。",
  network: "サーバーに届きません。Wi-Fi を確かめて、もう一度試してください。",
};

const FALLBACK = "うまくいきませんでした。少し待ってから、もう一度試してください。";

export function errorMessage(error: unknown): string {
  return (isApiError(error) && MESSAGES[error.code]) || FALLBACK;
}
