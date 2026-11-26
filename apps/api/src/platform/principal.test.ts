import { expect, test } from "bun:test";
import { errorResponseSchema, type Principal } from "@comu/shared";
import { Hono } from "hono";
import { z } from "zod";
import { adminUser, appAs, devicePrincipal, memberUser } from "../../test/helpers";
import { validate } from "./http";
import {
  type AppEnv,
  requireAdmin,
  requireDevice,
  requirePrincipal,
  requireUser,
} from "./principal";

const routes = new Hono<AppEnv>()
  .get("/any", requirePrincipal, (c) => c.json({ kind: c.get("principal").kind }))
  .get("/user", requireUser, (c) => c.json({ name: c.get("user").name }))
  .get("/admin", requireAdmin, (c) => c.json({ name: c.get("user").name }))
  .get("/device", requireDevice, (c) => c.json({ name: c.get("device").name }))
  .post("/echo", validate("json", z.object({ n: z.number() })), (c) => c.json(c.req.valid("json")));

async function statusOf(principal: Principal | null, path: string) {
  const res = await appAs(principal, routes).request(path);
  if (res.status >= 400) errorResponseSchema.parse(await res.json());
  return res.status;
}

test("送り主が無ければ、どの入口も 401", async () => {
  for (const path of ["/any", "/user", "/admin", "/device"]) {
    expect(await statusOf(null, path)).toBe(401);
  }
});

test("利用者・管理者・端末で、通れる入口が変わる", async () => {
  const device = devicePrincipal();
  expect(await statusOf(memberUser, "/any")).toBe(200);
  expect(await statusOf(device, "/any")).toBe(200);

  expect(await statusOf(memberUser, "/user")).toBe(200);
  expect(await statusOf(device, "/user")).toBe(403);

  expect(await statusOf(adminUser, "/admin")).toBe(200);
  expect(await statusOf(memberUser, "/admin")).toBe(403);
  expect(await statusOf(device, "/admin")).toBe(403);

  expect(await statusOf(device, "/device")).toBe(200);
  expect(await statusOf(adminUser, "/device")).toBe(403);
});

test("validate は、スキーマに合わない本文を 400 invalid_request で断る", async () => {
  const post = (body: unknown) =>
    appAs(null, routes).request("/echo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  const ok = await post({ n: 1 });
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ n: 1 });

  const bad = await post({ n: "1" });
  expect(bad.status).toBe(400);
  expect(errorResponseSchema.parse(await bad.json()).error.code).toBe("invalid_request");
});
