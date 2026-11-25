# Makhana Sales

A mobile-first PWA for the makhana sales team. Milestone 1 provides email/password sign-in, profile checks, and home pages for Admin and Sales Executive. Supabase RLS enforces database access.

## Local setup

Use Node.js 22.23.5 (pinned in `.nvmrc`) and npm. With nvm, `nvm install` installs the pinned Node version and `nvm use` selects it for this shell. Run `npm ci` to install dependencies from the lockfile.

The local `.env` is ignored by Git. On a fresh clone, run `cp .env.example .env` to create it. In your Supabase project's **Connect** dialog, copy the **Project URL**. In **Project Settings → API Keys → Legacy API Keys**, copy the **anon** key. Paste the values into these two lines in `.env`, immediately after each equals sign:

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Use the project's base URL and its public anon key. Vite includes both values in the browser bundle. The app expects the existing `public.profiles` table and owner-created accounts.

Run `npm run dev` to start Vite and open the URL it prints. Restart Vite after editing `.env`.

## Check and preview

- `npm run typecheck` checks the app and Vite config in TypeScript strict mode.
- `npm run lint` runs Oxlint.
- `npm run build` type-checks and creates the production app in `dist/`.
- `npm run preview` serves that build locally, including the manifest and service worker. Rebuild after changing any environment variables.

For PWA testing, open the preview URL in a regular Chrome window. In DevTools, look under **Application → Manifest** for installability errors and **Application → Service Workers** for the activated worker. Use **Install Makhana Sales** in Chrome to check that it opens as a standalone app. Once the service worker controls the page, switch it offline and reload to verify the shell still loads. Signing in or validating a profile requires a connection.

The placeholder icons are `public/pwa-192.png` and `public/pwa-512.png`. Replace each with a PNG of the same dimensions and rebuild. The 192px file also serves as the page and Apple touch icon.

## Deploy on Netlify

When ready to deploy, import the GitHub repository as a Netlify site on the Free plan and use its default `*.netlify.app` address. The included `netlify.toml` sets the build command to `npm run build`, the publish directory to `dist`, and a rewrite to serve client-side routes on refresh. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the site's build environment variables before deploying. Trigger a fresh deploy after changing those values.
