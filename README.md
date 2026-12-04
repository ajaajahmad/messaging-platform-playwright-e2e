# messaging-platform-playwright-e2e

End-to-end UI tests for a web messaging platform, written in **TypeScript** with **Playwright** using the Page Object Model.

The framework was migrated from Selenium/Java/TestNG. See [Migration Status](#migration-status) for what is still pending.

## Prerequisites

- Node.js 26+ (`nvm use` picks it up from `.nvmrc`)
- Access to the target environment (staging by default)

## Setup

```bash
git clone https://github.com/ajaajahmad/messaging-platform-playwright-e2e.git
cd messaging-platform-playwright-e2e
npm install
npx playwright install chromium
```

Create two local files, plus a third for the admin panel specs. All are gitignored, so credentials never get committed.

`config/qa.properties`: the app URL, the API host the app calls (`api_url`, required), the admin panel URL (`admin_url`, needed only by the admin specs), the official email domain the admin panel requires for new admin and sales users (`official_email_domain`, needed only by the admin write specs that create them, which skip without it), timeout in seconds, the campaign category, the SMS/WhatsApp contact list and template names the tests use, the device token the App Push send spec test-sends to (`app_push_device_token`; the send spec skips without it), and the start of the name of the contacts file it sends campaigns to (`app_push_recipients_file`, default `app_push_recipient`), a file of testing tokens uploaded once on the App Push import dialog and picked from its Existing File list (the newest match wins) with Device Token, Device Identifier and Name columns.

```properties
app_url=<app-login-url>
api_url=<api-host-the-app-calls>
admin_url=<admin-panel-url>
official_email_domain=<official-email-domain>
timeout=20
campaign_category=<campaign-category>
sms_sender_id=<sms-sender-id>
sms_list_name=<sms-contact-list>
sms_template_name=<sms-template>
waba_list_name=<whatsapp-contact-list>
waba_template_name=<whatsapp-template>
app_push_device_token=<fcm-test-device-token>
app_push_recipients_file=<uploaded-app-push-contacts-file>
password_company_words=<comma-separated-company-names>
```

`password_company_words` lists the company names the password policy refuses. The forgot-password test for that rule skips without it. Keep the names here only, never in committed files.

`e2e/test-data/userdata.json`: one or more user rows. The first row is used to log in for all tests; the login spec runs once per row.

```json
[
  {
    "username": "<username>",
    "password": "<password>",
    "mobile_last_four_digits": "<last-4-digits>",
    "one_time_password": "<otp>"
  }
]
```

`one_time_password` is the static OTP staging accepts. It is needed for any user with two-factor authentication on, and by the forgot-password spec. `mobile_last_four_digits` is the last 4 digits of the account's registered mobile number, used only by the forgot-password spec. That spec uses the first row that has both, and is skipped if none does.

`e2e/test-data/admin-userdata.json`: the admin panel account. It is kept out of `userdata.json` because the login spec logs in with every row there. The admin panel always asks for an OTP.

```json
{
  "username": "<admin-username>",
  "password": "<admin-password>",
  "one_time_password": "<admin-otp>"
}
```

`admin_url` can be the admin panel's login URL or its folder; the specs keep only the folder and reach its API under `api/v1`. `npm test` runs the admin projects too, and without `admin_url` or this file they fail with a pointer to this section. Run other projects by name to skip them.

`campaign_category` defaults to `automation` when empty or missing. If the account has no category with that name, the SMS campaign spec creates it from the dropdown's Create New box, and the spec then writes the name into `qa.properties`.

`sms_sender_id` is optional. The template picker only lists templates registered under the selected sender ID, so set it to the sender of `sms_template_name`. When it's empty, the form keeps whichever sender it selects by default.

Any property can be overridden with an environment variable: `APP_URL`, `API_URL`, `ADMIN_URL`, `TIMEOUT_SECONDS`, `CAMPAIGN_CATEGORY`, `SMS_SENDER_ID`, `SMS_LIST_NAME`, `SMS_TEMPLATE_NAME`, `WABA_LIST_NAME`, `WABA_TEMPLATE_NAME`, `APP_PUSH_DEVICE_TOKEN`, `APP_PUSH_RECIPIENTS_FILE`.

## Running Tests

```bash
npm test                    # all specs, headless
npm run test:headed         # all specs, with the browser window open
npm run test:sms-campaign   # SMS campaign spec only
npm run test:app-push-send  # App Push send spec: pushes for real (on demand only)
npm run test:password-reset # change the account password (on demand only)
npm run test:password-policy # password policy on the reset and change-password APIs; may change the account password (on demand only)
npm run test:admin          # admin panel specs only
npm run test:admin-write    # admin write specs: Create and Update User and the Admin group, headed (creates records; on demand only)
npm run test:ui             # Playwright UI mode
npm run typecheck           # TypeScript check, no browser
```

Tests run in Chromium, headless by default. Set `HEADED=1` (or use `npm run test:headed`) to watch the browser; headed runs fill the maximised window. `CI` does not affect headless mode; it sets retries, the worker count and `forbidOnly`.

Login happens once and the access token is reused across runs. `auth-setup` reuses the session saved in `artifacts/.auth/` while its token cookie has at least 15 minutes left and the API accepts the token, and logs in otherwise. The browser drops the cookie an hour after login, even though the API may still accept the token, and a password reset revokes the token. `chromium` then runs every other spec with that saved session. Specs that call the API directly use the `api` fixture, which sends the saved token as a Bearer header, e.g. `await api.get('/api/v1/settings')`.

The `login` project (the login and forgot-password specs) runs alongside, from a clean browser. Those specs log in because that is what they test, and staging keeps other sessions alive when they log out.

The admin panel has three projects of its own, set up the same way. `admin-auth-setup` saves and reuses the admin session in separate files under `artifacts/.auth/`, with the same 15-minute rule; the admin cookie lasts two hours, and the admin API takes the token without a Bearer prefix. `admin` runs the admin specs with that session, and `admin-login` signs in and out from a clean browser.

> **Note:** the admin specs are read-only, because admin changes reach every account on staging. They open, read and search, and never create, edit, delete or approve anything, or run a forgot or change password flow for the admin user. The negative login cases use a made-up username, so repeated runs can't lock the shared admin account; each run signs in for real twice (the login test and the credential check, which scans every login response and the browser storage for the password, OTP or a password hash) and stops once at the OTP step, plus once more when the saved admin session has expired.

> **Caution:** the exceptions are Users > Create User, the edit page of the users those specs created, and the Admin group's records of the specs' own (next note), the only admin writes the specs may make. Their specs live in `specs/admin/write/` and run only in the `admin-write` project, which exists with `ADMIN_WRITE=1` (`npm run test:admin-write`, headed). Each run creates two permanent users named `qa_auto_<timestamp>` with `example.com` emails under the Compiled Test organization: one plain, after which the same username is tried again to check it is refused, and one with SMPP enabled. The SMPP account allows binds only from `192.0.2.10`, a documentation-only address, so nothing real can connect with it. The update spec then edits the newest `qa_auto_` user made before it started (company and full name, state, city, zip code, address and session timeout); it never touches mobile or email, which the Approval page queues for approval. Nothing is deleted afterwards, because deleting users is outside what the specs may do.

> **Caution:** the Admin group's write specs (`specs/admin/write/roles.spec.ts`, `admin-users.spec.ts` and `sales-users.spec.ts`, same project) write only to records of their own. The roles spec creates `QA Auto Role <stamp>`, renames it and deletes it each run, and changes the permissions and the first notification feature of one permanent `QA Auto Permission Role`: a role that has held a permission can't be cleared back to none or deleted, so that role is reused rather than created per run. The admin users spec creates one permanent admin user per run, `qa_auto_<stamp>@<official_email_domain>`, Inactive and expiring a month later, holding the permanent `QA Auto Admin User Role`, which has no permissions; it then edits that user's details, gives it the View Roles permission, and switches a notification feature on and off. The sales users spec creates one permanent sales user per run the same way, Inactive, with only Technical Account Manager ticked, and edits its name and team. Admin and sales users can't be deleted. The read-only Admin group specs abort every request that would change data, so their clicks on Save, Update, Submit and the delete confirmation reach nothing.

> **Note:** the sender ID and template lifecycle specs create, edit and delete real records on staging. Each test removes everything it created through the API afterwards, even when it fails, and test records are named `QAT...` (sender IDs) and `qa_auto_...` (templates).

> **Note:** the App Push form specs save one hidden draft campaign per run (the Create Campaign button saves it at once; drafts are not listed) and upload a small CSV of `app_push_device_token` rows per test, written to `artifacts/app-push/`. They abort every Test Now and send or schedule request, so nothing is pushed. The Configurations specs never configure an integration.

> **Caution:** `npm run test:app-push-send` (`APP_PUSH_SEND=1`) pushes for real, so every token involved must be a testing token: one Test Now to `app_push_device_token` and one campaign named `qa_auto_push_<stamp>` to every contact of the `app_push_recipients_file` file per run, charged to the account's balance. Its expected counts come from the file's preview. It also schedules `qa_auto_push_scheduled_<stamp>` for the next day and deletes it again; after every test it also deletes that campaign through the API if it is still there, so a failed run leaves nothing to go out. Retries are off so a failure can't push twice. Without the flag the spec is skipped.

> **Note:** the SMS campaign spec clicks **Send Now**, so every run creates a campaign on staging. Staging uses a fake SMS setup, so no real messages are delivered. Retries are disabled for this spec so a failure can't create a duplicate campaign.

> **Caution:** `npm run test:password-reset` changes the password of the forgot-password account, which is also the account all tests log in with. It never runs as part of `npm test`, because the reset revokes every token, including the saved one. Run it on its own, not while other tests are running. The spec generates a fresh 16-character password that meets the password policy, resets it through forgot password, and logs in with it. Only after that login succeeds does it write the new password into `userdata.json` and save the new session, so the next run reuses that token instead of logging in.
>
> Just before clicking Reset, the new password is saved to `e2e/test-data/pending-password.json` (gitignored). If any later step fails, `userdata.json` is left unchanged and the pending file stays, because staging may already have accepted the new password. The next reset then stops until you log in with the pending password, copy it into `userdata.json` if it works, and delete the file.
>
> Since 2026-12-04 the reset screen shows a checklist of every rule while New Password has focus and refuses a password that breaks one with an "Unable to reset password" alert, sending nothing. Since that evening both fields stop at 64 characters, so a longer password is cut rather than refused; only rules it can't check, such as the username, reach the server, whose refusal shows in the same banner. On 2026-12-04 a reset was refused with "The entered OTP is invalid" while another worker requested an OTP for the same account, so run the login project's reset specs one worker at a time (`--workers=1`).

> The forgot-password negative specs never change the password: each one checks that staging refused the password it submitted, and if staging ever accepts one, the test writes that password into `userdata.json` before failing, so later runs can still log in. They request 51 OTPs per run to the account's registered mobile, the reset-screen spec (screen-reader and phone-width checks) 4 more, the login specs trigger 2FA OTPs too, and the reset requests one more.

> **Caution:** `npm run test:password-policy` (`PASSWORD_POLICY=1`) calls the reset API directly with passwords the policy must refuse, to check the server enforces every rule without the browser: length, character types, restricted characters, an empty password, the reset token, and the username or email ID in the password. A password the server wrongly accepts really becomes the account's password and revokes every token, so the test writes it into `userdata.json` before failing, and the project runs only on demand, on its own. It also checks a mismatched confirm password and small variations of the current password. The server accepted both until 2026-12-04, and if that regresses, each such check changes the real password, which the test then writes into `userdata.json`. It also calls Settings > Password's change-password API with the account's current password and the same refused passwords, plus a missing or wrong current password, the current password again, and small variations of it, which this API does refuse. The project runs one test at a time, because each file reads the current password from `userdata.json`.

> **Caution:** Settings > Password (`specs/settings/`) runs in the shared suite, so it must never change the password. Every change request is aborted at the browser context with service workers blocked (on 2026-12-03 the app's service worker carried a save past a page-level route and changed the real password), and Save is only sent with a made-up current password. What the server does with a change is checked by `test:password-policy` instead.
>
> The `login` project's credential-exposure spec checks that login and reset keep the password and OTP out of API responses, URLs, browser storage and cookies, and that no token or session exists between the password and OTP steps. It submits only a password the server refuses, so it never changes the password.

## Reports and Debugging

Output goes to `artifacts/` (gitignored):

- `artifacts/playwright-report/`: HTML report. Open it with `npx playwright show-report artifacts/playwright-report`.
- `artifacts/test-results/`: screenshots, videos, and traces for failed tests. Open a trace with `npx playwright show-trace <path-to-trace.zip>`.

## Project Structure

```text
config/            runtime configuration (qa.properties is local only)
e2e/
  auth/            login setup that saves reusable auth state
  fixtures/        Playwright fixtures that provide page objects (admin-fixtures.ts for the admin panel)
  pages/           page objects by UI area (login, dashboard, sms, app-push, reports, users, admin) and shared components
  specs/           test specs (specs/admin/ for the admin panel)
  test-data/       local test data (real files are gitignored)
  utils/           config, auth state, test data, passwords, dates, XPath helpers
playwright.config.ts
```

## Migration Status

Ported so far: login (valid login and logout, field validation, password visibility, Enter to submit, 2FA wrong OTP and cancel, session redirects), forgot password (field validation, OTP checks, password policy, cancel on each screen, and an on-demand real reset), dashboard (tabs, currency balance, carousels, header menus, Settings pages, side navigation), SMS sender IDs and templates (list, search, page size, form validation, cancel, and create, edit and delete with duplicate and format checks), SMS campaigns (list, search, page size, create-form validation, and sending a campaign), the SMS, WhatsApp, RCS, Truecaller and Email summary reports (every tab and view, counts, custom, monthly and yearly periods, the filter bar, and page size, each checked against the request it sends and the columns, cells and totals the API returns; WhatsApp also covers incoming messages), and the SMS, WhatsApp, RCS, Truecaller and Email advanced search (both tabs: the fields and their lists, searching by picked value, contained text, mobile number, status, tag and GUID, every view, counts, dates, and page size, checked against what Search posts and the table it builds), and the SMS, WhatsApp, RCS, Truecaller and Email Account MIS pages (both tabs: the fields and their lists including Username, searching by picked value, contained text, mobile number and status, every view, counts, dates, and page size, checked the same way). Still to migrate from the Java suite:

1. WhatsApp campaigns

Locators are still mostly XPath carried over from Selenium. For new and touched code, prefer Playwright role, label, text, and test-id locators where the app exposes them.

## Admin Panel

New coverage, not part of the Java suite: login (signing in with the OTP and out again, empty fields, an unknown username, Enter to submit, the redirect without a session), Organizations (the home page, the listing checked row by row against the API, and search), every other User Onboarding page (Contracts, Users, Teammates, Credits, Transaction History, Rule Matrix, Report Scheduler, Daily Threshold, SFTP Configurations and Approval: each opened from the side nav, with its heading, columns, row count and total checked against the API), the side navigation's groups and entries, the Admin group (Admin Users, Role Permissions and Sales Users: each list checked against the API's own column settings, rows and total, with the pager, ID sort, search, and on Admin Users the Role, Status and Expired At filters; every create and edit form's fields, defaults and Cancel; each existing record's edit page, permissions and notification features read against the API; and known staging defects pinned with `test.fail`: empty forms posted without required-field checks, Sales Users sorting only the page on screen, and Delete enabled for roles the server won't delete), Create User's SMPP Configuration without saving (the SMPP fields stay locked until Enable SMPP is ticked, ticking it unlocks them, and a save with it unticked sends no SMPP values), and, on demand, Create User (filling every required field, Cancel without saving, a real create checked on the user's edit page, a refused duplicate username, the SMPP Username and Shortcode length limits, and a create with SMPP enabled whose settings are checked on the edit page) and Update User (Cancel without saving, and an update of a test user's details checked by reopening it), and the Admin group's writes (a role created, refused as a duplicate, with bad characters and over 30 characters, renamed and deleted; a permanent role's permissions and features changed and an empty permission set refused; and an admin user and a sales user created, refused as duplicates, and edited, with two admin-user create defects pinned with `test.fail`: the create answers "Something went wrong." though it saved the user, and saves it without its Countries), and the password policy beyond the reset screen: Settings > Password (the rule list, strength and Save checks in the browser, and on demand the change-password API), Create Admin User (on demand: the server refuses one rule of each kind; the missing rule list is pinned), and the reset screen with a screen reader (rule list not described or announced, pinned) and at phone width).

## License

[MIT](LICENSE)
