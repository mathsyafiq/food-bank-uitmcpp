# Moving the system to another Google account

The system moved from the UiTM account to the food bank's own Gmail account, **foodbankuitmcpp@gmail.com**, on 3 December 2026 (decision 42). This page records how, what is left to do, and how to repeat it if the system ever moves again (for example to an account UiTM provides).

## Why

UiTM's Google admin blocked Apps Script web apps that are open to "Anyone". The student app and the staff page both call the API, and students do not sign in, so the API must be open to anyone. The UiTM deployment kept answering, but no new version could go live. A Gmail account has no such block.

## What moved and what did not

| Part | After the move |
|---|---|
| Google Sheet (all tabs and history) | A copy owned by the food bank Gmail. The UiTM copy is the old one. |
| Apps Script code | Pushed with clasp to the script attached to the new Sheet. `.clasp.json` (not in git) holds its Script ID. |
| API link | New deployment, listed in `tools/deploy-ids.json`; the app reads it from `web/config.js`. |
| Student key (`STUDENT_HMAC_KEY`) | Copied by hand from the old project's Script Properties. The Setup page warns admins if it does not match the student list. |
| Staff sign-in key (`STAFF_PASS_KEY`) | Made new by the script on first use. Anyone signed in before the move signs in again. |
| Scheduled jobs | Installed in the new project by `setup`. |
| Student app address, QR posters, barcode labels | Unchanged. |
| Pantry devices | Unchanged: their keys are in the Devices tab, which was copied. Reload the page twice after the move. |
| Staff sign-in | Emailed code on the staff page only. A Gmail account cannot have the UiTM-only staff link. |
| Alert emails | Sent from the food bank Gmail: at most 100 recipients a day. Alerts keep 20 for sign-in codes and wait otherwise. |

## Left to do after the switch

1. **Sign in to the staff page** (https://mathsyafiq.github.io/food-bank-uitmcpp/staff/) with your UiTM email. You get a code from the food bank Gmail (check spam). On **Setup**, there must be no red "student key does not match" warning.
2. **Staff tab:** add foodbankuitmcpp@gmail.com as an admin, and each helper's Gmail.
3. **Pantry devices:** reload the student app twice on each one, then open **Sync status** and check nothing is waiting.
4. **Old UiTM Sheet:**
   - On the **Locations** tab, untick **active** for every pantry. A phone still running the old app for one more visit is then refused ("Pantry not recognised", and a reload fixes it) instead of saving the visit in the old Sheet.
   - On the **Staff** tab, untick **active** for everyone. The old UiTM-only staff link still opens, but it works on the old Sheet; with no active staff it lets no one in.
5. **Old UiTM Apps Script project:** open **Triggers** (the clock icon) and delete every trigger, so it stops sending stock alerts from old data.
6. **Namelist:** to re-import next semester, share the namelist Sheet with the food bank Gmail, or upload it to that account's Drive.
7. **UiTM policy:** student IDs and names now live outside UiTM. Confirm with UiTM's data protection contact or HEP that this is acceptable (`docs/DATA-POLICY.md`).
8. **The account:** keep 2-Step Verification on, a recovery email the unit controls, and the password with the unit, so the account passes from committee to committee.
9. **Old Sheet:** keep it locked as a backup for a few weeks, then delete it under UiTM's rules. Run nothing in it.

## Repeating the move

1. Sync every pantry device and close the pantry; visits made in the old system after the copy are not carried over.
2. In the new account, open a copy of the Sheet (File > Make a copy). The attached script comes with it. If sharing across accounts is blocked, download the Sheet as Excel, upload it to the new account, and push the code with clasp instead.
3. Turn on the Apps Script API for the new account: https://script.google.com/home/usersettings.
4. Copy `STUDENT_HMAC_KEY` from the old project (Project Settings > Script Properties) into the new one, exactly. Never paste it into chat, email or the repo.
5. In the new Apps Script editor, open `backend/setup`, choose `setup`, click Run and allow the permissions.
6. On the developer's computer: `clasp login` as the new account, put the new Script ID in `.clasp.json`, then:
   - `clasp push --force`
   - `clasp create-version "API"` and `clasp create-deployment -V <version> -d API`
   - put the new deployment ID in `tools/deploy-ids.json` and the new `…/exec` link in `web/config.js` (`apiUrl`)
   - check the new API answers (`{"action":"ping"}`), then push to GitHub.
7. Do the "Left to do" list above for the old account.

After this, `npm run deploy` updates the API as before.
