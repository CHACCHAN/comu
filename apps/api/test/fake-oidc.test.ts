// 作り物の IdP（@comu/fake-oidc）が、本物の OIDC クライアント（openid-client）と通しで動くことを確かめる。
// auth モジュールの試験はこの IdP に頼るので、土台として先に守る。
import { expect, test } from "bun:test";
import { fakeUsers } from "@comu/fake-oidc";
import * as oidc from "openid-client";

const issuer = new URL(process.env.OIDC_ISSUER ?? "");
const clientId = process.env.OIDC_CLIENT_ID ?? "";
const clientSecret = process.env.OIDC_CLIENT_SECRET ?? "";
const redirectUri = `${process.env.PUBLIC_ORIGIN}/api/auth/callback`;

async function discover() {
  return oidc.discovery(issuer, clientId, clientSecret, undefined, {
    execute: [oidc.allowInsecureRequests],
  });
}

async function authorize(config: oidc.Configuration, user: string | null) {
  const verifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: "openid profile email",
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  if (user !== null) url.searchParams.set("user", user);
  return { verifier, state, nonce, response: await fetch(url, { redirect: "manual" }) };
}

test("ログインの流れ（discovery → authorize → token）が通り、ID トークンに利用者とグループが入る", async () => {
  const config = await discover();
  const { verifier, state, nonce, response } = await authorize(config, "admin");

  expect(response.status).toBe(302);
  const callback = new URL(response.headers.get("location") ?? "");
  expect(`${callback.origin}${callback.pathname}`).toBe(redirectUri);

  const tokens = await oidc.authorizationCodeGrant(config, callback, {
    pkceCodeVerifier: verifier,
    expectedState: state,
    expectedNonce: nonce,
  });
  expect(tokens.claims()).toMatchObject({
    sub: fakeUsers.admin.sub,
    name: fakeUsers.admin.name,
    email: fakeUsers.admin.email,
    groups: fakeUsers.admin.groups,
  });
});

test("?user= が無ければ、利用者を選ぶ画面を返す", async () => {
  const { response } = await authorize(await discover(), null);

  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain(fakeUsers.admin.name);
  expect(html).toContain("user=member");
});

test("コードは 1 度しか使えず、PKCE の verifier が違えば断る", async () => {
  const config = await discover();

  const first = await authorize(config, "member");
  const callback = new URL(first.response.headers.get("location") ?? "");
  const checks = {
    pkceCodeVerifier: first.verifier,
    expectedState: first.state,
    expectedNonce: first.nonce,
  };
  await oidc.authorizationCodeGrant(config, callback, checks);
  await expect(oidc.authorizationCodeGrant(config, callback, checks)).rejects.toThrow();

  const second = await authorize(config, "member");
  await expect(
    oidc.authorizationCodeGrant(config, new URL(second.response.headers.get("location") ?? ""), {
      pkceCodeVerifier: oidc.randomPKCECodeVerifier(),
      expectedState: second.state,
      expectedNonce: second.nonce,
    }),
  ).rejects.toThrow();
});

test("登録していない redirect_uri は断る", async () => {
  const config = await discover();
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: "https://evil.example/callback",
    scope: "openid",
    code_challenge: await oidc.calculatePKCECodeChallenge(oidc.randomPKCECodeVerifier()),
    code_challenge_method: "S256",
  });
  url.searchParams.set("user", "admin");

  expect((await fetch(url, { redirect: "manual" })).status).toBe(400);
});
