import { PAIRING_TTL_SECONDS } from "@comu/shared";
import { type ReactNode, useEffect } from "react";
import { Link, Navigate } from "react-router";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { type Pairing, useClaimPairing, useMe, usePairing } from "../queries";
import { remainingText } from "../time";
import { Button, buttonClass } from "../ui/Button";
import { Notice } from "../ui/Notice";
import { Shell } from "../ui/Shell";
import { Spinner } from "../ui/Spinner";
import { useToast } from "../ui/Toast";
import { useNow } from "../use-now";

const TTL_MS = PAIRING_TTL_SECONDS * 1000;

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

/** タブレットを登録する画面。番号を大きく出し、管理者が登録するのを待つ。 */
export function Pair() {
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

  useEffect(() => {
    if (approved) toast("この端末を登録しました");
  }, [approved, toast]);

  if (alreadyPaired || approved) return <Navigate to="/" replace />;

  return (
    <Shell
      aside={
        <Link to="/" className={buttonClass({ variant: "quiet" })}>
          やめる
        </Link>
      }
      className="grid content-center gap-x-14 gap-y-8 py-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center"
    >
      {pairing.isError ? (
        <Stopped
          title="番号を出せませんでした"
          action="もう一度試す"
          onAction={() => pairing.refetch()}
        >
          {errorMessage(pairing.error)}
        </Stopped>
      ) : current === undefined ? (
        <p className="flex items-center gap-3 text-xl text-ink-soft lg:col-span-2 lg:justify-center">
          <Spinner />
          番号を用意しています
        </p>
      ) : expired ? (
        <Stopped
          title="番号の期限が切れました"
          action="番号を取り直す"
          onAction={() => pairing.refetch()}
        >
          番号が使えるのは 10 分間です。新しい番号を出して、もう一度登録してください。
        </Stopped>
      ) : (
        <>
          <h1 className="text-2xl font-bold lg:col-span-2 lg:text-3xl">
            管理者の画面で、この番号を入れてください
          </h1>
          <div className="@container flex flex-col gap-6">
            <div className="flex w-fit max-w-full flex-col gap-4">
              <Code code={current.code} />
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-lamp transition-[width] duration-1000 ease-linear"
                  style={{ width: `${Math.min(100, (remainingMs / TTL_MS) * 100)}%` }}
                />
              </div>
              <p className="text-lg text-ink-soft">
                この番号は、あと{" "}
                <span className="font-bold text-ink tabular-nums">
                  {remainingText(remainingMs / 1000)}
                </span>{" "}
                使えます
              </p>
            </div>
            {claim.isError && (
              <Notice tone="danger">サーバーに届きません。つながるまで、このまま待ちます。</Notice>
            )}
          </div>

          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-bold">登録のしかた</h2>
            <ol className="flex flex-col gap-4 text-lg">
              <Step n={1}>スマホかパソコンで comu を開き、管理者がログインします。</Step>
              <Step n={2}>「端末を追加」を押して、この番号と、置く部屋を入れます。</Step>
              <Step n={3}>登録が済むと、この画面が自動で切り替わります。</Step>
            </ol>
          </section>
        </>
      )}
    </Shell>
  );
}

/** 6 桁の番号。3 桁ずつに分け、部屋の向こうからでも読める大きさで出す。 */
function Code({ code }: { code: string }) {
  return (
    <p
      role="img"
      aria-label={`番号 ${code.split("").join(" ")}`}
      className="flex w-fit justify-center gap-[0.32em] whitespace-nowrap rounded-lg bg-plate px-[0.42em] py-[0.1em] font-display text-[min(19cqw,11rem)] font-extrabold leading-tight text-on-plate tabular-nums"
    >
      <span>{code.slice(0, 3)}</span>
      <span>{code.slice(3)}</span>
    </p>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ai-wash font-display font-bold text-ai"
      >
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

/** 番号を出せない・期限が切れた時。理由と、次にすることを 1 つ出す。 */
function Stopped({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-5 lg:col-span-2 lg:items-center lg:text-center">
      <h1 className="text-2xl font-bold lg:text-3xl">{title}</h1>
      <p className="max-w-[30em] text-lg text-ink-soft">{children}</p>
      <Button variant="primary" size="lg" onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}
