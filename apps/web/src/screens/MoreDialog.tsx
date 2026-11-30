import type { ReactNode } from "react";
import { AppBuild } from "../ui/AppBuild";
import { Dialog } from "../ui/Dialog";
import { Plate } from "../ui/Plate";
import { TextSizeSwitch } from "../ui/TextSize";
import { ThemeSwitch } from "../ui/Theme";

/**
 * 「その他」。めったに変えない物を 1 か所にまとめる（はま寿司の「その他」のように）:
 * 文字サイズ（標準・大）と、その横に画面の色（自動・明・暗）。タブレットでは、この端末の部屋と名前も出す。
 * `children` は、ほかに置く物（ログインした人の「ログアウト」）。
 */
export function MoreDialog({
  here,
  onClose,
  children,
}: {
  /** この画面を出しているタブレットの、部屋と名前。 */
  here?: { roomName: string; deviceName: string };
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog title="その他" size="wide" onClose={onClose}>
      {here && (
        <p className="flex flex-wrap items-center gap-3 font-display text-xl font-extrabold">
          <span className="text-ink-soft">この端末</span>
          <Plate size="lg">{here.roomName}</Plate>
          <span>{here.deviceName}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5">
        <TextSizeSwitch />
        <ThemeSwitch />
      </div>
      {children}
      <div className="flex justify-end">
        <AppBuild />
      </div>
    </Dialog>
  );
}
