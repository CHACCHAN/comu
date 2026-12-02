import { errorMessage } from "../messages";
import { Button } from "../ui/Button";
import { RetryIcon } from "../ui/icons";
import { Picture } from "../ui/Picture";
import { TextSizeSwitch } from "../ui/TextSize";
import { WaitingDots } from "../ui/Waiting";
import { PageHero, PageNote, WebFrame } from "../ui/WebPage";
import { Wordmark } from "../ui/Wordmark";

/**
 * 開いた直後、送り主を確かめている間の画面。枠（上と下の帯）は、入口の画面（ログイン・登録の番号）と同じ場所に出しておく。
 * すぐに済む時は、何も出さない（待っている印は、少し遅れて出る）。
 */
export function Starting() {
  return (
    <WebFrame brand={<Wordmark />} bottom={<TextSizeSwitch />}>
      <div
        aria-busy="true"
        className="flex flex-1 animate-fade items-center justify-center [animation-delay:350ms]"
      >
        <WaitingDots className="size-4" />
        <span className="sr-only">読み込んでいます</span>
      </div>
    </WebFrame>
  );
}

/**
 * api に届かない時の画面。サーバーが止まっていても、タブレットにはこれが出る。入口の画面と同じ、顔の形:
 * 見出し・訳・「もう一度試す」と、ひとりでに試し続けていること。絵は、端末からサーバーへ、点が向かっていく。
 * こわがらせない: 赤は使わない。くり返す動きは、その点だけ。
 */
export function Unreachable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <WebFrame brand={<Wordmark />} bottom={<TextSizeSwitch />}>
      <PageHero
        title="いまは使えません"
        note={errorMessage(error)}
        actions={
          <>
            <Button variant="primary" size="big" onClick={onRetry}>
              <RetryIcon />
              もう一度試す
            </Button>
            <PageNote>つながるまで、自動で試し続けます</PageNote>
          </>
        }
        picture={
          <span className="flex items-center gap-4 md:gap-6">
            <Picture kind="tablet" className="h-16 w-auto md:h-28" />
            <WaitingDots className="size-3 md:size-4" />
            <Picture kind="server" lit={false} className="h-16 w-auto md:h-28" />
          </span>
        }
      />
    </WebFrame>
  );
}
