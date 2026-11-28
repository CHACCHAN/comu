import { useCallback, useState } from "react";

/** 選んであるタブを覚えておく所（このブラウザのタブを閉じるまで）。 */
const KEY = "comu.tab";

function remembered(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/**
 * 選んであるタブ。読み込み直しても、同じタブに戻る（アプリやブラウザを開き直すと、初めのタブから）。
 * 覚えていたタブが、いまの人には無い時（管理者でなくなった、など）は、初めのタブにする。
 */
export function useRememberedTab<T extends string>(
  ids: readonly T[],
  first: T,
): [T, (id: T) => void] {
  const [tab, setTab] = useState<string>(() => remembered() ?? first);
  const choose = useCallback((id: T) => {
    setTab(id);
    try {
      sessionStorage.setItem(KEY, id);
    } catch {
      // 覚えられないブラウザ（保存を止めてある）では、読み込み直すと初めのタブに戻るだけ
    }
  }, []);
  return [ids.find((id) => id === tab) ?? first, choose];
}
