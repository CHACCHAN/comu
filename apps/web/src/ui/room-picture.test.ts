import { expect, test } from "bun:test";
import { roomPictureKind } from "./room-picture";

test("部屋の名前に入っている言葉から、絵を選ぶ", () => {
  expect(roomPictureKind("リビング")).toBe("sofa");
  expect(roomPictureKind("居間")).toBe("sofa");
  expect(roomPictureKind("キッチン")).toBe("pot");
  expect(roomPictureKind("台所")).toBe("pot");
  expect(roomPictureKind("寝室")).toBe("bed");
  expect(roomPictureKind("書斎")).toBe("desk");
  expect(roomPictureKind("玄関")).toBe("door");
  expect(roomPictureKind("こども部屋")).toBe("blocks");
  expect(roomPictureKind("子ども部屋")).toBe("blocks");
  expect(roomPictureKind("お風呂")).toBe("bath");
  expect(roomPictureKind("洗面所")).toBe("bath");
  expect(roomPictureKind("ダイニング")).toBe("table");
  expect(roomPictureKind("2階")).toBe("stairs");
  expect(roomPictureKind("庭")).toBe("garden");
});

test("半角カナや全角英字でも選べる", () => {
  expect(roomPictureKind("ﾘﾋﾞﾝｸﾞ")).toBe("sofa");
  expect(roomPictureKind("ＬＤＫ")).toBe("sofa");
});

test("こども部屋のように 2 つの言葉が入る時は、上にある方", () => {
  expect(roomPictureKind("こどものリビング")).toBe("blocks");
});

test("当てはまる言葉が無ければ、家の絵", () => {
  expect(roomPictureKind("和室")).toBe("house");
  expect(roomPictureKind("")).toBe("house");
});
