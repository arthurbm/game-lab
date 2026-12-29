/// <reference types="bun" />
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = import.meta.dir;
/** Everything a page may import from this package. */
const CLIENT_ENTRIES = [
  "contract",
  "store",
  "signal",
  "rumble",
  "use-controller-stream",
  "use-controller-source",
  "sources/faults",
  "sources/manual",
  "sources/simulator",
];
const transpiler = new Bun.Transpiler({ loader: "ts" });

const reachable = (entry: string, seen = new Set<string>()): Set<string> => {
  if (seen.has(entry)) {
    return seen;
  }
  seen.add(entry);
  // Type-only imports are gone after transpiling, as in the bundle.
  for (const imported of transpiler.scanImports(readFileSync(entry, "utf-8"))) {
    if (imported.path.startsWith(".")) {
      reachable(`${path.join(path.dirname(entry), imported.path)}.ts`, seen);
    } else {
      seen.add(imported.path);
    }
  }
  return seen;
};

test("client modules never reach the server code", () => {
  const seen = new Set<string>();
  for (const entry of CLIENT_ENTRIES) {
    reachable(path.join(ROOT, `${entry}.ts`), seen);
  }
  const names = [...seen].map((name) =>
    name.startsWith("/") ? path.relative(ROOT, name) : name
  );
  expect(names).toContain("manager.ts");
  expect(
    names.filter((name) => /^(?:server\/|node:|bun:)/u.test(name))
  ).toEqual([]);
});

test("importing the hooks touches no browser API", async () => {
  // Bun has a navigator, but no window, document or requestAnimationFrame.
  expect(typeof document).toBe("undefined");
  await expect(import("./use-controller-source")).resolves.toBeDefined();
});
