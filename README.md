<div align="center">

# FocusForest

**A focus timer that grows a pixel-art forest, one tree for every day you show up.**

[![CI](https://github.com/nabrahma/Focus-Forest/actions/workflows/ci.yml/badge.svg)](https://github.com/nabrahma/Focus-Forest/actions/workflows/ci.yml)
![React 18](https://img.shields.io/badge/React-18-2244F2)
![Express 5](https://img.shields.io/badge/Express-5-0D0D14)
![PWA](https://img.shields.io/badge/PWA-installable-84EE3E)

![The Focus page: your island of trees, Mio, and the timer booklet](docs/screens/focus.png)

</div>

Above the clouds there were once a hundred floating islands, held up by their forests. People stopped paying attention, the forests thinned, and the islands died one by one. Mio's is the last one still alive, and its trees grow on one thing only: **focused time**.

You sit down, start the timer and work. Each session grows today's tree. Each day you focus plants a new one. Over weeks your island fills with a forest that is an honest record of how often you showed up. You can build on it, visit your friends' islands and follow Mio's story as it goes.

## Contents

- [How it plays](#how-it-plays)
- [Screens](#screens)
- [Try it without an account](#try-it-without-an-account)
- [How it's built](#how-its-built)
- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [Deploying](#deploying)
- [Privacy](#privacy)

## How it plays

### Focus and grow

- **Just start:** no account needed. The first visit opens a guest island in your browser, and your first session is a 5-minute seed. **Save your island** makes an account later and brings everything along.
- **Pick a length:** Sprint 15 min, Classic 25, Deep Work 50, Flow 90, or a custom length. A break follows each session (a long one after every 4); the next session waits for you unless you turn on **Keep going after breaks**.
- **Grow a tree:** a full tree needs 4 growth, and 25 focused minutes make 1. A tree goes through 5 stages, from seed to full tree.
- **Name your task:** write what you're working on before you start. If you mark it done at the end, your tree blooms. Growth itself only ever pays for focused time, so there's nothing to gain from fibbing.
- **Stay honest, not anxious:** a session you give up doesn't count. **Deep Focus** is optional: with it on, a session wilts only if you spend more than a fifth of it in other apps or tabs. The screen stays awake while you focus, and a chime, a buzz and a notification mark the end of a session or a break. Growth you already have is never taken away.
- **Park a thought:** a stray idea mid-session goes in a little list you see at the end, so it stops nagging without breaking focus.
- **Days, streaks and rest days:** a new seed starts at your local midnight, in your own time zone. Any finished session counts the day. You bank a rest day for every 7 days in a row (up to 2, and you start with 1): a missed day spends one instead of breaking your streak, and its plot grows moss and flowers instead of a dead tree.
- **Offline:** lose the connection mid-session and the timer carries on; the session is kept on the device and sent when you're back.
- **Shortcuts:** the installed app offers Classic, Deep, Sprint and Forest from its icon, and `/?start=25&task=Essay` starts a session from a link.

### The island

- **Your forest is your island.** It holds every tree you have ever grown, in five species: oak, pine, birch, palm and maple. Today's tree is marked with a **TODAY** flag, and Mio walks about watering it.
- **Leaves:** each day's tree pays 1, 3, 5, 7 or 10 leaves by stage, plus 1 per bloom, and every chapter of the story pays more. Five chapters also leave a keepsake on your island: Grandma's chair, Sora's paper crane, a mailbox, a Driftfolk flag and a Heartwood shoot. Spending leaves never costs you trees.
- **Build mode:** spend leaves on paths, ponds, fences, flowers, lanterns, benches, a wishing well or a sky gate. Drag trees and decorations wherever you like. More land comes in rings you buy with leaves, up to 16 of them.
- **Visits:** walk around a friend's island and leave a like. The week's best islands top the **Islands** board.

### The story

- **Chapters:** Mio tells her story one chapter at a time. A chapter opens when you've grown enough days **and** finished a session since the last one, so the story is a reward for focusing, never a binge. No chapter asks for a streak, and only the prologue plays by itself: the rest wait until you ask Mio.
- **Extras:** the Story tab keeps the torn pages you've found, letters in Mio's mailbox and the names of the islands you've woken.
- **Three books, a year long:**
  - **I, The last island:** Mio, Grandma's journal and the Long Quiet.
  - **II, The Murmur:** twelve torn pages, a voice in the fog that always says "later", the Lamplighters, the Driftfolk and the Nine Rootwardens.
  - **III, The Heartwood:** the oath ("One thing, wholly. Then the next."), Mio's secret and the voyage to the Stillpoint.
- **The sky:** the dead islands drift around yours, grey, cracked and sunk in cloud. Chapters wake them one by one, and by day 365 every island is green.
- **Amagi FM:** a lofi radio generated live in your browser. Like a real station, you can only play or stop it: no skipping, no choosing.

### Together

- **Leagues:** each week you race 25 keepers at your level, from Seed to Heartwood. Points are the stages your trees reach, so a day tops out at 4 and nobody can grind past you. The top 5 move up, the bottom 5 move down.
- **Ranks:** friends and global boards rank you by full trees grown. New accounts start private.
- **Squads:** groups of up to 5 grow side by side, toward a shared Heartwood each week.
- **Keepers focusing now:** a quiet count of everyone mid-session, so you're never focusing alone.
- **Share cards:** each day's tree becomes a collectible card you can share.

## Screens

|   |   |
| --- | --- |
| ![My forest: the island with its score, leaves and stats](docs/screens/forest.png) | ![Build mode: the shop and a close-up of the island](docs/screens/build.png) |
| **My forest:** every day you've grown, your island score and leaves | **Build mode:** spend leaves, move trees and decorations |
| ![Mio introduces herself at the start of the story](docs/screens/story.png) | ![A focus session: today's sapling on its own small island](docs/screens/session.png) |
| **The story:** Mio's chapters, one at a time | **Focusing:** a quiet view with just today's tree |
| ![The Islands board, ranked by likes](docs/screens/ranks.png) | ![The Me page: stats, settings and the rarest card](docs/screens/me.png) |
| **Ranks:** league, friends, global, islands and squads | **Me:** stats, settings and your rarest card |

On a phone the panels stack under the island, and navigation moves to a bar at the bottom:

<p align="center">
  <img src="docs/screens/phone-focus.png" width="260" alt="The Focus page on a phone">
  &nbsp;&nbsp;
  <img src="docs/screens/phone-forest.png" width="260" alt="The Forest page on a phone">
</p>

## Try it without an account

Just open the app: a first visit starts a guest island in your browser, with nothing sent to a server. **Save your island** (or signing in) moves its sessions, story and buildings into an account. Guest sessions up to 14 days old come along; the server checks each one the same way it checks offline sessions.

For a full demo instead, choose **Enter dev mode** on the login page. It runs the whole app against a mock backend inside your browser, with about five months of sample data and made-up friends. Nothing is sent to a server.

Once you're in, the **DEV** button in the header can:

- grow a tree from sapling to full in under a minute;
- run the timer 90× faster or finish it at once;
- preview the sky from the start of the story to the end;
- reset the demo, which also replays the story from the prologue.

Dev mode is available when the client runs with `npm run dev`. To include it in a production build, set `VITE_ENABLE_DEV_MODE=true`.

## How it's built

```mermaid
flowchart LR
  subgraph Browser
    UI["React app (Vite, PWA)"] --> R["Canvas renderer<br/>procedural pixel art"]
    UI --> FM["Amagi FM<br/>Web Audio synth"]
  end
  UI -- "/api/v1" --> API["Express 5 API"]
  API --> AUTH["Better Auth<br/>sign-in, sessions"]
  AUTH --> DB
  API --> DB[("PostgreSQL<br/>Neon + Prisma")]
  API -. optional .-> REDIS[("Redis<br/>queues and leaderboard cache")]
  CRON["Midnight job"] --> DB
```

| Part | What it uses |
| --- | --- |
| **Client** | React 19, TypeScript, Vite, Tailwind 4, TanStack Query, Zustand, React Router. Runs in browsers from 2023 on (Safari 16.4, Chrome 111, Firefox 128). |
| **Art** | Everything is drawn in code on a palette-indexed pixel buffer: the island, trees, Mio, the clouds, the icons and the logo. The isometric renderer, Mio's pathfinding and the sky all live in `client/src/world/`. |
| **Audio** | Amagi FM synthesises chords, drums and vinyl crackle live with Web Audio. It uses no audio files, and the wall clock decides what plays, so everyone hears the same broadcast. |
| **API** | Express 5, TypeScript, Zod validation, Helmet, rate limiting |
| **Data** | PostgreSQL (Neon in production, any Postgres locally), through Prisma 7. |
| **Sign-in** | [Better Auth](https://better-auth.com), open source, running inside the API: email and password, hashed with scrypt, and sessions stored in Postgres in an httpOnly cookie. Logging out or deleting the account ends sessions at once. No third-party auth service. |
| **Jobs** | A cron finalises each user's day at their local midnight. BullMQ and Upstash Redis are optional: without Redis the API still runs and the leaderboard reads straight from Postgres. |
| **Shared rules** | `src/shared/island.ts` holds the island economy (prices, leaves, expansions, score). The API, the client and the dev mock all use the same file. |

### Repository layout

```
src/                 Express API
  routes/            auth, sessions, trees, stats, island, groups, leaderboard, timer, user
  services/          score engine, streaks, trees, islands, groups, leaderboard
  jobs/              midnight reset, leaderboard worker
  shared/island.ts   island rules, shared with the client
prisma/              schema and migrations
tests/               API unit and integration tests
client/              React app
  src/pages/         Focus, Forest, Ranks, Me, Visit, Squad, Login, Signup
  src/world/         renderer, pixel art, island builder, sky, Mio's pathfinding
  src/story/         Mio's chapters and the story save
  src/dev/           mock backend for dev mode
  tests/             Mio's walking tests
docs/screens/        the screenshots in this README
```

## Run it locally

You need **Node 22 or newer** and a **PostgreSQL** database: a local one in Docker, or a free [Neon](https://neon.com) project.

```bash
git clone https://github.com/nabrahma/Focus-Forest.git
cd Focus-Forest
npm install                 # installs the API and, as a workspace, the client
docker run -d --name ff-pg -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=ff -p 5432:5432 postgres:16-alpine
cp .env.example .env        # then set DATABASE_URL and DIRECT_URL to
                            # postgresql://postgres:dev@localhost:5432/ff
npm run db:migrate          # apply the database migrations
npm run dev                 # API on :3000, client on localhost:5173
```

The client calls the API at `/api/v1` on its own origin, and Vite proxies that to port 3000. To try only the client, run `npm run dev:client` and use dev mode: it needs no API or database.

### Environment

Every variable is described in [`.env.example`](.env.example). The main ones:

| Variable | Needed | What it's for |
| --- | --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | yes | Postgres: pooled connection and direct connection (for migrations) |
| `DATABASE_CA_CERT` | no | Only for a database whose certificate comes from its own CA (Neon's doesn't). Remote connections always use TLS and check the certificate |
| `BETTER_AUTH_SECRET` | in production | Signs session cookies. Make one with `openssl rand -base64 32`; changing it signs everyone out |
| `BETTER_AUTH_URL` | no | The API's public URL; defaults to the first `APP_URL` |
| `COOKIE_SECRET` | yes | Signs the API's other cookies |
| `APP_URL` | yes | Allowed CORS origins, comma-separated |
| `REDIS_URL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Background queues and the leaderboard cache |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | no | Web Push, so a finished session notifies a closed tab or a phone. Make a pair with `npx web-push generate-vapid-keys`. Without them the app still chimes in an open tab. |
| `VITE_API_BASE_URL` | no | Set this only if the API is on another origin |

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API and client together, with reload on change |
| `npm run build` | Generates the Prisma client, then builds the API (`dist/`) and the client (`client/dist/`) |
| `npm start` | Runs the built API |
| `npm run typecheck` | Typechecks the API and the client |
| `npm test` | API unit tests |
| `npm test --prefix client` | Mio's walking tests |
| `npm run test:integration` | API tests against a real Postgres (see below) |
| `npm run db:migrate` / `npm run db:status` | Apply migrations / show which are applied |

## Tests

- **API unit tests:** `npm test` covers the score engine, local-midnight timezones, day keys and the island rules.
- **Client tests:** `npm test --prefix client` walks Mio across islands of 1, 12, 143 and 365 days and checks that she never walks through water, buildings, fences or trees.
- **Integration tests:** these run the real API against a throwaway Postgres:

  ```bash
  docker run -d --name ff-test-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=ff -p 55432:5432 postgres:16-alpine
  DATABASE_URL=postgresql://postgres:test@localhost:55432/ff npx prisma migrate deploy
  TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/ff npm run test:integration
  ```

CI runs on every push to `main` and on every pull request. It runs the typecheck and all three test suites, checks that the migrations match `schema.prisma`, and builds the client.

## Deploying

- **API on Render:** [`render.yaml`](render.yaml) builds with `npm ci && npm run build`, applies any new migrations with `npm run db:migrate`, and checks `/health`. It makes `BETTER_AUTH_SECRET` itself on first deploy.
- **Database on Neon:** set `DATABASE_URL` to Neon's pooled connection string and `DIRECT_URL` to the direct one. The pooler takes many connections at once, so a burst of signups is fine; the unique email decides any race.
- **Client on Vercel:** [`client/vercel.json`](client/vercel.json) rewrites `/api/*` to the API, so the browser stays on one origin.
- **Migrations run on deploy.** They are additive; `migrate deploy` only runs the ones not yet applied. To run them by hand, use `npm run db:migrate` with `DATABASE_URL` and `DIRECT_URL` pointing at the production database.
- **Crash reports** from the app land in the API log as one JSON line each (`"type":"client_error"`), with no account, no IP and no query strings.

## Privacy

- New accounts are private and need you to be 13 or over.
- **Me → Download my data** gives you everything as one JSON file (`GET /api/v1/auth/export`).
- **Me → Delete account** removes the sign-in, your sessions, your picture and every row of yours (`DELETE /api/v1/auth/account`). A squad you lead passes to its longest-standing member.
- A guest island never leaves the browser until you save it; **Start over** clears it.
- Found a security problem? Please report it privately, as [SECURITY.md](SECURITY.md) explains.

The client is an installable PWA: it has a web manifest, icons and a service worker in `client/public/`.

---

<div align="center">

All art, characters and music in FocusForest are original. They are generated by the code in this repository.

</div>
