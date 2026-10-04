import { spawnSync } from "node:child_process";

// Preserve npm's failure status for both advisories and registry errors.
const result = spawnSync("npm", ["audit", "--audit-level=high"], {
  stdio: "inherit",
});

if (result.error) {
  console.error(`Unable to run npm audit: ${result.error.message}`);
  process.exit(1);
}

if (result.signal) {
  console.error(`npm audit terminated by ${result.signal}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
