import {
  CAR_REFERENCE_LIMIT,
  type Camera,
  type CarLabel,
  type CarReference,
  type CarWatch,
  type Room,
} from "@comu/shared";
import { useState } from "react";
import { errorMessage } from "../../messages";
import {
  carReferencePictureUrl,
  carSnapshotUrl,
  useAddCarReference,
  useCar,
  useCarWatch,
  useCheckCar,
  useDeleteCarReference,
  useUpdateCarWatch,
} from "../../queries";
import { CAR_LAMP, carWordOf } from "../../screens/car";
import { ActionButton } from "../../ui/ActionButton";
import { Button } from "../../ui/Button";
import {
  Dialog,
  DialogActions,
  DialogBar,
  DialogFooter,
  DialogLead,
  DialogNote,
} from "../../ui/Dialog";
import { SelectField } from "../../ui/Field";
import { FieldGroup } from "../../ui/FieldGroup";
import { ImageIcon, PlusIcon, RetryIcon, TrashIcon } from "../../ui/icons";
import { Notice } from "../../ui/Notice";
import { PhotoGrid, PhotoTile } from "../../ui/PhotoGrid";
import { Picture } from "../../ui/Picture";
import { type Region, RegionPicker } from "../../ui/RegionPicker";
import { Spinner } from "../../ui/Spinner";
import { StatusLamp, StatusWord } from "../../ui/Status";
import { useToast } from "../../ui/Toast";

const TITLE = "車を見るカメラ";

/** 見本の種類ごとの言葉。 */
const LABEL_WORDS: Record<CarLabel, { legend: string; hint: string; done: string }> = {
  home: {
    legend: "車がある時の見本",
    hint: "車が停まっている時に、覚えさせます。",
    done: "車がある時の見本を、1 枚覚えました",
  },
  away: {
    legend: "車がない時の見本",
    hint: "車が出ている時に、覚えさせます。ほかの車が停まっている時も、こちらに。",
    done: "車がない時の見本を、1 枚覚えました",
  },
};

type Draft = { cameraId: string | null; region: Region | null };

/** 範囲が同じか（割合の、小さな違いは、同じとみなす）。 */
function sameRegion(a: Region | null, b: Region | null): boolean {
  if (a === null || b === null) return a === b;
  const near = (x: number, y: number) => Math.abs(x - y) < 0.0005;
  return near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height);
}

/** 近さ（cos）を、小数 2 けたで言う。見本が無ければ「–」。 */
const score = (value: number | null) => (value === null ? "–" : value.toFixed(2));

const timeOf = (iso: string) => {
  const at = new Date(iso);
  return `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;
};

/**
 * 車が家にあるかを見張る、カメラと範囲と見本を決める（管理者だけ）。
 *   1. 見るカメラを選ぶ（部屋に置いたカメラから）。「見ない」にすると、見張りをやめる
 *   2. 見る範囲を、カメラのいまの絵の上でなぞって囲む（囲まなければ、絵の全部）
 *   3. 「決める」で保存する。カメラか範囲を変えると、覚えた見本は全部消える（見本は、そのカメラの、その範囲の絵なので）
 *   4. 車がある時・ない時に、それぞれ「いまの絵を覚える」。1 枚ずつ以上そろうと、api が見張りを始める
 *   5. 「いま確かめる」で、いまの 1 枚の答えと、見本との近さを見る
 * 見本の絵と、カメラの 1 枚は、管理者だけが見られる。ほかの画面には、決めた様子（ある・ない・分からない）だけが出る。
 */
export function CarDialog({
  cameras,
  rooms,
  onClose,
}: {
  cameras: Camera[];
  rooms: Room[];
  onClose: () => void;
}) {
  const watch = useCarWatch();
  return (
    <Dialog title={TITLE} onClose={onClose}>
      <DialogLead picture={<Picture kind="camera" className="h-12 w-auto" />}>
        選んだカメラの絵を、覚えた見本と比べて、車があるかを決めます。
      </DialogLead>
      {watch.data ? (
        <CarForm first={watch.data} cameras={cameras} rooms={rooms} />
      ) : watch.isError ? (
        <Notice tone="danger">{errorMessage(watch.error)}</Notice>
      ) : (
        <DialogNote status>
          <Spinner />
        </DialogNote>
      )}
    </Dialog>
  );
}

function CarForm({ first, cameras, rooms }: { first: CarWatch; cameras: Camera[]; rooms: Room[] }) {
  const toast = useToast();
  // 覚える・外す・確かめるたびに、新しい中身に変わる
  const watch = useCarWatch().data ?? first;
  const car = useCar().data;
  const update = useUpdateCarWatch();
  const add = useAddCarReference();
  const remove = useDeleteCarReference();
  const check = useCheckCar();
  const [draft, setDraft] = useState<Draft>({ cameraId: first.cameraId, region: first.region });
  /** カメラの 1 枚を、撮り直すための印。 */
  const [stamp, setStamp] = useState(() => Date.now());
  const [unreadable, setUnreadable] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState<string>();

  const dirty = draft.cameraId !== watch.cameraId || !sameRegion(draft.region, watch.region);
  const camera = cameras.find((each) => each.id === draft.cameraId);
  const roomOf = (item: Camera) => rooms.find((room) => room.id === item.roomId)?.name ?? "";
  const retake = () => {
    setUnreadable(false);
    setStamp(Date.now());
  };

  const save = () =>
    update.mutate(draft, {
      onSuccess: (next) => {
        setDraft({ cameraId: next.cameraId, region: next.region });
        setSelected(new Set());
        toast(next.cameraId === null ? "車を見るのを、やめました" : "車を見るカメラを決めました");
      },
    });

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** 選んだ見本を、1 枚ずつ外す。途中で失敗したら、残りは選んだままにする。 */
  const deleteSelected = async () => {
    setFailure(undefined);
    setDeleting(true);
    let deleted = 0;
    try {
      for (const id of selected) {
        await remove.mutateAsync(id);
        deleted += 1;
        setSelected((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
      }
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setDeleting(false);
      if (deleted > 0) toast(`見本を ${deleted} 枚、削除しました`);
    }
  };

  return (
    <>
      <FieldGroup
        legend="見るカメラ"
        after={
          cameras.length === 0 && (
            <Notice>部屋に置いたカメラが、まだありません。先に「端末を追加」から置きます。</Notice>
          )
        }
      >
        <SelectField
          label="見るカメラ"
          value={draft.cameraId ?? ""}
          disabled={update.isPending}
          onChange={(event) => {
            setDraft({ cameraId: event.target.value || null, region: null });
            retake();
          }}
        >
          <option value="">見ない</option>
          {cameras.map((item) => (
            <option key={item.id} value={item.id}>
              {[roomOf(item), item.name].filter(Boolean).join("・")}
            </option>
          ))}
          {/* 選んであるカメラが、もう部屋に無い時（削除された）も、選んである事は見せる */}
          {draft.cameraId !== null && camera === undefined && (
            <option value={draft.cameraId}>削除されたカメラ</option>
          )}
        </SelectField>
      </FieldGroup>

      {draft.cameraId !== null && camera !== undefined && (
        <FieldGroup
          legend="見る範囲"
          showLegend
          tone="plain"
          hint="車が停まる所を、絵の上でなぞって囲みます。"
        >
          {unreadable ? (
            <Notice tone="danger">
              カメラの絵を取れません。カメラがつながっているかを確かめてください。
            </Notice>
          ) : (
            <RegionPicker
              key={`${draft.cameraId}-${stamp}`}
              src={carSnapshotUrl(draft.cameraId, stamp)}
              alt={`カメラ「${camera.name}」のいまの絵`}
              region={draft.region}
              disabled={update.isPending}
              onChange={(region) => setDraft((current) => ({ ...current, region }))}
              onError={() => setUnreadable(true)}
            />
          )}
          <DialogBar lead={draft.region === null ? "絵の全部を見ます" : "囲んだ所だけを見ます"}>
            <Button
              disabled={draft.region === null || update.isPending}
              onClick={() => setDraft((current) => ({ ...current, region: null }))}
            >
              全体を見る
            </Button>
            <Button onClick={retake}>
              <RetryIcon />
              絵を取り直す
            </Button>
          </DialogBar>
        </FieldGroup>
      )}

      {dirty ? (
        <>
          {watch.references.length > 0 && (
            <Notice>
              カメラか範囲を変えると、覚えた見本（{watch.references.length} 枚）は、全部消えます。
            </Notice>
          )}
          {update.isError && <Notice tone="danger">{errorMessage(update.error)}</Notice>}
          <DialogFooter>
            <DialogActions>
              <ActionButton again busy={update.isPending} failed={update.isError} onPress={save}>
                決める
              </ActionButton>
              <Button
                disabled={update.isPending}
                onClick={() => {
                  setDraft({ cameraId: watch.cameraId, region: watch.region });
                  retake();
                }}
              >
                元に戻す
              </Button>
            </DialogActions>
          </DialogFooter>
        </>
      ) : (
        watch.cameraId !== null && (
          <>
            {(["home", "away"] as const).map((label) => (
              <References
                key={label}
                label={label}
                references={watch.references.filter((each) => each.label === label)}
                selected={selected}
                disabled={deleting}
                adding={add.isPending && add.variables === label}
                blocked={add.isPending}
                onToggle={toggle}
                onAdd={() => {
                  setFailure(undefined);
                  add.mutate(label, {
                    onSuccess: () => toast(LABEL_WORDS[label].done),
                    onError: (error) => setFailure(errorMessage(error)),
                  });
                }}
              />
            ))}
            {selected.size > 0 && (
              <DialogBar live lead={`${selected.size} 枚を選んでいます`}>
                <Button variant="danger" busy={deleting} onClick={() => void deleteSelected()}>
                  {!deleting && <TrashIcon />}
                  {selected.size} 枚を削除
                </Button>
                <Button disabled={deleting} onClick={() => setSelected(new Set())}>
                  やめる
                </Button>
              </DialogBar>
            )}
            {failure !== undefined && <Notice tone="danger">{failure}</Notice>}

            <FieldGroup
              legend="いまの様子"
              showLegend
              tone="plain"
              after={check.isError && <Notice tone="danger">{errorMessage(check.error)}</Notice>}
            >
              {car && !car.watching ? (
                <Notice>ある時とない時の見本が、1 枚ずつ以上そろうと、見張りを始めます。</Notice>
              ) : (
                <DialogBar
                  live
                  lead={
                    <StatusWord id={car?.state ?? "unknown"}>
                      <StatusLamp state={CAR_LAMP[car?.state ?? "unknown"]} />
                      車は、{carWordOf(car?.state ?? "unknown")}
                    </StatusWord>
                  }
                >
                  <Button busy={check.isPending} onClick={() => check.mutate()}>
                    いま確かめる
                  </Button>
                </DialogBar>
              )}
              {watch.lastCheck && (
                <DialogNote>
                  {timeOf(watch.lastCheck.at)} の 1 枚は「{carWordOf(watch.lastCheck.state)}
                  」。見本との近さは、ある時 {score(watch.lastCheck.homeScore)}・ない時{" "}
                  {score(watch.lastCheck.awayScore)}。同じ答えが 2 回続くと、様子が変わります。
                </DialogNote>
              )}
            </FieldGroup>
          </>
        )
      )}
    </>
  );
}

/** 1 つの種類の見本の段。数と「いまの絵を覚える」、その下に、小さな絵の並び（押して選ぶと、まとめて削除できる）。 */
function References({
  label,
  references,
  selected,
  disabled,
  adding,
  blocked,
  onToggle,
  onAdd,
}: {
  label: CarLabel;
  references: CarReference[];
  selected: ReadonlySet<string>;
  disabled: boolean;
  adding: boolean;
  blocked: boolean;
  onToggle: (id: string) => void;
  onAdd: () => void;
}) {
  const words = LABEL_WORDS[label];
  return (
    <FieldGroup legend={words.legend} showLegend tone="plain" hint={words.hint}>
      <DialogBar lead={`${references.length} 枚`} note={`（${CAR_REFERENCE_LIMIT} 枚まで）`}>
        <Button
          busy={adding}
          disabled={blocked || disabled || references.length >= CAR_REFERENCE_LIMIT}
          aria-label={`${words.legend}に、いまの絵を覚える`}
          onClick={onAdd}
        >
          {!adding && <PlusIcon />}
          いまの絵を覚える
        </Button>
      </DialogBar>
      {references.length === 0 ? (
        <DialogNote boxed icon={<ImageIcon className="size-7 shrink-0" />}>
          まだありません
        </DialogNote>
      ) : (
        <PhotoGrid aria-label={words.legend}>
          {references.map((each, index) => (
            <PhotoTile
              key={each.id}
              src={carReferencePictureUrl(each.id)}
              alt={`${words.legend} ${index + 1}`}
              selected={selected.has(each.id)}
              disabled={disabled}
              onToggle={() => onToggle(each.id)}
            />
          ))}
        </PhotoGrid>
      )}
    </FieldGroup>
  );
}
