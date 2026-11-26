import { expect, test } from "bun:test";
import { identityFromClaims, isLoopbackHttp, lazyRetry } from "./oidc";

test("lazyRetry は、成功した結果を覚え、同時に呼ばれた分も 1 回で済ませる", async () => {
  let calls = 0;
  const get = lazyRetry(async () => {
    calls += 1;
    await Bun.sleep(5);
    return { n: calls };
  });
  expect(calls).toBe(0); // 呼ぶまでは読まない

  const [a, b] = await Promise.all([get(), get()]);
  expect(a).toBe(b);
  expect(await get()).toBe(a);
  expect(calls).toBe(1);
});

test("lazyRetry は、失敗を覚えない（次に呼んだ時にもう 1 度読む）", async () => {
  let calls = 0;
  const get = lazyRetry(async () => {
    calls += 1;
    if (calls <= 2) throw new Error(`IdP が止まっている（${calls}）`);
    return "config";
  });

  await expect(get()).rejects.toThrow("（1）");
  await expect(get()).rejects.toThrow("（2）");
  expect(await get()).toBe("config");
  expect(await get()).toBe("config");
  expect(calls).toBe(3);
});

test("平文の http を許すのは、自分の機械の issuer だけ", () => {
  for (const issuer of [
    "http://localhost:9000/application/o/comu/",
    "http://127.0.0.1:9000",
    "http://[::1]:9000",
  ]) {
    expect([issuer, isLoopbackHttp(new URL(issuer))]).toEqual([issuer, true]);
  }
  for (const issuer of [
    "http://authentik.example.com",
    "http://localhost.evil.example",
    "http://127.0.0.1.evil.example",
    "http://192.168.1.10:9000",
    "http://evil.example/localhost",
    "http://localhost@evil.example",
    "https://localhost:9443",
    "https://authentik.example.com/application/o/comu/",
  ]) {
    expect([issuer, isLoopbackHttp(new URL(issuer))]).toEqual([issuer, false]);
  }
});

test("ID トークンの中身から、名前・メール・管理者かどうかを決める", () => {
  const claims = {
    sub: "s1",
    name: "名前",
    preferred_username: "user1",
    email: "u@comu.test",
    groups: ["family", "comu-admins"],
  };
  expect(identityFromClaims(claims, "comu-admins")).toEqual({
    subject: "s1",
    name: "名前",
    email: "u@comu.test",
    isAdmin: true,
  });

  // name が無い・空なら preferred_username、それも無ければ sub
  expect(identityFromClaims({ ...claims, name: undefined }, "comu-admins").name).toBe("user1");
  expect(identityFromClaims({ ...claims, name: " " }, "comu-admins").name).toBe("user1");
  expect(identityFromClaims({ sub: "s1" }, "comu-admins")).toEqual({
    subject: "s1",
    name: "s1",
    email: null,
    isAdmin: false,
  });
});

test("groups が配列でなければ（文字列の部分一致などでは）管理者にしない", () => {
  const admin = (groups: unknown) =>
    identityFromClaims({ sub: "s1", groups }, "comu-admins").isAdmin;

  expect(admin(["comu-admins"])).toBe(true);
  expect(admin([])).toBe(false);
  expect(admin(["comu-admins-readonly", "x-comu-admins"])).toBe(false);
  expect(admin("comu-admins")).toBe(false);
  expect(admin({ "comu-admins": true })).toBe(false);
  expect(admin(undefined)).toBe(false);
});
