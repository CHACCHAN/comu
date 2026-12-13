import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { realtimeSocketUrl } from "../api";
import {
  fetchRealtimeTicket,
  recheckMe,
  refreshCameras,
  refreshDevices,
  refreshHome,
  refreshLists,
  refreshOngoingCalls,
  refreshPeople,
  refreshSounds,
  refreshSwitches,
  useMe,
} from "../queries";
import { noteServedBuild } from "../web-build";
import { connectRealtime, type RealtimeEvent } from "./client";

/** 端末（タブレット）や人が、いまつながっているか。サーバーとつながっていない間は、分からない。 */
export type Presence = "online" | "offline" | "unknown";

type Realtime = {
  /** サーバーとの接続が、しばらく切れたままになっている。 */
  lost: boolean;
  presenceOf: (deviceId: string) => Presence;
  /** 人（ログインした利用者）が、いま画面を開いているか。 */
  userPresenceOf: (userId: string) => Presence;
  /** 届いた合図を、そのまま受け取る（通話が使う）。返る関数で、やめる。 */
  subscribe: (listener: (event: RealtimeEvent) => void) => () => void;
};

/**
 * 接続が切れてから、「切れている」と見せるまでの長さ。
 * 一瞬の切れ目（サーバーの入れ替え・Wi-Fi の切り替え）では、知らせも灯りも変えない。
 */
const LOST_AFTER_MS = 4_000;

const RealtimeContext = createContext<Realtime>({
  lost: false,
  presenceOf: () => "unknown",
  userPresenceOf: () => "unknown",
  subscribe: () => () => {},
});

/**
 * 送り主（利用者・端末）がいる間、サーバーと合図（WebSocket）でつなぎ続ける。
 * 届いた合図で、一覧を取り直し、つながっている端末と人を覚える。
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const principal = useMe().data ?? null;
  const kind = principal?.kind ?? null;
  const id =
    principal === null ? null : principal.kind === "user" ? principal.userId : principal.deviceId;

  /** いまつながっている端末。最初の `hello` が届くまでは null。 */
  const [online, setOnline] = useState<ReadonlySet<string> | null>(null);
  /** いま画面を開いている人（利用者）。最初の `hello` が届くまでは null。 */
  const [onlineUsers, setOnlineUsers] = useState<ReadonlySet<string> | null>(null);
  const [lost, setLost] = useState(false);

  const listeners = useRef(new Set<(event: RealtimeEvent) => void>());
  const subscribe = useCallback((listener: (event: RealtimeEvent) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    // 送り主が同じ間は、つなぎっぱなしにする（名前や部屋が変わっただけでは、つなぎ直さない）
    if (kind === null || id === null) return;

    let lostTimer: number | undefined = window.setTimeout(() => setLost(true), LOST_AFTER_MS);

    const stop = connectRealtime({
      requestTicket: fetchRealtimeTicket,
      socketUrl: realtimeSocketUrl,
      onState: (state) => {
        if (state === "open") {
          window.clearTimeout(lostTimer);
          lostTimer = undefined;
          setLost(false);
        } else if (lostTimer === undefined) {
          lostTimer = window.setTimeout(() => setLost(true), LOST_AFTER_MS);
        }
      },
      onEvent: (event) => {
        if (event.type === "hello") {
          // つながっていなかった間の変化は届いていないので、一覧も取り直す
          setOnline(new Set(event.onlineDeviceIds));
          // 古い api は、人の在席を知らせない（その間は、誰も呼び出せない）
          setOnlineUsers(new Set(event.onlineUserIds ?? []));
          refreshLists(client, kind);
          refreshPeople(client);
          refreshOngoingCalls(client);
          refreshSounds(client);
          refreshHome(client);
          refreshCameras(client);
          refreshSwitches(client);
          // サーバーが入れ替わって、新しい画面が出ているかもしれない
          noteServedBuild(event.webBuild);
        } else if (event.type === "presence") {
          setOnline((current) => {
            if (current === null) return current;
            const next = new Set(current);
            if (event.online) next.add(event.deviceId);
            else next.delete(event.deviceId);
            return next;
          });
          if (!event.online) refreshDevices(client);
        } else if (event.type === "userPresence") {
          setOnlineUsers((current) => {
            if (current === null) return current;
            const next = new Set(current);
            if (event.online) next.add(event.userId);
            else next.delete(event.userId);
            return next;
          });
        } else if (event.type === "changed") {
          if (event.topic === "sounds") refreshSounds(client);
          else if (event.topic === "users") refreshPeople(client);
          else if (event.topic === "calls") refreshOngoingCalls(client);
          else if (event.topic === "home") refreshHome(client);
          else if (event.topic === "cameras") refreshCameras(client);
          else if (event.topic === "switches") refreshSwitches(client);
          // 車が家にあるか（`GET /api/car`・`GET /api/car/watch`）。問い合わせの鍵は、どれも ["car", …] にする
          else if (event.topic === "car") void client.invalidateQueries({ queryKey: ["car"] });
          else refreshLists(client, kind);
        }
        for (const listener of listeners.current) listener(event);
      },
      onPrincipalGone: () => void recheckMe(client),
    });

    return () => {
      stop();
      window.clearTimeout(lostTimer);
      setOnline(null);
      setOnlineUsers(null);
      setLost(false);
    };
  }, [client, kind, id]);

  const value = useMemo<Realtime>(
    () => ({
      lost,
      presenceOf: (deviceId) =>
        lost || online === null ? "unknown" : online.has(deviceId) ? "online" : "offline",
      userPresenceOf: (userId) =>
        lost || onlineUsers === null ? "unknown" : onlineUsers.has(userId) ? "online" : "offline",
      subscribe,
    }),
    [lost, online, onlineUsers, subscribe],
  );

  return <RealtimeContext value={value}>{children}</RealtimeContext>;
}

/** サーバーとの接続が、しばらく切れたままか。 */
export function useConnectionLost(): boolean {
  return useContext(RealtimeContext).lost;
}

/** 届いた合図を、そのまま受け取る。`listener` は、描き直しのたびに変わってもよい。 */
export function useRealtimeEvents(listener: (event: RealtimeEvent) => void): void {
  const { subscribe } = useContext(RealtimeContext);
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(() => subscribe((event) => latest.current(event)), [subscribe]);
}

/** 人（利用者）の id から、いま画面を開いているかを返す関数。 */
export function useUserPresence(): (userId: string) => Presence {
  return useContext(RealtimeContext).userPresenceOf;
}

/** 端末の id から、いまつながっているかを返す関数。 */
export function usePresence(): (deviceId: string) => Presence {
  return useContext(RealtimeContext).presenceOf;
}
