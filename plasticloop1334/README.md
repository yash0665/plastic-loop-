# PlasticLoop — Give Plastic a Second Life

A community plastic collection, recycling and waste-reduction platform. Citizens report plastic waste, verified recycling centres receive collection tasks, volunteers join clean-up campaigns, and everyone sees measured impact.

The interface uses the dark "Midnight Nature" theme, a collapsible sliding sidebar, and one dedicated page per feature.

---

## 1. What is included

| Area | What works |
| --- | --- |
| Auth | Register, sign in, sign out, email verification (Supabase), password reset, session, delete account |
| Roles | Citizen, volunteer, centre manager, administrator, with page guards and database policies |
| Reports | Category, quantity, urgency, description, map pin, up to 4 photos, unique report ID, duplicate and daily-limit checks |
| Tracking | Status timeline, details, photos, withdraw while eligible |
| Map | Leaflet + OpenStreetMap, verified centres, report pins, campaign pins, area search, near-me, distance and material filters, directions |
| Centres | Directory, manager console, availability, accepted materials, verification by admin only |
| Campaigns | Create, browse, register, cancel, attendance, collected kilograms, before/after photos |
| Volunteers | Application, preferences, approval by admin, activity list |
| Points | 10 points for an approved report, 2 points per verified kilogram, campaign points, one award per action |
| Gamification | All-time and monthly leaderboard, city leaderboard, badges, level data |
| Analytics | Reported vs collected vs recycled, monthly trend, category, area, campaign, date range, CSV and PDF (print) |
| Admin | Report moderation, assignment, users, roles, suspension, centres, campaigns, attendance, audit log |
| Notifications | In-app centre with read/unread, status, assignment, campaign, badge and volunteer messages |
| Quality | Loading states, empty states, error messages, confirmations, validation, responsive layout |

---

## 2. Run it locally

Requirements: Node.js 18 or newer.

```bash
npm install
cp .env.example .env      # leave the values empty for local mode
npm run dev
```

Open <http://127.0.0.1:5173>.

### Two data modes

1. **Local workspace (default).** No `.env` values. Data is saved in the browser with `localStorage`. The app is fully usable: reports, centres, campaigns, points, analytics and admin all work. Data stays on that device.
2. **Supabase mode.** Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`. All reads and writes then go to Postgres, and access control is enforced by Row Level Security. Restart the dev server after you change `.env`.

The first account created in a local workspace becomes the administrator, so you can add centres and moderate reports. This happens once per workspace: every later account is a citizen, and signing in never changes a role. If that setup account is deleted, no other account is promoted automatically — an existing admin can promote someone from **Admin → Members**, or you can clear this browser's site data to start a new empty workspace. This bootstrap rule exists only in the local store; in Supabase every new account is a citizen, and you promote your own account with one SQL statement (section 4).

### Test the workflows without fake data

- First account = admin. Second account = citizen (use another browser profile or a private window).
- Admin: **Admin → Centres → Add centre**. Enter a real, confirmed facility and tick *Verified*.
- Admin: assign a manager from the *Manager account* list, so that person can open **My Centre**.
- Citizen: send a report with a photo.
- Admin: **Reports → Review**. Approve it, then assign a verified centre. The citizen gets notifications.
- Centre manager: **My Centre**. Accept the task, then record the weighed quantity. The report becomes *Collected* and the impact figures update.
- Admin: **Campaigns → Registrations**. Mark attendance. Badges and points appear for the member.

No statistics, centres, campaigns or "success" messages are pre-filled. Every number is calculated from records in the database.

---

## 3. Environment variables

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
VITE_SITE_URL=https://your-site.example
```

Only the **anon** key belongs in the frontend. Never put the `service_role` key in `.env`, in the repository, or in a build.

---

## 4. Supabase setup

1. Create a project at <https://supabase.com>.
2. Open **SQL Editor** and run, in this order:
   - `supabase/migrations/0001_schema.sql`
   - `supabase/migrations/0002_rls.sql`
3. **Storage**: the SQL creates the `reports` and `avatars` buckets and their policies.
4. **Authentication → URL configuration**: set Site URL to your app URL and add `http://127.0.0.1:5173/*` plus your production URL to the redirect list.
5. **Authentication → Providers → Email**: keep email confirmation on for production.
6. Create your account in the app, then promote it once:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

7. Add the two values to `.env` and restart.

### Email notifications

The app always writes in-app notifications. For email, add a Supabase **Database Webhook** (or Edge Function) on `insert` to `public.notifications`, and send the mail with your provider (Resend, Postmark, SES and so on). Keep the provider key in the Edge Function environment, never in the frontend. When no provider is configured, the app still works and states that email is not configured.

### Backups

- Supabase runs daily backups on paid plans. Export your own copy with `supabase db dump -f backup.sql`.
- Free plan: schedule `pg_dump` with the database connection string, and store the file away from the project.
- Storage objects are separate from the database dump. Download the `reports` bucket regularly.
- Test a restore on a separate project before you rely on it.

---

## 5. Deployment

### Vercel

1. Push the repository to GitHub.
2. Import it in Vercel. Framework preset: **Vite**. Build command `npm run build`. Output directory `dist`.
3. Add the environment variables from section 3.
4. Add a rewrite so client routes work: create `vercel.json`:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

### Netlify

1. Build command `npm run build`, publish directory `dist`.
2. Add `public/_redirects` with `/*  /index.html  200`.
3. Add the same environment variables.

After deploy, add the production URL to the Supabase redirect list.

---

## 6. Project structure

```
src/
  lib/
    types.ts          Shared types and constants
    localStore.ts     Browser store (local mode) with the same shape as Postgres
    supabaseStore.ts  Supabase driver (anon key, RLS)
    store.ts          Business logic used by both drivers
    auth.tsx          Session context
    utils.ts          Formatting, validation, image compression, CSV
  components/         Layout (sliding sidebar), UI kit, centre form, map icons
  pages/              Landing, auth, dashboard, report, map, campaigns, community,
                      impact, notifications, profile, settings, admin, centre console
supabase/migrations/  Schema and RLS policy files
```

`store.ts` is the only place that changes data. Pages never call Supabase or `localStorage` directly, so both modes behave the same.

---

## 7. Security notes

- Row Level Security is on for every table (see `0002_rls.sql`).
- Members can read their own notifications, points and volunteer record. Admins read the audit log.
- A member cannot change their own role, points or suspension state: a trigger reverts those columns for non-admins.
- A centre manager cannot verify their own centre: a trigger reverts `verified` for non-admins.
- Points are written only by `award_points()` (security definer) and a unique index `(user_id, reason, ref_id)` prevents double awards.
- Uploads are compressed in the browser, limited to image MIME types and 12 MB per file, and stored with random names.
- Report pins on the public map are approximate. Volunteer email addresses are never shown on public pages.
- Hiding a button is never the only control; the database policy is the real guard.
- Rate limiting: an application rule allows 10 reports per day and blocks repeated identical reports within 30 minutes. For stronger protection, add a Supabase Edge Function rate limiter or a captcha such as Cloudflare Turnstile.

---

## 8. Known limits

- Email delivery needs a provider (section 4). Without it, notifications stay in the app.
- "PDF export" uses the browser print dialog ("Save as PDF"), so no extra library is needed.
- Local mode is single-device. Use Supabase mode for a real community.
- The map uses public OpenStreetMap tiles, which are fine for community use. For heavy traffic, use a paid tile provider and update the tile URL.

---

## 9. Scripts

```bash
npm run dev       # development server on 127.0.0.1:5173
npm run build     # type check and production build
npm run preview   # preview the build
```
