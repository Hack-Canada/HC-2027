import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const auditScript = fileURLToPath(new URL("./audit-check.mjs", import.meta.url));

function runAudit({ exit = 0, message = "Mock audit passed", missingNpm = false } = {}) {
  const fixture = mkdtempSync(join(tmpdir(), "hc2027-audit-check-"));
  const argsFile = join(fixture, "arguments.txt");
  try {
    if (!missingNpm) {
      writeFileSync(join(fixture, "npm"), `#!/bin/sh
printf '%s\\n' "$@" > "$HC_AUDIT_ARGUMENTS"
printf '%s\\n' "$HC_AUDIT_MESSAGE" >&2
exit "$HC_AUDIT_EXIT"
`, { mode: 0o755 });
    }
    const result = spawnSync(process.execPath, [auditScript], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: fixture,
        HC_AUDIT_ARGUMENTS: argsFile,
        HC_AUDIT_MESSAGE: message,
        HC_AUDIT_EXIT: String(exit),
      },
    });
    assert.equal(result.error, undefined);
    return {
      ...result,
      arguments: missingNpm ? [] : readFileSync(argsFile, "utf8").trim().split("\n"),
    };
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
}

test("a successful audit passes and requests the high severity threshold", () => {
  const result = runAudit();
  assert.equal(result.status, 0);
  assert.deepEqual(result.arguments, ["audit", "--audit-level=high"]);
  assert.match(result.stderr, /Mock audit passed/);
});

test("a high advisory fails", () => {
  const result = runAudit({ exit: 1, message: "Mock high severity advisory" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Mock high severity advisory/);
});

test("a registry lookup failure retains npm's nonzero exit status", () => {
  const result = runAudit({ exit: 42, message: "Mock ENOTFOUND registry failure" });
  assert.equal(result.status, 42);
  assert.match(result.stderr, /Mock ENOTFOUND registry failure/);
});

test("a missing npm executable fails", () => {
  const result = runAudit({ missingNpm: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unable to run npm audit:.*ENOENT/);
});
