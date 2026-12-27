# Server

Supabase: accounts and the database. There are two projects, `parborne` and `parborne-dev`.

The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, both public. For the dev
server they are in `.env.local`. Without them the app has no **Account** menu item.

Set up each project by hand in its dashboard. Secrets are typed there, and nowhere else.

1. **SQL:** the workflow below runs the files of `migrations/`.
2. **Authentication → Emails → SMTP settings:** connect Scaleway Transactional Email.
3. **Authentication → Emails → Templates:** in both "Confirm sign up" and "Magic link or OTP", set
   the subject from `config.toml` and the body from `templates/code.html`. This needs step 2.
4. **Authentication → Sign In / Providers → Email:** expiry 600 seconds. Code length 6 in
   `parborne`, and 8 in `parborne-dev`, so that a code shows which project sent it.
5. **Authentication → Passkeys:** enable it, with these values. A changed Relying Party ID makes
   every passkey unusable.

| Field                      | `parborne`                 | `parborne-dev`          |
| -------------------------- | -------------------------- | ----------------------- |
| Relying Party Display Name | Parborne                   | Parborne dev            |
| Relying Party ID           | `parborne.com`             | `localhost`             |
| Relying Party Origins      | `https://app.parborne.com` | `http://localhost:5173` |

## Deploying

`.github/workflows/server.yml` applies new SQL files and deploys the functions.

- **parborne-dev:** on a push to `main`, when something the server is made of changed since the last
  deploy to `parborne`. It needs no approval, and the app does not wait for it. To try server code
  that is not on `main`, use **Actions → Deploy the server → Run workflow** and choose the branch.
  The next such push replaces it.
- **parborne:** on a push to `main`, when something the server is made of changed. It waits for the
  owner's approval, and the app is deployed only after it. A rejected or failed deploy holds the
  app back.

Set up once, by the owner, under **Settings → Environments**: `development` and `production`. Give
`production` the owner as required reviewer, and limit it to the `main` branch. In each:

| Kind     | Name                    | Value                           |
| -------- | ----------------------- | ------------------------------- |
| Secret   | `SUPABASE_ACCESS_TOKEN` | A personal access token         |
| Secret   | `SUPABASE_DB_PASSWORD`  | The project's database password |
| Variable | `SUPABASE_PROJECT_ID`   | The project's ID                |

SQL files must be safe to run again, and are never edited after they have been deployed: add a new
one. The dashboard settings above are not deployed.

## Test data

Made-up riders with races on the race courses, so that rival ghosts and boards have something in
them.

- **Without a server:** `npm run dev` with `?mock`. While signed out, a race has the test riders as
  its field. A browser without a threshold power gets one of 200 W.
- **parborne-dev:** `npm run seed` writes `dev-seed.sql`. Paste it into the SQL editor of
  `parborne-dev`. Running it again replaces the test riders. `npm run seed -- --me <e-mail>` also
  gives that account a measured threshold power of about 213 W; it needs a display name.

The SQL refuses to run unless the project is marked. Once, on `parborne-dev` **only**:

    create table public.seed_allowed ();
    alter table public.seed_allowed enable row level security;
    revoke all on public.seed_allowed from anon, authenticated;

The races of one test rider, Test Frida, have no trace, as uploads from before rival ghosts: the
upload function fills them in when a course's field is first asked for. To remove the test riders:

    delete from auth.users where email like '%@seed.invalid';

## Database functions

`course_board`, and those of `migrations/*_your_data.sql` with which a rider deletes an upload or the
account and reads their own sign-in records. They run as their owner and reach into the `auth`
schema (`users`, `sessions`, `webauthn_credentials`, `audit_log_entries`). After a deploy to
`parborne-dev`, try **Download my data** and **Delete my account** with a test account there before
approving `parborne`: a missing right only shows when a function runs.

## Functions

`functions/upload-race/main.ts` checks an uploaded race with the app's own code. `npm run server`
bundles it into `index.js`, which is deployed. It can also be deployed from your own terminal, where
you log in yourself. The login token is stored on your computer: agents must not read it.

    npm run server
    npx supabase login
    npx supabase functions deploy upload-race --project-ref <project ID> --use-api

It loads the courses from `app.parborne.com`, so a changed course counts once the app is deployed.
