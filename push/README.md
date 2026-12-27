# Notification sender

A small Cloudflare Worker that sends the prayer notifications, so they arrive
even when the site is closed. The site itself stays on Cloudflare Pages.

## Set up once

Cloudflare dashboard, Workers & Pages, Create, import this GitHub repository:

- Name: `waktusolat-push`
- Root directory: `push`
- Build command: leave empty
- Deploy command: `npx wrangler deploy`

There are no keys to copy. The Worker makes its own on first use and keeps them.
Every later push to `main` updates it automatically.

Check it at `https://waktusolatbn.com/api/push/key`: it should show a key.

## New Taqwim

Add the new months to `src/days.js` as well as `PRAYER_DATA_RANGE` in the site.

## Tests

`npm install`, then `npm test`.
