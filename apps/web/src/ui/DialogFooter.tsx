import type { ReactNode } from "react";

/**
 * ダイアログの下に、付いたままの段。中身が長くて送る時も、「始める」などは、いつも見えている。
 * `Dialog` の中身（か、その中の `<form>`）の、いちばん下に置く。左右と下は、ダイアログの余白の分まで、面の色で覆う。
 * 中に置くのは、主役のボタンと「やめる」まで（スマホで、画面の高さの 1/3 を超えないように）。
 */
export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    // ダイアログの中身の下の余白（--pad）の分だけ、下へずらして付ける（付く位置は、余白の内側で決まるので、
    // そのままだと余白の分だけ浮いて、後ろの中身が、下にのぞく）
    <div className="sticky -bottom-(--pad) z-20 -mx-5 -mb-(--pad) border-line border-t-[0.09rem] bg-surface px-5 pt-3 pb-(--pad) [--pad:max(1.25rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:px-7 sm:pb-5 sm:[--pad:1.75rem]">
      {children}
    </div>
  );
}
