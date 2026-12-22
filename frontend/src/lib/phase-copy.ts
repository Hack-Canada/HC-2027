export const HACKATHON_PHASES = [
  "pre-registration",
  "registration-open",
  "pre-event",
  "during-event",
  "post-event",
] as const;

export type HackathonPhase = (typeof HACKATHON_PHASES)[number];

export type SitePhaseCopy = {
  title: string;
  description: string;
  imageAlt: string;
};

const dates = "January 8–10, 2027";
const venue = "Myhal Centre @Uoft";

export const sitePhaseCopy: Record<HackathonPhase, SitePhaseCopy> = {
  "pre-registration": {
    title: "Hack Canada 2027",
    description: `Hack Canada 2027 applications open soon. Join us ${dates} at ${venue} for an in-person hackathon.`,
    imageAlt: `Hack Canada 2027, ${dates} at ${venue}. Applications open soon.`,
  },
  "registration-open": {
    title: "Apply to Hack Canada 2027",
    description: `Apply to Hack Canada 2027, an in-person hackathon on ${dates} at ${venue}. Build, learn, and connect with student hackers from across Canada.`,
    imageAlt: `Hack Canada 2027, ${dates} at ${venue}. Apply now.`,
  },
  "pre-event": {
    title: "Hack Canada 2027",
    description: `Hacker applications for Hack Canada 2027 are closed. Volunteer applications are still open. ${dates} at ${venue}.`,
    imageAlt: `Hack Canada 2027, ${dates} at ${venue}. Hacker applications are closed.`,
  },
  "during-event": {
    title: "Hack Canada 2027 is live",
    description: `Hack Canada 2027 is happening now at ${venue}. ${dates}.`,
    imageAlt: `Hack Canada 2027 is happening now at ${venue}.`,
  },
  "post-event": {
    title: "Hack Canada 2027",
    description: `Thanks for being part of Hack Canada 2027. ${dates} at ${venue}.`,
    imageAlt: `Hack Canada 2027, ${dates} at ${venue}. That's a wrap.`,
  },
};

export function isHackathonPhase(phase: string): phase is HackathonPhase {
  return (HACKATHON_PHASES as readonly string[]).includes(phase);
}

export function ogImagePath(phase: HackathonPhase) {
  return `/og/${phase}.png`;
}
