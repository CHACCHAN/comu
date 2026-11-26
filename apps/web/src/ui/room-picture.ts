/** 部屋の絵の種類。 */
export type RoomPictureKind =
  | "sofa"
  | "pot"
  | "table"
  | "bed"
  | "desk"
  | "door"
  | "blocks"
  | "bath"
  | "stairs"
  | "garden"
  | "house";

/** 名前に入っている言葉と、絵。上にある物ほど先に見る（「こども部屋のリビング」は、こども部屋）。 */
const WORDS: Array<[RoomPictureKind, RegExp]> = [
  ["blocks", /子ども|こども|子供|コドモ|キッズ|あそび|遊び/],
  ["pot", /キッチン|台所|だいどころ|厨房/],
  ["table", /ダイニング|食堂|食卓/],
  ["sofa", /リビング|居間|茶の間|LDK/i],
  ["bed", /寝室|しんしつ|ベッド|寝/],
  ["desk", /書斎|しょさい|仕事|勉強|オフィス|ワーク|作業/],
  ["door", /玄関|げんかん|エントランス|入口|入り口/],
  ["bath", /風呂|ふろ|浴室|バス|洗面|脱衣|洗濯|ランドリー/],
  ["stairs", /階|廊下|ろうか|ホール/],
  ["garden", /庭|にわ|ベランダ|テラス|バルコニー|ガレージ|車庫/],
];

/** 部屋の名前から、絵を選ぶ。当てはまる言葉が無ければ、家の絵。 */
export function roomPictureKind(name: string): RoomPictureKind {
  const normalized = name.normalize("NFKC");
  return WORDS.find(([, pattern]) => pattern.test(normalized))?.[0] ?? "house";
}
