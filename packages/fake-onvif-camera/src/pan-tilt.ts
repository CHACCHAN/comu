// カメラの向き（パン・チルト）。どちらも -1〜1（ONVIF の Generic の空間）。
// 動きは、決まった速さで、目当ての向きへ、少しずつ進む（見ている人に、カメラが回っているのが分かるように）。
// 時刻は、問われた時に進める（タイマーは使わない）。

export type Vector = { pan: number; tilt: number };

type Motion =
  /** 目当ての向きへ（AbsoluteMove・RelativeMove）。速さは、1 秒に進む量 */
  | { kind: "toward"; target: Vector; speed: Vector }
  /** 決まった速さで回り続ける（ContinuousMove）。until（ms）で止まる */
  | { kind: "velocity"; velocity: Vector; until: number };

export type PanTiltOptions = {
  /** いちばん速い時に、1 秒で進む量（-1〜1 の空間で） */
  maxSpeed: number;
  /** 今の時刻（ms）。試験で、時を進めるために差し替える */
  now: () => number;
  home?: Vector;
};

export function clamp(value: number, min = -1, max = 1): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

/** 速さの割合（0〜1）。無い・0 以下は、いちばん速く（ONVIF の決まった速さ）。 */
function speedFactor(value: number | undefined): number {
  if (value === undefined || Number.isNaN(value) || value <= 0) return 1;
  return Math.min(1, value);
}

export class PanTilt {
  private at: Vector;
  private since: number;
  private motion: Motion | null = null;

  constructor(private readonly options: PanTiltOptions) {
    this.at = { pan: clamp(options.home?.pan ?? 0), tilt: clamp(options.home?.tilt ?? 0) };
    this.since = options.now();
  }

  /** 今の向き。 */
  position(): Vector {
    this.advance();
    return { ...this.at };
  }

  /** 動いている途中か。 */
  moving(): boolean {
    this.advance();
    return this.motion !== null;
  }

  /** 決まった向きへ（AbsoluteMove）。 */
  moveTo(target: Partial<Vector>, speed: Partial<Vector> = {}): void {
    this.advance();
    this.motion = {
      kind: "toward",
      target: { pan: clamp(target.pan ?? this.at.pan), tilt: clamp(target.tilt ?? this.at.tilt) },
      speed: {
        pan: this.options.maxSpeed * speedFactor(speed.pan),
        tilt: this.options.maxSpeed * speedFactor(speed.tilt),
      },
    };
    this.advance();
  }

  /** 今の向きから、これだけ（RelativeMove）。 */
  moveBy(delta: Partial<Vector>, speed: Partial<Vector> = {}): void {
    this.advance();
    this.moveTo(
      { pan: this.at.pan + (delta.pan ?? 0), tilt: this.at.tilt + (delta.tilt ?? 0) },
      speed,
    );
  }

  /** この速さ（-1〜1。いちばん速い時の割合）で、timeoutMs の間、回り続ける（ContinuousMove）。 */
  moveContinuously(velocity: Partial<Vector>, timeoutMs: number): void {
    this.advance();
    const v = {
      pan: this.options.maxSpeed * clamp(velocity.pan ?? 0),
      tilt: this.options.maxSpeed * clamp(velocity.tilt ?? 0),
    };
    this.motion =
      (v.pan === 0 && v.tilt === 0) || timeoutMs <= 0
        ? null
        : { kind: "velocity", velocity: v, until: this.since + timeoutMs };
  }

  /** 止まる（Stop）。 */
  stop(): void {
    this.advance();
    this.motion = null;
  }

  /** 前に問われた時から今までの動きを進める。 */
  private advance(): void {
    const now = this.options.now();
    const motion = this.motion;
    if (motion === null || now <= this.since) {
      this.since = Math.max(this.since, now);
      return;
    }
    if (motion.kind === "velocity") {
      const end = Math.min(now, motion.until);
      const seconds = Math.max(0, end - this.since) / 1000;
      this.at = {
        pan: clamp(this.at.pan + motion.velocity.pan * seconds),
        tilt: clamp(this.at.tilt + motion.velocity.tilt * seconds),
      };
      if (now >= motion.until) this.motion = null;
    } else {
      const seconds = (now - this.since) / 1000;
      const step = (from: number, to: number, speed: number) =>
        Math.abs(to - from) <= speed * seconds ? to : from + Math.sign(to - from) * speed * seconds;
      this.at = {
        pan: step(this.at.pan, motion.target.pan, motion.speed.pan),
        tilt: step(this.at.tilt, motion.target.tilt, motion.speed.tilt),
      };
      if (this.at.pan === motion.target.pan && this.at.tilt === motion.target.tilt) {
        this.motion = null;
      }
    }
    this.since = now;
  }
}
