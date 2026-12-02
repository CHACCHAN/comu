import { appOutdated } from "../tablet-app";
import { AppBuild } from "../ui/AppBuild";
import { Dialog } from "../ui/Dialog";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { TextSizeSwitch } from "../ui/TextSize";
import { PaletteSwitch, ThemeSwitch } from "../ui/Theme";

/**
 * キオスクの「その他」。めったに変えない物を 1 か所にまとめる（はま寿司の「その他」のように）:
 * この端末の部屋と名前、文字サイズ（標準・大）と、その横に画面の色（自動・明・暗）と、色合い（茶・紺・紫・灰）。
 * アプリ（APK）が古い時は、その知らせ（入れ替えるのは管理者なので、ここで 1 言だけ。管理の端末の行にも出る）。
 * クライアントでは、同じ切り替えが、「設定」の面にある（`client/Settings.tsx`）。
 */
export function MoreDialog({
  here,
  onClose,
}: {
  /** この画面を出しているタブレットの、部屋と名前。 */
  here: { roomName: string; deviceName: string };
  onClose: () => void;
}) {
  return (
    <Dialog title="その他" size="wide" onClose={onClose}>
      <p className="flex flex-wrap items-center gap-3 font-display text-xl font-extrabold">
        <span className="text-ink-soft">この端末</span>
        <Plate size="lg">{here.roomName}</Plate>
        <span>{here.deviceName}</span>
      </p>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
        <TextSizeSwitch />
        <ThemeSwitch />
        <PaletteSwitch />
      </div>
      {appOutdated && <Notice>アプリが古くなっています。新しいアプリを入れてください</Notice>}
      <div className="flex justify-end">
        <AppBuild />
      </div>
    </Dialog>
  );
}
