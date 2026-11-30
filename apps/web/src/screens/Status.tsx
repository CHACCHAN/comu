import { errorMessage } from "../messages";
import { Button } from "../ui/Button";
import { CARD } from "../ui/Card";
import { cx } from "../ui/cx";
import { RetryIcon } from "../ui/icons";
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
          "mx-auto flex w-full max-w-3xl animate-pop flex-col items-center gap-5 px-5 py-8 text-center sm:px-10 md:gap-6 md:py-12",
        )}
      >
        <div
          aria-hidden="true"
          className="flex items-center gap-3 rounded-lg bg-well px-6 py-5 sm:gap-5 sm:px-9 md:py-6"
        >
          <Picture kind="tablet" className="h-16 w-auto sm:h-24" />
          <span className="flex items-center gap-2 sm:gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                style={{ animationDelay: `${i * 0.28}s` }}
                className="size-3 animate-voice rounded-full bg-lamp sm:size-3.5"
              />
            ))}
          </span>
          <Picture kind="server" lit={false} className="h-16 w-auto sm:h-24" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <h1 className="font-display text-2xl font-extrabold md:text-4xl">いまは使えません</h1>
          <p className="max-w-[28em] text-lg text-ink-soft md:text-xl">{errorMessage(error)}</p>
        </div>
        <Button
          variant="primary"
          size="xl"
          shine
          onClick={onRetry}
          className="max-md:min-h-touch-lg max-md:text-xl"
        >
          <RetryIcon className="size-8 shrink-0" />
          もう一度試す
        </Button>
        <p className="flex items-center gap-3 font-display font-extrabold text-ink-soft md:text-lg">
          <WaitingDots className="size-2.5" />
          つながるまで、自動で試し続けます
        </p>
      </div>
    </Shell>
  );
}
