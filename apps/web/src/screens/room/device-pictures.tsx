// 部屋の面の大きなカードの絵（タブレット・カメラ）。外の画像は使わず、色は決まりの色だけで描く。
import { cx } from "../../ui/cx";
import { RoomPicture } from "../../ui/RoomPicture";

/**
 * 横に置いたタブレット。画面には、置いてある部屋の絵が出ている（どの部屋のタブレットかが、絵で分かる）。
 * つながっている間は、画面が明るく、絵の灯りが点く。つながっていない間は、画面が消えたように暗い。
 */
export function TabletPicture({
  roomName,
  lit,
  className,
}: {
  roomName: string;
  lit: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "relative flex aspect-[8/5] items-center rounded-md bg-frame py-[5%] pr-[9%] pl-[5%] shadow-ledge",
        className,
      )}
    >
      {/* 画面 */}
      <span
        className={cx(
          "flex size-full items-center justify-center rounded-sm transition-colors duration-500",
          lit ? "bg-surface" : "bg-line",
        )}
      >
        <RoomPicture
          name={roomName}
          lit={lit}
          className={cx("h-[78%] w-auto transition-opacity duration-500", !lit && "opacity-55")}
        />
      </span>
      {/* 横の縁のボタン */}
      <span className="absolute top-1/2 right-[3.2%] h-[16%] w-[2.4%] -translate-y-1/2 rounded-full bg-on-frame/60" />
    </span>
  );
}

/**
 * カメラのくぼみの四隅に置く、のぞき窓の印（押すと、ここに映像が出る）。本当の映像の静止画は無いので、絵で見せる。
 * くぼみ（`DeviceWell`）の `children` に置く。映せない間は、薄くなる。
 */
export function FinderCorners({ lit }: { lit: boolean }) {
  return (
    <span
      className={cx(
        "pointer-events-none absolute inset-4 transition-opacity duration-500 md:inset-5",
        lit ? "text-ink" : "text-ink-soft opacity-60",
      )}
    >
      <span className="absolute top-0 left-0 size-7 rounded-tl-sm border-current border-t-4 border-l-4 md:size-9" />
      <span className="absolute top-0 right-0 size-7 rounded-tr-sm border-current border-t-4 border-r-4 md:size-9" />
      <span className="absolute bottom-0 left-0 size-7 rounded-bl-sm border-current border-b-4 border-l-4 md:size-9" />
      <span className="absolute right-0 bottom-0 size-7 rounded-br-sm border-current border-r-4 border-b-4 md:size-9" />
    </span>
  );
}
