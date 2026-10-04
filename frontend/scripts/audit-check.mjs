// `npm audit --audit-level=high`, minus advisories we have looked at and
// accepted. npm has no flag to ignore a single advisory, so this reads the JSON
// report and fails on any high or critical advisory not listed below.
//
// Every entry needs a reason and should come out as soon as a fixed release
// exists.
import { execSync } from "node:child_process";

const ACCEPTED = {
  // http-cache-semantics, pulled in by astro. Every published version is
  // affected, so there is nothing to upgrade to yet. The bug is in shared HTTP
  // caching of `max-stale` requests; this site is static pages on Vercel and
  // never runs astro's caching at request time.
  "GHSA-ch52-4w7c-c8xp": "no patched http-cache-semantics release",
};

const FAILING = new Set(["high", "critical"]);

let raw;
try {
  raw = execSync("npm audit --json", { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
} catch (error) {
  // npm audit exits non-zero whenever it finds anything; the report is still on stdout.
  raw = error.stdout;
}

const report = JSON.parse(raw);
const advisories = new Map();
for (const vuln of Object.values(report.vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    // String entries point at another package's advisory, which is listed under that package.
    if (typeof via === "object" && FAILING.has(via.severity)) advisories.set(via.url, via);
  }
}

const blocking = [...advisories.values()].filter(
  (a) => !Object.keys(ACCEPTED).some((id) => a.url.endsWith(id)),
);

for (const a of advisories.values()) {
  const id = Object.keys(ACCEPTED).find((k) => a.url.endsWith(k));
  if (id) console.log(`accepted: ${a.severity} ${a.name} — ${a.title} (${id}: ${ACCEPTED[id]})`);
}

if (blocking.length) {
  for (const a of blocking) console.error(`${a.severity}: ${a.name} — ${a.title}\n  ${a.url}`);
  console.error(`\n${blocking.length} high/critical advisor${blocking.length === 1 ? "y" : "ies"} not accepted.`);
  process.exit(1);
}
console.log("No unaccepted high or critical advisories.");
