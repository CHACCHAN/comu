// 画面の版。サーバーに新しい画面が出たことに気づいて、壁のタブレットが自分で読み込み直すために使う。
//   - この画面の版: ビルドの時に、入口の HTML に入る（vite.config.ts の `comu-build`）。開発では無い
//   - サーバーが配っている版: 合図がつながるたびに、`hello` で届く
// 読み込み直すのは、タブレットのホームだけ（`useReloadOnNewBuild`）。人が使うブラウザは、入力の途中かもしれないので、触らない。
import { useEffect, useSyncExternalStore } from "react";

/** 読み込み直した版を覚える鍵（同じ版のために、2 度は読み込み直さない）。 */
const RELOADED_FOR = "comu.reloadedForBuild";

/** いま開いている画面の版。開発（Vite が配る画面）では null。 */
const ownBuild: string | null =
  document.querySelector<HTMLMetaElement>('meta[name="comu-build"]')?.content ?? null;

/** サーバーが配っている版が、開いている画面と違うか。違えば、その版。 */
export function newerBuild(own: string | null, served: string | null | undefined): string | null {
  if (own === null || served === null || served === undefined) return null;
  return served === own ? null : served;
}

let waiting: string | null = null;
const listeners = new Set<() => void>();

/** `hello` で届いた、サーバーが配っている版を伝える。 */
export function noteServedBuild(served: string | null | undefined): void {
  const next = newerBuild(ownBuild, served);
  if (next === waiting) return;
  waiting = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * サーバーに新しい画面が出ていたら、読み込み直す。`busy`（通話の途中など）の間は待ち、終わってから読み込み直す。
 * 読み込み直しても版が合わない時（古い画面が、どこかに覚えられている時）に、くり返さないよう、同じ版のためには 1 度だけ。
 */
export function useReloadOnNewBuild(busy: boolean): void {
  const next = useSyncExternalStore(subscribe, () => waiting);
  useEffect(() => {
    if (next === null || busy) return;
    try {
      if (sessionStorage.getItem(RELOADED_FOR) === next) return;
      sessionStorage.setItem(RELOADED_FOR, next);
    } catch {
      // 覚えられないブラウザでは、くり返しを止められないので、読み込み直さない
      return;
    }
    console.info(`comu: 新しい画面（${next}）が出たので、読み込み直す`);
    window.location.reload();
  }, [next, busy]);
}
