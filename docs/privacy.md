# Privacy notice

December 27, 2026

Parborne works without an account, and then keeps your rides and settings in your browser. This notice is mainly about the optional account.

## Who is responsible

The owner of the app, [on GitHub](https://github.com/Sebastian504/parborne). To get a copy of your account data, or to have it corrected or deleted, [open an issue](https://github.com/Sebastian504/parborne/issues) there. Issues are public, so write no personal details in it: you will be told how to continue privately. There is no button for this in the app yet.

## What an account stores

| What                                               | Why                           | Who can see it                       |
| -------------------------------------------------- | ----------------------------- | ------------------------------------ |
| Your e-mail address                                | To send you sign-in codes     | You, and the owner                   |
| Your display name                                  | For the global boards         | Every signed-in rider, and the owner |
| Passkeys: their public key, name, and dates of use | To sign you in                | You, and the owner                   |
| Sign-in records, with IP address and browser       | To run and protect the server | The owner                            |

## What an upload stores

Nothing about a ride is sent unless you press **Upload** on it, or tick **Upload my rides automatically**. That setting is off until you tick it, applies to one browser, and can be unticked at any time. Turning it off or signing out stops further uploads, but removes nothing already uploaded. You can upload every recorded ride of at least 3 minutes. Of a race the server stores:

- the power of every second, your mass, the bike you chose (with its mass, drag, and rolling values from the app's own list), the course, and the date;
- the time, par, and score that the server computes from them;
- your **heart rate** of every second, only if you tick **Upload my heart rate too**. It counts as health data, and is kept to check for cheating. You can leave it off and still upload.

Of a test effort it receives the power of every second (and your heart rate, if ticked), and keeps only the best efforts, the date, and the length. Of any other ride it receives the power of every second and the date, never your heart rate, and keeps only the best efforts, the date, and the length.

**Global boards.** A course race that ranks places you on the course's board, which every signed-in rider can see. For your best race on each course it shows your display name, place, score, time, date, bike, threshold power, and watts per kilogram, from which your weight can be worked out. A mark (▲) beside your name shows them that an upload of yours raised your threshold power in the last 30 days, without saying by how much. Nothing else of your uploads is seen by anyone but you and the owner. To be taken off a board, ask the owner.

Your fingerprint or face never leaves your device: a passkey only proves that the device checked them.

## Who handles it

- **Supabase** runs the server and the database, in a data centre in Europe. It is a company based outside the European Union, and it uses subcontractors from the United States.
- **Scaleway** (France) sends the sign-in e-mails.

The data is kept until your account is deleted. Records of e-mails and sign-ins are kept by these two for as long as their own rules say.

## What else leaves your device

- The app is served by **GitHub Pages**, which sees your IP address when you load it.
- Maps are loaded from **OpenTopoMap**, which sees which area you look at. **Map background** in the settings turns this off.

## Your browser

For the reminder to plug in your device, the app asks the browser whether it is charging. This is neither stored nor sent.

The app uses no advertising or tracking. It stores your data, and if you sign in also the sign-in token, in the browser's own storage. **Sign out** removes the token.

## Your rights

You can ask for your data, its correction, or its deletion, as above, and you can complain to your data protection authority.
