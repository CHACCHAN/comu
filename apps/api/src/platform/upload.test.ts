import { expect, test } from "bun:test";
import { audioTypeOf, imageTypeOf } from "./upload";

function bytes(head: number[], size = 32): Uint8Array {
  const out = new Uint8Array(size).fill(7);
  out.set(head);
  return out;
}
const text = (value: string) => new TextEncoder().encode(value);

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const riff = (kind: string) => [...text("RIFF"), 0x24, 0, 0, 0, ...text(kind)];

test("画像は、先頭のバイトで PNG・JPEG・WebP を見分ける", () => {
  expect(imageTypeOf(bytes(PNG))).toBe("image/png");
  expect(imageTypeOf(bytes(JPEG))).toBe("image/jpeg");
  expect(imageTypeOf(bytes(riff("WEBP")))).toBe("image/webp");
});

test("画像でない物（SVG・HTML・GIF・音・空・途中で切れた頭）は null", () => {
  expect(imageTypeOf(text('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  expect(imageTypeOf(text("<!doctype html>"))).toBeNull();
  expect(imageTypeOf(text("GIF89a"))).toBeNull();
  expect(imageTypeOf(bytes(riff("WAVE")))).toBeNull();
  expect(imageTypeOf(new Uint8Array(0))).toBeNull();
  expect(imageTypeOf(new Uint8Array(PNG.slice(0, 4)))).toBeNull();
});

test("音は、先頭のバイトで MP3・WAV・Ogg・M4A を見分ける", () => {
  expect(audioTypeOf(bytes(riff("WAVE")))).toBe("audio/wav");
  expect(audioTypeOf(bytes([...text("OggS")]))).toBe("audio/ogg");
  expect(audioTypeOf(bytes([0, 0, 0, 0x20, ...text("ftypM4A ")]))).toBe("audio/mp4");
  // タグ（ID3）の付いた MP3 と、音のかたまりから始まる MP3
  expect(audioTypeOf(bytes([...text("ID3"), 4, 0]))).toBe("audio/mpeg");
  expect(audioTypeOf(bytes([0xff, 0xfb, 0x90, 0x64]))).toBe("audio/mpeg");
  expect(audioTypeOf(bytes([0xff, 0xf3, 0x40, 0xc4]))).toBe("audio/mpeg");
});

test("音でない物（画像・HTML・空）は null", () => {
  expect(audioTypeOf(bytes(PNG))).toBeNull();
  expect(audioTypeOf(bytes(JPEG))).toBeNull();
  expect(audioTypeOf(bytes(riff("WEBP")))).toBeNull();
  expect(audioTypeOf(text("<!doctype html><script>alert(1)</script>"))).toBeNull();
  expect(audioTypeOf(new Uint8Array(0))).toBeNull();
  expect(audioTypeOf(new Uint8Array([0xff]))).toBeNull();
});
