import type { StartCallRequest } from "@comu/shared";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { fetchSoundFile, useMe, useSounds } from "../queries";
import { useRealtimeEvents } from "../realtime/RealtimeProvider";
import { callsApi } from "./api";
import { CallLayer } from "./CallLayer";
import { type CallController, type CallView, createCallController } from "./controller";
import { type MediaSession, type MediaSnapshot, openMediaSession } from "./media";
import { sounds, syncCustomSounds } from "./sounds";
import { meOf } from "./state";
import { createTabClaims } from "./tabs";

const CallContext = createContext<CallController | null>(null);

function useController(): CallController {
  const controller = useContext(CallContext);
  if (controller === null) throw new Error("CallProvider の外で、通話を使おうとした");
  return controller;
}

/**
 * 通話を受け持つ。送り主がいる間、合図を聞き、どの画面の上にも通話の画面（`CallLayer`）を出す。
 * 進行役（controller.ts）を 1 つ作り、送り主・合図・ページを閉じる時を、そこへ伝える。
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() =>
    createCallController({
      api: callsApi,
      openMedia: openMediaSession,
      sounds,
      tabs: createTabClaims(),
      setTimeout: (run, ms) => window.setTimeout(run, ms),
      clearTimeout: (timer) => window.clearTimeout(timer as number),
      now: Date.now,
    }),
  );

  const me = meOf(useMe().data);
  const kind = me?.kind ?? null;
  const id = me?.id ?? null;
  useEffect(() => {
    controller.setMe(kind === null || id === null ? null : { kind, id });
  }, [controller, kind, id]);

  // 管理者が入れた音（呼び出し音など）を、鳴らす前に取って、開いておく
  const customSounds = useSounds(id !== null).data;
  useEffect(() => {
    if (customSounds !== undefined) void syncCustomSounds(customSounds, fetchSoundFile);
  }, [customSounds]);

  useRealtimeEvents((event) => {
    // 合図がつながるたびに（開いた時・つなぎ直した時）、サーバーの「いまの通話」と照らす
    if (event.type === "hello") void controller.restore();
    else if (event.type === "call") controller.onCallEvent(event.call);
  });

  useEffect(() => {
    const detach = controller.attach();
    const onPageHide = () => controller.onPageHide();
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      detach();
    };
  }, [controller]);

  return (
    <CallContext value={controller}>
      {children}
      <CallLayer />
    </CallContext>
  );
}

/** いま出す通話の画面。 */
export function useCallView(): CallView {
  const controller = useController();
  return useSyncExternalStore(controller.subscribe, controller.getView);
}

/** 通話の操作（出る・出ない・切る・知らせを閉じる）。 */
export function useCallActions(): Pick<
  CallController,
  "answer" | "decline" | "hangUp" | "dismissNote"
> {
  return useController();
}

/**
 * 通話をかける・途中から入る。`start`・`join` は、始めたら true、断られたら false を返す（理由は `failure`）。
 * `where` は、どこから始めたかの印（その場所に、待っている印と失敗の理由を出す）。
 */
export function useStartCall() {
  const controller = useController();
  const view = useCallView();
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ where: string; error: unknown } | null>(null);

  const run = async (where: string, work: () => Promise<void>): Promise<boolean> => {
    setFailure(null);
    setPending(where);
    try {
      await work();
      return true;
    } catch (error) {
      setFailure({ where, error });
      return false;
    } finally {
      setPending(null);
    }
  };

  return {
    start: (where: string, request: StartCallRequest) =>
      run(where, () => controller.start(request)),
    /** 家の中で続いている通話に、途中から入る。入り始めたら true、断られたら false。 */
    join: (where: string, callId: string) => run(where, () => controller.join(callId)),
    /** かけている途中の場所。 */
    pending,
    /** 通話の途中・かけている途中は、新しくかけられない。 */
    busy: pending !== null || view.screen !== "none" || view.starting,
    failure,
    clearFailure: () => setFailure(null),
  };
}

/** 映像と音声の、いまの様子。 */
export function useMedia(session: MediaSession): MediaSnapshot {
  return useSyncExternalStore(session.subscribe, session.getSnapshot);
}
