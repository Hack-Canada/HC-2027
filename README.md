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

## Project Structure

The following is an overview of the project's structure:

```plaintext
/
├── .github
│   ├── ISSUE_TEMPLATE
│   │   └── website-section.md   # Issue template for website sections
│   └── pull_request_template.md # PR checklist template
└── frontend
    ├── public
    │   ├── favicon.ico
    │   └── favicon.svg
    ├── src
    │   ├── assets
    │   │   ├── about/           # About-section images and sprites
    │   │   └── hero/            # Hero-section images
    │   ├── components
    │   │   └── Welcome.astro    # Starter welcome component
    │   ├── layouts
    │   │   └── Layout.astro     # Base HTML layout
    │   └── pages
    │       └── index.astro      # Home page
    ├── astro.config.mjs
    ├── package.json
    └── tsconfig.json
```

### Detailed Overview

- **`.github`**: GitHub templates for PRs and section-by-section website issues.

- **`frontend`**: The Astro website app.

  - **`public`**: Static files served as-is (favicons, etc.).

  - **`src/assets`**: Images and media used on the site.

    - `about/`: Assets for the about section (sprites, sand, footsteps, etc.).
    - `hero/`: Assets for the hero section (beaver mascot, sky background, etc.).

  - **`src/components`**: Reusable Astro components.

    - `Welcome.astro`: Current starter welcome UI on the homepage.

  - **`src/layouts`**: Page layouts.

    - `Layout.astro`: Base HTML structure shared by pages.

  - **`src/pages`**: Astro pages (file-based routing).

    - `index.astro`: The homepage.

## Scripts Overview

Run these from the `frontend/` directory:

- **`dev`**: Start the development server.
- **`build`**: Build the site for production (output goes to `frontend/dist/`).
- **`preview`**: Preview the production build locally.
- **`astro`**: Run Astro CLI commands (for example `npm run astro -- --help`).

## Technologies Used

- **Astro**: Static site framework.
- **TypeScript**: Typed JavaScript (strict Astro TS config).
- **More to come.**
