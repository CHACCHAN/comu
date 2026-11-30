// 通話の音と、画面の音（押した音・知らせの音）と、サウンドパネルの効果音。初めから入っている音は、ファイルを持たず、その場で作る（WebAudio）。家の LAN だけで動くので、外からは読まない。
// 管理者が音のファイルを入れた所（`packages/shared` の `SOUND_SLOTS`）は、作った音の代わりに、その音を鳴らす。
//
// ブラウザは、人が画面に触るまで音を出させないことがある。その間は鳴らない（画面は、音が無くても分かるように作る）。
import {
  type BuiltInSoundEffectId,
  DEFAULT_QUAKE_ALARM_SOUND,
  type QuakeAlarmChoice,
  type QuakeAlarmSound,
  quakeAlarmChoiceSchema,
  type Sound,
  type SoundEffect,
  type SoundSlot,
} from "@comu/shared";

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

/** 画面の音（通話のほか）。 */
export type UiSound =
  /** ボタンを押した。 */
  | "tap"
  /** タブを替えた。 */
  | "tab"
  /** 知らせが出た（地震情報）。 */
  | "notice";

/**
 * 1 つの音: 高さ（Hz）・始まり（秒）・長さ（秒）・大きさ。
 * `wave` を付けると、その波の形で、鳴っている間、同じ大きさのまま鳴らす（ブザー）。無ければ、鐘のように消えていく音。
 */
type Note = [frequency: number, at: number, length: number, level: number, wave?: OscillatorType];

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

/** 画面の音。短く、小さく（通話の音の邪魔をしない）。家の音（`SOUND_SLOTS`）とは別で、入れ替えはできない。 */
const UI_SOUNDS: Record<UiSound, Note[]> = {
  tap: [[1174.7, 0, 0.09, 0.07]],
  tab: [
    [880, 0, 0.08, 0.06],
    [1318.5, 0.05, 0.11, 0.06],
  ],
  notice: [
    [659.25, 0, 0.5, 0.2],
    [659.25, 0.6, 0.5, 0.2],
    [880, 1.2, 0.9, 0.2],
  ],
};

/**
 * 緊急地震速報の音（初めから入っている物。管理の「地震の知らせ」で、聞き比べて選ぶ）。どれも、急いで知らせる、くり返しの音。
 * 放送や携帯電話の、決まった報知音（NHK のチャイム音など）とは別の、comu の音（まねもしない。権利を持つ所の許しが要る）。
 * `everyMs` は、鳴らし始めから、次に鳴らし始めるまで。
 */
const ALARMS: Record<QuakeAlarmSound, { notes: Note[]; everyMs: number }> = {
  "two-tone": {
    notes: [0, 0.5, 1].flatMap((at): Note[] => [
      [1046.5, at, 0.2, 0.32],
      [1396.9, at + 0.22, 0.24, 0.32],
    ]),
    everyMs: 2_000,
  },
  "hi-lo": {
    notes: [
      [932.33, 0, 0.42, 0.2, "triangle"],
      [698.46, 0.45, 0.42, 0.2, "triangle"],
      [932.33, 0.9, 0.42, 0.2, "triangle"],
      [698.46, 1.35, 0.42, 0.2, "triangle"],
    ],
    everyMs: 1_800,
  },
  buzzer: {
    notes: [0, 0.3, 0.6, 0.9].map((at): Note => [520, at, 0.2, 0.11, "square"]),
    everyMs: 1_700,
  },
  bell: {
    notes: [0, 0.16, 0.32, 0.48, 0.64, 0.8].map((at): Note => [1760, at, 0.3, 0.3]),
    everyMs: 1_500,
  },
};
/** 入れた音（家の音の `alarm`）を、くり返す時の、鳴り終わってから、次に鳴らし始めるまで。 */
const ALARM_CUSTOM_GAP_MS = 400;

/** 初めから入っている音（`alarm` は、選んである音を `playAlarm` が鳴らす。ここは、その初めの物）。 */
const BUILT_IN: Record<SoundSlot, Note[]> = {
  ring: RING,
  ringback: RINGBACK,
  ...CHIMES,
  alarm: ALARMS[DEFAULT_QUAKE_ALARM_SOUND].notes,
};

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
  for (const [frequency, at, length, level, wave] of notes) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = wave ?? "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + at);
    if (wave === undefined) {
      // 鐘のように、すぐ立ち上がって、ゆっくり消える
      gain.gain.exponentialRampToValueAtTime(level, start + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + length);
    } else {
      // ブザーのように、鳴っている間は、同じ大きさ
      gain.gain.linearRampToValueAtTime(level, start + at + 0.015);
      gain.gain.setValueAtTime(level, start + at + length - 0.03);
      gain.gain.linearRampToValueAtTime(0.0001, start + at + length);
    }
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
 * 画面の音（押した・タブを替えた）を鳴らす。押した所（`src/ui/use-tap-sound.ts`）から呼ぶ。
 * 人が触った時に呼ばれるので、ここで、ブラウザが音を出せるようになる（後の呼び出し音も、鳴らせるようになる）。
 */
export function playUiSound(kind: UiSound): void {
  void audio().then((ctx) => {
    if (ctx) play(ctx, UI_SOUNDS[kind]);
  });
}

/**
 * 緊急地震速報の音を、止めるまで（長くても `forMs` の間）くり返す。返る関数で止める。通話の途中でも鳴らす。
 * `choice` が `custom` で、入れた音が無い・開けていない時は、初めの音で代える（音が鳴らないままにはしない）。
 * `onEnd` は、`forMs` が過ぎて、鳴り終わった時（途中で止めた時は、呼ばない）。
 */
function loopAlarm(choice: QuakeAlarmChoice, forMs: number, onEnd?: () => void): () => void {
  let stopped = false;
  let stopSound: (() => void) | null = null;
  let timer: number | undefined;
  const until = Date.now() + forMs;
  const once = async () => {
    const ctx = await audio();
    if (stopped) return;
    if (Date.now() >= until || ctx === null) {
      // 音を出せない時（人がまだ触っていない）も、速報の間は、出せるようになるのを待って、くり返し試す
      if (Date.now() >= until) {
        onEnd?.();
        return;
      }
      timer = window.setTimeout(once, 1_000);
      return;
    }
    const own = choice === "custom" ? custom.get("alarm") : undefined;
    if (own) {
      stopSound = playBuffer(ctx, own.buffer);
      timer = window.setTimeout(once, own.buffer.duration * 1_000 + ALARM_CUSTOM_GAP_MS);
      return;
    }
    const alarm = ALARMS[choice === "custom" ? DEFAULT_QUAKE_ALARM_SOUND : choice];
    stopSound = play(ctx, alarm.notes);
    timer = window.setTimeout(once, alarm.everyMs);
  };
  void once();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    stopSound?.();
  };
}

/**
 * 緊急地震速報の音を鳴らす: 管理者が選んである音（`chosen`。comu の音のどれか、または、自分で入れた音）。
 * 知らない名前（新しい api が足した音）は、初めの音で代える。
 */
export function playAlarm(forMs: number, chosen?: string): () => void {
  const choice = quakeAlarmChoiceSchema.safeParse(chosen).data ?? DEFAULT_QUAKE_ALARM_SOUND;
  return loopAlarm(choice, forMs);
}

/** 試しに聞く長さ（本番と同じ鳴り方を、数回くり返す）。 */
const ALARM_PREVIEW_MS = 5_000;

/**
 * 緊急地震速報の音を、本番と同じ大きさ・同じくり返しで、少しの間だけ試しに鳴らす（管理の「地震の知らせ」）。
 * 鳴るのは、この画面だけ（家じゅうには、鳴らさない）。鳴り終わると `onEnd` を呼ぶ。返る関数で、途中でも止める。
 */
export function previewAlarm(choice: QuakeAlarmChoice, onEnd: () => void): () => void {
  return loopAlarm(choice, ALARM_PREVIEW_MS, onEnd);
}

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

// ---- サウンドパネルの効果音

/** 管理者が入れた効果音。 */
type FileEffect = Extract<SoundEffect, { kind: "file" }>;

/**
 * 初めから入っている効果音（その場で作る）。
 * ピンポン＝玄関の呼び鈴のような 2 つの音、チャイム＝学校のような 4 つの音（ウェストミンスターの鐘。昔からの節）、
 * ファンファーレ＝ラッパのような上がる音、ブッブー＝はずれの低いブザー。
 */
const EFFECTS: Record<BuiltInSoundEffectId, Note[]> = {
  pinpon: [
    [1318.5, 0, 0.7, 0.22],
    [1046.5, 0.34, 1.2, 0.22],
  ],
  chime: [
    [659.25, 0, 0.95, 0.18],
    [523.25, 0.48, 0.95, 0.18],
    [587.33, 0.96, 0.95, 0.18],
    [392, 1.44, 1.6, 0.18],
  ],
  fanfare: [
    [523.25, 0, 0.16, 0.12, "triangle"],
    [523.25, 0.2, 0.16, 0.12, "triangle"],
    [523.25, 0.4, 0.16, 0.12, "triangle"],
    [659.25, 0.6, 0.4, 0.12, "triangle"],
    [587.33, 1.04, 0.16, 0.12, "triangle"],
    [783.99, 1.24, 0.9, 0.12, "triangle"],
  ],
  boo: [
    [233.08, 0, 0.32, 0.11, "square"],
    [196, 0.4, 0.75, 0.11, "square"],
  ],
};

/** 開いておいた、入れた効果音（id ごと。版が変われば、取り直す）。 */
const effectFiles = new Map<string, { version: string; buffer: AudioBuffer }>();

/** いま鳴っている効果音を止める（次の効果音が来たら、重ねずに、前の物を止める）。 */
let stopEffect: (() => void) | null = null;

/** 入れた効果音を開く。取れない・開けない時は null（初めからの音で代える）。 */
async function effectBuffer(
  effect: FileEffect,
  load: (effect: FileEffect) => Promise<ArrayBuffer>,
): Promise<AudioBuffer | null> {
  const cached = effectFiles.get(effect.id);
  if (cached?.version === effect.version) return cached.buffer;
  try {
    const buffer = await decodeSound(await load(effect));
    effectFiles.set(effect.id, { version: effect.version, buffer });
    return buffer;
  } catch (error) {
    console.warn(`comu: 効果音「${effect.name}」を開けないので、初めからの音で代える`, error);
    return null;
  }
}

/** 効果音を 1 度鳴らす。鳴らせない（音を出せない）時は null。`lengthMs` は、鳴り終わるまで。 */
async function startEffect(
  effect: SoundEffect,
  load: (effect: FileEffect) => Promise<ArrayBuffer>,
): Promise<{ stop: () => void; lengthMs: number } | null> {
  const buffer = effect.kind === "file" ? await effectBuffer(effect, load) : null;
  const ctx = await audio();
  if (ctx === null) return null;
  stopEffect?.();
  let playing: { stop: () => void; lengthMs: number };
  if (buffer !== null) {
    playing = { stop: playBuffer(ctx, buffer), lengthMs: buffer.duration * 1_000 };
  } else {
    const notes = EFFECTS[effect.kind === "built-in" ? effect.id : "pinpon"];
    const lengthMs = Math.max(...notes.map(([, at, length]) => at + length)) * 1_000;
    playing = { stop: play(ctx, notes), lengthMs };
  }
  const stop = playing.stop;
  stopEffect = stop;
  return {
    stop: () => {
      stop();
      if (stopEffect === stop) stopEffect = null;
    },
    lengthMs: playing.lengthMs,
  };
}

/**
 * サウンドパネルで鳴らされた効果音を、このタブレットで鳴らす。鳴っている効果音があれば、止めてから鳴らす。
 * 入れた効果音が取れない・開けない時は、初めからの「ピンポン」で代える（音が鳴らないままにはしない）。
 */
export function playSoundEffect(
  effect: SoundEffect,
  load: (effect: FileEffect) => Promise<ArrayBuffer>,
): void {
  void startEffect(effect, load);
}

/**
 * 効果音を、この画面だけで試しに鳴らす（管理の「効果音」）。鳴り終わるか、鳴らせなかった時に `onEnd` を呼ぶ。
 * 返る関数で、途中でも止める（その時は `onEnd` を呼ばない）。
 */
export function previewSoundEffect(
  effect: SoundEffect,
  load: (effect: FileEffect) => Promise<ArrayBuffer>,
  onEnd: () => void,
): () => void {
  let stopped = false;
  let stopSound: (() => void) | null = null;
  let timer: number | undefined;
  void startEffect(effect, load).then((playing) => {
    if (playing === null) {
      if (!stopped) onEnd();
      return;
    }
    if (stopped) {
      playing.stop();
      return;
    }
    stopSound = playing.stop;
    timer = window.setTimeout(onEnd, playing.lengthMs + 100);
  });
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    stopSound?.();
  };
}
