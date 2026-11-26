// IdP が止まっていても api は起動でき、IdP が戻れば、起動し直さずにログインできることを確かめる。
import { beforeEach, expect, test } from "bun:test";
import { resetRedis } from "../../../test/helpers";

beforeEach(resetRedis);

/** 今は誰も待ち受けていないポート。 */
function unusedPort(): number {
  const server = Bun.serve({ port: 0, fetch: () => new Response() });
  const port = server.port ?? 0;
  server.stop(true);
  return port;
}

test("IdP に届かない間のログインは /?login=failed へ戻し、IdP が戻れば次のログインは通る", async () => {
  const issuer = `http://localhost:${unusedPort()}`;
  const child = Bun.spawn(["bun", `${import.meta.dir}/idp-down.fixture.ts`], {
    env: { ...process.env, OIDC_ISSUER: issuer },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  expect([exitCode, stderr]).toEqual([0, ""]);

  const { whileDown, afterStart } = JSON.parse(stdout);
  expect(whileDown).toEqual({ status: 302, location: "/?login=failed", setsLoginCookie: false });
  expect(afterStart.status).toBe(302);
  expect(afterStart.setsLoginCookie).toBe(true);
  expect(afterStart.location).toStartWith(`${issuer}/authorize?`);
});
