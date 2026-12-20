# smartcon.ge

Bilingual website. Vercel builds main with `npm run build`, serves `dist` and runs the Node function in `api/account.mjs`.

- Homepage: index.html
- Services: services/<slug>/index.html using the existing eight public URLs
- Styles and client scripts: assets/smartcon/base.css, service.css, home.js and one script per service
- Static photos, icons and Georgian font: see assets/smartcon and LICENSES.txt
- Serve `dist` to check static pages. Account actions need the server function and Workspace configuration.

## Accounts

- `/account` and `/en/account` share the same email-only sign-in. Run `npm test` for offline tests with simulated Google services.
- The private Accounts sheet stores email, name, services, creation and last login timestamps, user ID and session hashes in columns A–G. Keep that order and restrict access to the owner.
- The bound Apps Script uses `workspace/Code.gs`. Its deployed copy has the spreadsheet ID and SHA-256 hexadecimal digest of the random server key in place of the two placeholders. Deploy as the owner, info@smartcon.ge. Only requests carrying the server key are processed.
- Vercel production secrets are `SMARTCON_WORKSPACE_URL` (the Google web app /exec URL) and `SMARTCON_WORKSPACE_KEY` (a random 32-byte key encoded as 64 hex characters). Keep these out of client assets, logs and version control. Update the existing Google deployment when the script changes.
- Codes last 10 minutes with five attempts. Resends have a 60-second cooldown. Hourly send limits are five per email, 15 per source and 75 in total, subject to the Workspace mail quota. A user can have five active sessions, each valid for seven days.

The photography and example projects are illustrative. Calculators provide preliminary estimates. Quote forms are demos without a delivery endpoint. The service pages let visitors save a text summary locally. Attachments are not uploaded.

The older tools/build.py generator and assets/site.* belong to the previous design. Do not run that generator over these pages.
