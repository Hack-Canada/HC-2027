import { spawnSync } from "node:child_process";

const picomatchAdvisory = "https://github.com/advisories/GHSA-fc5q-39xc-vjpf";

function isOnlyUnpatchedPicomatch(output) {
  let report;
  try {
    report = JSON.parse(output);
  } catch {
    return false;
  }

  const findings = report?.vulnerabilities;
  const counts = report?.metadata?.vulnerabilities;
  if (report?.auditReportVersion !== 2 || report.error || !findings || counts?.critical !== 0) {
    return false;
  }

  const high = Object.keys(findings).filter((name) => findings[name]?.severity === "high");
  if (!high.includes("picomatch") || high.length !== counts.high) {
    return false;
  }
  if (Object.values(findings).some((finding) => finding?.severity === "critical")) {
    return false;
  }

  // npm also lists packages that inherit the finding. Follow those links to
  // ensure each high-severity entry traces back to this one advisory.
  function tracesToPicomatch(name, visited = []) {
    if (visited.includes(name)) return false;

    const via = findings[name]?.via;
    if (!Array.isArray(via) || via.length === 0) return false;

    if (name === "picomatch") {
      return via.length === 1 && via[0]?.name === name &&
        via[0]?.severity === "high" && via[0]?.url === picomatchAdvisory;
    }

    return via.every((cause) =>
      typeof cause === "string" && tracesToPicomatch(cause, [...visited, name]),
    );
  }

  return high.every((name) => tracesToPicomatch(name));
}

const result = spawnSync("npm", ["audit", "--audit-level=high", "--json"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});

if (result.error) {
  console.error(`Unable to run npm audit: ${result.error.message}`);
  process.exit(1);
}

if (result.signal) {
  console.error(`npm audit terminated by signal ${result.signal}`);
  process.exit(1);
}

process.stdout.write(result.stdout);

if (result.status === 1 && isOnlyUnpatchedPicomatch(result.stdout)) {
  // Remove this exception when patched releases are available for the
  // installed major versions. The site deploys static files, and Picomatch
  // runs in the toolchain against globs controlled by the project.
  console.warn(`Audit exception for unpatched build dependency: ${picomatchAdvisory}`);
} else {
  process.exitCode = result.status ?? 1;
}
