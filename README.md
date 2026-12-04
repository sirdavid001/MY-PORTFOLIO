# MY-PORTFOLIO

Portfolio site for Chinedu David, built with React, Vite, and Tailwind CSS.

## Development

```bash
npm install
npm run dev
```

Use `npm run dev:cloudflare` to run the built site and its API routes in the local Cloudflare Workers runtime.

## Production build

```bash
npm run build
npm run preview
```

The build prerenders Home, Projects, Contact, and the static 404 page.

## Project structure

```text
api/              Shared request handlers and API helpers
cloudflare/       Cloudflare Workers entry point
public/           Static public assets
shared/           Code shared by the frontend and API routes
shared/cv/        CV profile data plus CV document builders
src/              React application source
src/components/   Reusable UI and layout components
src/hooks/        React hooks
src/pages/        Route-level page components
```

## Cloudflare Workers

```bash
npx wrangler login
npm run deploy:cloudflare
```

Wrangler deploys the prerendered pages and API routes together. Requests to `sirdavid.site` and `www.sirdavid.site` reach the Worker through Cloudflare-proxied DNS records and the routes in `wrangler.jsonc`. The deployment also has a `workers.dev` address. The frontend-only preview remains available with `npm run preview`.

## Environment variables

Use `.env.example` as the template for an ignored `.dev.vars` file during local Worker development.

The Worker uses the native `EMAIL` binding to send contact requests and CV attachments from `portfolio@notify.sirdavid.site`. The sending subdomain is configured in Cloudflare Email Service. The sender variable and binding allowlist are set in `wrangler.jsonc`. The contact form opens a prepared email if delivery fails. Wrangler simulates sends in local development.

On the Workers Free plan, Email Service only delivers to verified destination addresses. Contact requests go to your own inbox, so they work once that inbox is verified; emailing the CV to visitors needs the Workers Paid plan.

Set production values with `npx wrangler secret put <NAME>`. `keep_vars` in `wrangler.jsonc` keeps variables set in the dashboard across deploys.

- `RESEND_API_KEY` and `RESEND_FROM_EMAIL` configure email on the legacy Vercel runtime.
- `SUPPORT_EMAIL` reply-to contact address
- `CONTACT_TO_EMAIL` inbox for project requests. Defaults to `SUPPORT_EMAIL`, then the profile email.
- `RATE_LIMIT_REDIS_REST_URL` and `RATE_LIMIT_REDIS_REST_TOKEN` for persistent API rate limiting. Vercel KV/Upstash `KV_REST_API_*` or `UPSTASH_REDIS_REST_*` names are also supported.

## Portfolio API routes

- `GET /api/cv-download` serves PDF by default. Use `?format=word` for DOCX or `?format=doc` for legacy Word-compatible HTML.
- `POST /api/send-cv`
- `POST /api/contact`
- `GET /api/location`

Country currencies use [Unicode CLDR 48.2 supplemental currency data](https://github.com/unicode-org/cldr-json/blob/48.2.0/cldr-json/cldr-core/supplemental/currencyData.json). The form shows USD if a local exchange rate is unavailable.
