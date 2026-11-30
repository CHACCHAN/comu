import { playSoundEffect } from "../calls/sounds";
import { fetchSoundEffectFile } from "../queries";
import { useRealtimeEvents } from "../realtime/RealtimeProvider";
import { useToast } from "../ui/Toast";

/**
 * サウンドパネルで、この部屋に鳴らされた効果音を、このタブレットで鳴らし、誰が鳴らしたかを少しの間だけ出す。
 * 合図（`soundEffect`）は、api が、その部屋のタブレットにだけ送る（鳴らした端末には送らない）。
 */
export function useSoundEffectReceiver(): void {
  const toast = useToast();
  useRealtimeEvents((event) => {
    if (event.type !== "soundEffect") return;
    playSoundEffect(event.effect, fetchSoundEffectFile);
    const from = event.from.kind === "user" ? `${event.from.name} さん` : event.from.name;
    toast(`${from}が「${event.effect.name}」を鳴らしました`);
  });
}
