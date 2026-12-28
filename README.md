# smartcon.ge

Bilingual website. Vercel builds main with `npm run build`, serves `dist` and runs the Node function in `api/account.mjs`.

- Homepage: index.html
- Services: services/<slug>/index.html eight public URLs, plus English versions in en/services. `saxandzro-qselebi` replaced `saxandzro` and `qselebi`; `vercel.json` redirects the old addresses and `api/account.mjs` maps the old IDs in saved profiles
- Styles and client scripts: assets/smartcon/base.css, service.css, home.js and one script per service
- Footer: `tools/footer.mjs`. The build puts it in place of `<!-- footer -->` in every page and fails when a page has no marker. The service links come from each page's main menu, so change services there.
- Blog slider on the homepage and service pages (styles in `assets/smartcon/articles.css`): `tools/articles.mjs` puts it in place of `<!-- articles: slug slug -->`. It reads every article from the blog page of the same language, so a new article appears by itself; the slugs in the marker come first. Put a photo about 720px wide in `assets/smartcon/thumbs` under the same file name to keep pages light.
- Client strip: add Smartcon's own clients, with their consent, to `tools/clients.mjs` and logos to `assets/smartcon/clients`. The strip stays off the site while the list is empty. `SAMPLE_CLIENTS=1 npm run build` shows it with placeholders; never publish that build.
- Contact links: `/#contact` and `/#quote` (`/en#...` in English) open the request form on the homepage.
- Static photos, icons and fonts: see assets/smartcon and LICENSES.txt. All text uses Noto Sans, split into Georgian, Latin and lari files. Only the Smartcon wordmark differs.
- Serve `dist` to check static pages. Account actions need the server function and Workspace configuration.

## Accounts

- Visitors register with an email and password; a code sent to that email activates the account. They sign in with the email and password. The password is held only in the page until the code is confirmed. Confirming a registration for an existing email replaces its password and signs out its other sessions. Run `npm test` for offline tests with simulated Google services.
- The private Accounts sheet stores email, name, services, creation and last login timestamps, user ID and session hashes in columns A–G. Column H holds the optional salted PBKDF2-SHA256 verifier, column I the phone number and column J the time it was verified, and column K the role. Keep that order and restrict access to the owner.
- The API still accepts the older code-only sign-in (`send`, `verify`, `createPassword`), which the pages no longer offer. Password changes require a dedicated recovery code. Recovery invalidates all sessions for that account. Passwords need at least six characters. Password sign-in allows eight attempts per email and 30 per source per 15 minutes.
- The Apps Script project "Smartcon Accounts" in the info@smartcon.ge Drive uses `workspace/Code.gs`. For a new spreadsheet, add an `Accounts` tab and run `setup` once in the script editor. Its deployed copy has the spreadsheet ID and SHA-256 hexadecimal digest of the random server key in place of the two placeholders. Deploy as the owner, info@smartcon.ge. Only requests carrying the server key are processed.
- Vercel production secrets are `SMARTCON_WORKSPACE_URL` (the Google web app /exec URL) and `SMARTCON_WORKSPACE_KEY` (a random 32-byte key encoded as 64 hex characters). Keep these out of client assets, logs and version control. Update the existing Google deployment when the script changes.
- Codes last 10 minutes with five attempts. Resends have a 60-second cooldown. Hourly send limits are five per email, 15 per source and 75 in total, subject to the Workspace mail quota. A user can have 20 active sessions. Each lasts 400 days, the browser maximum, and renews when the visitor uses the account or chat, so they stay signed in until they sign out.

The photography and example projects are illustrative. Calculators provide preliminary estimates.

The older tools/build.py generator and assets/site.* belong to the previous design. Do not run that generator over these pages.

## Quote and call-back requests

- The homepage dialog and the form on each service page share `assets/smartcon/request.js`. It posts to `/api/account` with the action `request`. The page says the request was received only after the server confirms that it is stored.
- The Apps Script writes each request to the `Requests` tab first, then emails info@smartcon.ge. The tab is created on the first request. An empty last column means the email has not gone out yet. Keep the first ten columns in place; add notes to the right of them.
- `retryRequests` sends waiting requests. In the script editor of info@smartcon.ge, add one time-driven trigger for it: every hour. It needs no new permissions.
- Limits: 10 requests an hour per source and 200 a day in total. After 20 emails in a day, waiting requests go out together, ten per email and at most one email an hour. Requests are never emailed when 50 or fewer messages remain in the daily mail quota, which leaves room for sign-in codes.
- A hidden field catches programs that fill in every input. The same request repeated within 24 hours is stored once.
- The forms take no attachments. Visitors are asked to email drawings.
- Deploy `workspace/Code.gs` before the site, because the older script rejects the `request` action.

## Cold-room calculator

- `assets/smartcon/coldroom.js` holds the heat-load calculation. The refrigeration service pages show an approximate capacity range from the room size and product. The detailed calculator at `/account#coldroom` (`coldroom-detail.js`) opens after sign-in and needs a phone number on the account.
- The detailed calculator offers the owner's list of room temperatures: +5, 0, −2, −15, −18 and −20 °C. A product starts at the nearest one that is not warmer than it needs. A saved result with another temperature keeps it.
- Electricity: the compressor uses the daily heat load without the safety margin, divided by the unit's efficiency. Fans, defrost and lighting are added. Efficiency is the ideal one between an evaporating temperature 8° below the room and a condensing temperature 12° above the surroundings, times 0.43 down to −10 °C evaporating and falling to 0.35 at −35 °C. That matches Danfoss Optyma units rated at 32 °C (COP 2.07–2.26 at −10 °C, 0.95–1.18 at −35 °C). The figure holds for the chosen surrounding temperature, so it is not a yearly average. The page and the files compare all panel thicknesses. The cost in lari uses the business tariff for Tbilisi from the solar part of `/account#prices`. The page asks for it once after sign-in (`tariff` action), which counts as one of the account's 30 estimates a day; without an answer only the energy is shown. An engineer should confirm the assumptions.
- The gate is in the page: the formula itself is public client code. Keep prices out of these files.
- A phone number is required after registration. It is stored unverified. Column J is empty until a verification step is added, and changing the number clears it. Deploy `workspace/Code.gs` before the site, because the older script rejects the `phone` action.
- Cost estimate: signed-in accounts with a phone number can request one. `api/account.mjs` checks the inputs, reads the price list and returns item names, quantities and one rounded total (`lib/estimate.mjs`), never prices or percentages. Each account gets 30 estimates a day.
- When a needed price is empty, no listed size is big enough or the product freezes in the room, the page says an engineer will price it.
- Administrators edit prices and items at `/account#prices` (`prices.js`). An account is an administrator when column K of its row in the Accounts tab says `admin`. Only someone with access to the spreadsheet can set it, and the Apps Script checks it on every price request.
- Sandwich panels have one price for each type (wall, roof), grade (economy, standard, premium) and thickness. Customers choose the grade in the calculator, and it starts at standard. The estimate uses the smallest priced thickness of that grade that is enough: roof panels for the ceiling when they have a price, wall panels for the rest.
- Each save appends the whole list to the `Prices` tab, which is created on the first save. The last row is current. To go back, delete the rows after the wanted one. Until the first save, the empty starting list in `lib/estimate.mjs` is used.
- Sources: air changes, 10% margin, 16/18 running hours, 13° ground and the sun allowance from Heatcraft's load tables; food properties from the NZIFST tables; respiration from Kader. Stock (200 kg/m³), daily intake (10%), door factors, the fan and defrost share, and working hours are assumptions to be confirmed by an engineer. Freezer results are 5–26% above Heatcraft's selection table; chilled rooms have not been compared.

## Solar calculator

- `/account#solar` (`solar-detail.js`) opens after sign-in, like the cold-room one. `assets/smartcon/solar.js` holds the calculation, `solar-report.js` the wording and the downloaded files. Customers enter only their needs. Prices and tariffs come from the administrator.
- Output: PVGIS monthly output of 1 kWp for Tbilisi, Rustavi, Kutaisi and Batumi (south, 35°, 14% losses), read from gridpassport.com on 2026-12-28 because the PVGIS service was down. Other tilts and directions use Erbs, Collares-Pereira and Hay-Davies formulas fitted to those figures. The best tilt comes out at 34° for Tbilisi (PVGIS: 36°).
- The energy balance runs hour by hour through a week of each month with a fixed mix of clear and cloudy days. The hourly use profiles, seasons, weather mix, shade losses, row spacing, 90% battery efficiency and 1.2 panel-to-inverter ratio are assumptions to be confirmed by an engineer.
- Price and savings come from the server (`lib/solar-price.mjs`) with the same `estimate` action, daily limit and seal as the cold room. Administrators enter station prices, electricity tariffs and the 25-year assumptions in the solar part of `/account#prices`. They are saved in the same list as `{rule:'solar', id, price}`. While a needed station price is empty, the customer sees the savings and a note that an engineer will price the station.
- Money follows net billing, which applies to stations connected from 1 January 2027. The starting tariffs are the GNERC prices for 1 July 2026 to 1 January 2027 (consumer prices with VAT, surplus prices without). An emptied field returns to its starting value. The price of the band reached is used for all energy saved.
- Limit: 500 kWp, the largest micro power plant. Lifetime figures cover 25 years without discounting. The surplus price is kept constant.

## Analytics

- `assets/smartcon/analytics.js` holds the Google Analytics measurement ID and is loaded by every public page. It runs only on smartcon.ge. Add its script tag to new pages.
- Account pages leave it out: their Content-Security-Policy blocks third-party scripts.

## Signed-in cabinet

- `assets/smartcon/account.js` draws the left menu, the content and the chat after sign-in. To add a section, extend `sections` and the routes in `home()`. List only sections that work.
- Account pages carry their own copy of the public header. When the main menu changes, update `account/index.html` and `en/account/index.html` too.
- Routes are `#overview`, `#coldroom`, `#solar`, `#documents`, `#profile` and `#chat`, plus `#people` (names and positions of the employees), `#prices`, `#knowledge`, `#talks` and `#files` for administrators. A signed-in visitor without a phone number sees the phone form first.
- The consultant is called SmartAI in both languages. It is orange on every page. In the cabinet it stays beside the content from 1180px wide. On narrower screens it opens as a popup from the menu.

## Knowledge base

- Administrators write what SmartAI should know at `/account#knowledge` (`knowledge.js`). Each topic is one row in the `Knowledge` tab, created on the first save, and `workspace/Knowledge.gs` checks the role. Limits: 200 topics of 2000 characters. Rows can also be typed into the sheet.
- For each question `lib/knowledge.mjs` picks at most six fitting topics, up to 7500 bytes, by comparing words. Georgian case endings and Georgian typed in Latin letters are handled. A question in English finds a Georgian topic only through words both contain, so add English words to topics that foreign visitors need.
- The chosen topics go to OpenAI and may reach any visitor. Keep internal information out of the tab. Deploy the script before the site.

## Customer documents

- At `/account#documents` customers create projects and upload files into them. At `/account#files` an administrator sees which customer sent what. The page code is in `documents.js`, the server in `api/documents.mjs` and the storage rules in `workspace/Files.gs`.
- Files are stored in the info@smartcon.ge Drive: `Smartcon - მომხმარებლების დოკუმენტები` / customer email / project. The `Projects` and `Files` tabs of the spreadsheet record who owns what. A folder can be moved or renamed in Drive. Do not share these folders by link.
- The Apps Script checks the session and owner on every request, including each piece of a download. The Google token never leaves the script. The page holds only an encrypted ticket, valid for one file, size and session.
- Vercel accepts 4.5 MB per request, so files travel in 4 MB pieces through a Drive resumable upload. An interrupted upload continues from the last piece while the page stays open.
- Limits: 50 MB per file, 500 MB, 200 files and 30 projects per account, 1000 MB of uploads per account in 24 hours, 500 GB in total. Accepted: PDF, DWG, DXF, JPG, PNG, WEBP, HEIC, DOC, DOCX, XLS, XLSX. The server compares the first bytes with the extension. Files are always sent as downloads.
- Deleting a file or project moves it to the Drive trash, where it stays for 30 days.
- The Apps Script project needs every `.gs` file in `workspace/` and `workspace/appsscript.json`. That file lists every permission the script has, so add new ones there. `drive.file` covers only files the script created. Deploy the script before the site.

## Employees

- Employees have their own address, `staff.smartcon.ge`. It is the same Vercel project: `vercel.json` sends that host to `/work` and everything else on it to smartcon.ge, and the staff actions answer only on that host (`staffHost` in `api/account.mjs`). Sessions there are separate from the customer cabinet; the accounts are the same.
- An employee registers there with an email, password, name, phone, contract number and home address, all required, and confirms the email with a code. The registration then waits at `#work-people` for an administrator, who approves or declines it. Until then the account sees nothing. A card added in advance also gives no access before that approval.
- Administrators can open the pages of any employee from the card. That view is read-only, leaves out the chat and is logged in `History`.
- The menu: company documents, projects, tasks, calendar, materials, finances, profile and team chat. Administrators get the same sections for the whole company, and `#work-people` for registrations, cards, documents and emailed invitations.
- The sections are in `work.js`, shared parts and the employee cards in `staff.js`, the input checks in `lib/staff.mjs`, the rules in `workspace/Staff.gs` (cards, documents) and `workspace/Work.gs` (the rest). Files travel through `api/documents.mjs` like customer documents.
- Everything is in one folder of the info@smartcon.ge Drive, `Smartcon - თანამშრომლები`: a folder per employee and the spreadsheet `თანამშრომლების ბაზა` with the tabs `Employees`, `Documents`, `History`, `Projects`, `Tasks`, `Materials`, `Pay` and `Messages`. Documents for everyone are in the folder `კომპანიის დოკუმენტები`. The script creates them on first use and remembers their IDs in script properties, so they can be moved or renamed. Do not share the folder, and do not add employee data to the customer spreadsheet.
- An account belongs to an employee when its email, confirmed by a code at registration, is on an approved card with the status `active`. Setting the status to ended removes the access at once. A changed email has to be registered and approved again.
- Each device needs an emailed code once before these pages open, for administrators too. Registering on a device counts as that code. It lasts as long as the session.
- A task goes `new` → `accepted` or `declined` → `reported` → `approved` or `returned`. Changing its terms makes it `new` again. Approving a task with pay adds an expected payment. Colleagues on the same project see a task in the calendar without its pay or report.
- The card gives an employee a role. An `accountant` enters and changes everybody's pay at `#work-payroll`: salary, bonus, fine, travel and other, each with its purpose. A fine is taken off the totals. A `supplier` gets every material request at `#work-buying`, next to the plan of the project. A role adds only those rights; `work_` in `Work.gs` checks them. To add a role: the list in `lib/staff.mjs`, the select in `staff.js`, `workSections` in `work.js` and the checks in `Work.gs`.
- The card also gives two rights on top of the role. A manager has a list of the employees under them and gives them tasks at `#work-crew`, on the projects that they or these employees are on. They change, cancel and review only the tasks they gave (`Given by`), hear by email when one is accepted, declined or reported, and never see or enter pay. If an administrator changes such a task, it becomes the administrator's. The other right is to set the positions of other employees at `#work-titles`, never one's own. Otherwise only an administrator sets a position, and registration does not ask for it.
- Whoever gives a task can attach drawings and documents to it, up to 30 files per task, in the same formats as elsewhere. They are rows of the `Documents` tab with the employee `tasks` and the kind `brief`, in the Drive folder `დავალებების ფაილები`. The employee who has the task, their manager and administrators can open them, so they follow a task that goes to somebody else. Adding a file does not ask for a new answer, but sends one letter if the task was already accepted.
- A project holds its planned materials and how many days before the installation they have to be ordered, two by default. A request names the material, quantity, installation day, delivery day, time and address. It goes `requested` → `ordered` → `approved` (issued) → `received`, or `declined`. Requests over or outside the plan are marked but not blocked.
- Finances are entered as net amounts. The page only keeps a record: it pays nothing and calculates no tax.
- Chat messages go to everyone, to one colleague or to the administrators, who share one inbox. The page asks for new ones every 20 seconds while the chat is open. `staffChat` runs without the script lock, so it must stay read-only. Direct messages are hidden from others on the site, but the owner of the spreadsheet can read them.
- `History` records who added, changed, invited, uploaded, downloaded or deleted. It holds no old values.
- A card can be deleted only after its status is ended or the registration was declined. That empties its row and moves the folder to the Drive trash for 30 days. File names stay in `History`.
- Attendance (`attendance.js`, `workspace/Attendance.gs`) turns on for a project when an administrator enters its working hours. The employee presses "arrived" and "left"; the page takes a photo with the camera and reads the location once. The time is the server's. Marks are rows in one tab per month, `დასწრება YYYY-MM`, and are only ever added. Photos are in the employee's own Drive folder.
- Signs to look at: more than 200 m from the project's coordinates after the phone's stated accuracy, a phone another employee used that month, a different phone than last time, no photo or location, a mark added later with a reason (up to 7 days). A web page cannot detect an app that fakes the location.
- A missing mark is shown as "not marked". Only the project's site lead or an administrator can record presence, absence or leave, and nothing here changes the pay. The lead sees times and signs, not photos or places.
- `attendanceTick` needs a time-driven trigger in the Apps Script project, every ten minutes, added by hand under Triggers. It emails one reminder about a missing arrival and one about a missing departure, and one or two checks a day at times nobody can work out. It is silent on public holidays and at night. Employees must first confirm that they have read what is recorded.
- Limits: 50 MB per file, 200 documents and 1 GB per employee, 300 employees.
- Deploy `workspace/Code.gs`, `Files.gs`, `Staff.gs` and `Work.gs` before the site, then add the domain `staff.smartcon.ge` to the Vercel project. No new Google permission is needed.

## Saved and downloaded calculator results

- A customer can save a cold-room or solar result to one of their projects and download any result as an Excel or Word file. Saved results appear in the project at `#documents`, and administrators see them at `#files`.
- `workspace/Results.gs` keeps them in the `Results` tab: inputs, figures and estimate as JSON. Deleting a result or its project erases that JSON. Limits: 100 results per account and 60 saves in 24 hours. It uses `projects_` and `table_` from `Files.gs`, needs no extra Google permission, and has to be deployed before the site.
- `api/results.mjs` recalculates the figures from the inputs. An estimate is accepted only with the seal that the server added when it gave the price, so a page cannot save a price of its own.
- `office.js` writes the files in the browser without libraries. The font is Sylfaen, because Windows has it and it holds Georgian letters. The files show quantities and one total, never unit prices or markup, and say that the figures are preliminary.
- To add a calculator: add it to `lib/calculators.mjs` (input check and formula) and to `calculators` in `results.js` (title, main figure, report), then use `save-result.js` and `download.js` on its page.
- `assets/smartcon/report-logo.png` is the logo in the files, drawn from the site's mark at four times its printed size.

## AI consultations

- The consultant opens in place on public and account pages. Direct links to `/account#chat` or `/en/account#chat` open the same popup. The Smartcon production project on Vercel needs a sensitive `OPENAI_API_KEY` with Responses write access to its dedicated OpenAI project. The browser never receives this key.
- The server supplies the question and up to five recent complete turns in the selected conversation. It does not include account metadata. The Responses request uses `store: false`. Smartcon saves successful question/answer pairs in the private Workspace spreadsheet, in the automatically created Conversations tab. Keep the tab private and preserve row order.
- Guest access uses a 24-hour browser cookie. Expired guest turns are removed on subsequent chat or guest sign-in activity. Verification transfers remaining turns to the account and clears the guest cookie. Signed-in conversations persist across sessions. The limit is 40 turns per thread.
- Daily limits reset at 00:00 UTC. Guests share six requests per source address and accounts can make 30 requests each. Employees have a monthly limit instead, see below. A guest browser gets five answers in total, counted in a signed cookie. After that `api/account.mjs` answers with `register` and calls neither the script nor the model. The Apps Script lock protects a monthly ledger in script properties. A request reserves $0.02 and settles to usage on success. Failed or ambiguous requests retain their reservations. Do not erase the cost properties during a redeploy.
- The app stops accepting new requests when a reservation would exceed $4.90 per UTC month. Keep the OpenAI project limit at $5. Review the model price constants, byte cap and output cap in `lib/consultant.mjs` together with the reservation in `workspace/Code.gs` before changing models or if rates change.
- Employees (active, approved cards; administrators excepted) have a monthly number of questions, counted from their rows in the Conversations tab, on both sites. It starts at 100 and restarts at 00:00 UTC on the first. At the limit the chat offers to ask for more, which sends one email to info@smartcon.ge. The numbers are in script properties: `ai-limit` for everybody and `ai-<account ID>` for one person's own limit, additions and request.
- `/account#talks` (`talks.js`, `workspace/Talks.gs`) shows administrators who asked, how much, about what and every answer, and sets the limits. The chat tells everyone that conversations are saved and that an administrator can read them; keep that sentence. Guest conversations still disappear after 24 hours.
- Columns E and F of the Conversations tab hold the cost and the topic of each answer. `lib/topics.mjs` picks the topic by comparing words, without the model. Rows from before 28 December 2026 have neither.
- Run `npm test` and `npm run build` before deploying. Tests use a simulated spreadsheet, email outbox and model.
