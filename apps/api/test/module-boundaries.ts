// モジュラモノリスの決まり（docs/plan.md「モジュールの決まり」）を、import の向きで確かめる。
// パスはどれも src/ からの相対（例: "modules/devices/service.ts"）。

/** 決まりに反していれば理由を、反していなければ null を返す。 */
export function boundaryViolation(importer: string, target: string): string | null {
  const targetModule = moduleOf(target);
  if (targetModule === null) return null;

  if (importer.startsWith("platform/")) {
    return "platform はモジュールを import できない（土台はモジュールを知らない）";
  }
  if (moduleOf(importer) === targetModule) return null;
  if (target === `modules/${targetModule}/index.ts`) return null;
  return `モジュール ${targetModule} の外からは、modules/${targetModule}/index.ts だけを import できる`;
}

function moduleOf(path: string): string | null {
  return /^modules\/([^/]+)\//.exec(path)?.[1] ?? null;
}

const IMPORT_PATTERN =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;

/** ソースの中の import 先（型だけの import も含む）。 */
export function importSpecifiers(source: string): string[] {
  return [...source.matchAll(IMPORT_PATTERN)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
}

/** 相対の import 先を、src/ からの相対のファイルに直す。src/ の外や、パッケージなら null。 */
export function resolveImport(
  importer: string,
  specifier: string,
  files: ReadonlySet<string>,
): string | null {
  if (!specifier.startsWith(".")) return null;
  const parts = importer.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }
  const base = parts.join("/");
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => files.has(f)) ?? null;
}
