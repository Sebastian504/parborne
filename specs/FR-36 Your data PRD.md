# Your data – PRD

Dec 27, 2026 · @You

Extends the [ride history PRD](FR-27%20Ride%20history%20PRD.md) (FR-27), the [accounts and global boards PRD](longterm-v2/FR-30%20Accounts%20and%20global%20boards%20PRD.md) (FR-30), and the [threshold progress PRD](FR-35%20Threshold%20progress%20PRD.md) (FR-35). Requirement IDs continue the numbering (FR-36, after FR-35).

**Status: implemented in 0.28 (FR-36.1 to FR-36.7). The database functions are tested against a local Postgres that imitates Supabase's `auth` schema. Not yet verified on `parborne-dev`, not tried with a real account, and the agent test of the format description is not done.**

## Overview

A rider can see, take away, and delete what Parborne holds about them, with buttons in the app, without asking anyone. This covers the rights of access, portability, and erasure under GDPR.

Goals:

- A signed-in rider downloads everything the server holds about them as one file.
- A signed-in rider deletes one upload, or the whole account.
- Any rider deletes everything the app keeps in their browser.
- A person or an AI agent can make sense of the files without reading the source code.

## Scope and non-goals

In scope:

- Export of the account data, deletion of single uploads, and deletion of the account
- Deletion of all data in this browser
- A description of the file formats
- The privacy notice

Out of scope:

- The name and contact address of the person responsible. The owner adds them later.
- Changing the e-mail address. A rider can delete the account and make a new one.
- An export of the browser's data other than the backup (☰ → Backup data), which exists
- Deleting files in the coach folder, or what a rider has sent elsewhere, for example to Strava
- Data processing agreements beyond the standard terms of Supabase and Scaleway

## Terms

| Term | Meaning |
| ---- | ------- |
| Upload | One row on the server: a race, a calibration race, a test effort, or another ride |
| Account export | The file with everything the server holds about one rider |
| Local data | What the app keeps in one browser |

## Your uploads

The **Account** dialog has **Your uploads**, a list from the server, newest first: the date, the kind, the course where there is one, the time or length, and the score where there is one. It includes uploads whose ride is no longer in this browser. A ride with two test efforts shows as two lines, each named by its length.

Each line has **Delete**. The confirmation names the upload and says:

- It is removed from the server and, for a race, from the global board. This cannot be undone.
- The server computes your threshold power from the uploads that remain, so it can fall. Without the efforts it needs, your later races get no score.
- The ride stays in this browser.

Rules:

- The server deletes the whole row, with its power and heart rate. It keeps only the upload's ride ID, so that automatic upload, on this or another device, does not send it again. The ID goes with the account.
- Withdrawing consent for heart rate, for a race already uploaded, is done by deleting that race. There is no separate removal of the heart rate. Test efforts keep no heart rate.
- Scores already computed for other uploads do not change. A ▲ that rested on the deleted upload goes.
- A rider may delete hard efforts and so keep a lower threshold power on the server. The app does not prevent that.
- The ride's result and the History show **Deleted from the server**, with **Upload**. A click uploads it again, and the server forgets the deletion.
- The home screen's steps, which depend on what the server has, follow the server after a deletion.

## Account export

**Account → Download my data** gives `parborne-account-YYYY-MM-DD.json`:

| Part | Content |
| ---- | ------- |
| Header | Format name, version, date of the export, and the address of the format description |
| Account | ID, e-mail address, display name, and dates of sign-up and last sign-in |
| Passkeys | Name, public key, and dates |
| Sign-in records | Sessions and the authentication log: dates, IP addresses, and browsers |
| Uploads | Every field of every row. A race's recording is unpacked into one power and one heart rate value per second, as are its trace and par times ([FR-37](FR-37%20Rival%20ghosts%20PRD.md)). |
| Deleted uploads | The ride IDs that the server still keeps |

- The sign-in records come from a database function that returns only the caller's own.
- If a part cannot be read, no file is made, and the dialog says why. A file is never silently incomplete.
- The records of e-mails and server requests that Supabase and Scaleway keep for themselves are not in the file. The privacy notice says so.
- The dialog says that the file holds health and weight data.

## Account deletion

**Account → Delete my account.** The dialog says what goes (the name, every upload, the board places, and the passkeys) and what stays (the data in this browser), offers **Download my data**, and asks the rider to type `DELETE`.

- A database function deletes the signed-in user, and only that user. No secret key is involved.
- Profile, uploads, deleted ride IDs, passkeys, and sessions go with the user. The user's entries in the authentication log are deleted too.
- The app then signs out and removes everything it keeps about the account in this browser, including the automatic-upload setting. A later account with the same e-mail address starts fresh.
- Another browser still signed in gets "You are signed out" at its next request.
- Passkeys stay on the rider's device or in their password manager, now useless. The dialog says so.

**Download my data** and **Delete my account** are there for every signed-in rider, also one who has not picked a display name. A rider who only asked for a code has an account too: they sign in with a code and can delete it.

## Delete local data

**☰ → Backup data → Delete all data in this browser.** It is not available while a ride runs or is paused.

It removes rides, a ride in progress, race times and boards, calibration recordings, settings, the power profile, libraries, trainer profiles, remembered devices, the remembered coach folder, and the sign-in.

- The confirmation says that this cannot be undone, offers **Download backup**, and asks for a second, explicit click.
- It says what stays: the account and uploads on the server (delete them under **Account** first), the files in the coach folder, and downloaded files.
- Other open tabs of the app must not write the data back. They reload or are asked to close.
- The app then restarts as on a first visit.

## Format description

`docs/data-format.md`, written so that an AI agent can use it on its own. It describes both the account export and the backup file: every field, its unit, and its meaning, how times are written, what a missing value means, and that the values of `local` in a backup are JSON in a string.

`npm run docs` publishes it as `data-format.md` and `data-format.html`. Both files name its address in their header. The backup's version stays 1, since a new header field breaks no reader.

A test fails when an export holds a field that the description does not name.

## Privacy notice

- It points to the buttons for access, correction (the display name), and deletion. The GitHub issues go.
- It states the legal basis: the contract for the account and uploads (Art. 6(1)(b)), explicit consent for heart rate (Art. 9(2)(a)), and legitimate interests for sign-in records (Art. 6(1)(f)).
- It says what is kept after deletion: the IDs of deleted uploads until the account goes, records at Supabase and Scaleway for as long as their rules say, and copies of the database for up to 90 days.
- It keeps the right to complain to a data protection authority.

The upload note no longer says "You cannot take an upload back yourself". It says that uploads can be deleted under **Account**.

## Functional requirements

1. **FR-36 Your data**
   1. **FR-36.1 Uploads list.** The list in the Account dialog.
   2. **FR-36.2 Delete an upload.** Server and app, including no automatic re-upload.
   3. **FR-36.3 Account export.** The database function for sign-in records, and the file.
   4. **FR-36.4 Account deletion.** The database function, and the cleanup in the browser.
   5. **FR-36.5 Delete local data.**
   6. **FR-36.6 Format description.** With the header field in the backup.
   7. **FR-36.7 Privacy notice and documentation.** Privacy notice, upload note, user guide, and README.

## Non-functional requirements

| Area | Requirement |
| ---- | ----------- |
| Security | A rider can read and delete only their own data. The app gets no right to delete from the tables directly: it goes through functions that check the caller. |
| Privacy | Nothing is downloaded or deleted without the rider's click. |
| Offline | Deleting local data works offline. The account actions need the server, and say so when it cannot be reached. |
| Accessibility | Destructive buttons are marked by their words, not by colour alone. |
| Code | TypeScript in strict mode. The building of the export and the rule for re-upload are unit-tested. |

## Technical notes

- The new database functions are `security definer` with an empty `search_path`, take the rider from `auth.uid()`, and are granted to signed-in riders only. Deletion of an upload removes the row and records its ID in one step.
- The IDs of deleted uploads get their own table, which refers to the profile with `on delete cascade`. A successful upload of the same ID removes the entry.
- The app's list of sent rides must drop a deleted ID, and automatic upload must skip it, also where a ride would go up ahead of a race (FR-35.7).
- **To verify on `parborne-dev` before building on it:** that a database function may read and delete in the `auth` schema (users, sessions, passkeys, and the authentication log), and the names of those tables. If it may not, an edge function does the work with the server's key, which is already there for uploads.

## Acceptance criteria and test plan

- [ ] The export of a rider with each kind of upload holds all of them, with readable recordings, and nothing of another rider.
- [ ] A signed-out caller of each new function gets nothing and deletes nothing.
- [ ] A rider cannot delete another rider's upload.
- [ ] A deleted race leaves the global board and the next score uses only the remaining uploads.
- [ ] With automatic upload on in two browsers, a deleted upload does not come back.
- [ ] A click on **Upload** on a deleted ride uploads it again.
- [ ] After account deletion, no table holds a row or log entry with the rider's ID or e-mail address, and the display name can be taken by someone else.
- [ ] After account deletion, signing up with the same address uploads nothing by itself.
- [ ] After deleting local data, the browser's storage holds nothing of the app's, also with a second tab open, and the app starts as on a first visit.
- [ ] Given only the format description and an export, an agent answers "what was my best 20-minute power?" correctly.

## Changes to other documents

When the feature lands: the FR-27 and FR-30 PRDs, `docs/privacy.md`, `docs/user-guide.md`, `README.md`, `RELEASE_HISTORY.md`, `package.json` (MINOR), and the status line here.

In FR-30:

- GDPR tools are no longer out of scope.
- The nightly copy (FR-30.9, not built) must forget deleted data in time. It was planned to take only new and changed rows, which never forgets. It needs a regular full copy, with copies older than 90 days removed.

## Decisions

- **Delete means delete,** although it lets a rider keep a low threshold power on the server. A rider can already hold efforts back by not uploading.
- **Sign-in records are in the export,** so the button gives a complete answer.
- **The server keeps the ID of a deleted upload,** and nothing else of it.
- **Heart rate is withdrawn by deleting the race.**
- **Requests are made with the buttons only.** A rider can only be identified by signing in, so a GitHub issue cannot be acted on.
- **The standard terms of Supabase and Scaleway** serve as the data processing agreements.
- **Database copies may forget late,** by ageing out within 90 days.

## Open questions

- [ ] Who is named as responsible, with which contact address? Until then the notice lacks what GDPR Art. 13 asks for, and a rider who cannot sign in (for example after losing their mailbox) has no way to reach anyone.
- [ ] Are the legal bases above the right ones?
