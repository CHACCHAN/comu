import type { UserPrincipal } from "@comu/shared";
import { type ReactNode, useId } from "react";
import { errorMessage } from "../messages";
import { useLogout } from "../queries";
import { AppBuild } from "../ui/AppBuild";
import { Button } from "../ui/Button";
import { LogoutIcon } from "../ui/icons";
import { Notice } from "../ui/Notice";
import { TextSizeSwitch } from "../ui/TextSize";
import { PaletteSwitch, ThemeSwitch } from "../ui/Theme";
import { PageHead, PageSection } from "../ui/WebPage";

/**
 * クライアントの「設定」。上から、細い線で区切った段:
 *   この画面 … 文字サイズ・画面の色（自動・明・暗）・色合い。このブラウザだけの事
 *   家の設定 … 部屋と端末・ホームの画面・地震の知らせ・家の音（管理者だけ。`children` に `Manage` を渡す。段は、`Manage` が自分で組む）
 *   ログイン … 誰の画面かと、「ログアウト」
 * キオスク（壁のタブレット）には、この面は無い（文字サイズと色は、「その他」）。
 */
export function Settings({ user, children }: { user: UserPrincipal; children?: ReactNode }) {
  const logout = useLogout();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <PageHead id={headingId} title="設定" />

      <PageSection title="この画面">
        <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
          <TextSizeSwitch />
          <ThemeSwitch />
          <PaletteSwitch />
        </div>
      </PageSection>

      {children}

      <PageSection title="ログイン" aside={<AppBuild />}>
        <p className="text-lg md:text-xl">{user.name}&nbsp;さん</p>
        {logout.isError && <Notice tone="danger">{errorMessage(logout.error)}</Notice>}
        <div>
          <Button busy={logout.isPending} onClick={() => logout.mutate()}>
            {!logout.isPending && <LogoutIcon className="size-6 shrink-0" />}
            ログアウト
          </Button>
        </div>
      </PageSection>
    </section>
  );
}
