import type { Call, CallParticipant, StartCallRequest } from "@comu/shared";
import { useEffect, useId, useRef } from "react";
import { errorMessage, messageForCode } from "../messages";
import { Button } from "../ui/Button";
import { PANEL } from "../ui/Card";
import { cx } from "../ui/cx";
import { DrainLine } from "../ui/DrainLine";
import { AlertIcon, CameraIcon, CloseIcon, MicIcon, PhoneDownIcon, PhoneIcon } from "../ui/icons";
import { OnPane } from "../ui/on-pane";
import { useOverLayers } from "../ui/over-layers";
import { RoomName } from "../ui/Plate";
import { Spinner } from "../ui/Spinner";
import { useCallActions, useCallView, useMedia, useStartCall } from "./CallProvider";
import {
  AutoAnswered,
  CallKey,
  CallTimer,
  callerOf,
  Dock,
  HangUp,
  InputToggles,
  LiveLamp,
  MediaNotices,
  namesOf,
  OnAir,
  Party,
  RemoteAudio,
  RemoteTile,
  RingingHead,
  RingLeft,
  Scene,
  SelfTile,
  spoken,
  TopBar,
  Who,
} from "./call-parts";
import { Dish } from "./call-pictures";
import { type CallView, NOTE_MS } from "./controller";
import type { MediaSession } from "./media";

type Shown = Exclude<CallView, { screen: "none" }>;
type Live = Extract<Shown, { session: MediaSession }>;
/** 呼び出されている・出ている途中（呼び出された時の場面）。 */
type Ringing = Extract<Shown, { screen: "incoming" | "joining" }>;
/** 通話の画面に出すもの。「もう一度呼ぶ」が断られた時も、同じ所に出す。 */
type LayerView = Shown | { screen: "refused"; error: unknown };

/** 「もう一度呼ぶ」から始めた時の、`useStartCall` の印。 */
const AGAIN = "call-again";

/**
 * 終わった知らせに添える、終わったばかりの通話（誰と・どれだけ話したか・もう一度呼ぶ宛先）。
 * `since` は、この画面でつながった時（通話の長さは、ここから数える）。
 */
type Last = { call: Call; self: CallParticipant; since: number | null; endedAt: number | null };

/**
 * 出している通話を覚えておく（終わった知らせに、相手と長さを出すため）。
 * 通話の画面が消えたら忘れる（知らせは、出ていた通話のすぐ後にだけ出る）。
 */
function useLastCall(view: CallView): Last | null {
  const last = useRef<Last | null>(null);
  if (view.screen === "none") {
    last.current = null;
  } else if (view.screen === "ended") {
    if (last.current !== null && last.current.endedAt === null) {
      last.current = { ...last.current, endedAt: Date.now() };
    }
  } else {
    const held = last.current?.call.id === view.call.id ? last.current : null;
    const live =
      view.screen === "talking" ||
      view.screen === "listening" ||
      (view.screen === "broadcasting" && view.call.status !== "ringing");
    last.current = {
      call: view.call,
      self: view.self,
      since: held?.since ?? (live ? Date.now() : null),
      endedAt: null,
    };
  }
  return last.current;
}

/**
 * 通話の画面。どの画面の上にも、全画面で出る（呼び出し・通話中・放送・終わった知らせ）。両方の側で、同じ形（iOS の電話・FaceTime の形）:
 *   呼び出された時は、ふつうの地。上に、かけてきた相手の大きな名前と「から、呼び出しです」、まん中に部屋の絵、
 *   下に、左右に離して、赤い丸の「出ない」と、緑の丸の「出る」（丸の下に言葉）
 *   呼び出している・通話中・放送は、暗めの舞台。相手が 1 人なら、映像は画面いっぱい（こちらは、右下の、角の丸い小さな窓）。
 *   上の段に誰と、下に浮かぶガラスの帯に、マイク・映像・赤い「切る」
 *   終わった時は、ふつうの地に、丸い面を 1 つ（誰と・どれだけ話したか・もう一度呼ぶ）
 */
export function CallLayer() {
  const view = useCallView();
  const last = useLastCall(view);
  const again = useStartCall();
  const refused = again.failure?.where === AGAIN ? again.failure : null;

  // 次の通話が来たら、前の「呼び出せませんでした」は、もう出さない
  useEffect(() => {
    if (view.screen !== "none" && refused !== null) again.clearFailure();
  }, [view.screen, refused, again]);

  const shown: LayerView | null =
    view.screen !== "none"
      ? view
      : refused !== null && !view.starting
        ? { screen: "refused", error: refused.error }
        : null;
  if (shown === null) return null;
  return (
    <Layer
      view={shown}
      last={last}
      onAgain={(request) => void again.start(AGAIN, request)}
      onRefusedClose={again.clearFailure}
    />
  );
}

function Layer({
  view,
  last,
  onAgain,
  onRefusedClose,
}: {
  view: LayerView;
  last: Last | null;
  onAgain: (request: StartCallRequest) => void;
  onRefusedClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // 開いているダイアログ（「音を鳴らす」など）の上に出ても、「出る」「切る」が、1 度で効くように
  useOverLayers(ref);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // 最初から「出る」などに印（フォーカスの枠）が付いていると、選んであるように見えるので、画面そのものに置く
    dialog.focus();
  }, []);

  const stage =
    view.screen === "outgoing" ||
    view.screen === "talking" ||
    view.screen === "broadcasting" ||
    view.screen === "listening";
  // 人が出るのを待たずに始まった物（放送・自動で出た通話）は、画面の縁を灯りの色にする（離れていても分かる）
  const unasked = view.screen === "listening" || ("auto" in view && view.auto);

  return (
    <dialog
      ref={ref}
      // 呼び出された時の場面では、大きな名前（誰から）と、下の言葉（呼び出しです）を合わせて、画面の名前にする
      aria-labelledby={`${titleId}-lead ${titleId}`}
      tabIndex={-1}
      // 開いている間、下に隠れているページを、画面の外へよける（`call.css` の終わり）
      data-covers-page=""
      // 通話は、Esc や戻るボタンでは閉じない（切る・出ないを、はっきり押してもらう）
      onCancel={(event) => event.preventDefault()}
      onClose={(event) => event.currentTarget.showModal()}
      className={cx(
        "fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none animate-fade overflow-x-hidden overflow-y-auto outline-none",
        // 字の色は、ここでも言う（`call.css` の色は、`@layer components` の中。Liquid Glass の部品が、自分の `<style>` で
        // `components` の層を先に作るので、`base` の `dialog { color: inherit }` に負ける）
        stage ? "call-stage text-on-band" : "call-ground text-ink",
        unasked && "border-8 border-lamp",
      )}
    >
      {/* 舞台の場面は、画面の高さにぴったり収める（中身だけが送れ、下の段は動かない）。ほかの場面は、全体が送れる */}
      {/* 呼ばれた時の中身は、まとめて、まん中に置く */}
      {/* 舞台は、明るい画面でも暗い地なので、ガラスの部品（Liquid Glass）にも、暗い時の形を使わせる（`data-theme`） */}
      {/* 舞台の箱は、画面いっぱいの映像（`RemoteTile` の `bleed`）の、置き場（映像は、この箱の端まで広がり、中身の後ろに敷かれる） */}
      {/* 画面をおおうので、中の透明なガラスは、すっかり覆う（`OnPane`。うすいままだと、下に隠れているページが、ガラスに写る） */}
      <OnPane value={true}>
        <div
          data-theme={stage ? "dark" : undefined}
          className={cx(
            "flex flex-col justify-center",
            stage ? "relative isolate h-full" : "min-h-full",
          )}
        >
          {(view.screen === "incoming" || view.screen === "joining") && (
            <Doorway view={view} titleId={titleId} />
          )}
          {view.screen === "outgoing" && <Outgoing view={view} titleId={titleId} />}
          {view.screen === "talking" && (
            <Talking view={view} titleId={titleId} since={last?.since ?? null} />
          )}
          {view.screen === "broadcasting" && (
            <Broadcasting view={view} titleId={titleId} since={last?.since ?? null} />
          )}
          {view.screen === "listening" && (
            <Listening view={view} titleId={titleId} since={last?.since ?? null} />
          )}
          {view.screen === "ended" && (
            <Ended view={view} titleId={titleId} last={last} onAgain={onAgain} />
          )}
          {view.screen === "refused" && (
            <Refused error={view.error} titleId={titleId} onClose={onRefusedClose} />
          )}
        </div>
      </OnPane>
    </dialog>
  );
}

// --- 呼び出された場面（呼び出された・出ている途中） ---

/**
 * 呼び出された時（iOS の着信の形）。上に、かけてきた相手の大きな名前と「から、呼び出しです」。まん中に、部屋の絵。
 * 下に、左に「出ない」、右に「出る」（離して置く）と、残りの時間。
 * 「出る」を押すと、上の言葉が「と、つないでいます」に変わり、下の押す所が消える（自動で出た時・放送も、同じ形）。
 */
function Doorway({ view, titleId }: { view: Ringing; titleId: string }) {
  const caller = callerOf(view.call);
  const broadcast = view.call.kind === "broadcast";
  const others =
    view.screen === "incoming"
      ? view.call.participants.filter(
          (p) => p.role === "callee" && p.id !== view.self.id && p.roomId !== view.self.roomId,
        )
      : [];
  return (
    <>
      <RingingHead>
        <span id={`${titleId}-lead`} className="flex max-w-full justify-center">
          <Who participant={caller} size="fit" />
        </span>
        <h2
          id={titleId}
          className="flex items-center gap-3 font-display text-2xl font-extrabold md:text-3xl"
        >
          {view.screen === "incoming" ? (
            "から、呼び出しです"
          ) : (
            <>
              <Spinner className="size-8!" />
              {broadcast ? "からの放送を、つないでいます" : "と、つないでいます"}
            </>
          )}
        </h2>
        {caller?.roomName && (
          <p className="font-bold text-lg leading-snug text-ink-soft">{caller.name}</p>
        )}
        {others.length > 0 && (
          <p className="text-lg text-ink-soft md:text-xl">
            {namesOf(others).join("・")}も、呼び出されています。
          </p>
        )}
      </RingingHead>
      <div className="flex min-h-0 flex-1 items-center justify-center py-[min(1.5rem,2.5dvh)]">
        <Dish
          room={caller?.roomName ?? null}
          roomId={caller?.roomId}
          size="ringing"
          className="animate-pop [animation-delay:180ms]"
        />
      </div>
      {/* 寄ってくる動き（`call-scene`）は、付けない（中に、ガラスの押す所がある。動いている入れ物の中では、形を取りそこねる） */}
      <div className="page-gutter flex flex-none flex-col items-center justify-center gap-[min(1.5rem,2.6dvh)] pb-[max(min(2rem,4dvh),env(safe-area-inset-bottom))] text-center">
        {view.screen === "incoming" ? <Answer view={view} /> : <Joining view={view} />}
      </div>
    </>
  );
}

/** 呼び出されている。左に赤い丸の「出ない」、右に緑の丸の「出る」を、離して置く（どの幅でも、横に並ぶ）。 */
function Answer({ view }: { view: Extract<Shown, { screen: "incoming" }> }) {
  const { answer, decline } = useCallActions();
  return (
    <>
      {view.problem && (
        <p
          role="alert"
          className="flex max-w-2xl animate-pop items-center gap-3 rounded-inset border border-danger/40 bg-danger-wash px-4 py-3 text-left md:text-lg"
        >
          <AlertIcon className="size-7 shrink-0 text-danger" />
          {messageForCode(view.problem)}
        </p>
      )}
      <div className="flex w-full max-w-xl items-start justify-between px-[min(2rem,6vw)]">
        <CallKey label="出ない" tone="hangup" size="xl" onClick={decline}>
          <PhoneDownIcon />
        </CallKey>
        <CallKey label="出る" tone="answer" size="xl" onClick={answer}>
          <PhoneIcon />
        </CallKey>
      </div>
      <RingLeft call={view.call} className="max-w-xl" />
    </>
  );
}

/** 出ている途中（つないでいる）。放送の印と、ひとりでに出た時の知らせ（大きく出す）。 */
function Joining({ view }: { view: Extract<Shown, { screen: "joining" }> }) {
  const broadcast = view.call.kind === "broadcast";
  if (!broadcast && !view.auto) return null;
  return (
    <div className="flex w-full max-w-[68rem] animate-pop flex-col items-center gap-5">
      {broadcast && <OnAir />}
      {view.auto && !broadcast && <AutoAnswered />}
    </div>
  );
}

// --- 舞台の場面（呼び出している・通話中・放送） ---

/**
 * 相手を呼び出している（かけた側）。真ん中に、相手の部屋の絵と大きな名前。
 * 押し間違えて呼んだ時に、すぐやめられるように、下の段の右に、赤い「やめる」。
 * 部屋をいくつも呼んだ時は、部屋ごとの様子（呼び出しています → 出られません）が、その場で変わる。
 */
function Outgoing({ view, titleId }: { view: Live; titleId: string }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const callees = view.call.participants.filter((p) => p.role === "callee");
  const rooms = namesOf(callees);
  return (
    <>
      <Scene className="relative gap-4">
        <MediaNotices media={media} session={view.session} auto={false} />
        {/* こちらの映り方。狭い画面では右上に小さく、広い画面では右上の隅に */}
        <SelfTile
          media={media}
          className="relative aspect-[4/3] w-32 shrink-0 self-end md:absolute md:top-3 md:right-[max(clamp(1rem,2.4vw,2rem),env(safe-area-inset-right))] md:w-72"
        />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center md:gap-6">
          {rooms.length === 1 ? (
            <>
              <Dish
                room={callees[0]?.roomName ?? null}
                roomId={callees[0]?.roomId}
                size="lg"
                className="animate-pop"
              />
              {/* 呼び出される側の画面（「キッチン から、呼び出しです」）と、対になる言い方 */}
              <h2 id={titleId} className="relative flex flex-col items-center gap-3 md:gap-4">
                <Who participant={callees[0]} size="big" className="md:text-4xl!" />
                <span className="font-display text-2xl font-extrabold md:text-3xl">
                  を、呼び出しています
                </span>
              </h2>
            </>
          ) : (
            <>
              {/* 折れる時は、「、」の後ろで折れる */}
              <h2 id={titleId} className="font-display text-2xl font-extrabold md:text-3xl">
                <span className="inline-block">{rooms.length} つの部屋を、</span>
                <span className="inline-block">呼び出しています</span>
              </h2>
              <div className="w-full max-w-3xl">
                <Party call={view.call} self={view.self} layout="dishes" />
              </div>
            </>
          )}
        </div>
      </Scene>
      <Dock>
        <InputToggles media={media} session={view.session} />
        <HangUp onClick={hangUp}>やめる</HangUp>
      </Dock>
    </>
  );
}

/** 相手の名前を、名札（部屋）か名前（人）で並べる（「キッチン・リビング」）。 */
function PartnerNames({ participants }: { participants: CallParticipant[] }) {
  const seen = new Set<string>();
  const unique = participants.filter((p) => {
    const key = p.roomName ?? p.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return (
    <>
      {unique.map((p, index) => (
        <span key={p.id} className="inline-flex items-center gap-1">
          {index > 0 && <span>・</span>}
          {p.roomName ? (
            <RoomName size="lg" className="text-lg! sm:text-2xl! md:text-3xl!">
              {p.roomName}
            </RoomName>
          ) : (
            p.name
          )}
        </span>
      ))}
    </>
  );
}

/**
 * 通話中。上の段に、灯りと「キッチンと通話中」と、話した長さ。相手の映像を大きく、自分の映り方を小さく出す。
 * 広い画面では、右に列を取り、こちらの映り方と、まだ出ていない部屋を置く。狭い画面では、こちらを映像の隅に重ねる。
 */
function Talking({ view, titleId, since }: { view: Live; titleId: string; since: number | null }) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const others = view.call.participants.filter((p) => p.id !== view.self.id);
  const joined = others.filter((p) => p.state === "joined");
  const rest = others.filter((p) => p.state !== "joined" && p.role === "callee");
  const waiting = rest.length > 0;
  // 相手が 1 人なら、映像を画面いっぱいに敷き、こちらを、右下の小さな窓にする（FaceTime の形）
  const [only] = joined;
  const solo = joined.length === 1 && only !== undefined;
  // 相手が 2 人から、スマホでは、こちらの映り方を、映像の下の段に置く（窓が低く、重ねると、名札や言葉を隠す）。
  // その段は `min-content`（こちらの窓は、はみ出す分を切る物なので、`auto` の段だと、高さが 0 に数えられる）
  const many = joined.length > 1;
  const tilesRow = waiting ? "row-start-2" : "row-start-1";

  return (
    <>
      <TopBar aside={<CallTimer since={since} label="通話の長さ" />}>
        <h2
          id={titleId}
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 font-display text-lg font-extrabold leading-tight sm:text-2xl md:text-3xl"
        >
          <LiveLamp className="mr-1" />
          {joined.length > 0 && <PartnerNames participants={joined} />}
          <span>{joined.length > 0 ? "と通話中" : "通話中"}</span>
        </h2>
      </TopBar>
      {solo ? (
        <Scene still className="pt-1">
          <MediaNotices media={media} session={view.session} auto={view.auto} />
          {waiting && (
            <div className="w-full max-w-sm pb-3">
              <Party call={view.call} self={view.self} only={rest} solid />
            </div>
          )}
          <RemoteTile
            bleed
            participant={only}
            remote={media.remotes.find((remote) => remote.id === only.id)}
            className="flex-1"
          />
          <SelfTile
            media={media}
            floating
            className="relative mt-3 aspect-[4/3] w-28 shrink-0 self-end sm:w-44 lg:w-64"
          />
        </Scene>
      ) : (
        <Scene className="pt-1">
          <MediaNotices media={media} session={view.session} auto={view.auto} />
          <div
            className={cx(
              "grid min-h-64 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr] lg:gap-x-5",
              waiting
                ? many
                  ? "grid-rows-[auto_1fr_min-content]"
                  : "grid-rows-[auto_1fr]"
                : many
                  ? "grid-rows-[1fr_min-content]"
                  : "grid-rows-1",
            )}
          >
            <div
              className={cx(
                "col-start-1 grid auto-rows-fr gap-3 lg:row-span-2 lg:row-start-1",
                tilesRow,
                gridOf(joined.length),
              )}
            >
              {joined.length === 0 && (
                <div className="flex items-center justify-center rounded-card bg-on-band/10 p-6 text-center text-xl">
                  ほかの人は、いません。
                </div>
              )}
              {joined.map((participant) => (
                <RemoteTile
                  key={participant.id}
                  participant={participant}
                  remote={media.remotes.find((remote) => remote.id === participant.id)}
                />
              ))}
            </div>
            <SelfTile
              media={media}
              floating={!many}
              className={cx(
                "relative z-10 col-start-1 aspect-[4/3] w-28 self-end justify-self-end sm:w-44",
                "lg:col-start-2 lg:row-start-1 lg:m-0 lg:w-full lg:self-start",
                many ? (waiting ? "row-start-3" : "row-start-2") : cx("m-3", tilesRow),
              )}
            />
            {waiting && (
              <div className="col-start-1 row-start-1 lg:col-start-2 lg:row-start-2 lg:self-start">
                <Party call={view.call} self={view.self} only={rest} />
              </div>
            )}
          </div>
        </Scene>
      )}
      <RemoteAudio media={media} />
      <Dock>
        <InputToggles media={media} session={view.session} />
        <HangUp onClick={hangUp}>切る</HangUp>
      </Dock>
    </>
  );
}

/** 放送している（かけた側）。上の段に「放送中」の札。流している自分の映像（灯りの縁）と、聞いている部屋を出す。 */
function Broadcasting({
  view,
  titleId,
  since,
}: {
  view: Live;
  titleId: string;
  since: number | null;
}) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const started = view.call.status !== "ringing";
  return (
    <>
      <TopBar aside={<CallTimer since={started ? since : null} label="放送の長さ" />}>
        <OnAir />
        <h2
          id={titleId}
          className="min-w-0 font-display text-2xl font-extrabold leading-tight large-text:max-sm:text-lg md:text-3xl"
        >
          {started ? "放送しています" : "放送を始めています"}
        </h2>
      </TopBar>
      {/* 上の余白は、流している映像の、灯りの色の縁（外側に出る）の分 */}
      <Scene className="pt-2">
        <MediaNotices media={media} session={view.session} auto={false} />
        <div className="flex min-h-64 flex-1 flex-col gap-4 lg:flex-row lg:gap-5">
          <SelfTile media={media} className="relative min-h-56 flex-1" large onAir />
          <section className="flex flex-col gap-3 lg:w-96 lg:shrink-0 lg:self-start">
            <h3 className="font-display text-xl font-extrabold md:text-2xl">放送の届け先</h3>
            <Party call={view.call} self={view.self} />
          </section>
        </div>
      </Scene>
      <Dock>
        <InputToggles media={media} session={view.session} />
        <HangUp onClick={hangUp} short="終える">
          放送を終える
        </HangUp>
      </Dock>
    </>
  );
}

/**
 * 放送を受けている。ひとりでに流れるので、画面の縁を灯りの色にし、放送中であることと、
 * こちらからは何も送っていないことを、はっきり出す。
 */
function Listening({
  view,
  titleId,
  since,
}: {
  view: Live;
  titleId: string;
  since: number | null;
}) {
  const { hangUp } = useCallActions();
  const media = useMedia(view.session);
  const caller = callerOf(view.call);
  const remote = media.remotes.find((r) => r.id === caller?.id);
  return (
    <>
      <TopBar aside={<CallTimer since={since} label="放送の長さ" />}>
        <OnAir />
        <h2 id={titleId} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <Who participant={caller} size="md" />
          <span className="font-display text-2xl font-extrabold leading-tight md:text-3xl">
            からの放送です
          </span>
        </h2>
      </TopBar>
      {/* 放送している相手の映像は、画面いっぱい（上の段と下の帯は、その上に浮かぶ） */}
      <Scene still className="pt-1">
        <MediaNotices media={media} session={view.session} auto={false} />
        {caller && <RemoteTile bleed participant={caller} remote={remote} className="flex-1" />}
      </Scene>
      <RemoteAudio media={media} />
      <Dock>
        {/* 広い画面では、印と「…マイクは、」が 1 行に入る幅を取る（入らなければ、「聞くのをやめる」が下の段へ回る） */}
        <p className="flex min-w-0 flex-1 basis-56 items-center gap-3 self-center pl-2 font-bold text-base leading-snug md:basis-[26rem] md:gap-4 md:text-xl">
          <span
            aria-hidden="true"
            // スマホでは、印を出さない（言葉を「、」の後ろで折って、2 行に収める）
            className="hidden shrink-0 items-center gap-1 rounded-inset bg-on-band/12 px-3 py-2 sm:flex"
          >
            <CameraIcon off className="size-7 shrink-0" />
            <MicIcon off className="size-7 shrink-0" />
          </span>
          {/* 折れる時は、「、」の後ろで折れる */}
          <span>
            <span className="inline-block">この端末のカメラとマイクは、</span>
            <span className="inline-block">使っていません。</span>
          </span>
        </p>
        <HangUp onClick={hangUp}>聞くのをやめる</HangUp>
      </Dock>
    </>
  );
}

// --- 終わった時 ---

/** 終わった通話の相手（受けた側ならかけた人、かけた側なら呼んだ部屋・人）。同じ部屋は、まとめる。 */
function partnersOf(last: Last): CallParticipant[] {
  if (last.self.role === "callee") {
    const caller = callerOf(last.call);
    return caller ? [caller] : [];
  }
  const seen = new Set<string>();
  return last.call.participants.filter((p) => {
    if (p.role !== "callee" || p.id === last.self.id) return false;
    const key = p.roomId ?? p.userId ?? p.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * もう一度、同じ相手を呼ぶ時の宛先。通話（放送でない）で、相手が分かる時だけ。
 * 受けた側なら、かけてきた端末か人へ。かけた側なら、呼んだ端末・人・部屋へ。
 */
function againOf(last: Last): StartCallRequest | null {
  const { call, self } = last;
  if (call.kind !== "call") return null;
  const to = (p: CallParticipant): StartCallRequest | null =>
    p.deviceId !== null
      ? { kind: "call", target: { type: "device", deviceId: p.deviceId } }
      : p.userId !== null
        ? { kind: "call", target: { type: "user", userId: p.userId } }
        : null;
  if (self.role === "callee") {
    const caller = callerOf(call);
    return caller ? to(caller) : null;
  }
  const callees = call.participants.filter((p) => p.role === "callee" && p.id !== self.id);
  const [only] = callees;
  if (callees.length === 1 && only) return to(only);
  const roomIds = [...new Set(callees.map((p) => p.roomId))];
  if (roomIds.length === 0 || roomIds.some((id) => id === null)) return null;
  return { kind: "call", target: { type: "rooms", roomIds: roomIds as string[] } };
}

/**
 * 終わった知らせ。誰と、どれだけ話したかと、「もう一度呼ぶ」（受けた側は「かけ直す」）。
 * 少しすると、ひとりでに消える（箱の下の、減っていく線が、消えるまでの時間）。
 */
function Ended({
  view,
  titleId,
  last,
  onAgain,
}: {
  view: Extract<Shown, { screen: "ended" }>;
  titleId: string;
  last: Last | null;
  onAgain: (request: StartCallRequest) => void;
}) {
  const { dismissNote } = useCallActions();
  const danger = view.note.tone === "danger";
  const partners = last ? partnersOf(last).slice(0, 4) : [];
  const request = last ? againOf(last) : null;
  const talked =
    last !== null && last.since !== null && last.endedAt !== null
      ? last.endedAt - last.since
      : null;
  const talkedWord =
    last?.call.kind !== "broadcast"
      ? "話した時間"
      : last.self.role === "caller"
        ? "放送した時間"
        : "聞いた時間";

  return (
    // 面は、動かさずに、うすく出す（中に、ガラスの押す所がある。寄る・弾む入れ物の中では、形を取りそこねる）
    <div className="page-gutter flex flex-1 animate-fade items-center justify-center py-6">
      <div
        className={cx(
          PANEL,
          "relative flex w-full max-w-xl flex-col items-center gap-5 overflow-hidden px-4 pt-9 pb-11 text-center md:px-10 md:pt-10 md:pb-12",
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "flex size-14 items-center justify-center rounded-full md:size-16",
            danger ? "bg-danger-wash text-danger" : "bg-well text-ink-soft",
          )}
        >
          {danger ? (
            <AlertIcon className="size-7 md:size-8" />
          ) : (
            <PhoneDownIcon className="size-7 md:size-8" />
          )}
        </span>
        {partners.length > 0 && (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-3">
            {partners.map((p) => (
              <Who key={p.id} participant={p} size="big" className="sm:text-3xl!" />
            ))}
          </div>
        )}
        <h2
          id={titleId}
          role={danger ? "alert" : "status"}
          // 文字サイズ「大」の狭いスマホでは、1 段小さくする（文節が 1 行に入らないと、終わりの 1 字が落ちる）
          className="max-w-[22em] font-display text-2xl font-extrabold large-text:max-sm:text-xl md:text-3xl"
        >
          {view.note.text}
        </h2>
        {talked !== null && (
          <p className="text-xl text-ink-soft md:text-2xl">
            {talkedWord} <b className="font-extrabold text-ink tabular-nums">{spoken(talked)}</b>
          </p>
        )}
        <div className="flex w-full flex-col gap-3 pt-1 sm:w-auto sm:flex-row-reverse sm:gap-5">
          {request && (
            <Button
              variant="primary"
              size="big"
              className="sm:min-w-[18rem]"
              onClick={() => onAgain(request)}
            >
              <PhoneIcon />
              {last?.self.role === "caller" ? "もう一度呼ぶ" : "かけ直す"}
            </Button>
          )}
          <Button size="big" className="sm:min-w-[12rem]" onClick={dismissNote}>
            <CloseIcon />
            閉じる
          </Button>
        </div>
        <DrainLine ms={NOTE_MS} className="absolute inset-x-0 bottom-0" />
      </div>
    </div>
  );
}

/** 「もう一度呼ぶ」が断られた（相手がつながらない、など）。理由と「閉じる」。 */
function Refused({
  error,
  titleId,
  onClose,
}: {
  error: unknown;
  titleId: string;
  onClose: () => void;
}) {
  return (
    <div className="page-gutter flex flex-1 animate-fade items-center justify-center py-6">
      <div
        className={cx(
          PANEL,
          "flex w-full max-w-xl flex-col items-center gap-5 px-4 py-10 text-center md:px-10",
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-14 items-center justify-center rounded-full bg-danger-wash text-danger md:size-16"
        >
          <AlertIcon className="size-7 md:size-8" />
        </span>
        {/* 10 字。いちばん小さいスマホでは、見出しの大きさ（text-2xl）だと、終わりの 1 字が落ちる（文字サイズ「大」では、もう 1 段） */}
        <h2
          id={titleId}
          className="font-display text-xl font-extrabold large-text:max-sm:text-lg sm:text-2xl md:text-3xl"
        >
          呼び出せませんでした
        </h2>
        <p role="alert" className="max-w-[26em] text-xl text-ink-soft md:text-2xl">
          {errorMessage(error)}
        </p>
        <Button size="big" className="w-full sm:w-auto sm:min-w-[12rem]" onClick={onClose}>
          <CloseIcon />
          閉じる
        </Button>
      </div>
    </div>
  );
}

function gridOf(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 landscape:grid-cols-2";
  if (count <= 4) return "grid-cols-2";
  return "grid-cols-2 landscape:grid-cols-3";
}
