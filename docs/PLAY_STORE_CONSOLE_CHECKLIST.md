# Google Play Console — Release & Compliance Checklist

**Purpose:** Keep a running record of every Play Console declaration, permission, policy URL, reviewer instruction, and release setting required to publish Washing Centre Manager.

**Last reviewed:** 28 December 2026  
**App:** Washing Centre Manager  
**Production Android package:** `com.strngelabs.washingcentre`  
**Expo SDK:** 58  
**Status:** Living checklist — do not treat unchecked items as completed.

> Update this document whenever we add a native Expo module, Android permission, data collection, login flow, or user-facing capability. Re-check the generated production Android manifest before every Play Store release; app config and dependencies alone do not prove which permissions end up in the final AAB.

---

## 1. Native features and Android permissions

This section tracks features that may affect the Android manifest or Play Console declarations.

| Feature | Current implementation / evidence | Android permission or access | Play Console action | Status |
|---|---|---|---|---|
| Pick a customer's phone contact | `expo-contacts` is used in both New Customer and New Wash flows to select an individual contact. | Expected runtime contact access: `READ_CONTACTS`. Confirm the exact permission in the generated production manifest. | Declare contact access if present in the final app. Explain that access is used only when the user chooses to pick a customer contact. | Implemented; production manifest verification pending |
| Download wash exports (PDF, TXT, CSV) | Android uses the local `wcm-direct-downloads` Expo native module backed by Android MediaStore to save directly into the public Downloads collection. All three export formats have been device-tested successfully after a native rebuild. | MediaStore Downloads API (Android 10+); no folder picker and no broad storage permission. | No broad storage permission declaration should be necessary. Do not request `MANAGE_EXTERNAL_STORAGE` for this feature. | Implemented and device-tested; production AAB manifest verification pending |
| Generate PDF | `expo-print` creates a PDF which is saved by the direct Downloads native module. | No special Play Console permission expected for PDF generation or MediaStore Downloads saving. | No separate declaration expected. | Implemented; include in production AAB regression test |
| Download completion notification | `wcm-direct-downloads` creates a download notification after a successful save when Android notifications are enabled. The app requests notification permission on Android 13+ (API 33+); older Android versions do not require the runtime notification prompt. Tapping the notification opens the exported file. | `android.permission.POST_NOTIFICATIONS` on Android 13+; runtime permission request. | Declare/disclose only as required by the final merged manifest and current Play Console forms. Explain that notifications confirm completed user-requested exports. | Implemented and device-tested after native rebuild; production manifest verification pending |
| Share receipt | React Native share sheet is used for receipt sharing. | Android sharesheet / system handler; normally no broad storage permission. | No special declaration expected. | Existing feature; verify after release build |

### Permission verification procedure

Before submitting an AAB:

1. Run the production Expo config and production prebuild using the repository's documented production commands.
2. Inspect the generated Android merged manifest, not just `app.json`.
3. Record every permission present in the final manifest below.
4. Confirm each permission has a user-facing feature and a matching Play Console declaration where required.
5. Remove unused permissions. Never add broad storage access merely to save a file selected by the user.

**Final production manifest permissions (fill from generated manifest):**

- [ ] `android.permission.READ_CONTACTS` — confirm whether present and required for explicit contact selection.
- [ ] `android.permission.POST_NOTIFICATIONS` — confirm whether present; required for runtime notification permission on Android 13+.
- [ ] Other permissions: list exact permission names and why they are needed.
- [ ] Confirm `MANAGE_EXTERNAL_STORAGE` is absent.
- [ ] Confirm legacy broad storage permissions are absent unless a separately approved feature genuinely requires them.

---

## 2. App access for Google Play review

The app is an internal business operations app with provisioned accounts; it does not offer public self-service sign-up.

- [ ] Provide working reviewer credentials in **Play Console → App content → App access**.
- [ ] Provide instructions to sign in and reach the main workspace.
- [ ] Ensure reviewer credentials remain active for the entire review.
- [ ] If sign-in requires OTP, MFA, or another challenge, provide a review-safe method/instructions accepted by Play.
- [ ] Do not put production secrets, service-role keys, or unrestricted administrative credentials in this document or public source control.
- [ ] Confirm the reviewer can inspect the app without relying on a real customer's private data.

**Reviewer instructions (fill before submission):**

- Login method:
- Reviewer username/email (enter directly in Play Console, not in this repository):
- Password / access method (enter directly in Play Console):
- OTP/MFA instructions:
- Steps after sign-in:
- Demo data / workspace notes:

---

## 3. Data Safety declaration

The following is an implementation-based preparation list. The final answers must be checked against the production build, all SDK behaviour, and the actual privacy policy. Do not submit a declaration based only on this draft.

### Data the product handles

| Data type | Why the app handles it | Where / how it is used | Play Console review |
|---|---|---|---|
| Customer name | Identify customers and link them to washes | Entered by an authorized business user; stored in the app's Supabase workspace | Declare as personal info if collected/transmitted |
| Customer phone number | Contact customers and optionally populate it from a selected phone contact | A selected name/number can be saved as a customer record and synced to Supabase | Declare as phone number if collected/transmitted |
| Contact list access | Lets a user choose an individual contact rather than typing details | Permission should be requested in context; do not read or upload the entire address book | Distinguish on-device access from collection; verify exact code and SDK behaviour |
| Account identifiers / email | Authenticate provisioned business users | Clerk authentication and workspace membership | Review account / personal-info categories and SDK disclosures |
| Vehicle registration and vehicle details | Identify vehicles and retrieve their service history | Stored in the business workspace | Assess whether these fields are personal or otherwise user-linked under the current Play form |
| Wash and service records | Run the washing-centre workflow | Service, date, status, notes, price, customer/vehicle links stored in Supabase | Review app activity / other applicable categories |
| Payment records | Reconcile collections and outstanding balances | Amount, payment method, date, and reversal history; the app does not process card credentials or payments through a gateway | Declare financial information only according to the exact current Play category definitions and actual implementation |

### Data Safety questions to resolve before submission

- [ ] Confirm all data collected or shared by the app and every included SDK (Clerk, Supabase, Expo modules, and any other SDK).
- [ ] Confirm whether customer contact details are transmitted to Supabase after a user saves a selected contact.
- [ ] Confirm whether data is shared with service providers acting as processors and answer Play's sharing questions using Google's definitions.
- [ ] Confirm encryption in transit for every network destination.
- [ ] Confirm data deletion / retention behaviour, including workspace records and account removal.
- [ ] Confirm whether users can request deletion and document the process.
- [ ] Confirm whether the app contains ads. Current product intent is an operations tool, not an ad-supported consumer app; verify the actual build and SDK list before selecting “No”.
- [ ] Complete the Data Safety form only after reviewing the final production AAB and privacy policy.

**Important:** Selecting one contact and saving that customer's name/phone as a business record is different from uploading the user's full address book. The disclosure must describe the actual behaviour precisely. Never claim that no personal data is collected if customer names or phone numbers are saved to the cloud.

---

## 4. Privacy policy and user data

- [ ] Publish a public HTTPS privacy-policy page accessible without sign-in.
- [ ] Add the same policy URL in Play Console's **App content → Privacy policy** and the store listing if requested.
- [ ] Explain the app's business purpose and restricted/provisioned-user access.
- [ ] List the data types handled: account/email, customer names and phone numbers, vehicle details, wash/service records, payment amounts and methods, and any diagnostic data collected by included SDKs.
- [ ] Explain contact permission and clarify that the user selects a contact; do not imply the entire address book is uploaded unless the code actually does that.
- [ ] Identify relevant service providers (for example, Clerk for authentication and Supabase for application data) and their processing roles.
- [ ] Explain retention, security, and how a user/business can request deletion.
- [ ] Ensure the policy matches the Data Safety form and actual app behaviour.

**Privacy policy URL:**  
`[ADD PUBLIC HTTPS URL]`

**Support contact:**  
`[ADD SUPPORT EMAIL]`

**Data deletion request URL or process:**  
`[ADD PUBLIC URL OR DOCUMENTED PROCESS]`

### Account deletion

The app currently uses provisioned accounts rather than public self-service registration. Confirm the current Google Play account-deletion requirements applicable to this distribution model and the app's account creation/deletion flows.

- [ ] Determine whether an in-app account deletion path is required for this app.
- [ ] If Play requires a web deletion resource, publish a public deletion-request page and enter its URL in Play Console.
- [ ] Document how Clerk identity and associated business data are handled when access is revoked or an account is deleted.
- [ ] Do not delete shared business records or financial history without an approved retention and ownership policy.

---

## 5. Store listing and app content

- [ ] App name: **Washing Centre Manager**
- [ ] Production package: `com.strngelabs.washingcentre`
- [ ] Short description and full description accurately describe a business operations tool.
- [ ] App icon, phone screenshots, and any required graphics are current and from the production UI.
- [ ] Category selected (likely Business; confirm in Console).
- [ ] Contact email and any required developer contact details are correct.
- [ ] Content rating questionnaire completed accurately.
- [ ] Target audience / age group set accurately; this is a business operations app, not a children's app.
- [ ] Ads declaration matches the actual build.
- [ ] Countries / regions and pricing/distribution settings reviewed.
- [ ] App title, screenshots, privacy policy, and Data Safety answers are consistent.

---

## 6. Release and testing checks

- [ ] Build the **production** variant, not development or preview.
- [ ] Verify application ID is `com.strngelabs.washingcentre`.
- [ ] Verify version name and monotonically increasing Android version code.
- [ ] Verify Play App Signing configuration.
- [ ] Upload the AAB to an internal testing track first.
- [ ] Test sign-in for both authorized roles.
- [ ] Test contact permission: deny, allow, and later revoke from Android Settings.
- [ ] Test selecting one contact and saving the customer in both New Customer and New Wash flows.
- [ ] Test notification permission on Android 13+: allow, deny, and revoke from Android Settings; confirm downloads still succeed when permission is denied.
- [ ] Confirm Android 12 and below do not show an unnecessary runtime notification permission prompt.
- [ ] Test download-completion notification after PDF, TXT, and CSV exports; tap each notification and confirm the correct file opens.
- [ ] Test PDF, TXT, and CSV downloads; confirm the file appears in Downloads and opens correctly.
- [ ] Test cancelling the folder picker; no false “download complete” message should appear.
- [ ] Test sharing a receipt separately from downloading an export.
- [ ] Test light/dark theme and supported Android screen sizes.
- [ ] Review pre-launch report, crashes, ANRs, and permission warnings.
- [ ] Promote to production only after internal testing passes.

---

## 7. Change log — Play Console-impacting features

Add a row whenever a feature changes permissions, data collection, account access, or release declarations.

| Date | Feature / dependency change | Possible Play Console impact | Follow-up |
|---|---|---|---|
| 2026-12-28 | Added / included `expo-contacts` for choosing a customer's phone contact in New Customer and New Wash | Contact permission and Data Safety / privacy-policy disclosure may be affected | Feature implemented; verify generated production manifest and exact contact data flow |
| 2026-12-29 | Added Android download-completion notifications to `wcm-direct-downloads`, including Android 13+ notification permission request and tap-to-open file behaviour | `POST_NOTIFICATIONS` may be present in the final Android manifest; runtime permission handling and notification disclosure need review | Notification flow confirmed working after native rebuild; verify final production manifest and test allow/deny/revoked states |
| 2026-12-29 | Confirmed direct Downloads saving for PDF, TXT, and CSV exports on device | MediaStore Downloads API; no broad storage permission should be needed | Device test passed after native rebuild; regression-test in production AAB |
| 2026-12-28 | Added `expo-file-system` and direct Android Downloads saving through MediaStore (`wcm-direct-downloads` local Expo native module) | Public Downloads write via MediaStore; no folder picker or broad storage permission | PDF/TXT/CSV downloads subsequently device-tested successfully; verify final production manifest/AAB |

---

## 8. Rules for future changes

Whenever a developer adds a package or feature, answer these questions and update this file in the same PR:

1. Does it add or change an Android permission?
2. Does it access contacts, photos, files, location, camera, microphone, phone, or other sensitive device data?
3. Does it collect, transmit, share, or retain personal or financial data?
4. Does it add an SDK with its own data collection?
5. Does it change sign-up, login, account deletion, or reviewer access?
6. Does it require a Play Console declaration, privacy-policy update, or reviewer instruction?
7. Has the final production manifest and AAB been checked?

If any answer is yes or unknown, record the impact and leave the relevant checklist item open until verified.
