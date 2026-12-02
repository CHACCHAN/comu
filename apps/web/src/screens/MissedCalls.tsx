import type { Device, MissedCall, StartCallRequest } from "@comu/shared";
import { isApiError } from "../api";
import type { useStartCall } from "../calls/CallProvider";
import { errorMessage } from "../messages";
import { useDevices, useDismissMissedCalls, useMissedCalls } from "../queries";
import { Button } from "../ui/Button";
import { Callout } from "../ui/Callout";
import { CheckIcon, PhoneIcon } from "../ui/icons";
import { PopIn, Presence } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Plate } from "../ui/Plate";
import { whenOf } from "./when";

const WHERE = "missed-call";

/**
 * 出られなかった呼び出し（不在着信）の知らせ。ホームのいちばん上に出す（無ければ、何も出さない）。
 * 見出しは「出られなかった呼び出し」。その下に、いちばん新しい 1 件の、かけてきた相手（部屋は表札）と、いつか。
 * ほかにもあれば「ほかに N 件」とだけ添える。
 *   呼び返す … かけてきた端末か人を呼ぶ（呼び始めたら、知らせを片付ける）。その端末が無くなっていれば出さない
 *   見ました … 知らせを片付ける（見えていた物まで。その後に来た物は残る）
 * 片付けると、同じ人のほかの画面からも消える（サーバーが覚えている）。
 */
export function MissedCalls({
  calling,
  className,
}: {
  calling: ReturnType<typeof useStartCall>;
  className?: string;
}) {
  const missed = useMissedCalls().data ?? [];
  const devices = useDevices().data ?? [];
  const dismiss = useDismissMissedCalls();
  const latest = missed[0];
  const failure = calling.failure?.where === WHERE ? calling.failure.error : null;

  return (
    <Presence>
      {latest !== undefined && (
        <PopIn key="missed" className={className}>
          <Callout
            as="section"
            // 見出しは、言葉の切れ目で折るために分けてある。名前は、ひと続きの言葉で付ける
            aria-label="出られなかった呼び出し"
            tone="sun"
            badge={<PhoneIcon />}
            badgeMotion="animate-wiggle"
            title={
              <>
                <span className="inline-block">出られなかった</span>
                <span className="inline-block">呼び出し</span>
              </>
            }
            detail={
              <>
                <span className="max-w-full">
                  <Caller call={latest} />
                  {/* 読み上げでは、文で言う（「キッチンから 呼び出しがありました」） */}
                  <span className="sr-only">から 呼び出しがありました</span>
                </span>
                <span className="whitespace-nowrap">
                  {whenOf(latest.at)}
                  {missed.length > 1 && `・ほかに ${missed.length - 1} 件`}
                </span>
              </>
            }
            actions={
              <>
                <CallBack
                  call={latest}
                  devices={devices}
                  calling={calling}
                  onStarted={() => dismiss.mutate(latest.at)}
                />
                <Button
                  size="lg"
                  onClick={() => {
                    calling.clearFailure();
                    dismiss.mutate(latest.at);
                  }}
                >
                  <CheckIcon className="size-6 shrink-0" />
                  見ました
                </Button>
              </>
            }
          />
          {failure !== null && (
            <div className="mt-3">
              <Notice tone="danger">
                {isApiError(failure, "nobody_reachable") || isApiError(failure, "target_not_found")
                  ? "いまは つながりません。あとで もう一度 呼んでください。"
                  : errorMessage(failure)}
              </Notice>
            </div>
          )}
        </PopIn>
      )}
    </Presence>
  );
}

/** かけてきた相手。端末なら部屋の表札、人なら名前。 */
function Caller({ call }: { call: MissedCall }) {
  const { from } = call;
  if (from.deviceId !== null && from.roomName !== null) {
    return <Plate size="lg">{from.roomName}</Plate>;
  }
  return <span>{from.name} さん</span>;
}

/** 呼び返す宛先。かけてきた端末が消えていれば、呼び返せない。 */
function callBackTarget(call: MissedCall, devices: readonly Device[]): StartCallRequest | null {
  const { deviceId, userId } = call.from;
  if (deviceId !== null) {
    return devices.some((device) => device.id === deviceId)
      ? { kind: "call", target: { type: "device", deviceId } }
      : null;
  }
  if (userId !== null) return { kind: "call", target: { type: "user", userId } };
  return null;
}

function CallBack({
  call,
  devices,
  calling,
  onStarted,
}: {
  call: MissedCall;
  devices: readonly Device[];
  calling: ReturnType<typeof useStartCall>;
  onStarted: () => void;
}) {
  const request = callBackTarget(call, devices);
  if (request === null) return null;
  const pending = calling.pending === WHERE;
  return (
    <Button
      variant="primary"
      size="lg"
      busy={pending}
      disabled={calling.busy}
      onClick={async () => {
        if (await calling.start(WHERE, request)) onStarted();
      }}
    >
      {!pending && <PhoneIcon className="size-6 shrink-0" />}
      呼び返す
    </Button>
  );
}
