import { useCallback, useState } from "react";

/**
 * クライアント（スマホ・パソコン）で、いま開いている行き先。レール（広い画面）と下のタブ（スマホ）は、同じ 4 つ。
 *   home     … ホーム（すぐ呼べる一覧）
 *   rooms    … 部屋の一覧
 *   room     … 1 つの部屋。`cameraId` があれば、その部屋のカメラの映像を開いている
 *   people   … 人
 *   settings … 設定（この画面の見え方・ログアウト。管理者には、部屋と端末・家の設定も）
 * キオスクの行き先は、別（`kiosk/place.ts`）。覚える鍵は同じ（1 つのブラウザは、どちらかの側にしかならない）。
 */
export type ClientPlace =
  | { kind: "home" }
  | { kind: "rooms" }
  | { kind: "room"; roomId: string; cameraId?: string }
  | { kind: "people" }
  | { kind: "settings" };

const HOME: ClientPlace = { kind: "home" };

/** 行き先を表す文字（中身の面を出し直す鍵）。カメラを開いた時も、別の面として出し直す。 */
export function clientPlaceKey(place: ClientPlace): string {
  if (place.kind !== "room") return place.kind;
  return place.cameraId ? `room:${place.roomId}:camera:${place.cameraId}` : `room:${place.roomId}`;
}

/** 選んである行き先を覚えておく所（このブラウザのタブを閉じるまで）。 */
const KEY = "comu.place";

function remembered(): ClientPlace | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (typeof value !== "object" || value === null || !("kind" in value)) return null;
    const kind = (value as { kind: unknown }).kind;
    if (kind === "home" || kind === "rooms" || kind === "people" || kind === "settings") {
      return { kind };
    }
    if (kind === "room") {
      const { roomId, cameraId } = value as { roomId?: unknown; cameraId?: unknown };
      if (typeof roomId !== "string") return null;
      return typeof cameraId === "string" ? { kind, roomId, cameraId } : { kind, roomId };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 選んである行き先。読み込み直しても、同じ所に戻る（ブラウザを開き直すと、ホームから）。
 * 覚えていた行き先が、いまは無い時（消えた部屋）は、置く側が `valid` で確かめて、ホームにする。
 */
export function useClientPlace(
  valid: (place: ClientPlace) => boolean,
): [ClientPlace, (place: ClientPlace) => void] {
  const [place, setPlace] = useState<ClientPlace>(() => remembered() ?? HOME);
  const choose = useCallback((next: ClientPlace) => {
    setPlace(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 覚えられないブラウザ（保存を止めてある）では、読み込み直すとホームに戻るだけ
    }
  }, []);
  return [valid(place) ? place : HOME, choose];
}
