// 通話のルートと、裏で動く仕事を組み立てる。
//
//   裏の仕事は `tickMs` ごとに「呼び出しの期限」を見て、`reconcileMs` ごとに「LiveKit との突き合わせ」をする。
//   見る物は全部 PostgreSQL にあり、変える時は通話の行に鍵をかける（service.ts）ので、
//   api が何台あっても 1 つの変更は 1 度だけかかり、api を立て直した後も、過ぎた期限を拾う。
import { env } from "../../platform/env";
import { events } from "../../platform/events";
import { createLiveKit, type LiveKitConfig } from "./livekit";
import type { CallPorts } from "./ports";
import { createCallRoutes } from "./routes";
import { createCallService } from "./service";

/** 知らせの道（platform/events）のうち、通話が聞く所。 */
export type CallBus = Pick<typeof events, "on" | "emit">;

/** 試験で、長さと相手を差し替えるためのもの。ふだんは渡さない。 */
export type CallOptions = {
  bus?: CallBus;
  /** 呼び出す長さ（既定は `CALL_RING_SECONDS`）。 */
  ringMs?: number;
  /** 呼び出しの期限を見る間隔。 */
  tickMs?: number;
  /** LiveKit と突き合わせる間隔。 */
  reconcileMs?: number;
  /** 「入った」ことにしてから、LiveKit の部屋に現れるまで待つ長さ。 */
  joinGraceMs?: number;
  /** 終わった通話の部屋が LiveKit に残っていないかを、終わってからこの長さだけ見る。 */
  endedSweepMs?: number;
  livekit?: LiveKitConfig;
};

/** ほかのモジュールに頼むこと（ports）を受け取って、通話のルートと、裏で動く仕事を作る。 */
export function createCalls(ports: CallPorts, options: CallOptions = {}) {
  const bus = options.bus ?? events;
  const tickMs = options.tickMs ?? 1_000;
  const reconcileMs = options.reconcileMs ?? 5_000;
  const media = createLiveKit(options.livekit);
  const service = createCallService(
    ports,
    media,
    {
      ringMs: options.ringMs ?? env.CALL_RING_SECONDS * 1000,
      // 画面がカメラとマイクの許しを待つ間も入るので、長めに待つ
      joinGraceMs: options.joinGraceMs ?? 30_000,
      // 終わる直前に渡したトークンが切れるまでは、部屋を作り直せてしまう
      endedSweepMs: options.endedSweepMs ?? 15 * 60_000,
    },
    // 家じゅうの画面が、「誰が、どことつないでいるか」を取り直す（届けるのは realtime）
    () => bus.emit("calls.changed", {}),
  );

  type Running = { timer: ReturnType<typeof setTimeout> | null; off: () => void };
  let running: Running | null = null;
  /** いま走っている 1 回分。止める時に、終わるのを待つ。 */
  let pass: Promise<void> = Promise.resolve();
  let lastReconcileAt = 0;

  /** 1 回分。片方が失敗しても、もう片方は行う。 */
  async function runOnce(reconcile: boolean): Promise<void> {
    await guarded("呼び出しの期限を見られない", service.expireRings);
    if (!reconcile) return;
    lastReconcileAt = Date.now();
    await guarded("LiveKit と突き合わせられない", service.reconcile);
  }

  // 前の回が終わってから次の回を予約する（回が重ならない）。止めた後は、予約しない
  function schedule(state: Running): void {
    if (running !== state) return;
    state.timer = setTimeout(() => {
      pass = runOnce(Date.now() - lastReconcileAt >= reconcileMs).then(() => schedule(state));
    }, tickMs);
  }

  return {
    routes: createCallRoutes(service, media),

    /** 裏の仕事（呼び出しの期限・LiveKit との突き合わせ・消された端末）を始める。何度呼んでもよい。 */
    async start(): Promise<void> {
      if (running) return;
      running = {
        timer: null,
        off: bus.on("device.deleted", ({ deviceId }) => service.deviceDeleted(deviceId)),
      };
      // 立て直した直後は、止まっていた間に溜まった分を、次の回でまとめて見る
      lastReconcileAt = 0;
      schedule(running);
    },

    /** 裏の仕事を止める。走っている回が終わるのを待つ。何度呼んでもよい。 */
    async stop(): Promise<void> {
      if (!running) return;
      const { timer, off } = running;
      running = null;
      if (timer !== null) clearTimeout(timer);
      off();
      await pass;
    },

    /** 裏の仕事の 1 回分を、いま行う（試験のため。`start` していなくても使える）。 */
    async tick(): Promise<void> {
      await runOnce(true);
    },
  };
}

async function guarded(what: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`calls: ${what}。次の回にやり直す`, error);
  }
}
