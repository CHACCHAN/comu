// 通話の画面（CallLayer）の部品。のれん・舞台の段（上・中身・下）・相手の様子・映像の枠・マイクとカメラ・知らせ。
import type { Call, CallParticipant } from "@comu/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import {
  AlertIcon,
  CameraIcon,
  MegaphoneIcon,
  MicIcon,
  PhoneDownIcon,
  SpeakerIcon,
} from "../ui/icons";
import { Swap } from "../ui/motion";
import { Plate, type PlateLamp } from "../ui/Plate";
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

// --- のれん（呼び出された時） ---

/**
 * のれん。画面の上から下りてきて（`animate-curtain`）、布だけが、風でゆっくり揺れる（`animate-sway`）。
 * 布は、上の 1 枚と、2 本の切れ目で分かれた下の 3 枚。すそは丸く、すその帯が付く。
 * 中身（部屋の絵と名札）は、布の上に載せるが、揺らさない（読みやすいように）。
 * 揺れても布の端が見えないように、布は、画面より少し大きく作って、はみ出す分を切る。
 */
export function Noren({ children }: { children: ReactNode }) {
  return (
    <div className="call-noren relative shrink-0 animate-curtain overflow-hidden pb-4 text-(--noren-ink) [--slit:min(4.5rem,7dvh)]">
      <div
        aria-hidden="true"
        className="absolute -inset-x-6 -top-6 bottom-4 origin-top animate-sway"
      >
        <span className="call-noren-cloth absolute inset-x-0 top-0 bottom-(--slit)" />
        <span className="absolute inset-x-0 bottom-0 flex h-[calc(var(--slit)+1rem)] gap-[min(1rem,2.5vw)]">
          <span className="call-noren-flap flex-1" />
          <span className="call-noren-flap flex-1" />
          <span className="call-noren-flap flex-1" />
        </span>
      </div>
      <div className="page-gutter relative flex flex-col items-center pt-[max(min(2rem,4dvh),env(safe-area-inset-top))] pb-[calc(var(--slit)+0.5rem)] text-center">
        {children}
      </div>
    </div>
  );
}

/**
 * 相手を、大きく出す。部屋にある端末は部屋の名札で、利用者（ブラウザ）は「〇〇 さん」で出す。
 * `fit` は、のれんの上の大きさ（字の数と、画面の幅・高さに合わせて、はみ出さない大きさにする）。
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
    const fit =
      "text-[length:min(7.5rem,13.5dvh,calc((100vw_-_3rem)/var(--chars)))]! leading-[1.14]!";
    return room ? (
      <span style={style} className={cx("inline-flex max-w-full", className)}>
        <Plate size="xl" className={cx("shadow-[0_0.4rem_0_var(--noren-hem)]", fit)}>
          {room}
        </Plate>
      </span>
    ) : (
      <span style={style} className={cx("font-display font-extrabold", fit, className)}>
        {text}
      </span>
    );
  }
  if (room) {
    return (
      <Plate
        size={size === "big" ? "xl" : "lg"}
        className={cx(size === "md" && "md:text-2xl!", className)}
      >
        {room}
      </Plate>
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

/** 舞台の上の段。左に、いま誰とどうしているか。右に、時間。 */
export function TopBar({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <header className="page-gutter flex min-h-bar shrink-0 items-center gap-x-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
      {aside}
    </header>
  );
}

/** 中身。上の段と下の段の間の、残りの高さを全部使う。場面が変わった時は、短く寄ってくる。 */
export function Scene({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cx("call-scene page-gutter flex min-h-0 w-full flex-1 flex-col py-3", className)}
    >
      {children}
    </div>
  );
}

/**
 * 下の段。左にマイクと映像の丸いキー、右に赤い「切る」。押す所は、どの場面でも同じ所。
 * 狭いスマホで「切る」の言葉が横に入りきらない時は、「切る」だけが次の行へ回って、幅いっぱいになる。
 */
export function Dock({ children }: { children: ReactNode }) {
  return (
    <footer className="call-dock page-gutter flex shrink-0 flex-wrap items-end gap-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] md:gap-6 md:pb-6">
      {children}
    </footer>
  );
}

/** つながっている灯り。息をするように、光の輪がふくらむ（その画面で、いちばん見てほしい灯り）。言葉を必ず添える。 */
export function LiveLamp({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("relative inline-flex size-4 shrink-0", className)}>
      <span className="absolute inset-0 animate-breathe rounded-full bg-lamp" />
      <span className="relative size-full rounded-full bg-lamp" />
    </span>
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
  const [style] = useState<CSSProperties>(() => {
    const { left, total } = ringLeft(call.createdAt, call.ringUntil, Date.now());
    return { animationDuration: `${total}ms`, animationDelay: `${left - total}ms` };
  });
  return (
    <div className={cx("flex w-full items-center gap-4 md:gap-6", className)}>
      <p className="shrink-0 whitespace-nowrap text-lg text-ink-soft md:text-2xl">
        {seconds > 0 && (
          <>
            <span className="sr-only">あと {seconds} 秒で、呼び出しが終わります</span>
            <span aria-hidden="true">
              あと <b className="font-extrabold text-ink tabular-nums">{seconds}</b> 秒
            </span>
          </>
        )}
      </p>
      <span
        aria-hidden="true"
        className="block h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line"
      >
        <span
          key={call.id}
          className="call-fuse block h-full rounded-full bg-ink-soft"
          style={style}
        />
      </span>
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
    <p className="flex shrink-0 items-center whitespace-nowrap rounded-full bg-on-band/12 px-4 py-1 font-display font-extrabold">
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
 *   `dishes` 皿を大きく並べる（呼び出している時）
 */
export function Party({
  call,
  self,
  only,
  layout = "rows",
}: {
  call: Call;
  self: CallParticipant;
  /** 出す相手を絞る。 */
  only?: CallParticipant[];
  layout?: "rows" | "dishes";
}) {
  const shown = only ?? call.participants.filter((p) => p.role === "callee" && p.id !== self.id);
  return (
    <ul
      aria-label="相手の様子"
      className={cx(
        layout === "rows"
          ? "flex w-full flex-col gap-2"
          : "grid w-full grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] md:gap-4",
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
        "rounded-md bg-on-band/10",
        layout === "rows"
          ? "flex items-center gap-3 px-3 py-2.5"
          : "flex flex-col items-center gap-2.5 rounded-lg px-3 py-5 text-center",
      )}
    >
      {/* 様子が変わるたびに作り直して（key）、1 度だけ弾ませる */}
      <span key={state} className={cx("inline-flex shrink-0", changed && "call-bump")}>
        <Dish
          room={participant.roomName}
          roomId={participant.roomId}
          size={layout === "rows" ? "sm" : "md"}
          lit={state === "joined"}
          dim={gone}
        />
      </span>
      <span
        className={cx(
          "flex min-w-0 flex-col gap-1",
          layout === "rows" ? "items-start" : "items-center",
        )}
      >
        {participant.roomName ? (
          <Plate size="lg" lamp={STATE_LAMP[state]}>
            {participant.roomName}
          </Plate>
        ) : (
          <span className="font-display text-xl font-extrabold">{participant.name}</span>
        )}
        {showDevice && <span className="text-base leading-snug">{participant.name}</span>}
        <span
          className={cx(
            "text-lg leading-snug",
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
const TILE = "overflow-hidden rounded-lg bg-on-band/10";

/** 映像の上に載せる、短い言葉。 */
function Chip({ children, lamp = false }: { children: ReactNode; lamp?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-sm font-extrabold leading-snug md:text-base",
        lamp ? "bg-lamp text-on-lamp" : "bg-band/80 text-on-band",
      )}
    >
      {children}
    </span>
  );
}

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
        "pointer-events-none absolute inset-0 rounded-[inherit] ring-[0.35rem] ring-lamp ring-inset transition-opacity duration-200",
        on ? "opacity-100" : "opacity-0",
      )}
    />
  );
}

/** 相手 1 人の映像。カメラやマイクが入っていない時は、そのことを言葉で出す。声が出ている間は、縁が灯りの色になる。 */
export function RemoteTile({
  participant,
  remote,
  className,
  hideName = false,
}: {
  participant: CallParticipant;
  remote: RemoteMedia | undefined;
  className?: string;
  /** 名前を、画面の上で別に出している時。 */
  hideName?: boolean;
}) {
  const name = participant.roomName ?? participant.name;
  const speaking = remote?.speaking === true;
  return (
    <figure aria-label={name} className={cx(TILE, "relative min-h-40 animate-pop", className)}>
      {remote?.video ? (
        <Video track={remote.video} label={`${name}の映像`} />
      ) : (
        // 映像が無い間は、部屋の皿を代わりに出す
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-4 pt-16 text-center">
          <Dish
            room={participant.roomName}
            roomId={participant.roomId}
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
      <SpeakingRing on={speaking} />
      {!hideName && (
        <figcaption className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2 md:top-4 md:left-4">
          {participant.roomName ? (
            <Plate size="lg" className="md:text-2xl!">
              {participant.roomName}
            </Plate>
          ) : (
            <Chip>{participant.name} さん</Chip>
          )}
        </figcaption>
      )}
      {speaking && (
        <span className="absolute top-3 right-3 flex size-11 animate-pop items-center justify-center rounded-full bg-lamp text-xl text-on-lamp shadow-raised md:top-4 md:right-4">
          <VoiceBars />
        </span>
      )}
      {remote !== undefined && !remote.micOn && (
        <p className="absolute bottom-3 left-3 md:bottom-4 md:left-4">
          <Chip>
            <MicIcon off className="size-5 shrink-0" />
            マイクは入っていません
          </Chip>
        </p>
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
}: {
  media: MediaSnapshot;
  className?: string;
  large?: boolean;
  /** 放送で流している映像（縁を、灯りの色にする）。 */
  onAir?: boolean;
}) {
  return (
    <figure
      aria-label="こちら"
      // 置き方（relative か absolute か）は、呼ぶ側が決める
      className={cx(TILE, onAir && "ring-[0.35rem] ring-lamp", className)}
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
        <Chip lamp>
          こちら
          {media.speaking && <VoiceBars />}
        </Chip>
      </figcaption>
      {media.canPublish && (
        <p
          className={cx(
            "absolute right-2 bottom-2 left-2 flex flex-wrap gap-1.5",
            !large && "max-sm:hidden",
          )}
        >
          <Chip>マイク {INPUT_WORD[media.mic]}</Chip>
          <Chip>カメラ {INPUT_WORD[media.camera]}</Chip>
        </p>
      )}
    </figure>
  );
}

// --- 押す所 ---

/**
 * マイクと映像の、止める・入れる。押すと何が起きるかを、キーの下に書く。
 * 「切る」は、通話を切ることだけに使う（取り違えないように、マイクと映像は「止める」）。
 */
export function InputToggles({ media, session }: { media: MediaSnapshot; session: MediaSession }) {
  if (!media.canPublish) return null;
  const ready = media.link !== "connecting";
  return (
    <div className="flex shrink-0 gap-2 md:gap-4">
      <RoundKey
        state={media.mic}
        ready={ready}
        word={(on) => (on ? "マイクを止める" : "マイクを入れる")}
        icon={(off) => <MicIcon off={off} className="size-8 shrink-0 md:size-11" />}
        onChange={(on) => void session.setMic(on)}
      />
      <RoundKey
        state={media.camera}
        ready={ready}
        word={(on) => (on ? "映像を止める" : "カメラを入れる")}
        icon={(off) => <CameraIcon off={off} className="size-8 shrink-0 md:size-11" />}
        onChange={(on) => void session.setCamera(on)}
      />
    </div>
  );
}

/** 丸いキー。丸い面に印、下に言葉。止めてある時は、灯りの色の面になる（言葉でも言う）。 */
function RoundKey({
  state,
  ready,
  word,
  icon,
  onChange,
}: {
  state: InputState;
  ready: boolean;
  word: (on: boolean) => string;
  icon: (off: boolean) => ReactNode;
  onChange: (on: boolean) => void;
}) {
  const on = state === "on";
  const off = state === "off" || state === "unavailable";
  return (
    <button
      type="button"
      disabled={!ready || state === "starting"}
      onClick={() => onChange(!on)}
      className="call-key flex w-[5.75rem] select-none flex-col items-center gap-1.5 font-display text-sm font-extrabold leading-tight [touch-action:manipulation] disabled:opacity-50 md:w-44 md:gap-2.5 md:text-xl"
    >
      <span
        aria-hidden="true"
        className={cx(
          "chunky flex size-[4.25rem] items-center justify-center rounded-full [--depth:0.32rem] md:size-24 md:[--depth:0.4rem]",
          off ? "tone-lamp" : "tone-surface",
        )}
      >
        {/* 入り切りが変わった時に、印が跳ねて入れ替わる */}
        <span key={String(off)} className="inline-flex animate-pop">
          {icon(off)}
        </span>
      </span>
      <span className="text-balance">{word(on)}</span>
    </button>
  );
}

/** 赤い「切る」（やめる・放送を終える・聞くのをやめる）。下の段の右に、いちばん大きく置く。 */
export function HangUp({
  onClick,
  big = false,
  children,
}: {
  onClick: () => void;
  /** 呼び出しをやめる時（押し間違えて呼んだ時に、すぐ押せるように、もっと大きく）。 */
  big?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      variant="hangup"
      size="xl"
      onClick={onClick}
      className={cx(
        // 言葉は折り返さない（入りきらない時は、下の段の次の行へ回る）
        "ml-auto flex-1 gap-2! whitespace-nowrap px-4! text-xl! sm:flex-none sm:gap-3! sm:px-5! sm:text-2xl! md:gap-4! md:px-10! md:text-3xl!",
        big
          ? "h-[min(7rem,13dvh)] sm:min-w-[24rem] md:text-4xl!"
          : "h-[min(6rem,12dvh)] sm:min-w-[18rem]",
      )}
    >
      <PhoneDownIcon
        className={cx("size-8 shrink-0", big ? "sm:size-10 md:size-12" : "sm:size-9 md:size-11")}
      />
      {children}
    </Button>
  );
}

// --- 知らせ ---

/**
 * 人が出るのを待たずに、ひとりでに出た時の知らせ。カメラとマイクが入ることを、見落とせない大きさで出し続ける
 * （静かに見るだけ、はできない決まり）。出た時に、光の輪が 3 回広がる。
 */
export function AutoAnswered() {
  return (
    <p
      role="status"
      className="relative flex w-full animate-pop items-center gap-4 rounded-lg bg-lamp px-4 py-3 text-on-lamp sm:px-5"
    >
      <span aria-hidden="true" className="call-flash" />
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center gap-1 rounded-full bg-on-lamp px-3.5 py-2.5 text-lamp"
      >
        <CameraIcon className="size-7 shrink-0" />
        <MicIcon className="size-7 shrink-0" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-xl font-extrabold leading-snug md:text-2xl">
          呼び出しに、自動で出ました。
        </span>
        <span className="font-bold leading-snug md:text-lg">
          この端末のカメラとマイクが入ります。
        </span>
      </span>
    </p>
  );
}

const NOTICE =
  "flex w-fit max-w-full animate-pop items-center gap-3 rounded-md border-[0.09rem] border-lamp bg-lamp-wash px-4 py-2.5 font-bold text-ink md:text-lg";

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
    <div className="flex flex-col items-start gap-2 pb-3">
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
