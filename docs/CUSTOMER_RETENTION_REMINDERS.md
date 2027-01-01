---
phms_version: "0.1"
type: "operations"
title: "Customer Retention and Revisit Reminders"
status: "active"
updated_at: "2027-01-02"
---

# Customer Retention & Revisit Reminders

## Scope

This feature adds free-first customer follow-up workflows to Washing Centre Manager.

- A 7-day post-visit reminder after a completed wash.
- A 30-day inactive-customer reminder after the latest completed wash.
- An hourly Supabase Cron job that materializes due reminders.
- Shared reminders for the workspace owner and manager.
- WhatsApp click-to-chat and native SMS composer with pre-filled text.
- Explicit contacted, snoozed and skipped actions.
- Customer-level pause/enable preference.
- An audit event for reminder creation and status transitions.
- A once-per-day in-app alert when due reminders exist.

Customer messages are **not sent automatically**. The owner or manager must review and press Send in WhatsApp/SMS. Do not describe click-to-chat as automatic delivery.

## Reminder calculation

The database processor uses the latest completed, non-deleted wash for each customer. It resolves the customer from wash_records.customer_id, falling back to the linked vehicle's customer_id.

- post_visit: completed_at + 7 days
- inactive: completed_at + 30 days

A later completed wash cancels pending reminders tied to the previous wash. A unique constraint prevents duplicate reminders when the hourly job runs more than once. The processor also seeds reminders for existing completed wash history when the migration is applied.

The scheduler runs hourly at minute 15, so a newly due reminder is normally materialized within about one hour. The schedule uses UTC and does not depend on the centre's local timezone.

## Database objects

- customer_reminder_preferences: enabled/paused state, preferred channel and opt-out metadata.
- customer_reminders: scheduled reminder and lifecycle state.
- customer_reminder_events: append-only audit events.
- wcm_has_workspace_access(uuid): Clerk-JWT workspace membership check used by RLS.
- process_customer_reminders(): privileged database-side processor.
- log_customer_reminder_event(): database audit trigger.

The mobile app cannot create arbitrary reminder rows. It can read reminders and update only lifecycle columns. Reminder events are written by a database trigger.

## Mobile workflow

Open **More → Customer reminders**.

- Due: reminders ready for action.
- Upcoming: scheduled and snoozed reminders.
- History: contacted and skipped reminders.
- All: all non-cancelled reminders.

WhatsApp opens wa.me with a pre-filled message. SMS opens the device SMS composer. Opening either app does not mark a reminder contacted; the user must return to WCM and explicitly mark it contacted. This avoids false delivery records.

Customer history includes the last completed visit, completed visit count, active reminder count and pause/enable control.

The app checks for due reminders on launch and foreground, and shows one in-app alert per workspace per day. This is **not an OS push notification** and will not appear while the app is closed.

## Free-tier and delivery boundaries

- Reminder calculation and scheduling are database-side.
- No paid SMS gateway or WhatsApp Business API is integrated.
- WhatsApp/SMS delivery is manual and subject to the customer's own app/carrier.
- No Expo push token registration or remote push delivery is included in this implementation.
- Do not add unofficial background WhatsApp/SMS automation.

## Deployment

1. Review the migration against the target Supabase project.
2. Apply 20261229190000_customer_retention_reminders.sql to the **development** Supabase project first.
3. Confirm pg_cron is available and verify the wcm-process-customer-reminders row in cron.job.
4. Verify that the initial seed populated expected reminders.
5. Test with owner and manager accounts.
6. Only after development validation, apply the same migration to production.
7. Never copy development customer data into production or vice versa.

The migration schedules the database job. It does not require a mobile service-role key or an Edge Function secret.

## Manual verification checklist

### Scheduling

- Completed wash creates one 7-day and one 30-day reminder after the processor runs.
- Pending, in-progress and cancelled washes do not create reminders.
- Existing completed washes are seeded during migration.
- Re-running process_customer_reminders() does not duplicate records.
- A newer completed wash cancels older pending/due/snoozed reminders.
- A wash moved out of completed status or soft-deleted cancels its active reminders.
- Customers without a phone number still appear, but messaging actions are unavailable.

### Lifecycle

- Mark contacted stores timestamp, current Clerk user ID and channel.
- Snooze stores a date three days ahead; the next hourly job makes it due again.
- Skip moves the reminder to history.
- Customer pause hides reminders and prevents new reminders from being generated.
- Re-enable restores eligibility for future processor runs.
- Customer archive hides reminders from the active follow-up list.

### Security

- Owner and manager can see the same workspace reminders.
- A user outside the workspace cannot read or mutate reminders.
- Reminder inserts are restricted to the database processor.
- Client updates cannot change workspace/customer/wash identifiers.
- Event rows are readable by workspace members and written by the database trigger.
- Cross-workspace customer/preference references are rejected by RLS.

### Device

- WhatsApp link contains the normalized phone and encoded message.
- SMS composer opens with the phone and encoded message.
- Returning to WCM does not automatically mark a message sent.
- The due alert appears at most once per workspace per day while the app is opened.
- Light/dark mode, loading, empty, error and pull-to-refresh states work.
