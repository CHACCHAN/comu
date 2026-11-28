import type { HomeAlert, QuakeAlarmChoice } from "@comu/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { playAlarm, playUiSound } from "../calls/sounds";
import { useHome, useMe } from "../queries";
import { useRealtimeEvents } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { AlertIcon, CloseIcon } from "../ui/icons";
import { PopIn, Presence } from "../ui/motion";
import {
  type EewAlert,
  type QuakeAlert,
  quakeDetail,
  quakeHeadline,
  scaleRangeText,
  tsunamiText,
} from "./words";

/** 緊急地震速報を、出しておく長さ（人が閉じなければ）。 */
const EEW_SHOW_MS = 3 * 60_000;
/** 緊急地震速報の音を、鳴らしておく長さ（人が閉じなければ）。 */
const EEW_SOUND_MS = 30_000;
/** 「取り消されました」を、出しておく長さ。 */
const CANCEL_SHOW_MS = 20_000;
/** 地震情報を、出しておく長さ。 */
const QUAKE_SHOW_MS = 2 * 60_000;
/** 一覧に出す地域の数。越えた分は、「ほか n 地域」。 */
const MAX_AREAS = 10;
/** 試しに出す時の長さ（速報の画面と音・地震情報の帯）。本番より短い。 */
const PREVIEW_MS = { eewScreen: 30_000, eewSound: 10_000, quake: 10_000 } as const;

/** 試しに出している物（管理の「地震の知らせを決める」から）。 */
export type AlertPreview = "eew" | "quake";

type Alerts = {
  /** 緊急地震速報が、いま画面に出ているか。 */
  showing: boolean;
  previewing: AlertPreview | null;
  preview: (kind: AlertPreview, options: { sound: QuakeAlarmChoice; local: string | null }) => void;
};

const AlertContext = createContext<Alerts>({ showing: false, previewing: null, preview: () => {} });

/** 緊急地震速報が、いま画面に出ているか（暗くしている画面を、起こすために見る）。 */
export function useAlertShowing(): boolean {
  return useContext(AlertContext).showing;
}

/**
 * 地震の知らせを、この画面だけに、試しに出す（家じゅうには、出さない・鳴らさない）。
 * `sound` は、速報で鳴らす音（まだ保存していない、選びかけの音でも確かめられる）、`local` は、絞っている都道府県の名前。
 */
export function useAlertPreview(): Pick<Alerts, "previewing" | "preview"> {
  const { previewing, preview } = useContext(AlertContext);
  return { previewing, preview };
}

/** 試しに出す速報と地震情報（作り物。地名に「試し」と入れて、本物と見分けられるようにする）。 */
function sampleEew(local: string | null): EewAlert {
  return {
    kind: "eew",
    id: "preview",
    eventId: "preview",
    cancelled: false,
    issuedAt: new Date().toISOString(),
    hypocenter: "試しの震源",
    areas: [
      { name: `${local ?? "この地域"}（試し）`, scaleFrom: 45, scaleTo: 50, mine: true },
      { name: "となりの地域（試し）", scaleFrom: 40, scaleTo: 45, mine: false },
    ],
  };
}

function sampleQuake(local: string | null): QuakeAlert {
  return {
    kind: "quake",
    id: "preview",
    occurredAt: new Date().toISOString(),
    hypocenter: "試しの震源",
    magnitude: 5.2,
    maxScale: 45,
    localScale: local === null ? null : 40,
    localName: local,
    tsunami: "none",
  };
}

/**
 * 地震の知らせ（合図の `alert`）を受けて、画面に出す。どの画面（ホーム・通話の途中・暗くしている間）の上にも出る。
 * 地震の知らせは、タブレットだけ（api が、端末にだけ送る。人の画面で出るのは、設定の画面の「試す」だけ）。
 * - 緊急地震速報: 画面いっぱいに出して、音をくり返す。閉じるか、3 分たつと消える。続報は、中身を入れ替える
 *   （音は、鳴らし直さない）。取り消しが届いたら、そのことを言って、消える
 * - 地震情報: 画面の上に、しばらく出す。音は 1 度だけ
 */
export function AlertProvider({ children }: { children: ReactNode }) {
  const [eew, setEew] = useState<EewAlert | null>(null);
  const [quake, setQuake] = useState<QuakeAlert | null>(null);
  /** 出ているのが、試しの物か（本物が届いたら、本物に替わる）。 */
  const [previewing, setPreviewing] = useState<AlertPreview | null>(null);
  // 管理者が選んだ、速報の音。どのタブを開いていても、鳴らす前に分かっているように、ここで持っておく
  const signedIn = Boolean(useMe().data);
  const alarmSound = useHome(signedIn).data?.settings.quakeAlarmSound;
  /** いま出している速報の地震と、鳴っている音。 */
  const current = useRef<{ eventId: string; stopSound: () => void } | null>(null);
  /** さいごに知らせた地震（地震情報）。 */
  const lastQuake = useRef<string | null>(null);
  const eewTimer = useRef<number | undefined>(undefined);
  const quakeTimer = useRef<number | undefined>(undefined);

  const closeEew = useCallback(() => {
    window.clearTimeout(eewTimer.current);
    current.current?.stopSound();
    current.current = null;
    setEew(null);
    setPreviewing((now) => (now === "eew" ? null : now));
  }, []);

  const closeQuake = useCallback(() => {
    window.clearTimeout(quakeTimer.current);
    setQuake(null);
    setPreviewing((now) => (now === "quake" ? null : now));
  }, []);

  const preview = useCallback<Alerts["preview"]>(
    (kind, { sound, local }) => {
      if (kind === "quake") {
        playUiSound("notice");
        setQuake(sampleQuake(local));
        setPreviewing("quake");
        window.clearTimeout(quakeTimer.current);
        quakeTimer.current = window.setTimeout(closeQuake, PREVIEW_MS.quake);
        return;
      }
      current.current?.stopSound();
      current.current = { eventId: "preview", stopSound: playAlarm(PREVIEW_MS.eewSound, sound) };
      setEew(sampleEew(local));
      setPreviewing("eew");
      window.clearTimeout(eewTimer.current);
      eewTimer.current = window.setTimeout(closeEew, PREVIEW_MS.eewScreen);
    },
    [closeEew, closeQuake],
  );

  const onAlert = (alert: HomeAlert) => {
    if (alert.kind === "quake") {
      // 同じ地震の続きの情報は、中身だけを入れ替える（音は、初めの 1 度だけ）
      if (lastQuake.current !== alert.id) playUiSound("notice");
      lastQuake.current = alert.id;
      // 本物が届いたら、試しの表示は、本物に替える
      setPreviewing((now) => (now === "quake" ? null : now));
      setQuake(alert);
      window.clearTimeout(quakeTimer.current);
      quakeTimer.current = window.setTimeout(closeQuake, QUAKE_SHOW_MS);
      return;
    }
    if (alert.cancelled) {
      // 出していない速報の取り消しは、捨てる
      if (current.current?.eventId !== alert.eventId) return;
      current.current.stopSound();
      setEew(alert);
      window.clearTimeout(eewTimer.current);
      eewTimer.current = window.setTimeout(closeEew, CANCEL_SHOW_MS);
      return;
    }
    if (current.current?.eventId !== alert.eventId) {
      current.current?.stopSound();
      current.current = { eventId: alert.eventId, stopSound: playAlarm(EEW_SOUND_MS, alarmSound) };
    }
    setPreviewing((now) => (now === "eew" ? null : now));
    setEew(alert);
    window.clearTimeout(eewTimer.current);
    eewTimer.current = window.setTimeout(closeEew, EEW_SHOW_MS);
  };

  useRealtimeEvents((event) => {
    if (event.type === "alert") onAlert(event.alert);
  });

  useEffect(
    () => () => {
      window.clearTimeout(eewTimer.current);
      window.clearTimeout(quakeTimer.current);
      current.current?.stopSound();
    },
    [],
  );

  return (
    <AlertContext value={{ showing: eew !== null, previewing, preview }}>
      {children}
      <Presence>
        {quake !== null && eew === null && (
          <QuakeBanner
            key="quake"
            alert={quake}
            trial={previewing === "quake"}
            onClose={closeQuake}
          />
        )}
      </Presence>
      {eew !== null && <EewScreen alert={eew} trial={previewing === "eew"} onClose={closeEew} />}
    </AlertContext>
  );
}

/** 緊急地震速報の画面。画面いっぱいの赤い面に、大きな字。ほかの画面（通話・ダイアログ）の上に出る。 */
function EewScreen({
  alert,
  trial,
  onClose,
}: {
  alert: EewAlert;
  /** 試しに出している（管理者が、見え方と音を確かめている）。 */
  trial: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const mine = alert.areas.filter((area) => area.mine);
  const shown = alert.areas.slice(0, MAX_AREAS);
  const more = alert.areas.length - shown.length;

  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-label="緊急地震速報"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className={cx(
        "fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none flex-col items-center justify-center gap-5 overflow-y-auto p-6 text-center outline-none",
        alert.cancelled
          ? "bg-surface text-ink backdrop:bg-surface"
          : "bg-danger text-on-danger backdrop:bg-danger",
      )}
    >
      {trial && (
        <p className="rounded-full bg-on-danger px-5 py-2 font-display font-extrabold text-danger">
          これは、試しの表示です。地震は、起きていません。
        </p>
      )}
      <p className="flex items-center gap-3 font-display text-3xl font-extrabold sm:text-4xl">
        <AlertIcon className={cx("size-[1em] shrink-0", !alert.cancelled && "animate-voice")} />
        緊急地震速報
      </p>
      {alert.cancelled ? (
        <p className="max-w-[26em] font-display text-xl font-extrabold">
          さきほどの緊急地震速報は、取り消されました。
        </p>
      ) : (
        <>
          <p className="font-display text-2xl font-extrabold sm:text-3xl">
            強い揺れに、警戒してください
          </p>
          {mine.length > 0 && (
            <p className="rounded-md bg-on-danger px-5 py-3 font-display text-xl font-extrabold text-danger">
              {mine[0]?.name}
              {mine.length > 1 && " など"}
              {(() => {
                const range = mine[0] && scaleRangeText(mine[0].scaleFrom, mine[0].scaleTo);
                return range ? `　${range}` : "";
              })()}
            </p>
          )}
          {alert.hypocenter !== null && <p className="text-lg">震源: {alert.hypocenter}</p>}
          {shown.length > 0 && (
            <ul
              aria-label="強い揺れが予想される地域"
              className="flex max-w-[60rem] flex-wrap justify-center gap-2"
            >
              {shown.map((area) => (
                <li
                  key={area.name}
                  className={cx(
                    "rounded-full border-[0.12rem] border-on-danger/60 px-3.5 py-1 text-base font-bold",
                    area.mine && "bg-on-danger/20",
                  )}
                >
                  {area.name}
                </li>
              ))}
              {more > 0 && <li className="px-2 py-1 text-base font-bold">ほか {more} 地域</li>}
            </ul>
          )}
        </>
      )}
      <Button size="lg" className="mt-2" onClick={onClose}>
        <CloseIcon />
        閉じる
      </Button>
      <p className="max-w-[40em] text-sm opacity-85">
        気象庁の緊急地震速報（警報）を、P2P地震情報から受けています。届くのが遅れる・届かないことがあります。
      </p>
    </dialog>
  );
}

/** 地震情報。上の帯のすぐ下に、しばらく出す（下の画面は、そのまま使える）。 */
function QuakeBanner({
  alert,
  trial,
  onClose,
}: {
  alert: QuakeAlert;
  trial: boolean;
  onClose: () => void;
}) {
  const tsunami = tsunamiText(alert.tsunami);
  return (
    // 上の帯（タブ）には、かぶせない
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--spacing-bar)+env(safe-area-inset-top))] z-40 flex justify-center p-3">
      <PopIn
        role="status"
        className="pointer-events-auto flex w-full max-w-2xl items-start gap-3 rounded-lg border-[0.12rem] border-lamp bg-lamp-wash p-4 shadow-raised"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-lamp text-on-lamp">
          <AlertIcon />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {trial && (
            <p className="font-display text-sm font-extrabold">
              これは、試しの表示です。地震は、起きていません。
            </p>
          )}
          <p className="font-display text-lg font-extrabold leading-snug">
            <span className="sr-only">地震情報: </span>
            {quakeHeadline(alert)}
          </p>
          <p className="font-bold leading-snug">{quakeDetail(alert)}</p>
          {tsunami !== null && <p className="text-sm leading-snug text-ink-soft">{tsunami}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="地震情報を閉じる"
          className="pressable flex size-touch shrink-0 items-center justify-center rounded-full hover:bg-current/15 active:bg-current/15"
        >
          <CloseIcon />
        </button>
      </PopIn>
    </div>
  );
}
