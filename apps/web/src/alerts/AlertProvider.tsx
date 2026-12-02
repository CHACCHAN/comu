import type { HomeAlert, QuakeAlarmChoice } from "@comu/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { playAlarm, playUiSound } from "../calls/sounds";
import { useHome, useMe } from "../queries";
import { useRealtimeEvents } from "../realtime/RealtimeProvider";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";
import { AlertIcon, BangIcon, CheckIcon, CloseIcon, PinIcon } from "../ui/icons";
import { PopIn, Presence } from "../ui/motion";
import { useQuakeFeed } from "./useQuakeFeed";
import {
  type EewAlert,
  type QuakeAlert,
  quakeDetail,
  quakeHeadline,
  scaleRangeText,
  tsunamiText,
  tsunamiTone,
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
/** 覚えておく、出した知らせの数（同じ物が、自分の口と api の両方から届くので、2 度目を捨てる）。 */
const SEEN_MAX = 50;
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
 * 地震の知らせを受けて、画面に出す。どの画面（ホーム・通話の途中・暗くしている間）の上にも出る。
 * 地震の知らせは、タブレットだけ: タブレットは、P2P地震情報に直につなぎ（`useQuakeFeed`）、api からも受ける
 * （合図の `alert`。api は、端末にだけ送る）。人の画面で出るのは、設定の画面の「試す」だけ。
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
  /** 出した知らせ（中身の JSON）。同じ物が 2 度届いたら、2 度目は捨てる（閉じた後に、もう 1 度出さない）。 */
  const seen = useRef<string[]>([]);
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
    const key = JSON.stringify(alert);
    if (seen.current.includes(key)) return;
    seen.current = [...seen.current.slice(1 - SEEN_MAX), key];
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

  // api から（ほかのタブレットが受けた物）と、自分で直に受けた物（タブレットだけ）
  useRealtimeEvents((event) => {
    if (event.type === "alert") onAlert(event.alert);
  });
  useQuakeFeed(onAlert);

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
  const mineRange = mine[0] ? scaleRangeText(mine[0].scaleFrom, mine[0].scaleTo) : null;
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
        // 入りきらない時は、上から見せて、送れるようにする（まん中に寄せたままだと、上が切れて、送っても見えない）
        "fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none flex-col items-center justify-center-safe gap-3 overflow-y-auto p-4 text-center outline-none sm:gap-5 sm:p-6",
        alert.cancelled
          ? "bg-surface text-ink backdrop:bg-surface"
          : "bg-danger text-on-danger backdrop:bg-danger",
      )}
    >
      {trial && (
        <p className="text-balance rounded-md bg-on-danger px-5 py-2 font-display font-extrabold text-danger">
          これは、試しの表示です。地震は、起きていません。
        </p>
      )}
      <p className="flex items-center gap-3 font-display text-3xl font-extrabold sm:text-4xl">
        <AlertIcon className={cx("size-[1em] shrink-0", !alert.cancelled && "animate-voice")} />
        緊急地震速報
      </p>
      {alert.cancelled ? (
        <p className="max-w-[26em] text-balance font-display text-xl font-extrabold">
          さきほどの緊急地震速報は、取り消されました。
        </p>
      ) : (
        <>
          <p className="font-display text-2xl font-extrabold sm:text-3xl">
            <span className="inline-block">強い揺れに、</span>
            <span className="inline-block">警戒してください</span>
          </p>
          {mine[0] && (
            // 地域の名前と、震度の間でだけ、折り返す
            <p className="rounded-md bg-on-danger px-5 py-3 font-display text-xl font-extrabold leading-snug text-danger md:text-3xl md:leading-snug">
              <span className="inline-block">
                <PinIcon className="mr-2 inline size-[1.1em] align-[-0.2em]" />
                {mine[0].name}
                {mine.length > 1 && " など"}
              </span>
              {mineRange !== null && (
                <>
                  {"　"}
                  <span className="inline-block">{mineRange}</span>
                </>
              )}
            </p>
          )}
          {alert.hypocenter !== null && <p className="text-lg">震源: {alert.hypocenter}</p>}
          {shown.length > 0 && (
            <ul
              aria-label="強い揺れが予想される地域"
              className="flex max-w-[60rem] flex-wrap items-center justify-center gap-2 sm:gap-2.5"
            >
              {shown.map((area) => (
                <li
                  key={area.name}
                  className={cx(
                    "flex min-h-10 items-center gap-2 rounded-sm border-[0.14rem] px-3 py-0.5 font-display text-base font-extrabold sm:min-h-11 sm:px-4 sm:py-1 sm:text-lg",
                    // この家のある地域は、塗った札に「ここ」の印（色だけで見分けさせない）
                    area.mine
                      ? "border-on-danger bg-on-danger pl-2 text-danger"
                      : "border-on-danger/60 border-dashed",
                  )}
                >
                  {area.mine && (
                    <span className="flex items-center gap-1 rounded-sm bg-danger px-2 text-base text-on-danger">
                      <PinIcon className="size-5 shrink-0" />
                      ここ
                    </span>
                  )}
                  {area.name}
                </li>
              ))}
              {more > 0 && (
                <li className="px-2 py-1 font-display text-lg font-extrabold">ほか {more} 地域</li>
              )}
            </ul>
          )}
        </>
      )}
      <Button size="lg" className="sm:mt-2" onClick={onClose}>
        <CloseIcon />
        閉じる
      </Button>
      <p className="max-w-[40em] text-pretty text-sm opacity-85">
        気象庁の緊急地震速報（警報）を、P2P地震情報から受けています。届くのが遅れる・届かないことがあります。
      </p>
    </dialog>
  );
}

/**
 * 地震情報。画面のいちばん上に、横いっぱいの帯で、しばらく出す（下の画面は、そのまま使える）。
 * 帯の高さの分だけ、画面の中身を下へ押し下げる（中身に重ならない）: 帯の高さを、根の要素の `--alert-space` に入れ、
 * 画面の枠（src/ui/Shell.tsx）が、その分だけ上を空ける。
 * いちばん大事な津波の 1 行は、大きく太く。安心してよい時は丸の印、海から離れる時は赤。
 */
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
  const tone = tsunamiTone(alert.tsunami);
  const ref = useRef<HTMLDivElement>(null);

  // 帯の高さを、画面の枠に知らせる（字の大きさや、幅で変わる）。消えたら、元に戻す
  useLayoutEffect(() => {
    const banner = ref.current;
    if (!banner) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--alert-space", `${banner.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--alert-space");
    };
  }, []);

  return (
    <div
      ref={ref}
      className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center pt-[env(safe-area-inset-top)]"
    >
      <PopIn
        role="status"
        className="pointer-events-auto w-full border-lamp border-b-[0.3rem] bg-lamp-wash shadow-[var(--shadow-raised)]"
      >
        {/*
          スマホ: 上の段に「！」・いつどこで・閉じる。その下に、震度と津波の 1 行を、幅いっぱいに（帯を低くする）
          広い画面: 「！」の右に、全部を縦に並べる
        */}
        <div className="page-gutter mx-auto grid w-full max-w-[80rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 md:items-start md:gap-x-5 md:gap-y-1.5 md:py-4">
          {/* 「！」は、灯りの色の字を、濃い茶の丸に載せる（明るい時も暗い時も、はっきり見える） */}
          <span className="flex size-11 shrink-0 animate-hop items-center justify-center rounded-full bg-on-lamp text-lamp ring-[0.2rem] ring-lamp md:row-span-2 md:mt-0.5 md:size-14">
            <BangIcon className="size-6 md:size-8" />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            {trial && (
              <p className="self-start rounded-sm bg-surface px-3 py-0.5 font-display text-sm font-extrabold md:text-base">
                これは、試しの表示です。地震は、起きていません。
              </p>
            )}
            <p className="text-pretty font-display text-lg font-extrabold leading-snug md:text-2xl md:leading-snug">
              <span className="sr-only">地震情報: </span>
              {quakeHeadline(alert)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="地震情報を閉じる"
            className="pressable flex size-12 shrink-0 items-center justify-center gap-1.5 self-start rounded-full bg-surface font-display font-extrabold hover:bg-key-low active:bg-key-low md:h-auto md:min-h-touch-lg md:w-auto md:px-5 md:text-lg"
          >
            <CloseIcon className="size-6 shrink-0" />
            <span aria-hidden="true" className="hidden md:inline">
              閉じる
            </span>
          </button>
          <div className="col-span-3 flex min-w-0 flex-col gap-2 md:col-span-1 md:col-start-2 md:gap-1.5">
            <p className="text-pretty font-bold leading-snug text-ink-soft md:text-xl md:leading-snug">
              {quakeDetail(alert)}
            </p>
            {tsunami !== null && (
              <p
                className={cx(
                  "flex items-center gap-3 self-start rounded-md px-4 py-2 font-display text-lg font-extrabold leading-snug md:mt-1 md:text-3xl md:leading-snug",
                  tone === "warn" ? "bg-danger text-on-danger" : "bg-surface text-ink",
                )}
              >
                {tone === "safe" ? (
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-frame text-on-frame md:size-11">
                    <CheckIcon className="size-5 md:size-7" />
                  </span>
                ) : (
                  <AlertIcon className="size-8 shrink-0 md:size-10" />
                )}
                <span className="text-balance">{tsunami}</span>
              </p>
            )}
          </div>
        </div>
      </PopIn>
    </div>
  );
}
