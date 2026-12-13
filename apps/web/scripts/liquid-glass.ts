// Liquid Glass UI（https://liquidglass.onemorethink.dev/。MIT）の部品を、決めたコミットから `src/liquid-glass/` へ写す。
// このライブラリは、npm では配っていない（ファイルを写して使う形）。版を上げる時に、手で回す:
//   bun run --filter '@comu/web' liquid-glass            いまの COMMIT で写し直す
//   bun run --filter '@comu/web' liquid-glass <commit>   そのコミットで写す（下の COMMIT も、その値に直す）
//
// 写したファイルは、手で直さない（見た目は、エンジンの中の値で決まる。変えるのは、props と className だけ）。
// 写す時に足すのは、頭の 1 行（`// @ts-nocheck`）だけ: comu の型の検査（`noUncheckedIndexedAccess`）は、
// このライブラリの設定より厳しく、そのままでは 265 件が落ちる。型（props）は、そのまま使える。
// 一緒に使う `@ui-sdk/core`・`@ui-sdk/react` は、ライブラリが作られた版に固定する（package.json。β 版なので、勝手に上げない）。
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPOSITORY = "https://github.com/bilalgursen/liquid-glass";
/** 写す元のコミット（2026-12-12。サイトの表示は v3.4.12）。 */
const COMMIT = "ce60ac1563d41a28db965233eeb793e6608b7774";
const OUT = new URL("../src/liquid-glass/", import.meta.url).pathname;
const HEADER =
  "// @ts-nocheck — Liquid Glass UI から写したファイル。手で直さない（apps/web/scripts/liquid-glass.ts が写す）。\n";

const commit = process.argv[2] ?? COMMIT;
const work = mkdtempSync(join(tmpdir(), "liquid-glass-"));

function git(...args: string[]) {
  const result = Bun.spawnSync(["git", ...args], {
    cwd: work,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} が失敗した`);
}

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

try {
  git("init", "--quiet");
  git("fetch", "--quiet", "--depth", "1", REPOSITORY, commit);
  git("checkout", "--quiet", "FETCH_HEAD");
  rmSync(OUT, { recursive: true, force: true });
  cpSync(join(work, "src/components/liquid-glass"), OUT, { recursive: true });
  cpSync(join(work, "LICENSE"), join(OUT, "LICENSE"));
  for (const file of files(OUT)) {
    if (!/\.tsx?$/.test(file)) continue;
    writeFileSync(file, HEADER + readFileSync(file, "utf8"));
  }
  writeFileSync(join(OUT, "VERSION"), `${REPOSITORY}\n${commit}\n`);
  console.log(`写した: ${commit} → src/liquid-glass/（${files(OUT).length} ファイル）`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
