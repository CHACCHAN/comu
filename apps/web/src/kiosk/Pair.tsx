import { PAIRING_TTL_SECONDS } from "@comu/shared";
import { type ReactNode, useEffect, useRef } from "react";
import { Link } from "react-router";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { type Pairing, useClaimPairing, useMe, usePairing } from "../queries";
import { isTabletApp } from "../tablet-app";
import { remainingText } from "../time";
import { AppBuild } from "../ui/AppBuild";
import { Button, buttonClass } from "../ui/Button";
import { DigitBoxes } from "../ui/DigitBoxes";
import { DrainLine } from "../ui/DrainLine";
import { ClockIcon, HomeIcon, RetryIcon } from "../ui/icons";
import { LineList, LineRow } from "../ui/LineList";
import { Notice } from "../ui/Notice";
import { Picture, type PictureKind } from "../ui/Picture";
import { TextSizeSwitch } from "../ui/TextSize";
import { useToast } from "../ui/Toast";
import { WaitingDots } from "../ui/Waiting";
import { PageCell, PageGrid, PageHead, PageHero, PageNote, WebFrame } from "../ui/WebPage";
import { Wordmark } from "../ui/Wordmark";
import { useNow } from "../use-now";

const TTL_MS = PAIRING_TTL_SECONDS * 1000;
const CODE_LENGTH = 6;

/** 登録できた時の画面を出しておく長さ。過ぎると、ひとりでにホームへ移る。 */
const CELEBRATE_MS = 2_600;

/** 登録のしかた（管理者がすること）。 */
const STEPS = [
  "管理者が、スマホかパソコンで comu を開く",
  "「端末を追加」で、この番号と部屋を入れる",
  "済むと、この画面が自動で切り替わる",
];

/**
 * 番号が使えなくなる時刻（この端末の時計で）。
 * ネットにつながらないタブレットは時計がずれていることがあり、api の `expiresAt` とそのまま比べられない。
 * 受け取った時からの残りに直して数え、ずれが大きすぎる時は、番号の寿命いっぱいとして数える。
 * （本当に切れたかどうかは、api の返事（404）でも分かる）
 */
function deadlineOf(pairing: Pairing): number {
  const fromApi = Date.parse(pairing.expiresAt) - pairing.receivedAt;
  const remaining = fromApi > 0 && fromApi <= TTL_MS + 5_000 ? fromApi : TTL_MS;
  return pairing.receivedAt + remaining;
}

/**
 * タブレットを登録する画面。ログインの画面（`client/Login.tsx`）と同じ枠で、番号を大きく出し、管理者が登録するのを待つ。
 *   見出し … 管理者の画面で、この番号を入れてください（その下に、待っていること）
 *   升     … 左（縦に置いた時は上）に番号と残りの時間、右（下）に登録のしかた
 * 登録できたら、少しの間だけ知らせてから、キオスクの画面へ替わる（`onPaired`）。
 * 出すのは `KioskSide`（`/kiosk` で、まだ登録していない時）。
 * くり返す動きは 2 つ: 待っている印の 3 つの点と、残りが 1 分を切った時の、時計の点滅。
 */
export function Pair({ onPaired }: { onPaired: () => void }) {
  const toast = useToast();
  const now = useNow(1_000);
  const me = useMe();
  const alreadyPaired = me.data?.kind === "device";

  const pairing = usePairing(!me.isPending && !alreadyPaired);
  const current = pairing.isFetching ? undefined : pairing.data;
  const remainingMs = current ? deadlineOf(current) - now : 0;

  const claim = useClaimPairing(current && remainingMs > 0 ? current.pairingSecret : undefined);
  const approved = claim.data?.status === "approved";
  const expired =
    current !== undefined && (remainingMs <= 0 || isApiError(claim.error, "pairing_not_found"));

  // この画面で番号を出していて、登録された時だけ知らせる。知らせ終えたら、親（`KioskSide`）に知らせて、キオスクの画面に替わる
  const justPaired = (approved || alreadyPaired) && current !== undefined;

  if (justPaired) {
    return (
      <Frame>
        <Paired
          name={
            claim.data?.status === "approved"
              ? claim.data.device.name
              : me.data?.kind === "device"
                ? me.data.name
                : undefined
          }
          onDone={() => {
            toast("この端末を登録しました");
            onPaired();
          }}
        />
      </Frame>
    );
  }
  // 番号を出す前に、もう登録されていた（知らせる物が無い）
  if (alreadyPaired) return <Leave onLeave={onPaired} />;
  if (approved) return null;

  return (
    // タブレットのアプリには、戻る先（ログインの画面）が無い
    <Frame leave={!isTabletApp}>
      {pairing.isError ? (
        <Stopped
          picture="tablet-code"
          title={
            <>
              番号を
              <wbr />
              出せません
              <wbr />
              でした
            </>
          }
          action="もう一度試す"
          onAction={() => pairing.refetch()}
        >
          {errorMessage(pairing.error)}
        </Stopped>
      ) : expired ? (
        <Stopped
          picture="tablet-expired"
          title={
            <>
              番号の期限が
              <wbr />
              切れました
            </>
          }
          action="番号を取り直す"
          onAction={() => pairing.refetch()}
        >
          番号が使えるのは 10 分間です。
        </Stopped>
      ) : (
        <>
          <PageHead
            title={
              current === undefined ? (
                "番号を用意しています"
              ) : (
                // 言葉の切れ目でだけ、折り返す（読み上げの名前は、ひと続きの文のまま）
                <span className="break-keep">
                  管理者の画面で、
                  <wbr />
                  この番号を
                  <wbr />
                  入れてください
                </span>
              )
            }
            note={
              current !== undefined && (
                <span className="inline-flex items-center gap-3">
                  <WaitingDots />
                  登録されるのを待っています
                </span>
              )
            }
          />
          <PageGrid>
            <PageCell title="番号">
              <div className="flex flex-col gap-4">
                <DigitBoxes
                  value={current?.code ?? ""}
                  length={CODE_LENGTH}
                  label={`番号 ${current?.code.split("").join(" ") ?? ""}`}
                />
                {current !== undefined && <TimeLeft remainingMs={remainingMs} />}
              </div>
              {claim.isError && !expired && (
                <Notice tone="danger">
                  サーバーに届きません。つながるまで、このまま待ちます。
                </Notice>
              )}
            </PageCell>
            <PageCell title="登録のしかた">
              <LineList>
                {STEPS.map((step, index) => (
                  <LineRow
                    key={step}
                    title={
                      <span className="flex gap-3">
                        <span className="tabular-nums">{index + 1}</span>
                        <span className="text-balance">{step}</span>
                      </span>
                    }
                  />
                ))}
              </LineList>
            </PageCell>
          </PageGrid>
        </>
      )}
    </Frame>
  );
}

/**
 * 画面の枠（ログインの画面と同じ）。上の帯に「comu」、下の帯に文字サイズと、右の端に「やめる」（`leave`）。
 * アプリの中では、下の帯の右の端に、アプリの版と「つなぐ先を変える」を出す（つなぐ先を間違えた時に、ここから直せる）。
 */
function Frame({ leave = false, children }: { leave?: boolean; children: ReactNode }) {
  return (
    <WebFrame
      brand={<Wordmark />}
      bottom={
        <>
          <TextSizeSwitch />
          <div className="ml-auto flex items-center gap-4">
            <AppBuild />
            {leave && (
              <Link to="/ui" className={buttonClass({ variant: "quiet" })}>
                やめる
              </Link>
            )}
          </div>
        </>
      }
    >
      {children}
    </WebFrame>
  );
}

/** 番号が使える残りの時間。減っていく線と、同じことを言葉で。最後の 1 分は、時計が点滅する。 */
function TimeLeft({ remainingMs }: { remainingMs: number }) {
  const last = remainingMs <= 60_000;
  return (
    <div className="flex flex-col gap-2.5">
      <DrainLine left={remainingMs / TTL_MS} />
      <PageNote>
        <span className="inline-flex items-center gap-2">
          <ClockIcon className={last ? "size-6 shrink-0 animate-blink" : "size-6 shrink-0"} />
          {/* 言葉の切れ目でだけ、折り返す */}
          <span>
            <span className="inline-block">この番号は、</span>
            <span className="inline-block">
              あと <b className="tabular-nums">{remainingText(remainingMs / 1000)}</b> 使えます
            </span>
          </span>
        </span>
      </PageNote>
    </div>
  );
}

/** 番号を出せない・期限が切れた時。入口の顔の形で、理由と、次にすることを 1 つ出す。 */
function Stopped({
  picture,
  title,
  action,
  onAction,
  children,
}: {
  picture: PictureKind;
  title: ReactNode;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <PageHero
      title={<span className="break-keep">{title}</span>}
      note={children}
      actions={
        <Button variant="primary" size="big" onClick={onAction}>
          <RetryIcon />
          {action}
        </Button>
      }
      picture={<Picture kind={picture} lit={false} className="h-24 w-auto md:h-40" />}
    />
  );
}

/**
 * 登録できた時の画面。少しすると、ひとりでにホームへ移る（ボタンの横の線が、その残り）。待たずに、ボタンで進める。
 */
function Paired({ name, onDone }: { name?: string; onDone: () => void }) {
  // 親は 1 秒ごとに描き直すので、時間は、出した時から 1 度だけ数える
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setTimeout(() => done.current(), CELEBRATE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <PageHero
      title="登録できました"
      note={
        name ? `この端末は「${name}」として使えます。` : "この端末を、タブレットとして使えます。"
      }
      actions={
        <>
          <Button variant="primary" size="big" onClick={onDone}>
            <HomeIcon />
            ホームへ進む
          </Button>
          <DrainLine ms={CELEBRATE_MS} className="w-40" />
        </>
      }
      picture={<Picture kind="tablet-done" className="h-24 w-auto md:h-40" />}
    />
  );
}

/** 何も出さずに、親へ「登録は済んでいる」と知らせる。 */
function Leave({ onLeave }: { onLeave: () => void }) {
  const leave = useRef(onLeave);
  leave.current = onLeave;
  useEffect(() => leave.current(), []);
  return null;
}
