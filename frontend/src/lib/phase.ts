import {
  isHackathonPhase,
  type HackathonPhase,
} from "./phase-copy";

const PHASE_URL = "https://app.hackcanada.org/api/phase";

let pending: Promise<HackathonPhase> | null = null;

export function loadBuildPhase(): Promise<HackathonPhase> {
  pending ??= resolveBuildPhase();
  return pending;
}

async function resolveBuildPhase(): Promise<HackathonPhase> {
  const override = import.meta.env.PUBLIC_HACKATHON_PHASE;
  if (typeof override === "string" && override.length > 0) {
    if (!isHackathonPhase(override)) {
      throw new Error(`PUBLIC_HACKATHON_PHASE is not a valid phase: ${override}`);
    }
    return override;
  }

  const urls = import.meta.env.DEV
    ? ["http://localhost:3001/api/phase", PHASE_URL]
    : [PHASE_URL];

  let lastError: unknown;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        lastError = new Error(`Failed to fetch hackathon phase: ${response.status}`);
        continue;
      }
      const body = (await response.json()) as { phase?: string };
      if (!body.phase || !isHackathonPhase(body.phase)) {
        lastError = new Error("Phase API did not return a valid phase");
        continue;
      }
      return body.phase;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to fetch hackathon phase");
}
