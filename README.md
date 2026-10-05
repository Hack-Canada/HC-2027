# HackCanada


HackCanada is the official website for the HackCanada hackathon, hosted by HackathonsCanada. Built with Astro, TypeScript, and more to come!

## Getting Started

To get started with the HackCanada project, follow the instructions below.

### Prerequisites

Make sure you have Node.js **22.12 or newer** installed. We recommend using [nvm](https://github.com/nvm-sh/nvm) to manage Node versions.

### Installation

The app lives in the `frontend/` folder. From the repo root:

```bash
cd frontend
npm install
```

### Running the Project

To start the development server, use the following command (from `frontend/`):

```bash
npm run dev
```

The project will run on `localhost:4321` by default.

### Building the Project

To build the project for production, run:

```bash
npm run build
```

### Previewing the Build

To preview the build, run:

```bash
npm run preview
```

## Mailing List

The email form in the landing page hero saves sign-ups to a Google Sheet through a Google Apps Script web app, which also emails each new sign-up a confirmation from newsletter@hackcanada.org through Resend.

1. Set up the script in `frontend/scripts/mailing-list.gs` (the steps are at the top of the file). If you're signed into several Google accounts, Extensions → Apps Script and the authorization prompt can fail; use a standalone project with a `SPREADSHEET_ID` Script Property, or do the setup in a browser window signed into only one account.
2. Add a Resend API key (sending access) as the `RESEND_API_KEY` Script Property. Without it, sign-ups still save but no email goes out. The Sheet's Confirmation column shows whether each email was sent.
3. Set `PUBLIC_MAILING_LIST_ENDPOINT` to the web app's `/exec` URL in Vercel (Production and Preview), then redeploy. Add it to `frontend/.env.local` as well if you want local submits to reach the Sheet. The URL ends up in the page HTML, so it's config rather than a secret.

When the variable isn't set, `npm run dev` fakes a successful sign-up so you can still test the form.

## Technologies Used

- **Astro**: Static site framework.
- **TypeScript**: Typed JavaScript (strict Astro TS config).
- **More to come.**

