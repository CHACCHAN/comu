import type { ReactNode } from "react";

/** 線の太さと丸い端をそろえた、24px のアイコン。丸ゴシックの太い字に合わせて、線も太め。飾りなので読み上げない。 */
function Icon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? "size-6 shrink-0"}
    >
      {children}
    </svg>
  );
}

type Props = { className?: string };

/**
 * タブレット。`screen` で画面の様子を変える:
 * `lit` は画面に灯りが点いている（いまつながっている）、`unknown` は輪郭を点線にする（分からない）。
 */
export function TabletIcon({
  screen = "off",
  ...props
}: Props & { screen?: "lit" | "off" | "unknown" }) {
  return (
    <Icon {...props}>
      {screen === "lit" && (
        <rect
          x="5.2"
          y="7.7"
          width="10.6"
          height="8.6"
          rx="0.6"
          className="fill-lamp stroke-none"
        />
      )}
      <rect
        x="2.5"
        y="5"
        width="19"
        height="14"
        rx="2.5"
        strokeDasharray={screen === "unknown" ? "2.2 3.2" : undefined}
      />
      <path d="M18.5 10.5v3" />
    </Icon>
  );
}

/** 家（ホーム）。 */
export function HomeIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M3.5 11.5 12 4l8.5 7.5" />
      <path d="M5.8 10v9.5h4.4v-5h3.6v5h4.4V10" />
    </Icon>
  );
}

/** 歯車（管理）。 */
export function GearIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9" />
    </Icon>
  );
}

/** 出口（ログアウト）。 */
export function LogoutIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" />
      <path d="M14.5 8 19 12l-4.5 4M19 12H9.5" />
    </Icon>
  );
}

/** 電波の輪（いまの様子）。 */
export function PulseIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="2.2" />
      <path d="M7.4 7.4a6.5 6.5 0 0 0 0 9.2M16.6 7.4a6.5 6.5 0 0 1 0 9.2M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8" />
    </Icon>
  );
}

/** 鉛筆（変更）。 */
export function PencilIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m14.5 5.5 4 4L8.5 19.5l-4.6.6.6-4.6 10-10Z" />
    </Icon>
  );
}

export function PlusIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 5.5v13M5.5 12h13" />
    </Icon>
  );
}

export function ChevronRightIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m9.5 5.5 6 6.5-6 6.5" />
    </Icon>
  );
}

export function ChevronUpIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m5.5 14.5 6.5-6 6.5 6" />
    </Icon>
  );
}

export function ChevronDownIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m5.5 9.5 6.5 6 6.5-6" />
    </Icon>
  );
}

export function CloseIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </Icon>
  );
}

export function CheckIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function AlertIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.4v.1" />
    </Icon>
  );
}

export function InfoIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </Icon>
  );
}

/** 「！」だけ（丸い地の上に置く時）。 */
export function BangIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 5.5v8M12 18.2v.1" strokeWidth="2.8" />
    </Icon>
  );
}

/** 「i」だけ（丸い地の上に置く時）。 */
export function InfoMarkIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 10.5v8M12 5.8v.1" strokeWidth="2.8" />
    </Icon>
  );
}

/** 時計（残りの時間）。 */
export function ClockIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12.5" r="8.5" />
      <path d="M12 8v4.8l3 1.9" />
    </Icon>
  );
}

/** ごみ箱（削除へ進む）。 */
export function TrashIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4.5 7h15M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2M6.5 7l.8 11.2a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8L17.5 7M10 11v5M14 11v5" />
    </Icon>
  );
}

/** 鳴らす（三角）。 */
export function PlayIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M8.5 5.8v12.4a.6.6 0 0 0 .9.5l9.6-6.2a.6.6 0 0 0 0-1L9.4 5.3a.6.6 0 0 0-.9.5Z" />
    </Icon>
  );
}

/** 止める（四角）。 */
export function StopIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2.2" />
    </Icon>
  );
}

/** 画像（山と日の出ている、額の絵）。 */
export function ImageIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.6" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m4.5 17 4.6-4.2a1 1 0 0 1 1.4 0l2.2 2.1 2.3-2.4a1 1 0 0 1 1.4 0l3.1 3.2" />
    </Icon>
  );
}

const HANDSET =
  "M7.2 3.8h2.3c.5 0 .9.3 1 .8l.8 3.2c.1.4 0 .8-.4 1.1L9.4 10a11.5 11.5 0 0 0 4.6 4.6l1.1-1.5c.3-.4.7-.5 1.1-.4l3.2.8c.5.1.8.5.8 1v2.3c0 1-.8 1.8-1.8 1.8C10.9 18.6 5.4 13.1 5.4 5.6c0-1 .8-1.8 1.8-1.8Z";

/** 受話器（呼び出す・出る）。 */
export function PhoneIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d={HANDSET} />
    </Icon>
  );
}

/** 置いた受話器（切る・出ない）。 */
export function PhoneDownIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d={HANDSET} transform="rotate(135 12 12)" />
    </Icon>
  );
}

/** マイク。`off` は斜めの線を引く（切れている）。 */
export function MicIcon({ off = false, ...props }: Props & { off?: boolean }) {
  return (
    <Icon {...props}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
      {off && <path d="m4 3.5 16 17" />}
    </Icon>
  );
}

/** カメラ。`off` は斜めの線を引く（切れている）。 */
export function CameraIcon({ off = false, ...props }: Props & { off?: boolean }) {
  return (
    <Icon {...props}>
      <rect x="2.5" y="6.5" width="13" height="11" rx="2.5" />
      <path d="m15.5 10.5 6-3v9l-6-3" />
      {off && <path d="m4 3.5 16 17" />}
    </Icon>
  );
}

/** 拡声器（放送）。 */
export function MegaphoneIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M3.5 10v4l3.5.6 8 4.4V5l-8 4.4L3.5 10Z" />
      <path d="M18.5 9.5a4 4 0 0 1 0 5M7.5 14.8l.9 4.2h2.6" />
    </Icon>
  );
}

/** スピーカー（音を出す）。 */
export function SpeakerIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M3.5 9.5v5H7l5 4v-13l-5 4H3.5Z" />
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </Icon>
  );
}

/** 部屋（扉のある家の中）。 */
export function RoomsIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.8" />
      <path d="M9.5 20.5v-8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v8M3.5 9h17" />
    </Icon>
  );
}

/** 人（つながっている人）。 */
export function PeopleIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 19.5c.4-3.6 3.1-5.5 6.5-5.5s6.1 1.9 6.5 5.5" />
      <path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.5c2 .7 3.2 2.4 3.5 5" />
    </Icon>
  );
}

/** 配置（大きさの違う面を並べた板）。 */
export function BoardIcon(props: Props) {
  return (
    <Icon {...props}>
      <rect x="3.5" y="4" width="7.5" height="9" rx="1.8" />
      <rect x="14" y="4" width="6.5" height="5" rx="1.8" />
      <rect x="14" y="12" width="6.5" height="8" rx="1.8" />
      <rect x="3.5" y="16" width="7.5" height="4" rx="1.8" />
    </Icon>
  );
}

/** ニュース（新聞）。 */
export function NewsIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M4 5.5h12.5v12a2 2 0 0 0 4 0V9.5h-4" />
      <path d="M4 5.5v12a2 2 0 0 0 2 2h12.5M7.5 9.5h5.5M7.5 13h5.5M7.5 16.5h3" />
    </Icon>
  );
}

/** 天気（雲と日）。 */
export function WeatherIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v1.5M5.6 6.1l1.1 1.1M18.4 6.1l-1.1 1.1M8.3 11a4 4 0 0 1 7.4-1" />
      <path d="M7.5 19.5a3.5 3.5 0 0 1-.3-7 5 5 0 0 1 9.6 1.2 3 3 0 0 1-.3 5.8Z" />
    </Icon>
  );
}

/** つかんで動かす所（6 つの点）。 */
export function GripIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3" />
    </Icon>
  );
}

/** 大きさを変える所（右下の角）。 */
/** 広げる（四隅へ向かう矢印）。 */
export function ExpandIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M14 5h5v5M19 5l-5.5 5.5M10 19H5v-5M5 19l5.5-5.5" />
    </Icon>
  );
}

/** 縮める（四隅から内へ向かう矢印。`ExpandIcon` の逆）。 */
export function ShrinkIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M19 10h-5V5M14 10l5.5-5.5M5 14h5v5M10 14l-5.5 5.5" />
    </Icon>
  );
}

/** 戻る（左向き）。 */
export function ChevronLeftIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="m14.5 5.5-6 6.5 6 6.5" />
    </Icon>
  );
}

export function ResizeIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M19 9.5V19H9.5M19 19 8 8" />
    </Icon>
  );
}

/** 3 つの点（その他）。点は塗る。 */
export function MoreIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </Icon>
  );
}

/** 地図の印（ここ。この端末のある部屋）。 */
export function PinIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 0 1 13 0c0 5.6-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </Icon>
  );
}

/** 音が出ない（スピーカーに ×）。カメラの音を消す・音の無いカメラ。 */
export function SpeakerOffIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M3.5 9.5v5H7l5 4v-13l-5 4H3.5Z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </Icon>
  );
}

/** 首振り（上下左右へ向かう矢印）。首振りできるカメラの印。 */
export function PanTiltIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v17M3.5 12h17M9 6.5l3-3 3 3M9 17.5l3 3 3-3M6.5 9l-3 3 3 3M17.5 9l3 3-3 3" />
    </Icon>
  );
}

/** もう一度（回る矢印）。 */
export function RetryIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4h-4" />
    </Icon>
  );
}

/** 元の向き（真ん中に印のある照準）。首振りのカメラを、真ん中へ戻す。 */
export function RecenterIcon(props: Props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="1.6" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
    </Icon>
  );
}

/** 電球（照明を点ける・消す）。 */
export function LightIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M9 17.5h6M10 21h4" />
      <path d="M9 17.5c0-2.5-3.5-4.2-3.5-8a6.5 6.5 0 0 1 13 0c0 3.8-3.5 5.5-3.5 8" />
    </Icon>
  );
}

/** 電源の印（スイッチを入れる・切る）。 */
export function PowerIcon(props: Props) {
  return (
    <Icon {...props}>
      <path d="M12 3v8.5" />
      <path d="M7 6.2a7.5 7.5 0 1 0 10 0" />
    </Icon>
  );
}
