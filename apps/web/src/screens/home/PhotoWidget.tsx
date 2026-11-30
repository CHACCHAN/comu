import type { Home } from "@comu/shared";
import { useEffect, useState } from "react";
import { useHomePhoto } from "../../queries";
import { Button } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { ChevronLeftIcon, ChevronRightIcon, ImageIcon } from "../../ui/icons";
import { TILE, TileNote } from "./widgets";

/**
 * 写真立て。管理者が入れた写真を、決めた秒数ごとに、順に出す。次の写真は、前の写真の上に、少し寄った所から
 * ゆっくり現れる（現像。`animate-photo-in`）。
 * 写真が無い間は、入れ方を案内する。
 */
export function PhotoWidget({
  photos,
  seconds,
  canManage,
  full = false,
}: {
  photos: Home["photos"];
  seconds: number;
  canManage: boolean;
  /** 広げて出している時。写真の全体を出し、前・次へ、自分で送れる。 */
  full?: boolean;
}) {
  const [turn, setTurn] = useState(0);
  /** 自分で送った回数。送るたびに、次に替わるまでの時間を、数え直す。 */
  const [nudged, setNudged] = useState(0);
  const count = photos.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 自分で送った時（nudged）に、数え直す
  useEffect(() => {
    if (count < 2) return;
    const timer = window.setInterval(() => setTurn((current) => current + 1), seconds * 1_000);
    return () => window.clearInterval(timer);
  }, [count, seconds, nudged]);
  const step = (by: number) => {
    setTurn((current) => (((current + by) % count) + count) % count);
    setNudged((times) => times + 1);
  };

  const current = count === 0 ? undefined : photos[turn % count];
  const src = useHomePhoto(current?.id);
  // 次の写真は、先に読んでおく（替わる時に、待たせない）
  useHomePhoto(count < 2 ? undefined : photos[(turn + 1) % count]?.id);

  // 上に出している写真と、その下に残してある、前の写真。新しい写真が読めた時に、入れ替える
  const [layers, setLayers] = useState<{ over?: string; under?: string }>({});
  if (src !== undefined && src !== layers.over) setLayers({ over: src, under: layers.over });
  if (count === 0 && layers.over !== undefined) setLayers({});

  return (
    <section aria-label="写真" className={cx(TILE, count > 0 && "p-3")}>
      {count === 0 ? (
        <TileNote icon={<ImageIcon />} title="写真は、まだありません">
          {canManage
            ? "「管理」の「写真を入れる」から、好きな写真を入れられます。"
            : "管理者が写真を入れると、ここに順に出ます。"}
        </TileNote>
      ) : (
        // 写真は、面の中の、角の丸い窓に入れる（やわらかく見せる）
        <div className="relative isolate min-h-0 flex-1 overflow-hidden rounded-md bg-well">
          {layers.under !== undefined && (
            <img
              key={layers.under}
              src={layers.under}
              alt=""
              className={cx("absolute inset-0 size-full", full ? "object-contain" : "object-cover")}
            />
          )}
          {layers.over !== undefined && (
            <img
              key={layers.over}
              src={layers.over}
              alt={`写真（${count} 枚のうち ${(turn % count) + 1} 枚目）`}
              className={cx(
                "absolute inset-0 size-full animate-photo-in",
                // 広げた時は、切り取らずに全体を出す（下の写真が透けないように、地を敷く）
                full ? "bg-well object-contain" : "object-cover",
              )}
            />
          )}
          {full && count > 1 && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4 p-4">
              <Button aria-label="前の写真" size="lg" className="pl-4!" onClick={() => step(-1)}>
                <ChevronLeftIcon />
                前へ
              </Button>
              <p className="rounded-full bg-surface px-5 py-2 font-display text-xl font-extrabold tabular-nums">
                {(turn % count) + 1} / {count}
              </p>
              <Button aria-label="次の写真" size="lg" className="pr-4!" onClick={() => step(1)}>
                次へ
                <ChevronRightIcon />
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
