// サウンドパネル: 選んだタブレットで、効果音を鳴らす（初めから入っている物と、管理者が入れた物）。

import type { Device, SoundEffect } from "@comu/shared";
import { type CSSProperties, type ReactNode, useState } from "react";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { usePlaySoundEffect, useSoundEffects } from "../queries";
import { cx } from "../ui/cx";
import { CheckIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";
import { useToast } from "../ui/Toast";

/**
 * 効果音の大きな四角いボタンの並び。音ごとに、自分の絵と地の色がある（字が読めなくても、絵で分かる）。
 * 押すと、`device` のタブレットで鳴る。鳴ったら、ボタンが跳ねて紙ふぶきが弾け、下に知らせが出る。
 * 並びは開いたままなので、続けて鳴らせる。
 */
export function SoundPanel({ device }: { device: Device }) {
  const effects = useSoundEffects();
  const playing = usePlaySoundEffect();
  const toast = useToast();
  const pendingId = playing.isPending ? playing.variables?.effectId : undefined;
  /** 最後に鳴らせた音（紙ふぶきを、そのボタンで弾けさせる）。`count` が変わるたびに、弾け直す。 */
  const [played, setPlayed] = useState<{ id: string; count: number } | null>(null);

  return (
    <section aria-label="サウンドパネル" className="flex flex-col gap-4">
      {effects.data === undefined ? (
        effects.isError ? (
          <Notice tone="danger">{errorMessage(effects.error)}</Notice>
        ) : (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        )
      ) : (
        <Stagger
          as="ul"
          aria-label="効果音"
          className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-4"
        >
          {effects.data.map((effect, index) => {
            const look = lookOf(effect, index);
            const busy = pendingId === effect.id;
            return (
              <Item as="li" key={effect.id} className="flex">
                <button
                  type="button"
                  aria-label={`「${effect.name}」を鳴らす`}
                  aria-busy={busy || undefined}
                  disabled={playing.isPending}
                  style={{ "--face": look.tint, "--face-low": look.tint } as CSSProperties}
                  className={cx(
                    "chunky tone-surface relative flex aspect-[4/3] w-full sm:aspect-square flex-col items-center justify-center gap-1 rounded-lg p-3 font-display font-extrabold [--depth:0.4rem]",
                    // 鳴らしている間、ほかのボタンは押せない（薄くなる）。押した物は、薄くしない
                    "aria-busy:opacity-100!",
                  )}
                  onClick={() =>
                    playing.mutate(
                      { effectId: effect.id, target: { deviceId: device.id } },
                      {
                        onSuccess: () => {
                          setPlayed((last) => ({ id: effect.id, count: (last?.count ?? 0) + 1 }));
                          toast(`「${device.name}」で「${effect.name}」を鳴らしました`);
                        },
                      },
                    )
                  }
                >
                  <span
                    key={played?.id === effect.id ? played.count : 0}
                    className={cx(
                      "relative flex h-[52%] items-center justify-center",
                      played?.id === effect.id && "animate-hop",
                    )}
                  >
                    {busy ? <Spinner /> : <SoundPicture kind={look.kind} />}
                  </span>
                  <span className="break-words text-center text-lg leading-snug sm:text-xl">
                    {effect.name}
                  </span>
                  {played?.id === effect.id && (
                    <>
                      <Burst key={played.count} />
                      {/* 鳴らせた印（次の音を鳴らすまで、隅に残る） */}
                      <span
                        key={`done-${played.count}`}
                        aria-hidden="true"
                        className="absolute top-2 right-2 flex size-9 animate-pop items-center justify-center rounded-full bg-sun text-on-sun shadow-ledge-sun"
                      >
                        <CheckIcon className="size-6" />
                      </span>
                    </>
                  )}
                </button>
              </Item>
            );
          })}
        </Stagger>
      )}

      {playing.isError && (
        <Notice tone="danger">
          {isApiError(playing.error, "nobody_reachable")
            ? "いま、このタブレットはつながっていません。"
            : errorMessage(playing.error)}
        </Notice>
      )}
    </section>
  );
}

type SoundKind = "pinpon" | "chime" | "fanfare" | "boo" | "file";

/** 地の色（決まりの色の、うすい物）。入れた音は、順に回す。 */
const TINTS = [
  "var(--color-sun-wash)",
  "var(--color-lamp-wash)",
  "var(--color-frame-wash)",
  "var(--color-key)",
] as const;

const BUILT_IN: Record<string, { kind: SoundKind; tint: string }> = {
  pinpon: { kind: "pinpon", tint: TINTS[0] },
  chime: { kind: "chime", tint: TINTS[1] },
  fanfare: { kind: "fanfare", tint: TINTS[2] },
  boo: { kind: "boo", tint: TINTS[3] },
};

function lookOf(effect: SoundEffect, index: number): { kind: SoundKind; tint: string } {
  if (effect.kind === "built-in") {
    const found = BUILT_IN[effect.id];
    if (found) return found;
  }
  return { kind: "file", tint: TINTS[index % TINTS.length] ?? TINTS[0] };
}

const B = "fill-frame";
const W = "fill-surface";
const G = "fill-sun";

/** 効果音の絵（80×64）。線は墨の色。部屋の絵（RoomPicture）と同じ描き方。 */
const SOUND_PICTURES: Record<SoundKind, ReactNode> = {
  // 玄関の呼び鈴（押しボタン）と、鳴っている印
  pinpon: (
    <>
      <rect x="24" y="6" width="32" height="52" rx="9" className={B} />
      <rect x="31" y="13" width="18" height="9" rx="3.5" className={W} />
      <circle cx="40" cy="39" r="9.5" className={G} />
      <path d="M13 24c-3.4 4.6-3.4 11.4 0 16M67 24c3.4 4.6 3.4 11.4 0 16" />
      <path d="M6 19c-5.4 7.6-5.4 18.4 0 26M74 19c5.4 7.6 5.4 18.4 0 26" />
    </>
  ),
  // 吊るした 3 本の鐘（チャイム）
  chime: (
    <>
      <path d="M12 7h56M23 7v5M40 7v5M57 7v5" />
      <rect x="18" y="12" width="10" height="36" rx="5" className={W} />
      <rect x="35" y="12" width="10" height="44" rx="5" className={G} />
      <rect x="52" y="12" width="10" height="29" rx="5" className={B} />
      <path d="M66 50c2.6 2 3.6 4.6 3 7.5M70 45c4.4 3 6.2 7.6 5.2 12.5" />
    </>
  ),
  // ラッパと旗（ファンファーレ）
  fanfare: (
    <>
      <path d="M5 29.5v7" />
      <rect x="8" y="29" width="33" height="8" rx="3" className={W} />
      <path d="M18 29v-6M25.5 29v-6M33 29v-6" />
      <path d="M15.5 21.5h5M23 21.5h5M30.5 21.5h5" strokeWidth="3.6" />
      <path d="M41 28.5 63.5 15a3 3 0 0 1 4.5 2.6v30.8a3 3 0 0 1-4.5 2.6L41 37.5Z" className={G} />
      <path d="M16 37v17l7.5-4.5L31 54V37" className={B} />
      <path d="M72.5 21.5 77 18M73.5 33H79M72.5 44.5 77 48" />
    </>
  ),
  // 吹き出しに ×（ブッブー。ちがうよ）
  boo: (
    <>
      <path
        d="M14 7h52a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7H38L25 58V47H14a7 7 0 0 1-7-7V14a7 7 0 0 1 7-7Z"
        className={W}
      />
      <path d="M30 17l20 20M50 17 30 37" strokeWidth="5.5" />
    </>
  ),
  // 音符（管理者が入れた音）
  file: (
    <>
      <path d="M30 47V15l30-7v33" />
      <path d="M30 24l30-7" strokeWidth="5" />
      <ellipse cx="22" cy="47" rx="9" ry="7.5" className={B} />
      <ellipse cx="52" cy="41" rx="9" ry="7.5" className={G} />
    </>
  ),
};

function SoundPicture({ kind }: { kind: SoundKind }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-auto text-ink"
    >
      {SOUND_PICTURES[kind]}
    </svg>
  );
}

/** 紙ふぶきの 1 枚ずつ: 飛ぶ先（rem）・回る角度・色・形。 */
const PIECES: Array<{ dx: number; dy: number; turn: number; color: string; round?: boolean }> = [
  { dx: -6.5, dy: -5, turn: -220, color: "bg-sun" },
  { dx: -4, dy: -7.5, turn: 160, color: "bg-frame", round: true },
  { dx: -1, dy: -8.5, turn: -140, color: "bg-lamp" },
  { dx: 2.5, dy: -8, turn: 260, color: "bg-sun", round: true },
  { dx: 5, dy: -6.5, turn: -200, color: "bg-lamp" },
  { dx: 7, dy: -3.5, turn: 180, color: "bg-frame" },
  { dx: -7.5, dy: -1, turn: 150, color: "bg-lamp", round: true },
  { dx: 7.5, dy: 0.5, turn: -240, color: "bg-sun" },
  { dx: -5, dy: 3, turn: 220, color: "bg-frame" },
  { dx: 5, dy: 3.5, turn: -150, color: "bg-sun", round: true },
];

/** 鳴らせた時に、ボタンの真ん中から 1 度だけ弾ける紙ふぶき。動きを減らす設定の端末では、出さない。 */
function Burst() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-[38%] left-1/2 motion-reduce:hidden"
    >
      {PIECES.map((piece, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びの変わらない飾り
          key={index}
          style={
            {
              "--dx": `${piece.dx}rem`,
              "--dy": `${piece.dy}rem`,
              "--turn": `${piece.turn}deg`,
              animationDelay: `${(index % 4) * 35}ms`,
            } as CSSProperties
          }
          className={cx(
            "absolute -top-1.5 -left-1.5 animate-confetti opacity-0",
            piece.round ? "size-3 rounded-full" : "h-3 w-4.5 rounded-[0.2rem]",
            piece.color,
          )}
        />
      ))}
    </span>
  );
}
