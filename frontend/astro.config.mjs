// @ts-check
import { defineConfig } from 'astro/config';
import { rm } from 'node:fs/promises';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
// Pages that exist only for local design work (`npm run dev`). They are built
// like any other page, then removed from the production output so they are
// never deployed or indexed.
const DEV_ONLY_PAGES = ['faq-preview'];
const dropDevOnlyPages = {
  name: 'drop-dev-only-pages',
  hooks: {
    'astro:build:done': async ({ dir, logger }) => {
      for (const page of DEV_ONLY_PAGES) {
        await rm(new URL(`${page}/`, dir), { recursive: true, force: true });
        logger.info(`Removed dev-only page /${page} from the build`);
      }
    },
  },
};

export default defineConfig({
  site: 'https://hackcanada.org',
  integrations: [dropDevOnlyPages],
  vite: {
    plugins: [tailwindcss()]
  }
});
