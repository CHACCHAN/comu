// サウンドパネル: 開いたタブレットで、効果音を鳴らす（初めから入っている物と、管理者が入れた物）。

import type { Device } from "@comu/shared";
import { isApiError } from "../api";
import { errorMessage } from "../messages";
import { usePlaySoundEffect, useSoundEffects } from "../queries";
import { Button } from "../ui/Button";
import { ChevronLeftIcon, SpeakerIcon } from "../ui/icons";
import { Item, Stagger } from "../ui/motion";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";
import { useToast } from "../ui/Toast";

export function SoundPanel({ device, onBack }: { device: Device; onBack: () => void }) {
  const effects = useSoundEffects();
  const playing = usePlaySoundEffect();
  const toast = useToast();
  const pendingId = playing.isPending ? playing.variables?.effectId : undefined;

  return (
    <section aria-label="サウンドパネル" className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button className="shrink-0 px-4!" onClick={onBack}>
          <ChevronLeftIcon className="size-5 shrink-0" />
          もどる
        </Button>
        <div className="flex min-w-0 flex-col">
          <h3 className="font-display text-lg font-extrabold">音を鳴らす</h3>
          <p className="text-sm text-ink-soft">押すと、このタブレットで鳴ります。</p>
        </div>
      </div>

      {effects.data === undefined ? (
        effects.isError ? (
          <Notice tone="danger">{errorMessage(effects.error)}</Notice>
        ) : (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        )
      ) : (
        <Stagger as="ul" aria-label="効果音" className="grid grid-cols-2 gap-3">
          {effects.data.map((effect) => (
            <Item as="li" key={effect.id} className="flex">
              <Button
                size="lg"
                block
                className="h-full min-h-20 flex-col gap-1 px-3! py-2 text-base! leading-snug"
                aria-label={`「${effect.name}」を鳴らす`}
                busy={pendingId === effect.id}
                disabled={playing.isPending}
                onClick={() =>
                  playing.mutate(
                    { effectId: effect.id, target: { deviceId: device.id } },
                    {
                      onSuccess: () =>
                        toast(`「${device.name}」で「${effect.name}」を鳴らしました`),
                    },
                  )
                }
              >
                {pendingId !== effect.id && <SpeakerIcon className="size-6 shrink-0 text-blue" />}
                <span className="break-words">{effect.name}</span>
              </Button>
            </Item>
          ))}
        </Stagger>
      )}

      {playing.isError && (
        <Notice tone="danger">
          {isApiError(playing.error, "nobody_reachable")
            ? "いま、このタブレットはつながっていません。"
            : errorMessage(playing.error)}
        </Notice>
      )}
    </section>
  );
}
