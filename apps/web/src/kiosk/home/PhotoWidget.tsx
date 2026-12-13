import type { Home } from "@comu/shared";
import { useEffect, useState } from "react";
import { useHomePhoto } from "../../queries";
import { Button } from "../../ui/Button";
import { cx } from "../../ui/cx";
import { HOME_PHOTO, HomeCellAside } from "../../ui/HomeTile";
import { ChevronLeftIcon, ChevronRightIcon } from "../../ui/icons";
import { ArtCell } from "../../ui/PaletteArt";
import { PageBody, PageNote, PageStage } from "../../ui/WebPage";

/**
 * 写真立て。管理者が入れた写真を、決めた秒数ごとに、順に出す。写真が主役なので、升いっぱいに出す
 * （iPadOS の写真のウィジェットの形。角は、ほかの升と同じ丸み。上に字は重ねない）。次の写真は、前の写真の上に、ゆっくり現れる（フェードだけ）。
 * 写真が無い間は、写真の代わりに、いまの色合いの、ざらっとした絵を、升いっぱいに出し（`ArtCell`）、その上のガラスの札で、
 * 入れ方を言う（見出しと静かな 1 行）。
 * 広げた時は、/ui のカメラの面と同じ形（`PageStage`）: 写真の全体と、その下の細い帯に「前へ」「次へ」と、何枚目か。
 */
export function PhotoWidget({
  photos,
  seconds,
  full = false,
}: {
  photos: Home["photos"];
  seconds: number;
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

  if (count === 0) {
    return (
      <ArtCell title="写真" aside={<HomeCellAside more={!full} />}>
        <PageNote>写真は、まだありません。</PageNote>
        <PageNote>管理者が写真を入れると、ここに順に出ます。</PageNote>
      </ArtCell>
    );
  }

  const picture = (
    // 広げた時は、切り取らずに全体を出す（下の写真が透けないように、地を敷く）
    <div
      className={
        full
          ? "relative isolate aspect-video min-h-0 overflow-hidden bg-well"
          : cx(HOME_PHOTO, "size-full")
      }
    >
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
            "absolute inset-0 size-full animate-develop",
            full ? "bg-well object-contain" : "object-cover",
          )}
        />
      )}
    </div>
  );

  if (!full) {
    return (
      <section aria-label="写真" className="min-h-0">
        {picture}
      </section>
    );
  }
  return (
    <section aria-label="写真" className="min-h-0 overflow-y-auto">
      <PageBody>
        <div className="flex justify-center">
          <PageStage
            tools={
              count > 1 && (
                <>
                  <Button aria-label="前の写真" className="pl-4!" onClick={() => step(-1)}>
                    <ChevronLeftIcon />
                    前へ
                  </Button>
                  <Button aria-label="次の写真" className="pr-4!" onClick={() => step(1)}>
                    次へ
                    <ChevronRightIcon />
                  </Button>
                </>
              )
            }
            note={
              <span className="tabular-nums">
                {(turn % count) + 1} / {count}
              </span>
            }
          >
            {picture}
          </PageStage>
        </div>
      </PageBody>
    </section>
  );
}
