import { Plate } from "./Plate";

/**
 * 名札と名札の間を、声が行き来する絵（入口のページ）。comu が何をするものかを、言葉より先に見せる。
 * くり返す動きは、声の粒（`animate-voice`）だけ。飾りの絵なので、名前は、例の部屋。
 */
export function RoomsTalking({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <Plate size="hero" lamp="lit" className="shrink-0">
        {from}
      </Plate>
      <span aria-hidden="true" className="flex w-28 items-center justify-between">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="size-3 shrink-0 animate-voice rounded-full bg-lamp"
            style={{ animationDelay: `${i * 0.22}s` }}
          />
        ))}
      </span>
      <Plate size="hero" lamp="lit" className="shrink-0">
        {to}
      </Plate>
    </div>
  );
}
