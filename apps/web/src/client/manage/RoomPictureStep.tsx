import type { RoomPicture, RoomPicturesRequest } from "@comu/shared";
import { ROOM_PICTURE_HINT_MAX } from "@comu/shared";
import type { UseMutationResult } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { errorMessage } from "../../messages";
import { Button } from "../../ui/Button";
import { DialogActions } from "../../ui/Dialog";
import { TextField } from "../../ui/Field";
import { RetryIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PictureChoices } from "../../ui/PictureChoices";
import { prepareRoomPicture } from "./room-image";
import { framePicture, pictureUrl } from "./room-picture";

type Props = {
  /** 絵にする部屋の名前（入れてある物）。 */
  name: string;
  /** 候補を作る頼み（最初の 1 回は、「絵を作る」を押した所＝親が頼んである）。 */
  drawing: UseMutationResult<RoomPicture[], Error, RoomPicturesRequest>;
  /** 選んだ絵（部屋の画像にした物）。 */
  onChoose: (image: Blob) => void;
  onBack: () => void;
};

/**
 * 「部屋の変更」の中の、絵を作る所。LLM が作った候補を格子に並べ、1 つ選ぶ。気に入らなければ、希望を書いて作り直す。
 * 選んだ絵は、ここでは保存しない（部屋の画像として、親が「保存する」で送る）。
 */
export function RoomPictureStep({ name, drawing, onChoose, onBack }: Props) {
  const [hint, setHint] = useState("");
  const [chosen, setChosen] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const [unusable, setUnusable] = useState(false);
  const candidates = useMemo(
    () =>
      (drawing.data ?? []).flatMap((picture, index) => {
        const framed = framePicture(picture.svg);
        return framed === null ? [] : [{ id: String(index), src: pictureUrl(framed) }];
      }),
    [drawing.data],
  );
  const pictures = candidates.map((candidate, index) => ({
    ...candidate,
    label: `候補 ${index + 1}`,
  }));
  // 何も選んでいない間は、最初の候補
  const selected = pictures.find((picture) => picture.id === chosen) ?? pictures[0];
  const waiting = drawing.isPending;

  const redraw = () => {
    setChosen(undefined);
    setUnusable(false);
    drawing.mutate({ name, hint: hint.trim() || undefined });
  };
  const choose = async () => {
    if (selected === undefined) return;
    setUnusable(false);
    setPreparing(true);
    try {
      onChoose(await prepareRoomPicture(selected.src));
    } catch {
      setUnusable(true);
    } finally {
      setPreparing(false);
    }
  };

  return (
    <>
      {(waiting || pictures.length > 0) && (
        <PictureChoices
          label="絵の候補"
          pictures={pictures}
          value={selected?.id}
          onChange={setChosen}
          waiting={waiting ? "絵を作っています" : undefined}
        />
      )}
      {drawing.isError && <Notice tone="danger">{errorMessage(drawing.error)}</Notice>}
      {!waiting && drawing.isSuccess && pictures.length === 0 && (
        <Notice tone="danger">使える絵が、できませんでした。もう一度、作り直してください。</Notice>
      )}
      {unusable && (
        <Notice tone="danger">
          この絵は、画像にできませんでした。ほかの候補を選んでください。
        </Notice>
      )}
      <TextField
        label="どんな絵にしますか"
        hint="ソファ、観葉植物 など。空でも作れます"
        value={hint}
        onChange={(event) => setHint(event.target.value)}
        maxLength={ROOM_PICTURE_HINT_MAX}
        autoComplete="off"
        enterKeyHint="done"
        onKeyDown={(event) => {
          // Enter で、親の「保存する」が動かないように（ここは、作り直す）
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (!waiting) redraw();
        }}
      />
      <DialogActions>
        {selected !== undefined && !waiting && (
          <Button variant="primary" busy={preparing} onClick={choose}>
            これにする
          </Button>
        )}
        <Button busy={waiting} onClick={redraw}>
          {!waiting && <RetryIcon className="size-5 shrink-0" />}
          作り直す
        </Button>
        <Button onClick={onBack}>戻る</Button>
      </DialogActions>
    </>
  );
}
