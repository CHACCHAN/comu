import { useCallback, useState } from "react";

/**
 * いま開いている行き先（広い画面ではレールで、狭い画面では下のタブで選ぶ）。
 *   home   … ホーム
 *   rooms  … 部屋の一覧（狭い画面の「部屋」のタブ。広い画面では、レールに部屋が並ぶので使わない）
 *   room   … 1 つの部屋（大きなカード）。`cameraId` があれば、その部屋のカメラの映像を開いている
 *   people … 人
 *   manage … 管理（管理者だけ）
 */
export type Place =
  | { kind: "home" }
  | { kind: "rooms" }
  | { kind: "room"; roomId: string; cameraId?: string }
  | { kind: "people" }
  | { kind: "manage" };

export const HOME: Place = { kind: "home" };

/** 行き先を表す文字（中身の面を出し直す鍵）。カメラを開いた時も、別の面として出し直す。 */
export function placeKey(place: Place): string {
  if (place.kind !== "room") return place.kind;
  return place.cameraId ? `room:${place.roomId}:camera:${place.cameraId}` : `room:${place.roomId}`;
}

/** 選んである行き先を覚えておく所（このブラウザのタブを閉じるまで）。 */
const KEY = "comu.place";

function remembered(): Place | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (typeof value !== "object" || value === null || !("kind" in value)) return null;
    const kind = (value as { kind: unknown }).kind;
    if (kind === "home" || kind === "rooms" || kind === "people" || kind === "manage") {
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
 * 選んである行き先。読み込み直しても、同じ所に戻る（アプリやブラウザを開き直すと、ホームから）。
 * 覚えていた行き先が、いまは無い時（消えた部屋・管理者でなくなった）は、置く側が `valid` で確かめて、ホームにする。
 */
export function useRememberedPlace(
  valid: (place: Place) => boolean,
): [Place, (place: Place) => void] {
  const [place, setPlace] = useState<Place>(() => remembered() ?? HOME);
  const choose = useCallback((next: Place) => {
    setPlace(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 覚えられないブラウザ（保存を止めてある）では、読み込み直すとホームに戻るだけ
    }
  }, []);
  return [valid(place) ? place : HOME, choose];
}
