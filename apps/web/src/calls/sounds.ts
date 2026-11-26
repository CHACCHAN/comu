// 通話の音。初めから入っている音は、ファイルを持たず、その場で作る（WebAudio）。家の LAN だけで動くので、外からは読まない。
// 管理者が音のファイルを入れた所（`packages/shared` の `SOUND_SLOTS`）は、作った音の代わりに、その音を鳴らす。
//
// ブラウザは、人が画面に触るまで音を出させないことがある。その間は鳴らない（画面は、音が無くても分かるように作る）。
import type { Sound, SoundSlot } from "@comu/shared";

export type Chime =
  /** 呼び出しに、ひとりでに出た（自動応答）。 */
  | "auto-answer"
  /** 放送が始まる（館内放送の「ピンポンパンポン」）。 */
  | "broadcast"
  /** 通話・放送が終わった。 */
  | "end";

export type CallSounds = {
  /** 呼び出し音（呼ばれている側）。返る関数で止める。 */
  ring: () => () => void;
  /** 呼び出し中の音（かけた側）。返る関数で止める。 */
  ringback: () => () => void;
  chime: (kind: Chime) => void;
};

/** 1 つの音: 高さ（Hz）・始まり（秒）・長さ（秒）・大きさ。 */
type Note = [frequency: number, at: number, length: number, level: number];

const RING: Note[] = [
  [880, 0, 0.32, 0.22],
  [698.5, 0.36, 0.32, 0.22],
  [880, 0.72, 0.32, 0.22],
  [698.5, 1.08, 0.5, 0.22],
];

const RINGBACK: Note[] = [[440, 0, 0.9, 0.07]];

/** 繰り返す音（初めからの音）の、鳴らし始めから、次に鳴らし始めるまで。 */
const EVERY_MS = { ring: 2_600, ringback: 3_000 } as const;
/** 繰り返す音（管理者が入れた音）の、鳴り終わってから、次に鳴らし始めるまで。 */
const CUSTOM_GAP_MS = 1_000;

const CHIMES: Record<Chime, Note[]> = {
  "auto-answer": [
    [783.99, 0, 0.7, 0.2],
    [1046.5, 0.28, 1.1, 0.2],
  ],
  broadcast: [
    [523.25, 0, 0.9, 0.2],
    [659.25, 0.42, 0.9, 0.2],
    [783.99, 0.84, 0.9, 0.2],
    [1046.5, 1.26, 1.6, 0.2],
  ],
  end: [
    [659.25, 0, 0.5, 0.12],
    [523.25, 0.26, 0.9, 0.12],
  ],
};

/** 初めから入っている音。 */
const BUILT_IN: Record<SoundSlot, Note[]> = { ring: RING, ringback: RINGBACK, ...CHIMES };

// --- 管理者が入れた音 ---

/** 開いてある音（所 → 版と中身）。無い所は、初めからの音。 */
const custom = new Map<SoundSlot, { version: string; buffer: AudioBuffer }>();
/** いまサーバーにある音（所 → 版）。読み込んでいる間に入れ替わった時、古い方を捨てるために持つ。 */
let wanted = new Map<SoundSlot, string>();

/**
 * 音のファイルを、鳴らせる形に開く。このブラウザが開けない形式・壊れたファイルは、失敗する。
 * 鳴らすための AudioContext は、人が触るまで動かせないので、開くだけの物を別に使う。
 */
export function decodeSound(bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new OfflineAudioContext(1, 1, 44_100).decodeAudioData(bytes);
}

/** 開いた音を、その所の音にする（管理者が入れた直後。取り直さずに、すぐ鳴らせるように）。 */
export function putCustomSound(sound: Sound, buffer: AudioBuffer): void {
  wanted.set(sound.slot, sound.version);
  custom.set(sound.slot, { version: sound.version, buffer });
}

/** その所を、初めからの音に戻す（管理者が戻した直後）。 */
export function dropCustomSound(slot: SoundSlot): void {
  wanted.delete(slot);
  custom.delete(slot);
}

/**
 * サーバーにある音の一覧に合わせる: 新しい音・入れ替わった音を取って開き、無くなった所は初めからの音に戻す。
 * 取れない・開けない音は、初めからの音で代える（音が鳴らないままにはしない）。
 */
export async function syncCustomSounds(
  list: Sound[],
  load: (sound: Sound) => Promise<ArrayBuffer>,
): Promise<void> {
  wanted = new Map(list.map((sound) => [sound.slot, sound.version]));
  for (const slot of [...custom.keys()]) {
    if (!wanted.has(slot)) custom.delete(slot);
  }
  await Promise.all(
    list.map(async (sound) => {
      if (custom.get(sound.slot)?.version === sound.version) return;
      try {
        const buffer = await decodeSound(await load(sound));
        if (wanted.get(sound.slot) !== sound.version) return;
        custom.set(sound.slot, { version: sound.version, buffer });
      } catch (error) {
        console.warn(`comu: 音「${sound.slot}」を開けないので、初めからの音を使う`, error);
        if (wanted.get(sound.slot) === sound.version) custom.delete(sound.slot);
      }
    }),
  );
}

let context: AudioContext | null = null;

/** 音を出せる状態の AudioContext。出せなければ null（人がまだ触っていない・対応していない）。 */
async function audio(): Promise<AudioContext | null> {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") {
      // 触るまで待たされるブラウザでは、ここで止まり続けるので、少しだけ待つ
      await Promise.race([context.resume(), new Promise((done) => setTimeout(done, 300))]);
    }
    return context.state === "running" ? context : null;
  } catch {
    return null;
  }
}

/** 音を並べて鳴らす。返る関数で、鳴っている途中でも止める。 */
function play(ctx: AudioContext, notes: Note[]): () => void {
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const start = ctx.currentTime + 0.03;
  let end = start;
  for (const [frequency, at, length, level] of notes) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    // 鐘のように、すぐ立ち上がって、ゆっくり消える
    gain.gain.setValueAtTime(0.0001, start + at);
    gain.gain.exponentialRampToValueAtTime(level, start + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + length);
    oscillator.connect(gain).connect(out);
    oscillator.start(start + at);
    oscillator.stop(start + at + length + 0.05);
    end = Math.max(end, start + at + length + 0.05);
  }
  const cleanup = window.setTimeout(() => out.disconnect(), (end - ctx.currentTime) * 1_000 + 100);
  return () => {
    window.clearTimeout(cleanup);
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    window.setTimeout(() => out.disconnect(), 150);
  };
}

/** 管理者が入れた音を鳴らす。返る関数で、鳴っている途中でも止める。 */
function playBuffer(ctx: AudioContext, buffer: AudioBuffer): () => void {
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(out);
  source.onended = () => out.disconnect();
  source.start();
  return () => {
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    window.setTimeout(() => {
      source.onended = null;
      source.stop();
      out.disconnect();
    }, 150);
  };
}

/** その所の音を 1 度鳴らす（入れた音があればそれ、無ければ初めからの音）。`lengthMs` は、鳴り終わるまで。 */
function playSlot(ctx: AudioContext, slot: SoundSlot): { stop: () => void; lengthMs: number } {
  const own = custom.get(slot);
  if (own) return { stop: playBuffer(ctx, own.buffer), lengthMs: own.buffer.duration * 1_000 };
  const notes = BUILT_IN[slot];
  const lengthMs = Math.max(...notes.map(([, at, length]) => at + length)) * 1_000;
  return { stop: play(ctx, notes), lengthMs };
}

/** 止めるまで、その所の音を繰り返す。 */
function loop(slot: "ring" | "ringback"): () => void {
  let stopped = false;
  let stopSound: (() => void) | null = null;
  let timer: number | undefined;
  const once = async () => {
    const ctx = await audio();
    if (stopped) return;
    let wait: number = EVERY_MS[slot];
    if (ctx) {
      // 入れた音は、長さがまちまちなので、鳴り終わってから少し空けて繰り返す
      const isCustom = custom.has(slot);
      const playing = playSlot(ctx, slot);
      stopSound = playing.stop;
      if (isCustom) wait = playing.lengthMs + CUSTOM_GAP_MS;
    }
    timer = window.setTimeout(once, wait);
  };
  void once();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    stopSound?.();
  };
}

export const sounds: CallSounds = {
  ring: () => loop("ring"),
  ringback: () => loop("ringback"),
  chime: (kind) => {
    void audio().then((ctx) => {
      if (ctx) playSlot(ctx, kind);
    });
  },
};

/**
 * その所の音を、1 度だけ試しに鳴らす（管理の「音を変える」）。鳴り終わるか、鳴らせなかった時に `onEnd` を呼ぶ。
 * 返る関数で、途中でも止める（その時は `onEnd` を呼ばない）。
 */
export function previewSound(slot: SoundSlot, onEnd: () => void): () => void {
  let stopped = false;
  let stopSound: (() => void) | null = null;
  let timer: number | undefined;
  void audio().then((ctx) => {
    if (stopped) return;
    if (ctx === null) {
      onEnd();
      return;
    }
    const playing = playSlot(ctx, slot);
    stopSound = playing.stop;
    timer = window.setTimeout(onEnd, playing.lengthMs + 100);
  });
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    stopSound?.();
  };
}
