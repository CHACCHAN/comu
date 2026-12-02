import { errorMessage } from "../messages";
import { BigNotice } from "../ui/BigNotice";
import { Button } from "../ui/Button";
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
 * くり返す動きは、その点だけ。
 */
export function Unreachable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Shell bottom={<TextSizeSwitch />} className="flex flex-col justify-center">
      <BigNotice
        picture={
          <span className="flex items-center gap-3 sm:gap-5">
            <Picture kind="tablet" className="h-14 w-auto md:h-24" />
            <span className="flex items-center gap-2 sm:gap-3">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${i * 0.28}s` }}
                  className="size-3 animate-voice rounded-full bg-lamp sm:size-3.5"
                />
              ))}
            </span>
            <Picture kind="server" lit={false} className="h-14 w-auto md:h-24" />
          </span>
        }
        title="いまは使えません"
        action={
          <Button variant="primary" size="big" shine onClick={onRetry}>
            <RetryIcon />
            もう一度試す
          </Button>
        }
        footer={
          <p className="font-display text-sm font-extrabold text-ink-soft md:text-lg">
            <span className="inline-block">つながるまで、</span>
            <span className="inline-block">自動で試し続けます</span>
          </p>
        }
      >
        {errorMessage(error)}
      </BigNotice>
    </Shell>
  );
}
