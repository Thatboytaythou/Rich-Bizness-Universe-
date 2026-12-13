# Rich Bizness Universe

Play or sign in at [rich-bizness.com](https://rich-bizness.com). GitHub `main` is the source for production; a commit on `main` is not necessarily live yet.

## Find the right code

| Path | What it owns |
| --- | --- |
| `apps/web/` | The current site: page entries, Rich ID, Avatar Studio and Lobby, section controllers, and all 28 compiled game entries. The current sign-in entry is `apps/web/tap-in.html`. |
| `packages/config/` | Shared app routes and game catalog used by the build and navigation. |
| `api/`, `supabase/` | Server routes and database contracts. A code deployment does not apply or verify production database migrations. |
| `images/`, `assets/` | Original artwork and material sources used by the build. Some paths remain for compatibility. |
| `scripts/`, `verification/`, `.github/workflows/` | Build and release checks, including isolated database and payment fixtures. |
| `games/`, `src/` | Historical and shared sources; some registries and schemas are still checked or imported. The root `tap-in.html` is a legacy source, not a Vite entry. The dated `.vercel-redeploy-…txt` file is a historical deployment note, not active configuration. |

Start with [V1 Foundation](V1-FOUNDATION.md) and the [completion tracker](docs/V1-COMPLETION-TRACKER.md) before changing shared routes or locked systems.

## Build and release

- Use Node 24 and `npm ci`. Use `.env.example` as a reference, with approved development values. Never commit credentials.
- `npm run dev` serves the app. `npm run build` runs the validation and compiler, builds `apps/web/dist`, and verifies its output.
- Use the existing checks for the exact commit on `main`. Verify the corresponding Vercel Production build is ready, then verify both custom domains point to the approved deployment after any promotion. A green build by itself does not prove the public domain switched.
- Check production Supabase migration receipts separately when a change depends on a new database contract. Stripe sandbox evidence does not activate live checkout.

A GitHub folder date is its last change, not the age of the deployed site. Neither a new Preview nor a GitHub Release is required for a Vercel production cutover.
