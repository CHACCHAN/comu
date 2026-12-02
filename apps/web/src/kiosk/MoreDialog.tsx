import { appOutdated } from "../tablet-app";
import { AppBuild } from "../ui/AppBuild";
import { Dialog } from "../ui/Dialog";
import { PinIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { RoomName } from "../ui/Plate";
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
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-display text-xl font-extrabold">
        <span className="text-ink-soft">この端末</span>
        {/* 部屋の名前に、「ここ」と同じ印（レールの札・ホームの時計の上） */}
        <span className="flex min-w-0 items-center gap-1.5">
          <PinIcon className="size-6 shrink-0" />
          <RoomName>{here.roomName}</RoomName>
        </span>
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
