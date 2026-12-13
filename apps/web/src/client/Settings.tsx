import type { UserPrincipal } from "@comu/shared";
import { type ReactNode, useId } from "react";
import { errorMessage } from "../messages";
import { useLogout } from "../queries";
import { AppBuild } from "../ui/AppBuild";
import { Button } from "../ui/Button";
import { LogoutIcon } from "../ui/icons";
import { LineList, LineRow } from "../ui/LineList";
import { Notice } from "../ui/Notice";
import { ScreenSettings } from "../ui/Theme";
import { PageHead, PageSection } from "../ui/WebPage";

/**
 * クライアントの「設定」。上から、段（見出しが外の、丸い面のまとまり。iOS の「設定」の形）:
 *   この画面 … 文字サイズ・画面の色（自動・明・暗）・色合い。このブラウザだけの事
 *   家の設定 … 部屋と端末・キオスクのホーム・地震の知らせ・家の音（管理者だけ。`children` に `Manage` を渡す。段は、`Manage` が自分で組む）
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
        {/* 文字サイズ・画面の色の行（丸い面 1 つ）と、色合いの見本（自分の名前と面を持つ） */}
        <ScreenSettings />
      </PageSection>

      {children}

      <PageSection title="ログイン" aside={<AppBuild />}>
        <LineList>
          <LineRow
            key="me"
            // 狭い画面では、「ログアウト」を、名前の下の段に回す（文字サイズ「大」で、名前が 1 字ずつに折れないように）
            stack
            title={<>{user.name}&nbsp;さん</>}
            action={
              <Button busy={logout.isPending} onClick={() => logout.mutate()}>
                {!logout.isPending && <LogoutIcon />}
                ログアウト
              </Button>
            }
            note={logout.isError && <Notice tone="danger">{errorMessage(logout.error)}</Notice>}
          />
        </LineList>
      </PageSection>
    </section>
  );
}
