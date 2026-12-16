# FocusForest client

The React app for FocusForest. For what the app is, how it plays and how to run the whole thing, see the [main README](../README.md).

## Commands

Run these from this folder, or from the repository root with `--prefix client`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on <http://localhost:5173>. `/api` is proxied to the API on port 3000. |
| `npm run build` | Typecheck, then a production build in `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript only |
| `npm test` | Mio's pathfinding tests (`tests/walk.test.mjs`) |

You don't need the API to work on the client: on the login page choose **Enter dev mode**. A mock backend in the browser (`src/dev/mockBackend.ts`) answers every request with sample data.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/pages/` | One file per screen: Focus, Forest, Ranks, Me, Visit, Squad, Login, Signup |
| `src/world/` | The isometric canvas renderer and all the pixel art, drawn in code. Also the island builder (`world.ts`), the dead islands in the sky (`islets.ts`), Mio's pathfinding (`walk.ts`), cards, icons and the logo. |
| `src/story/` | Mio's chapters, her small talk and the story save |
| `src/components/` | Panels, modals, the session engine, the build shop and the pixel UI pieces (`pixel/`) |
| `src/lib/lofi.ts` | Amagi FM, the lofi radio synthesised with Web Audio |
| `src/dev/` | Dev mode: the mock backend and the sky preview |
| `public/` | PWA manifest, icons and service worker |
| `tools/pixel/` | Node scripts that render sprite sheets, for checking the art |

## Environment

The client works with no variables at all, because it calls `/api/v1` on its own origin. The optional ones:

| Variable | What it's for |
| --- | --- |
| `VITE_API_BASE_URL` | Use an API on another origin |
| `VITE_ENABLE_DEV_MODE=true` | Allow dev mode in a production build |

## Deploying

`vercel.json` rewrites `/api/*` to the Render API and everything else to `index.html`.

## Art

Every sprite is drawn in code on a palette-indexed pixel buffer (`src/world/art.ts`). The canvas draws at whole-number zoom only, so pixels stay sharp on every screen.
