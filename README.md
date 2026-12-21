# ⚠️ WARNING: AI-GENERATED CODE ⚠️

> **This project was completely built by AI ("vibe code"). Use at your own risk. The code may contain hallucinations, bugs, or security vulnerabilities. Do not deploy to critical production environments without thorough review.**

---

# Wichteln (Secret Santa) Manager

This is a simple web application to organize **Wichteln** (also known as **Secret Santa**) for groups of friends, family, or colleagues.

## What is Wichteln?

**Wichteln** is a traditional gift exchange game. The basic principle is simple:

1. A group of people gathers (virtually or physically).
2. Each person is randomly assigned another person in the group to whom they must give a gift.
3. The assignment is usually kept secret (hence "Secret" Santa).
4. On a specific date, the gifts are exchanged.

This application automates the "drawing names from a hat" part, allowing you to organize the exchange remotely without anyone needing to be a non-participating moderator.

## How this Software Works

This application allows you to manage the entire process:

1.  **Create a Group**: An organizer creates a new Wichteln group and receives an **Admin Link** to manage it.
2.  **Add participants**: The admin adds participants and sends each person their personal link.
3.  **Draw**: Once everyone has been added, the admin clicks the "Draw" button.
4.  **Assign**: The system randomly shuffles the members and assigns each person a target.
    - _Algorithm_: It uses a circular assignment (A -> B -> C -> A) based on a shuffled list, ensuring no one draws themselves and everyone receives exactly one gift.
5.  **Reveal**: Participants check their private dashboard to see who they need to buy a gift for.
6.  **Next round** (optional): Once a group is drawn, the admin can start the next round, e.g. for the following year. This creates a new, still open group with the same participants. Before drawing, the admin can remove people, add new ones, or bring back people from earlier rounds of the series (keeping their history). The draw never lets anyone gift themselves and avoids every pair from earlier rounds. If that is impossible, it uses as few repeats as possible and picks the ones that lie furthest back. Repeats are marked in the admin views. Every round has its own admin link and new participant links; earlier rounds can no longer be redrawn once a later round exists.

### Tech Stack

- **Framework**: Nuxt 3
- **Database**: SQLite (via Drizzle ORM)
- **Style**: Minimalist CSS

## Configuration

The application is configured via environment variables:

- `SQLITE_DB_PATH`: Path to the SQLite database file (default: `sqlite.db`)
- `NUXT_ADMIN_PASSWORD`: Password for the admin overview at `/admin`. If not set, the admin overview is disabled. Use a long, random password.
- `NUXT_APP_SECRET`: Secret (at least 32 characters) used to sign OG image URLs and the admin session cookie. The Docker image generates a random one on each start if unset, which logs out admins and invalidates shared preview images after a restart, so set a fixed value in production.
- `NUXT_TRUST_PROXY_HOPS`: Number of reverse proxies in front of the app that you trust to set `X-Forwarded-For` (default: `0`). Set this to the number of proxies (typically `1`) so login rate limiting uses the real client IP. With `0`, `X-Forwarded-For` is ignored (safe default). With `0`, all clients share one rate-limit bucket (behind a proxy they all have the proxy's IP, and the Bun runtime does not expose the client's socket address), so 5 failed logins from anyone lock the admin login for everyone for 15 minutes. In addition, at most 100 failed logins per 15 minutes are allowed in total.

### Admin overview

With `NUXT_ADMIN_PASSWORD` set, `/admin` shows a password-protected list of all groups. For each group you can see its participants, who drew whom, and the participant and group admin links. The draw of a group can be adjusted there: drag a person onto another row (or pick from the list) to swap the receivers of two givers; saving is only possible once nobody would gift themselves. After 5 failed login attempts from the same IP, logins from it are blocked for 15 minutes; a session lasts 12 hours.

---

## Setup & Development

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

### Tests

```bash
# Unit tests (bun)
bun run test:unit

# Install Playwright browser (once)
bunx playwright install chromium

# E2E + API tests (builds app, then runs Playwright)
bun run test:e2e
```

Notes:
- E2E tests start two local app servers (ports 3100/3101) with isolated SQLite DB files under `test-results/`.
- To use a specific Chromium binary locally, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

### Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

### Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```
