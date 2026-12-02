import {
  HOME_GRID,
  HOME_LAYOUT_HINT_MAX,
  type HomeLayout,
  type HomeLayoutProposalsRequest,
  knownHomeWidgets,
} from "@comu/shared";
import type { UseMutationResult } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { errorMessage } from "../../messages";
import { WIDGETS } from "../../screens/home/widgets";
import { BoardChoices } from "../../ui/Board";
import { Button } from "../../ui/Button";
import { DialogActions } from "../../ui/Dialog";
import { TextField } from "../../ui/Field";
import { RetryIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { placeText } from "./home-layout";

type Props = {
  /** 案を作る頼み（最初の 1 回は、「案を作る」を押した所＝親が頼んである）。 */
  proposing: UseMutationResult<HomeLayout[], Error, HomeLayoutProposalsRequest>;
  /** 選んだ案（盤に置く配置）と、その名前（「案 2」）。 */
  onChoose: (layout: HomeLayout, label: string) => void;
  onBack: () => void;
};

/**
 * 「キオスクのホーム」の「配置を変える」の中の、配置の案を作る所。LLM が作った案を、盤の見本にして並べ、1 つ選ぶ。
 * 気に入らなければ、希望を書いて作り直す。選んだ案は、ここでは保存しない（親の盤に置き、親の「保存する」で送る）。
 */
export function LayoutProposalStep({ proposing, onChoose, onBack }: Props) {
  const [hint, setHint] = useState("");
  const [chosen, setChosen] = useState<string>();
  const proposals = useMemo(
    () =>
      (proposing.data ?? []).map((proposal, index) => {
        // この画面が知っている物だけ（api も、決まった物しか通さない）
        const layout = knownHomeWidgets(proposal);
        return {
          id: String(index),
          label: `案 ${index + 1}`,
          description: layout
            .map((widget) => `${WIDGETS[widget.kind].name}（${placeText(widget)}）`)
            .join("、"),
          pieces: layout.map((widget) => ({
            ...widget,
            key: widget.kind,
            icon: WIDGETS[widget.kind].icon,
            name: WIDGETS[widget.kind].name,
          })),
          layout,
        };
      }),
    [proposing.data],
  );
  // 何も選んでいない間は、最初の案
  const selected = proposals.find((proposal) => proposal.id === chosen) ?? proposals[0];
  const waiting = proposing.isPending;

  const again = () => {
    setChosen(undefined);
    proposing.mutate({ hint: hint.trim() || undefined });
  };

  return (
    <>
      {(waiting || proposals.length > 0) && (
        <BoardChoices
          label="配置の案"
          columns={HOME_GRID.columns}
          rows={HOME_GRID.rows}
          choices={proposals}
          value={selected?.id}
          onChange={setChosen}
          waiting={waiting ? "配置の案を作っています" : undefined}
          waitingNote="10 秒ほどかかります"
        />
      )}
      {proposing.isError && (
        <Notice tone="danger">{errorMessage(proposing.error, "home-layout")}</Notice>
      )}
      <TextField
        label="どんな配置にしますか"
        hint="写真を大きく、ニュースは無し など。空でも作れます"
        value={hint}
        onChange={(event) => setHint(event.target.value)}
        maxLength={HOME_LAYOUT_HINT_MAX}
        autoComplete="off"
        enterKeyHint="done"
        onKeyDown={(event) => {
          // Enter は、作り直す
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (!waiting) again();
        }}
      />
      <DialogActions>
        {selected !== undefined && !waiting && (
          <Button variant="primary" onClick={() => onChoose(selected.layout, selected.label)}>
            これにする
          </Button>
        )}
        <Button busy={waiting} onClick={again}>
          {!waiting && <RetryIcon className="size-5 shrink-0" />}
          作り直す
        </Button>
        <Button onClick={onBack}>戻る</Button>
      </DialogActions>
    </>
  );
}
