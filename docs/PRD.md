---
phms_version: "0.1"
type: "prd"
title: "Product Requirements"
status: "active"
updated_at: "2027-01-02"
---

# Product Requirements

## 1. Summary

Washing Centre Manager (WCM) is an Android-first operations application for independent car wash businesses. It provides a shared workspace for managing customers, vehicles, wash services, wash records, payments, expenses, team access and customer follow-up reminders.

The product is multi-tenant. A signed-in user can belong to more than one business workspace, and each workspace owns its operational records.

## 2. Problem

Small and independent wash centres need a practical way to maintain customer and vehicle history, record each wash, track money received and outstanding balances, manage staff access, and bring customers back. WCM centralizes these workflows instead of relying on disconnected notes and informal records.

## 3. Goals and non-goals

### Goals
- Provide a mobile-first workflow suitable for day-to-day use at a wash centre.
- Keep customer, vehicle, service, wash and financial records scoped to the correct workspace.
- Support multiple workspace members with controlled roles.
- Make service pricing configurable by each workspace.
- Track payments against wash charges and prevent over-collection.
- Support customer follow-ups without implying that messages are sent automatically.
- Keep authorization decisions in the database rather than trusting client-side visibility.

### Non-goals
- Automatically send WhatsApp or SMS messages.
- Process payments through a payment gateway or act as a bank/payment processor.
- Provide government registration, compliance verification or government payment services.
- Replace a full accounting, payroll or enterprise fleet-management system.
- Synchronize executable task state into project Markdown documentation.

## 4. Users and use cases

| User | Primary needs |
|---|---|
| Primary owner | Own the workspace, control high-impact ownership changes and oversee business operations. |
| Owner | Administer ordinary workspace membership and manage workspace operations. |
| Manager | Handle day-to-day wash-centre operations and permitted team workflows. |
| Viewer | Access workspace information without owner-level administration rights. |

The database remains authoritative for permissions. Exact write permissions are enforced by table policies and trusted database functions.

## 5. Functional requirements

### Workspace and identity
- Users authenticate through the dedicated Clerk application.
- Users can create a workspace; the creator becomes its primary owner.
- Users can belong to multiple workspaces and select an active workspace.
- The app restores the user's last valid workspace selection locally.
- Workspace records and memberships are protected by workspace-aware authorization.

### Team management
- Workspace roles are `owner`, `manager` and `viewer`.
- Each live workspace has exactly one primary owner.
- Owners can invite members and manage ordinary membership within the authority model.
- Only the primary owner can grant or revoke another member's owner role.
- Membership changes are performed through trusted database functions or the invitation service, not arbitrary client-side role writes.

### Customers and vehicles
- Store customer details, including name and optional phone number.
- Store vehicle details and associate vehicles with customers where available.
- Support vehicle categories used by the service catalogue.
- Preserve workspace-scoped customer and vehicle history.
- Support sequential customer and vehicle identifiers.

### Services and wash operations
- Owners manage the workspace's wash-service catalogue.
- A service can apply to supported vehicle categories and, for cars, configured size and colour variants.
- Record a wash against the selected service and retain the service name and price as a wash-time snapshot.
- Track wash states: `pending`, `in_progress`, `completed` and `cancelled`.
- Allow a wash to be associated with a customer and vehicle where the workflow supports it.
- Soft-deleted wash records can be recovered from the recycle-bin workflow.

### Payments and expenses
- Record payments against wash records using supported payment methods: cash, UPI, card or other.
- Prevent a payment from exceeding the wash's remaining balance.
- Preserve payment history; corrections use the audited reversal model rather than silently rewriting payment history.
- Record workspace expenses and expose financial summaries and outstanding balances.

### Customer retention
- Generate 7-day post-visit and 30-day inactive-customer reminders from completed wash history.
- Allow customers' reminder preferences to be paused or enabled.
- Allow workspace-specific reminder message templates.
- Support contacted, snoozed, skipped and cancelled reminder states.
- Provide manual WhatsApp and SMS handoff with prefilled text.
- Do not mark a reminder contacted merely because an external messaging app was opened.

## 6. Non-functional requirements

- **Tenant isolation:** operational records must be scoped to a workspace and protected by row-level security.
- **Authorization:** database policies and trusted functions are authoritative; client checks are only a user-experience aid.
- **Mobile usability:** primary workflows must work on Android-sized screens and respect safe areas.
- **Theme support:** the mobile app supports configured light and dark themes.
- **Data integrity:** important relationships, valid states and payment constraints are enforced in PostgreSQL.
- **Maintainability:** database changes are version-controlled as Supabase migrations.
- **Secrets:** private credentials must not be embedded in the mobile bundle or committed to the repository.

## 7. Core user journeys

1. Sign in → create or select a workspace → enter the workspace dashboard.
2. Add a customer and optionally register a vehicle.
3. Configure wash services → create a wash → update its status → record payment.
4. Review financial summaries, payments, outstanding balances and expenses.
5. Invite a team member → assign an allowed role → manage membership according to owner authority.
6. Review a due customer reminder → open WhatsApp/SMS with prepared text → send manually → return to WCM and record the contact.

## 8. Data and integrations

- Clerk provides user identity and session JWTs.
- Supabase Postgres stores application data and enforces row-level security.
- The mobile Supabase client forwards the current Clerk session token through its access-token callback.
- The web companion provides public product/legal pages and invitation-related routes.
- WhatsApp and SMS are opened through device/app handoff; WCM does not provide automated message delivery.

## 9. Risks and assumptions

| Item | Type | Impact | Mitigation / validation |
|---|---|---|---|
| Incorrect tenant scoping | Risk | Cross-business data exposure | RLS, composite workspace relationships and database authorization tests. |
| Client assumes a message was delivered | Risk | False customer-contact history | Require explicit user action to mark contacted. |
| Service catalogue changes alter old wash totals | Risk | Historical financial inconsistency | Preserve wash-time service name and price snapshots. |
| Workspace membership changes while app is open | Risk | Stale access or cached data | Refresh memberships and clear data for revoked workspaces. |
| External invitation delivery or acceptance fails | Risk | Team onboarding is interrupted | Validate invitation service and acceptance flow independently. |

## 10. Release and success measures

Release readiness is evaluated through repository CI checks, database migration and RLS tests, Expo validation, Android export/build checks, and manual verification of critical workflows. Product success should be evaluated using real operational adoption and data quality; no unsupported adoption or revenue targets are defined here.

## 11. Open questions

- Which operational and financial reports should be prioritized next?
- What explicit consent and opt-out policy should govern customer follow-up messages in each launch market?
- What ownership-transfer workflow, if any, should be supported in a future release?
