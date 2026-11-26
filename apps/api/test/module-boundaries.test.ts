import { expect, test } from "bun:test";
import { Glob } from "bun";
import { boundaryViolation, importSpecifiers, resolveImport } from "./module-boundaries";

test("モジュールの中のファイルは、外から import できない", () => {
  expect(boundaryViolation("modules/calls/service.ts", "modules/devices/token.ts")).toContain(
    "modules/devices/index.ts だけ",
  );
  expect(boundaryViolation("app.ts", "modules/devices/routes.ts")).not.toBeNull();
});

test("モジュールの index.ts と、同じモジュールの中は import できる", () => {
  expect(boundaryViolation("modules/calls/service.ts", "modules/devices/index.ts")).toBeNull();
  expect(boundaryViolation("app.ts", "modules/devices/index.ts")).toBeNull();
  expect(boundaryViolation("modules/devices/routes.ts", "modules/devices/token.ts")).toBeNull();
  expect(boundaryViolation("modules/devices/routes.ts", "platform/db.ts")).toBeNull();
});

test("platform は、モジュールを import できない", () => {
  expect(boundaryViolation("platform/db.ts", "modules/devices/index.ts")).toContain("platform");
});

test("型だけの import・再 export・動的 import も拾う", () => {
  const source = `
    import type { A } from "./a";
    import { b } from '../b';
    export * from "./c";
    const d = await import("./d");
    import "./e";
  `;
  expect(importSpecifiers(source)).toEqual(["./a", "../b", "./c", "./d", "./e"]);
});

test("相対の import 先を src/ からのファイルに直す", () => {
  const files = new Set(["modules/devices/index.ts", "modules/devices/token.ts", "platform/db.ts"]);
  expect(resolveImport("modules/calls/service.ts", "../devices", files)).toBe(
    "modules/devices/index.ts",
  );
  expect(resolveImport("modules/devices/routes.ts", "./token", files)).toBe(
    "modules/devices/token.ts",
  );
  expect(resolveImport("modules/devices/routes.ts", "hono", files)).toBeNull();
});

test("src/ の中に、決まりに反する import が無い", async () => {
  const srcDir = `${import.meta.dir}/../src`;
  const files = new Set<string>();
  for await (const file of new Glob("**/*.{ts,tsx}").scan(srcDir)) {
    if (!file.startsWith("generated/")) files.add(file);
  }

  const violations: string[] = [];
  for (const importer of files) {
    const source = await Bun.file(`${srcDir}/${importer}`).text();
    for (const specifier of importSpecifiers(source)) {
      const target = resolveImport(importer, specifier, files);
      const reason = target && boundaryViolation(importer, target);
      if (reason) violations.push(`${importer} → ${target}: ${reason}`);
    }
  }

  expect(violations).toEqual([]);
});
