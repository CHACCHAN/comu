// api の失敗の言葉（所によって、言い方を変える物）を確かめる。
import { expect, test } from "bun:test";
import { ApiError } from "./api";
import { errorMessage } from "./messages";

const failed = (code: string) => new ApiError(code, 502);

test("LLM の失敗は、部屋の絵を作る所では絵の言葉、ホームの配置の案を作る所では案の言葉", () => {
  for (const code of ["llm_unavailable", "llm_failed", "llm_timeout"]) {
    expect(errorMessage(failed(code))).toContain("絵を作");
    expect(errorMessage(failed(code), "home-layout")).toContain("配置の案を作");
    expect(errorMessage(failed(code), "home-layout")).not.toContain("絵");
  }
  // 頼める回数は、絵と配置の案を合わせて数える
  expect(errorMessage(failed("llm_too_many"), "home-layout")).toContain("絵と配置の案を合わせて");
  expect(errorMessage(failed("llm_no_picture"))).toContain("使える絵");
  expect(errorMessage(failed("llm_no_layout"), "home-layout")).toContain("使える配置の案");
});

test("所の言い方が無い code は、いつもの言葉。知らない code・api の外の失敗は、決まった言葉", () => {
  expect(errorMessage(failed("forbidden"), "home-layout")).toBe(errorMessage(failed("forbidden")));
  expect(errorMessage(failed("what_is_this"), "home-layout")).toContain("うまくいきませんでした");
  expect(errorMessage(new Error("x"), "home-layout")).toContain("うまくいきませんでした");
});
