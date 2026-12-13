// 通話の画面（CallLayer）の部品。呼び出された時の頭・舞台の段（上・中身・下）・相手の様子・映像の枠・マイクとカメラ・知らせ。
import type { Call, CallParticipant } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { DrainLine } from "../ui/DrainLine";
import { GlassChip } from "../ui/GlassChip";
import { IconButton } from "../ui/IconButton";
import {
  AlertIcon,
  CameraIcon,
  MegaphoneIcon,
  MicIcon,
  PhoneDownIcon,
  SpeakerIcon,
} from "../ui/icons";
import { Swap } from "../ui/motion";
import { Plate, type PlateLamp, RoomName } from "../ui/Plate";
import { Spinner } from "../ui/Spinner";
import { Dish } from "./call-pictures";
import type { Attachable, InputState, MediaSession, MediaSnapshot, RemoteMedia } from "./media";

export function callerOf(call: Call): CallParticipant | undefined {
  return call.participants.find((p) => p.role === "caller");
}

/** 部屋の名前（無ければ、人や端末の名前）。同じ部屋は、まとめる。 */
export function namesOf(participants: CallParticipant[]): string[] {
  return [...new Set(participants.map((p) => p.roomName ?? p.name))];
}

// --- 呼び出された時 ---

/** 呼び出された時の頭（iOS の着信の形）。画面の上に、かけてきた相手の大きな名前と、「から、呼び出しです」を、縦に並べる。 */
export function RingingHead({ children }: { children: ReactNode }) {
  return (
    <div className="page-gutter relative flex shrink-0 flex-col items-center gap-[min(0.75rem,1.4dvh)] pt-[max(min(3rem,6dvh),env(safe-area-inset-top))] pb-2 text-center">
      {children}
    </div>
  );
}

/**
 * 相手を、大きく出す。部屋にある端末は部屋の名札で、利用者（ブラウザ）は「〇〇 さん」で出す。
 * `fit` は、呼び出された時の大きさ（字の数と、画面の幅・高さに合わせて、はみ出さない大きさにする）。
 */
export function Who({
  participant,
  size = "big",
  className,
}: {
  participant?: CallParticipant;
  size?: "fit" | "big" | "md";
  className?: string;
}) {
  if (!participant) return null;
  const room = participant.roomName;
  const text = room ?? `${participant.name} さん`;
  if (size === "fit") {
    // 名札は、左右の余白（0.6em ずつ）の分も、幅に入れる
    const style = { "--chars": [...text].length + (room ? 1.3 : 0.2) } as CSSProperties;
    const fit = "text-[length:min(3rem,8dvh,calc((100vw_-_3rem)/var(--chars)))]! leading-[1.14]!";
    return room ? (
      <span style={style} className={cx("inline-flex max-w-full", className)}>
        <RoomName size="xl" className={fit}>
          {room}
        </RoomName>
      </span>
    ) : (
      <span style={style} className={cx("font-display font-extrabold", fit, className)}>
        {text}
      </span>
    );
  }
  if (room) {
    return (
      <RoomName
        size={size === "big" ? "xl" : "lg"}
        className={cx(size === "md" && "md:text-2xl!", className)}
      >
        {room}
      </RoomName>
    );
  }
  return (
    <span
      className={cx(
        "font-display font-extrabold",
        size === "big" ? "text-3xl md:text-5xl" : "text-xl md:text-2xl",
        className,
      )}
    >
      {text}
    </span>
  );
}

// --- 舞台（呼び出している・通話中・放送）の段 ---

/** 舞台の上の段。左に、いま誰とどうしているか。右に、時間。映像が画面いっぱいの時は、映像の上に重なる。 */
export function TopBar({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <header className="page-gutter relative flex min-h-bar shrink-0 items-center gap-x-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
      {aside}
    </header>
  );
}

/**
 * 中身。上の段と下の段の間の、残りの高さを全部使う。場面が変わった時は、短く寄ってくる。
 * 入りきらない時（小さいスマホ・文字サイズ「大」・知らせがいくつも出た時）は、中身だけを送る
 * （下の段の「切る」は、いつも見えている）。
 * `still` は、画面いっぱいの映像（`RemoteTile` の `bleed`）を中に置く時。寄ってくる動きを付けない
 * （動いている間、映像が、この中に収まってしまう）。
 */
export function Scene({
  className,
  still = false,
  children,
}: {
  className?: string;
  still?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "page-gutter flex min-h-0 w-full flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain py-3",
        !still && "call-scene",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * 下の段（iOS の FaceTime の形）。画面の下に浮かぶ、暗い丸い帯の中に、左からマイクと映像の丸いガラス、
 * 右に赤い「切る」を並べる。押す所は、どの場面でも同じ所。
 * スマホでも 1 行に収める（丸の下の言葉と「切る」の言葉を、短くしてある）。
 * それでも入りきらない時（文字サイズ「大」の狭いスマホ）は、「切る」だけが次の行へ回って、幅いっぱいになる。
 * 帯そのものは、ガラスにしない（舞台の色の、平らな面に、細い縁）: ライブラリは、ガラスの中のガラスを、正しく描けない
 * （中の押す所の形が、欠ける。2026-12-13 に、写真で確かめた）。ガラスは、中の押す所。
 * 出てくる時に、帯を動かさない（ガラスは、動いている入れ物の中で、形を取りそこねる）。
 */
export function Dock({ children }: { children: ReactNode }) {
  return (
    <footer className="relative flex shrink-0 justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4">
      <div className="flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-pane bg-band p-2.5 ring-1 ring-on-band/20 sm:w-auto sm:min-w-[28rem] md:gap-x-5 md:p-3.5">
        {children}
      </div>
    </footer>
  );
}

/** つながっている灯り（灯りの色の、小さな丸）。言葉を必ず添える。 */
export function LiveLamp({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("inline-flex size-4 shrink-0 rounded-full bg-lamp", className)}
    />
  );
}

/** 「放送中」の印。スタジオの「ON AIR」の灯りのように、灯りの色の札に、濃い字で出す。 */
export function OnAir() {
  return (
    <p className="flex w-fit shrink-0 items-center gap-2.5 rounded-full bg-lamp py-1.5 pr-5 pl-4 font-display text-xl font-extrabold leading-tight text-on-lamp md:text-2xl">
      <MegaphoneIcon className="size-7 shrink-0" />
      放送中
    </p>
  );
}

// --- 時間 ---

/** いまの時刻を、`everyMs` ごとに返す。 */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** 呼び出しの残り（ミリ秒）と、呼び出しの全体の長さ。端末の時計がずれていても、全体の長さより長くはしない。 */
function ringLeft(from: string, until: string, now: number): { left: number; total: number } {
  const end = Date.parse(until);
  const total = Math.max(1_000, end - Date.parse(from));
  return { left: Math.min(total, Math.max(0, end - now)), total };
}

/**
 * 呼び出しの残り時間。「あと 11 秒」と、細い棒。数字は、めくれずに、そのまま変わる（静かに）。
 * 棒は、出した時の残りから、終わりまで、同じ速さで縮む（1 度決めたら、描き直しても動きをやり直さない）。
 */
export function RingLeft({ call, className }: { call: Call; className?: string }) {
  const now = useNow(250);
  const seconds = Math.ceil(ringLeft(call.createdAt, call.ringUntil, now).left / 1_000);
  const [timing] = useState(() => {
    const { left, total } = ringLeft(call.createdAt, call.ringUntil, Date.now());
    return { ms: total, delayMs: left - total };
  });
  return (
    <div className={cx("flex w-full items-center gap-4 md:gap-6", className)}>
      {/* 数字が消えた後も、行の高さを保つ（上の押す所が、動かないように） */}
      <p className="min-h-lh shrink-0 whitespace-nowrap text-lg text-ink-soft md:text-2xl">
        {seconds > 0 && (
          <>
            <span className="sr-only">あと {seconds} 秒で、呼び出しが終わります</span>
            <span aria-hidden="true">
              あと <b className="font-extrabold text-ink tabular-nums">{seconds}</b> 秒
            </span>
          </>
        )}
      </p>
      <DrainLine key={call.id} {...timing} className="min-w-0 flex-1" />
    </div>
  );
}

/** 何時間何分何秒（`1:05`・`1:02:03`）。 */
export function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  const s = String(seconds % 60).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}:${s}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${s}`;
}

/** 読み上げ・言葉で言う長さ（「2 分 05 秒」）。 */
export function spoken(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  const minutes = Math.floor(seconds / 60);
  return minutes > 0
    ? `${minutes} 分 ${String(seconds % 60).padStart(2, "0")} 秒`
    : `${seconds} 秒`;
}

/**
 * 通話（放送）の長さ。この画面でつながってからの時間を数える（端末の時計がずれていても、0 から進む）。
 * `since` が決まった時から数える。数字は、めくれずに、そのまま変わる（落ち着いて話せるように）。
 */
export function CallTimer({ since, label }: { since: number | null; label: string }) {
  const now = useNow(1_000);
  if (since === null) return null;
  const elapsed = Math.max(0, now - since);
  return (
    <p className="flex shrink-0 items-center whitespace-nowrap py-1 font-display font-extrabold">
      <span className="sr-only">
        {label} {spoken(elapsed)}
      </span>
      <span aria-hidden="true" className="text-lg tabular-nums sm:text-2xl md:text-3xl">
        {clock(elapsed)}
      </span>
    </p>
  );
}

// --- 相手 ---

/** 値が、出した時から 1 度でも変わったか（最初から出ている物は、動かさない）。 */
function useChanged(value: string): boolean {
  const seen = useRef({ value, changed: false });
  if (seen.current.value !== value) seen.current = { value, changed: true };
  return seen.current.changed;
}

const STATE_WORD: Record<Call["kind"], Record<CallParticipant["state"], string>> = {
  call: {
    ringing: "呼び出しています",
    joined: "話しています",
    declined: "いまは出られません",
    missed: "出ませんでした",
    left: "切りました",
  },
  broadcast: {
    ringing: "つないでいます",
    joined: "聞いています",
    declined: "聞いていません",
    missed: "つながりませんでした",
    left: "聞くのをやめました",
  },
};

/** 名札の灯り。入っていれば点き、もういなければ消える。呼び出している間は、どちらでもない。 */
const STATE_LAMP: Record<CallParticipant["state"], PlateLamp> = {
  ringing: "unknown",
  joined: "lit",
  declined: "unlit",
  missed: "unlit",
  left: "unlit",
};

/**
 * 通話の相手（受ける側）と、それぞれの様子。色ではなく、言葉で言う。
 * 様子が変わると、皿が 1 度弾み、名札の灯りが点き（消え）、言葉が入れ替わる。
 *   `rows`   縦に並べる（横の面の中）
 *   `dishes` 皿を大きく並べる（呼び出している時）。スマホでは、`rows` と同じ形
 */
export function Party({
  call,
  self,
  only,
  layout = "rows",
  solid = false,
}: {
  call: Call;
  self: CallParticipant;
  /** 出す相手を絞る。 */
  only?: CallParticipant[];
  layout?: "rows" | "dishes";
  /** 映像の上に置く時（後ろが透けない地にする）。 */
  solid?: boolean;
}) {
  const shown = only ?? call.participants.filter((p) => p.role === "callee" && p.id !== self.id);
  return (
    <ul
      aria-label="相手の様子"
      className={cx(
        // 絵を並べるのは、広い画面だけ。スマホでは、どちらも 1 列の行（言葉が折れない幅を取る）。
        // 行は、1 つの丸い面の中に、細い線で区切って並べる。絵を並べる時は、1 人ずつの面を、間をあけて並べる
        "flex w-full flex-col divide-y divide-on-band/15 overflow-hidden rounded-card ring-1 ring-on-band/15",
        solid ? "bg-band" : "bg-on-band/10",
        layout === "dishes" &&
          "sm:grid sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] sm:gap-3 sm:divide-y-0 sm:overflow-visible sm:bg-transparent sm:ring-0",
      )}
    >
      {shown.map((participant) => (
        <PartyRow
          key={participant.id}
          kind={call.kind}
          participant={participant}
          layout={layout}
          // 同じ部屋に端末がいくつもある時は、端末の名前でも見分けられるようにする
          showDevice={shown.some((p) => p.id !== participant.id && p.roomId === participant.roomId)}
        />
      ))}
    </ul>
  );
}

function PartyRow({
  kind,
  participant,
  layout,
  showDevice,
}: {
  kind: Call["kind"];
  participant: CallParticipant;
  layout: "rows" | "dishes";
  showDevice: boolean;
}) {
  const { state } = participant;
  const changed = useChanged(state);
  const gone = state === "declined" || state === "missed" || state === "left";
  return (
    <li
      className={cx(
        "flex items-center gap-3 px-4 py-3",
        layout === "dishes" &&
          "sm:flex-col sm:gap-2.5 sm:rounded-card sm:bg-on-band/10 sm:py-5 sm:text-center sm:ring-1 sm:ring-on-band/15",
      )}
    >
      {/* 様子が変わるたびに作り直して（key）、1 度だけ弾ませる */}
      <span key={state} className={cx("inline-flex shrink-0", changed && "call-bump")}>
        <Dish
          room={participant.roomName}
          roomId={participant.roomId}
          size={layout === "rows" ? "sm" : "party"}
          lit={state === "joined"}
          dim={gone}
        />
      </span>
      <span
        className={cx(
          "flex min-w-0 flex-col items-start gap-1",
          layout === "dishes" && "sm:items-center",
        )}
      >
        {participant.roomName ? (
          <RoomName size="lg" lamp={STATE_LAMP[state]}>
            {participant.roomName}
          </RoomName>
        ) : (
          <span className="font-display text-xl font-extrabold">{participant.name}</span>
        )}
        {showDevice && <span className="text-base leading-snug">{participant.name}</span>}
        <span
          className={cx(
            "text-base leading-snug md:text-lg",
            state === "joined" ? "font-extrabold" : "text-on-band/75",
          )}
        >
          <Swap id={state}>{STATE_WORD[kind][state]}</Swap>
        </span>
      </span>
    </li>
  );
}

// --- 映像 ---

/** 映像を出す。映像そのものは、LiveKit が `<video>` につなぐ。映像の要素そのものは、動かさない（枠だけを動かす）。 */
function Video({
  track,
  label,
  mirrored = false,
}: {
  track: Attachable;
  label: string;
  mirrored?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  return (
    <video
      ref={ref}
      aria-label={label}
      autoPlay
      playsInline
      muted
      className={cx("absolute inset-0 size-full object-cover", mirrored && "-scale-x-100")}
    />
  );
}

/** 相手の声。映像とは別に出す（映像が無くても、声は聞こえる）。 */
export function RemoteAudio({ media }: { media: MediaSnapshot }) {
  return (
    <>
      {media.remotes.map(
        (remote) => remote.audio && <AudioOut key={remote.id} track={remote.audio} />,
      )}
    </>
  );
}

function AudioOut({ track }: { track: Attachable }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);
  // biome-ignore lint/a11y/useMediaCaption: 生の通話なので、字幕は付けられない
  return <audio ref={ref} autoPlay />;
}

/** 映像の窓。舞台の上の、角の丸い窓。映像が無い間は、舞台より少し明るい地。 */
const TILE_SHAPE = "overflow-hidden rounded-card";
const TILE = `${TILE_SHAPE} bg-on-band/10`;

/** 声が出ている印（3 本の棒が、のびちぢみする）。飾り。 */
function VoiceBars({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("call-voice", className)}>
      <i />
      <i />
      <i />
    </span>
  );
}

/** 声が出ている間だけ、映像の窓の内側に、灯りの色の縁を出す。 */
function SpeakingRing({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute inset-0 rounded-card ring-6 ring-lamp ring-inset transition-opacity duration-200",
        on ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

/**
 * 相手 1 人の映像。カメラやマイクが入っていない時は、そのことを言葉で出す。声が出ている間は、縁が灯りの色になる。
 * 名札と「マイクは入っていません」は、スマホでは、左上に積む（右下には、こちらの映り方が重なる）。
 * 広い画面では、名札は左上、「マイクは入っていません」は左下。
 * 映像が無い時の中身（皿と言葉）は、窓の高さに数える（窓が低くても、言葉が切れない）。
 *
 * `bleed` は、相手が 1 人の時（iOS の FaceTime の形）: 映像を、通話の画面いっぱいに敷く（上の段と下の帯は、映像の上に浮かぶ）。
 * 窓そのものは、中身の所（`Scene` の中）にあり、言葉（「マイクは入っていません」・声の印）は、そこに置く。
 * 映像だけが、画面の端まで広がる（通話の画面の、いちばん外の箱に合わせる）。
 */
export function RemoteTile({
  participant,
  remote,
  className,
  hideName = false,
  bleed = false,
}: {
  participant: CallParticipant;
  remote: RemoteMedia | undefined;
  className?: string;
  /** 名前を、画面の上で別に出している時（相手が 1 人で、窓が大きい時）。 */
  hideName?: boolean;
  /** 映像を、画面いっぱいに敷く（相手が 1 人の時）。名前は、上の段に出す。 */
  bleed?: boolean;
}) {
  const name = participant.roomName ?? participant.name;
  const speaking = remote?.speaking === true;
  const micOff = remote !== undefined && !remote.micOn;
  if (bleed) {
    return (
      <figure
        aria-label={name}
        // 映像がある時は、中身（声の印と「マイクは入っていません」）だけの高さでよい。絵を置く時は、その分を取る
        className={cx("flex flex-col", remote?.video ? "min-h-12" : "min-h-40", className)}
      >
        {/* 映像と、上下のうすい影（上の段の字と、下の帯が、明るい映像の上でも読める）。どれも、画面いっぱい・中身の後ろ */}
        {remote?.video && (
          <div className="absolute inset-0 -z-10">
            <Video track={remote.video} label={`${name}の映像`} />
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-36 bg-linear-to-b from-night/55 to-transparent"
            />
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-44 bg-linear-to-t from-night/55 to-transparent"
            />
          </div>
        )}
        {(speaking || micOff) && (
          <div className="flex flex-wrap items-center gap-2">
            {speaking && (
              <span className="flex size-11 animate-pop items-center justify-center rounded-full bg-lamp text-xl text-on-lamp">
                <VoiceBars />
              </span>
            )}
            {micOff && (
              <GlassChip>
                <MicIcon off className="size-5 shrink-0" />
                マイクは入っていません
              </GlassChip>
            )}
          </div>
        )}
        {!remote?.video && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
            <Dish
              room={participant.roomName}
              roomId={participant.roomId}
              size="md"
              lit={remote !== undefined}
            />
            <p className="flex items-center gap-2.5 text-lg md:text-xl">
              {remote === undefined ? (
                <>
                  <Spinner />
                  つないでいます
                </>
              ) : (
                <>
                  <CameraIcon off className="size-7 shrink-0" />
                  カメラは入っていません
                </>
              )}
            </p>
          </div>
        )}
      </figure>
    );
  }
  return (
    <figure
      aria-label={name}
      className={cx(TILE, "relative flex min-h-40 animate-pop flex-col", className)}
    >
      {remote?.video && <Video track={remote.video} label={`${name}の映像`} />}
      <SpeakingRing on={speaking} />
      {(!hideName || micOff) && (
        <div className="relative flex flex-col items-start gap-1.5 p-3 md:static md:p-0">
          {!hideName && (
            <figcaption className="flex max-w-full items-center md:absolute md:top-4 md:left-4 md:max-w-[calc(100%-2rem)]">
              {participant.roomName ? (
                <Plate size="lg" className="md:text-2xl!">
                  {participant.roomName}
                </Plate>
              ) : (
                <GlassChip>{participant.name} さん</GlassChip>
              )}
            </figcaption>
          )}
          {micOff && (
            <div className="flex md:absolute md:bottom-4 md:left-4">
              <GlassChip>
                <MicIcon off className="size-5 shrink-0" />
                マイクは入っていません
              </GlassChip>
            </div>
          )}
        </div>
      )}
      {!remote?.video && (
        // 映像が無い間は、部屋の皿を代わりに出す。窓がいくつも並ぶスマホでは、皿を小さくして、言葉の左に置く
        <div
          className={cx(
            "relative flex flex-1 items-center justify-center p-4 text-center md:flex-col md:gap-4",
            hideName ? "flex-col gap-4" : "gap-3 pt-0 md:pt-16",
          )}
        >
          <Dish
            room={participant.roomName}
            roomId={participant.roomId}
            size={hideName ? "md" : "tile"}
            lit={remote !== undefined}
          />
          <p
            className={cx(
              "flex items-center gap-2.5 md:text-xl",
              hideName ? "text-lg" : "text-base leading-snug",
            )}
          >
            {remote === undefined ? (
              <>
                <Spinner />
                つないでいます
              </>
            ) : (
              <>
                <CameraIcon off className="size-7 shrink-0" />
                カメラは入っていません
              </>
            )}
          </p>
        </div>
      )}
      {speaking && (
        <span className="absolute top-3 right-3 flex size-11 animate-pop items-center justify-center rounded-full bg-lamp text-xl text-on-lamp md:top-4 md:right-4">
          <VoiceBars />
        </span>
      )}
    </figure>
  );
}

const INPUT_WORD: Record<InputState, string> = {
  starting: "入れています",
  on: "入",
  off: "切",
  unavailable: "使えません",
};

/** 自分の映り方。カメラとマイクが入っているかを、いつも言葉で出す。 */
export function SelfTile({
  media,
  className,
  large = false,
  onAir = false,
  floating = false,
}: {
  media: MediaSnapshot;
  className?: string;
  large?: boolean;
  /** 放送で流している映像（縁を、灯りの色にする）。 */
  onAir?: boolean;
  /** 相手の映像の上に浮かぶ、小さな窓（後ろが透けない地と、細い縁にする）。 */
  floating?: boolean;
}) {
  return (
    <figure
      aria-label="こちら"
      // 置き方（relative か absolute か）は、呼ぶ側が決める
      className={cx(
        floating ? cx(TILE_SHAPE, "bg-band ring-1 ring-on-band/25") : TILE,
        onAir && "ring-6 ring-lamp",
        className,
      )}
    >
      {media.preview ? (
        <Video track={media.preview} label="こちらの映像" mirrored />
      ) : (
        <p
          className={cx(
            "absolute inset-0 flex items-center justify-center p-3 text-center",
            large ? "text-lg" : "text-sm",
          )}
        >
          {media.camera === "starting" || media.link === "connecting" ? (
            <Spinner />
          ) : (
            <CameraIcon off className={large ? "size-10" : "size-7"} />
          )}
        </p>
      )}
      <figcaption className="absolute top-2 left-2">
        <GlassChip lamp>
          こちら
          {media.speaking && <VoiceBars />}
        </GlassChip>
      </figcaption>
      {media.canPublish && (
        <div
          className={cx(
            "absolute right-2 bottom-2 left-2 flex flex-wrap gap-1.5",
            // 小さな窓には入らない（「こちら」と重なる）。入り切りは、下の帯の丸いガラスの色と印でも分かる
            !large && (floating ? "max-lg:hidden" : "max-md:hidden"),
          )}
        >
          <GlassChip>マイク {INPUT_WORD[media.mic]}</GlassChip>
          <GlassChip>カメラ {INPUT_WORD[media.camera]}</GlassChip>
        </div>
      )}
    </figure>
  );
}

// --- 押す所 ---

/**
 * マイクと映像の、止める・入れる。押すと何が起きるかを、丸いガラスの下に書く（読み上げの名前も、その言葉）。
 * スマホでは、下の言葉は、何の操作かだけ（「マイク」「映像」）。入り切りは、ガラスの色と、印の斜めの線で分かる。
 * 「切る」は、通話を切ることだけに使う（取り違えないように、マイクと映像は「止める」）。
 */
export function InputToggles({ media, session }: { media: MediaSnapshot; session: MediaSession }) {
  if (!media.canPublish) return null;
  const ready = media.link !== "connecting";
  return (
    <div className="flex shrink-0 gap-3 md:gap-4">
      <RoundKey
        state={media.mic}
        ready={ready}
        short="マイク"
        word={(on) => (on ? "マイクを止める" : "マイクを入れる")}
        icon={(off) => <MicIcon off={off} />}
        onChange={(on) => void session.setMic(on)}
      />
      <RoundKey
        state={media.camera}
        ready={ready}
        short="映像"
        word={(on) => (on ? "映像を止める" : "カメラを入れる")}
        icon={(off) => <CameraIcon off={off} />}
        onChange={(on) => void session.setCamera(on)}
      />
    </div>
  );
}

/** マイクか映像の、止める・入れる。入っている時は、帯の上のうすい色のガラス。止めてある時は、灯りの色のガラスになり、印に斜めの線が入る。 */
function RoundKey({
  state,
  ready,
  short,
  word,
  icon,
  onChange,
}: {
  state: InputState;
  ready: boolean;
  /** スマホで、下に出す言葉（何の操作か）。 */
  short: string;
  /** 押すと何が起きるか（読み上げの名前。広い画面では、下にも出す）。 */
  word: (on: boolean) => string;
  icon: (off: boolean) => ReactNode;
  onChange: (on: boolean) => void;
}) {
  const on = state === "on";
  const off = state === "off" || state === "unavailable";
  return (
    <CallKey
      label={word(on)}
      short={short}
      tone={off ? "lamp" : "band"}
      disabled={!ready || state === "starting"}
      onClick={() => onChange(!on)}
    >
      {icon(off)}
    </CallKey>
  );
}

/**
 * 丸いガラスの押す所（`ui/IconButton`）に印、すぐ下に言葉（iOS の通話の画面の形）。
 * 押せるのは、丸いガラス（言葉は、添え書き。読み上げの名前は、ガラスに付く）。
 *   `md`  下の帯の、マイクと映像（幅が狭い時は、下の言葉を `short` にする）
 *   `xl`  呼び出しに「出る」「出ない」（その画面の主役。言葉も大きい）
 */
export function CallKey({
  label,
  short,
  tone,
  size = "md",
  disabled = false,
  onClick,
  children,
}: {
  /** 押すと何が起きるか（読み上げの名前。下にも出す）。 */
  label: string;
  /** スマホで、下に出す短い言葉。 */
  short?: string;
  tone: "band" | "lamp" | "answer" | "hangup";
  size?: "md" | "xl";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex select-none flex-col items-center whitespace-nowrap font-display font-extrabold leading-tight",
        size === "md"
          ? "w-14 gap-1 text-sm kiosk:w-16 md:w-36 md:gap-1.5 md:text-base kiosk:md:w-36"
          : "gap-2 text-2xl md:gap-3 md:text-3xl",
        disabled && "opacity-50",
      )}
    >
      <IconButton
        label={label}
        tone={tone}
        size={size}
        disabled={disabled}
        // 押せない間の薄さは、言葉と一緒に、外で付ける
        className="disabled:opacity-100!"
        onClick={onClick}
      >
        {children}
      </IconButton>
      {short === undefined ? (
        <span aria-hidden="true">{label}</span>
      ) : (
        <>
          <span aria-hidden="true" className="md:hidden">
            {short}
          </span>
          <span aria-hidden="true" className="hidden md:inline">
            {label}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * 赤い「切る」（やめる・放送を終える・聞くのをやめる）。絵と言葉の丸薬。下の帯の右に、いちばん大きく置く。
 * 言葉が長い物は、スマホでは `short`（「終える」）を出す（読み上げの名前は、どの幅でも、長い方）。
 */
export function HangUp({
  onClick,
  short,
  children,
}: {
  onClick: () => void;
  /** スマホで出す、短い言葉。 */
  short?: string;
  children: string;
}) {
  return (
    <Button
      variant="hangup"
      size="xl"
      aria-label={short === undefined ? undefined : children}
      onClick={onClick}
      // 言葉は折り返さない（入りきらない時は、下の段の次の行へ回る）。
      // 大きさの塗り替えは、幅の条件を付けて書く（`Button` の大きさの class より、後ろに並ぶ）
      className="ml-auto flex-1 max-md:text-lg! max-sm:gap-1.5! max-sm:px-2! sm:min-w-[12rem] sm:flex-none sm:px-5! md:min-w-[14rem] md:gap-4! md:px-10! md:text-xl!"
    >
      <PhoneDownIcon />
      {short === undefined ? (
        children
      ) : (
        <>
          <span className="sm:hidden">{short}</span>
          <span className="hidden sm:inline">{children}</span>
        </>
      )}
    </Button>
  );
}

// --- 知らせ ---

/**
 * 人が出るのを待たずに、ひとりでに出た時の知らせ。カメラとマイクが入ることを、見落とせない大きさで出し続ける
 * （静かに見るだけ、はできない決まり）。出た時に、光の輪が 3 回広がる。
 * 言葉は、「、」の後ろでだけ折る。言葉の幅（8 字ぶん）が取れない時（文字サイズ「大」の狭いスマホ）は、印の下へ回る。
 */
export function AutoAnswered() {
  return (
    <p
      role="status"
      className="relative flex w-full animate-pop flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-lamp px-4 py-3 text-on-lamp sm:gap-x-4 sm:px-5"
    >
      <span aria-hidden="true" className="call-flash" />
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center gap-1 rounded-inset bg-on-lamp px-2.5 py-2 text-lamp sm:px-3.5 sm:py-2.5"
      >
        <CameraIcon className="size-6 shrink-0 sm:size-7" />
        <MicIcon className="size-6 shrink-0 sm:size-7" />
      </span>
      <span className="flex min-w-[12rem] flex-1 flex-col">
        <span className="font-display text-xl font-extrabold leading-snug md:text-2xl">
          <span className="inline-block">呼び出しに、</span>
          <span className="inline-block">自動で出ました。</span>
        </span>
        <span className="font-bold leading-snug md:text-lg">
          <span className="inline-block">この端末のカメラと</span>
          <span className="inline-block">マイクが入ります。</span>
        </span>
      </span>
    </p>
  );
}

const NOTICE =
  "flex w-fit max-w-full animate-fade items-center gap-3 rounded-inset border border-lamp bg-lamp-wash px-4 py-2.5 font-bold text-ink md:text-lg";

/** 通話の途中で、知っておいてほしいこと（つなぎ直している・音が出せない・カメラやマイクが使えない）。 */
export function MediaNotices({
  media,
  session,
  auto,
}: {
  media: MediaSnapshot;
  session: MediaSession;
  auto: boolean;
}) {
  const noMic = media.canPublish && media.mic === "unavailable";
  const noCamera = media.canPublish && media.camera === "unavailable";
  const shown = auto || media.link === "reconnecting" || media.audioBlocked || noMic || noCamera;
  if (!shown) return null;
  return (
    // ひとりでに出た知らせの、光の輪（外へ広がる）の分だけ、上を空ける（中身を送る所の端で、切れないように）
    <div className={cx("flex flex-col items-start gap-2 pb-3", auto && "pt-4")}>
      {auto && <AutoAnswered />}
      {media.link === "reconnecting" && (
        <p role="status" className={NOTICE}>
          <Spinner />
          接続が不安定です。つなぎ直しています。
        </p>
      )}
      {media.audioBlocked && (
        <p className={cx(NOTICE, "flex-wrap gap-y-2 py-2 pr-2")}>
          音が止まっています。
          <Button variant="primary" onClick={() => void session.startAudio()}>
            <SpeakerIcon />
            音を出す
          </Button>
        </p>
      )}
      {(noMic || noCamera) && (
        <p role="status" className={NOTICE}>
          <AlertIcon className="size-6 shrink-0" />
          {noMic && noCamera
            ? "カメラとマイクが使えません。見ることと聞くことは、できます。"
            : noMic
              ? "マイクが使えません。こちらの声は、相手に届きません。"
              : "カメラが使えません。こちらの映像は、相手に届きません。"}
        </p>
      )}
    </div>
  );
}
