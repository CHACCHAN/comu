import { createContext } from "react";

/**
 * ガラスの板（`Dialog`）の中か。板の中の透明なガラス（`Button` の `secondary`・`quiet`）は、板ではなく、板の後ろの
 * ページを映す（ライブラリは、板を、ほかのガラスに映さない）。うすい覆いのままだと、後ろのページの字が、ボタンの字に重なって
 * 読みにくいので、板の中では、濃く覆う。`Dialog` が渡し、`Button` が読む。
 */
export const OnPane = createContext(false);
