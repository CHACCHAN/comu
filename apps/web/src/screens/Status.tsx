import { errorMessage } from "../messages";
import { Button } from "../ui/Button";
import { Wordmark } from "../ui/Wordmark";

/** 開いた直後、送り主を確かめている間の画面。 */
export function Starting() {
  return (
    <main className="flex min-h-dvh items-center justify-center" aria-busy="true">
      <Wordmark className="animate-voice text-4xl" />
      <span className="sr-only">読み込んでいます</span>
    </main>
  );
}

/** api に届かない時の画面。サーバーが止まっていても、タブレットにはこれが出る。 */
export function Unreachable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <main className="page-gutter flex min-h-dvh flex-col items-center justify-center gap-6 py-10 text-center">
      <Wordmark className="text-3xl" />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">いまは使えません</h1>
        <p className="max-w-[28em] text-ink-soft">{errorMessage(error)}</p>
        <p className="text-sm text-ink-soft">つながるまで、自動で試し続けます。</p>
      </div>
      <Button variant="primary" size="lg" onClick={onRetry}>
        もう一度試す
      </Button>
    </main>
  );
}
