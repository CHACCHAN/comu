import type { Switch } from "@comu/shared";
import { useId } from "react";
import { errorMessage } from "../../messages";
import { useSwitchControl } from "../../screens/room/use-switch-control";
import { Button } from "../../ui/Button";
import { LightIcon, PowerIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { ObjectCard } from "../../ui/ObjectCard";
import { Picture } from "../../ui/Picture";
import { StatusLamp, StatusWord } from "../../ui/Status";

/**
 * 部屋の面の、照明・スイッチ 1 つの大きなカード。絵（照明か、壁のスイッチ）・名前・いまの様子の大きな 1 言と、
 * 切り替えるボタン 1 つ（「点ける」「消す」。スイッチは「入れる」「切る」）。
 * ボタンは白（黄は、その面の主役の物。緑と赤は、通話と削除の物）。点いているかは、言葉と、灯りの形（塗った丸・輪）で言う。
 * 押すと、返事が来るまで、ボタンが待つ形になる（先回りして様子を変えない）。押せない時は、訳を言う。
 */
export function SwitchCard({ item, wide }: { item: Switch; wide: boolean }) {
  const nameId = useId();
  const statusId = useId();
  const control = useSwitchControl(item);
  const { state } = control;
  const lit = state.kind === "on";
  const Icon = item.kind === "light" ? LightIcon : PowerIcon;

  return (
    <ObjectCard
      nameId={nameId}
      statusId={statusId}
      name={item.name}
      wide={wide}
      lit={lit}
      picture={<Picture kind={item.kind} lit={lit} className="h-[66%] w-auto" />}
      status={
        <StatusWord
          id={state.kind}
          quiet={state.kind === "unavailable" || state.kind === "unknown"}
        >
          <StatusLamp state={lit ? "lit" : state.kind === "off" ? "off" : "dim"} />
          {control.word}
        </StatusWord>
      }
      note={control.reason}
      actions={
        <Button
          size="big"
          block
          aria-label={control.label}
          busy={control.pending}
          disabled={!control.enabled}
          onClick={control.toggle}
        >
          {!control.pending && <Icon />}
          {control.verb}
        </Button>
      }
      alert={
        control.failure !== null && <Notice tone="danger">{errorMessage(control.failure)}</Notice>
      }
    />
  );
}
