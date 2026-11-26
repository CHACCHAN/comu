import { errorMessage } from "../messages";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { Picture } from "../ui/Picture";
import { Shell } from "../ui/Shell";
import { TextSizeSwitch } from "../ui/TextSize";
import { WaitingDots } from "../ui/Waiting";

/**
 * 開いた直後、送り主を確かめている間の画面。枠（上と下の帯）は、次の画面と同じ場所に出しておく。
 * すぐに済む時は、何も出さない（待っている印は、少し遅れて出る）。
 */
export function Starting() {
  return (
    <Shell bottom={<TextSizeSwitch />} className="flex items-center justify-center">
      <div
        aria-busy="true"
        className="flex animate-fade flex-col items-center gap-4 [animation-delay:350ms]"
      >
        <WaitingDots className="size-4" />
        <span className="sr-only">読み込んでいます</span>
      </div>
    </Shell>
  );
}

/**
 * api に届かない時の画面。サーバーが止まっていても、タブレットにはこれが出る。
 * こわがらせない: 赤は使わず、「いま、つなごうとしている」ことを絵で見せる（端末からサーバーへ、点が向かっていく）。
 */
export function Unreachable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Shell bottom={<TextSizeSwitch />} className="flex flex-col justify-center">
      <div
        className={cx(
          CARD,
          "mx-auto flex w-full max-w-2xl animate-pop flex-col items-center gap-5 px-5 py-8 text-center sm:px-10 sm:py-10",
        )}
      >
        <div
          aria-hidden="true"
          className="flex items-center gap-3 rounded-md bg-well px-5 py-4 sm:gap-4 sm:px-7"
        >
          <Picture kind="tablet" className="h-16 w-auto sm:h-20" />
          <span className="flex items-center gap-2 sm:gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                style={{ animationDelay: `${i * 0.28}s` }}
                className="size-2.5 animate-voice rounded-full bg-lamp"
              />
            ))}
          </span>
          <Picture kind="server" lit={false} className="h-16 w-auto sm:h-20" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <h1 className="font-display text-2xl font-extrabold lg:text-3xl">いまは使えません</h1>
          <p className="max-w-[28em] text-lg text-ink-soft">{errorMessage(error)}</p>
        </div>
        <Button variant="primary" size="lg" onClick={onRetry}>
          もう一度試す
        </Button>
        <p className="flex items-center gap-3 font-display text-sm font-extrabold text-ink-soft">
          <WaitingDots className="size-2" />
          つながるまで、自動で試し続けます。
        </p>
      </div>
    </Shell>
  );
}
