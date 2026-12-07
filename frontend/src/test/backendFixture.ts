import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

// Files the backend reads or replays, generated from the TypeScript sources. Node-only.

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** A path under the repo root, e.g. `backend/app/seed/content.json`. */
export function repoPath(relative: string) {
  return resolve(repoRoot, relative);
}

export const updatingBackendFixtures =
  process.env.UPDATE_BACKEND_FIXTURES === "1";

/**
 * Pretty-printed with two spaces (or on one line when `compact`), a trailing newline, keys in
 * the order they were built.
 */
export function toFixtureJson(value: unknown, compact = false) {
  return `${JSON.stringify(value, null, compact ? undefined : 2)}\n`;
}

/**
 * Compare `value` with the committed JSON file, or write the file when UPDATE_BACKEND_FIXTURES=1.
 * `testName` is what to pass to `npm test --` to regenerate it. `compact` keeps a large file under
 * the pre-commit large-file limit (500 KB).
 */
export function matchBackendFixture(
  relative: string,
  value: unknown,
  testName: string,
  { compact = false }: { compact?: boolean } = {},
) {
  const file = repoPath(relative);
  const json = toFixtureJson(value, compact);
  if (updatingBackendFixtures) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, json);
    return;
  }
  const regenerate = `UPDATE_BACKEND_FIXTURES=1 npm test -- ${testName}`;
  expect(
    existsSync(file),
    `${relative} is missing. Generate it with: ${regenerate}`,
  ).toBe(true);
  const committed = readFileSync(file, "utf8");
  const stale = `${relative} is stale. Regenerate it with: ${regenerate}`;
  // Parsed first, for a readable diff; then byte for byte, so key order and formatting hold too.
  expect(JSON.parse(committed), stale).toEqual(JSON.parse(json));
  expect(committed === json, stale).toBe(true);
}
