import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { loginUrl } from "../api";
import { cx } from "../ui/cx";
import { ChevronRightIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Picture } from "../ui/Picture";
import { Plate } from "../ui/Plate";
import { RoomPicture } from "../ui/RoomPicture";
import { Shell } from "../ui/Shell";
import { TextSizeSwitch } from "../ui/TextSize";

/**
 * ログインも登録もしていない時の入口。店のタブレットの最初の画面のように、大きな 2 枚の札から選ぶ:
 * 人が使う（ログイン）か、部屋に置くタブレットにする（登録）か。
 * くり返す動きは 3 つ: 名札の間を行き来する声・スマホから広がる声の輪・タブレットの灯り。
 */
export function Welcome() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const loginFailed = params.get("login") === "failed";
  // ログインのあとに戻る先。失敗の印は持ち越さない
  params.delete("login");
  const search = params.toString();
  const returnTo = location.pathname + (search ? `?${search}` : "");

  return (
    <Shell bottom={<TextSizeSwitch />} className="flex flex-col justify-center">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 md:gap-7">
        <div className="flex flex-col items-start gap-3 sm:items-center sm:text-center md:gap-4">
          <RoomsTalking />
          <h1 className="font-display text-2xl font-extrabold leading-snug md:text-[2.375rem] md:leading-snug">
            <span className="inline-block">部屋と部屋を、</span>
            <span className="inline-block">声とカメラでつなぎます</span>
          </h1>
          <p className="font-display text-lg font-extrabold text-ink-soft md:text-xl">
            使い方を選んでください
          </p>
        </div>

        {loginFailed && (
          <div className="w-full max-w-xl sm:mx-auto">
            <Notice tone="danger">ログインできませんでした。もう一度試してください。</Notice>
          </div>
        )}

        <Stagger className="grid gap-4 sm:grid-cols-2 md:gap-6">
          <Item key="login" className="flex">
            <Choice
              primary
              title="ログイン"
              detail="スマホやパソコンで使う"
              scene={<PeopleScene />}
              render={(className, children) => (
                <a href={loginUrl(returnTo)} className={className}>
                  {children}
                </a>
              )}
            />
          </Item>
          <Item key="pair" className="flex">
            <Choice
              title={
                // 行を折る所を、言葉の切れ目に決める（<wbr> は、読み上げの名前に空白を足さない）
                <>
                  この端末を
                  <wbr />
                  タブレットとして
                  <wbr />
                  登録する
                </>
              }
              detail="部屋に置くタブレットは、こちら"
              scene={<TabletScene />}
              render={(className, children) => (
                <Link to="/pair" className={className}>
                  {children}
                </Link>
              )}
            />
          </Item>
        </Stagger>
      </div>
    </Shell>
  );
}

/**
 * 入口の大きな選択肢。札の全部が押せて、押すと台へ沈む。上に絵、下に名前と一言、右下に「進む」の丸い印。
 * 行き先がリンクなので、中身と見た目だけを決めて、要素は呼ぶ側が作る。
 */
function Choice({
  title,
  detail,
  scene,
  primary = false,
  render,
}: {
  title: ReactNode;
  detail: string;
  scene: ReactNode;
  /** その画面でいちばん選ばれる方（進む印が黄になる）。 */
  primary?: boolean;
  render: (className: string, children: ReactNode) => ReactNode;
}) {
  return render(
    "chunky tone-surface group flex w-full flex-col gap-3 rounded-lg p-3.5 [--depth:0.45rem] sm:gap-4 sm:p-5 md:p-6",
    <>
      <span
        aria-hidden="true"
        className="relative flex flex-1 items-center justify-center overflow-hidden rounded-md bg-well py-3 sm:py-[2.5vh]"
      >
        {scene}
      </span>
      <span className="flex min-w-0 items-end gap-3 px-1">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="break-keep font-display text-xl font-extrabold leading-snug sm:text-2xl md:text-[2.125rem] md:leading-snug">
            {title}
          </span>
          <span className="text-base text-ink-soft leading-snug md:text-xl">{detail}</span>
        </span>
        <span
          aria-hidden="true"
          className={cx(
            "flex size-12 shrink-0 items-center justify-center rounded-full transition-transform duration-300 ease-spring group-active:translate-x-1 sm:size-14 md:size-18",
            primary
              ? "bg-sun text-on-sun shadow-ledge-sun"
              : "bg-frame text-on-frame shadow-ledge-frame",
          )}
        >
          <ChevronRightIcon className="size-7 md:size-10" />
        </span>
      </span>
    </>,
  );
}

/** 絵の大きさ。広い画面では、画面の高さに合わせる（文字サイズ「大」でも、2 枚の札が 1 画面に収まるように）。 */
const SCENE = "relative h-16 w-auto sm:h-[min(9rem,14vh)]";

/** 広がって消える輪。`className` で、場所・大きさ・色を決める。 */
function Rings({ className }: { className: string }) {
  return (
    <>
      {[0, 1.3].map((delay) => (
        <span
          key={delay}
          style={{ animationDelay: `${delay}s` }}
          className={cx(
            "absolute -translate-x-1/2 -translate-y-1/2 animate-ring rounded-full",
            className,
          )}
        />
      ))}
    </>
  );
}

/** パソコンとスマホ。スマホから、声の輪が広がる。 */
function PeopleScene() {
  return (
    <span className="relative flex">
      <Rings className="top-[60%] left-[75%] aspect-square w-[70%] border-[0.3rem] border-lamp" />
      <Picture kind="devices" className={SCENE} />
    </span>
  );
}

/** 部屋（ソファ）と、壁のタブレット。画面の灯りから、光の輪が広がる。 */
function TabletScene() {
  return (
    <span className="flex items-end gap-[6%]">
      <RoomPicture name="リビング" lit className="h-11 w-auto sm:h-[min(6rem,9.5vh)]" />
      <span className="relative flex">
        <Picture kind="tablet" className={SCENE} />
        <Rings className="top-[51%] left-[68%] aspect-square w-[24%] border-[0.2rem] border-lamp" />
      </span>
    </span>
  );
}

/** 名札と名札の間を声が行き来する絵。comu が何をするものかを、言葉より先に見せる。 */
function RoomsTalking() {
  return (
    <div aria-hidden="true" className="flex max-w-full items-center gap-2.5 sm:gap-4">
      <Plate size="lg" lamp="lit" className="shrink-0 whitespace-nowrap">
        リビング
      </Plate>
      {/* 狭い画面では、入るだけの点を出す */}
      <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden sm:w-24 sm:flex-none sm:justify-between sm:gap-0">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="size-2.5 shrink-0 animate-voice rounded-full bg-lamp"
            style={{ animationDelay: `${i * 0.22}s` }}
          />
        ))}
      </span>
      <Plate size="lg" lamp="lit" className="shrink-0 whitespace-nowrap">
        キッチン
      </Plate>
    </div>
  );
}
