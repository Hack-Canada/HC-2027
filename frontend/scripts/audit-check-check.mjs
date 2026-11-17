import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const auditScript = fileURLToPath(new URL("./audit-check.mjs", import.meta.url));

function runAudit({ exit = 0, message = "Mock audit passed", report, missingNpm = false } = {}) {
  const fixture = mkdtempSync(join(tmpdir(), "hc2027-audit-check-"));
  const argsFile = join(fixture, "arguments.txt");
  try {
    if (!missingNpm) {
      writeFileSync(join(fixture, "npm"), `#!/bin/sh
printf '%s\\n' "$@" > "$HC_AUDIT_ARGUMENTS"
printf '%s\\n' "$HC_AUDIT_MESSAGE" >&2
printf '%s\\n' "$HC_AUDIT_REPORT"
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
        HC_AUDIT_REPORT: report === undefined ? "" : JSON.stringify(report),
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
  assert.deepEqual(result.arguments, ["audit", "--audit-level=high", "--json"]);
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

const picomatchAdvisory = {
  name: "picomatch",
  severity: "high",
  url: "https://github.com/advisories/GHSA-fc5q-39xc-vjpf",
};

function picomatchReport() {
  return {
    auditReportVersion: 2,
    vulnerabilities: {
      astro: { severity: "high", via: ["vite"] },
      vite: { severity: "high", via: ["picomatch"] },
      picomatch: { severity: "high", via: [picomatchAdvisory] },
    },
    metadata: { vulnerabilities: { high: 3, critical: 0 } },
  };
}

test("reports the one unpatched Picomatch advisory and lets the audit pass", () => {
  const report = picomatchReport();
  const result = runAudit({ exit: 1, report });
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), report);
  assert.match(result.stderr, /Audit exception.+GHSA-fc5q-39xc-vjpf/);
});

test("a second advisory stays blocking, even when reported through Picomatch", () => {
  const report = picomatchReport();
  report.vulnerabilities.picomatch.via.push({
    ...picomatchAdvisory,
    url: "https://example.com/another-advisory",
  });
  assert.equal(runAudit({ exit: 1, report }).status, 1);
});

test("an unrelated high finding stays blocking", () => {
  const report = picomatchReport();
  report.vulnerabilities.undici = {
    severity: "high",
    via: [{ name: "undici", severity: "high", url: "https://example.com/undici-advisory" }],
  };
  report.metadata.vulnerabilities.high = 4;
  assert.equal(runAudit({ exit: 1, report }).status, 1);
});

test("a critical finding stays blocking", () => {
  const report = picomatchReport();
  report.vulnerabilities.astro.severity = "critical";
  report.metadata.vulnerabilities = { high: 2, critical: 1 };
  assert.equal(runAudit({ exit: 1, report }).status, 1);
});

test("a missing advisory link or registry error stays blocking", () => {
  const report = picomatchReport();
  report.vulnerabilities.astro.via = ["unknown"];
  assert.equal(runAudit({ exit: 1, report }).status, 1);
  assert.equal(runAudit({ exit: 1, report: { error: { code: "ENOTFOUND" } } }).status, 1);
});
