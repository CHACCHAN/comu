import { LineRow } from "../ui/LineList";
import { StatusLamp, StatusWord } from "../ui/Status";
import { CAR_LAMP, carSinceShort, carWordOf, useCarStatus } from "./car";

/**
 * 車が家にあるかの 1 行（「車　ある・18:40 から」）。キオスクの「いまの様子」と、クライアントのホームが、同じ物を置く。
 * 灯りは、ある＝点いている、ない＝消えた輪、分からない＝うすい（色だけにせず、言葉で言う）。
 * 見張っていない間（カメラや見本がまだ・api が絵の特徴を取れない）は、何も出さない。置く側は、`useCarStatus` で、段ごと出すかを決める。
 */
export function CarLine() {
  const car = useCarStatus();
  if (car === null) return null;
  const since = carSinceShort(car);
  return (
    <LineRow
      title="車"
      off={car.state === "unknown"}
      detail={
        <>
          <StatusWord id={car.state} quiet={car.state === "unknown"}>
            <StatusLamp state={CAR_LAMP[car.state]} />
            {carWordOf(car.state)}
          </StatusWord>
          {since && <span className="text-ink-soft">{since}</span>}
        </>
      }
    />
  );
}
