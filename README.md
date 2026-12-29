# Life HQ

A Next.js personal dashboard for daily tracking, fitness, places, cars, and travel.

## Run locally

1. Use Node.js 20 or 22 (`.nvmrc` selects 20).
2. Run `npm ci`.
3. Copy `.env.example` to `.env.local` and add credentials for a new Supabase project you control.
4. Review `supabase-setup.md` and the root `supabase-*.sql` files for the database schema and feature migrations. Create your own Supabase Auth user. These files reflect the existing project's schema documentation; they are not a verified, ordered bootstrap migration set for every feature.
5. Run `npm run dev` and open http://localhost:3000.

The app requires a configured backend for sign-in and data features. Optional integrations (OpenAI, Oura, Telegram, and cron jobs) require your own credentials. Configure a random `CRON_SECRET` before enabling cron endpoints on a hosted deployment. AI helpers start disabled. Public sample configuration is in `config/habitual.public.json`; private overrides stay in the ignored `config/habitual.private.json` or `HABITUAL_PRIVATE_CONFIG` environment variable.

## Sharing this source

This is a sanitized source snapshot with a fresh Git history and no remote configured. It contains current source changes, generic configuration, and database definitions. Credentials, private configuration, local assistant settings, build caches, personal collaboration notes, historical development data, and original Git history are excluded. Names in scoring helpers and UI have been generalized to "Personal". Personal AI preferences were replaced with generic guidance; example car scores and favorites were cleared.

Generic features for health, symptoms, relationships, and substance tracking remain part of the app; their presence is not an individual's activity history. No live database content is included. Use your own backend rather than connecting this copy to someone else's account.

Run `npm run secrets:check` before sharing further changes. The check reports paths and line numbers without echoing suspected secret values. Automated scanning reduces accidental disclosure but cannot guarantee that all private information has been identified.

## Checks

- `npm run secrets:check`
- `npm run lint`
- `npx tsc --noEmit --incremental false`
