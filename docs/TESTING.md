---
phms_version: "0.1"
type: "testing"
title: "Testing and Quality"
status: "active"
updated_at: "2027-01-02"
---

# Testing and Quality

## 1. Quality objectives

Testing must protect tenant isolation, financial correctness, workspace authority and the reliability of day-to-day wash-centre workflows. A UI-only happy-path check is insufficient for changes that affect database authorization or business invariants.

## 2. Automated CI checks

The current `.github/workflows/ci.yml` workflow defines these jobs:

| Job | Coverage |
|---|---|
| TypeScript typecheck | Installs the frozen pnpm lockfile and type-checks the mobile app. |
| Supabase database tests | Starts a local Supabase stack, resets the database to apply migrations and runs database tests. |
| Expo validation and Android export | Runs Expo Doctor and exports the Android JavaScript bundle. |
| Android debug APK | Generates the native Android project and builds a debug APK. |
| Verify workspace | Verifies the required upstream job results. |

The existence of these jobs does not establish that the latest workflow run passed. Check the GitHub Actions run for the commit under review.

## 3. Local checks

```bash
pnpm install --frozen-lockfile
pnpm --filter mobile typecheck
pnpm --filter mobile exec expo-doctor
pnpm exec expo export --platform android
```

For database validation, use the repository's Supabase configuration and local Supabase CLI:

```bash
supabase start
supabase db reset
supabase test db
```

Do not run destructive database reset commands against production.

## 4. Critical authorization tests

- A user can read only workspaces where they hold membership.
- A user outside a workspace cannot read or mutate its operational records.
- A viewer cannot perform owner/manager-only writes.
- A manager cannot perform owner-only workspace and service administration.
- A secondary owner cannot promote or demote another owner.
- The primary owner cannot be demoted or removed through ordinary membership operations.
- A workspace cannot commit without exactly one primary owner.
- Revoked memberships lose access; client caches for revoked workspaces are cleared.

## 5. Critical business-rule tests

### Wash and service
- Wash status transitions preserve the allowed status set.
- Service selection is workspace-scoped and active.
- Historical wash service name and price snapshots do not change when the service catalogue changes.
- Vehicle/customer links cannot cross workspaces.
- Soft-deleted wash records are excluded from active workflows and reminder eligibility.

### Payments and expenses
- Payment amount must be greater than zero.
- A payment cannot exceed the remaining wash balance, including concurrent attempts.
- A cancelled wash cannot receive a payment.
- Payment reversal preserves the audit/history model.
- Expenses remain scoped to the active workspace.

### Customer reminders
- Only completed, non-deleted wash records produce reminders.
- A customer receives the intended 7-day and 30-day reminder types.
- Re-running the processor does not duplicate a reminder for the same wash/type.
- A newer completed wash invalidates older outstanding reminders.
- Paused or opted-out customers do not receive active follow-up prompts.
- Opening WhatsApp/SMS does not mark a reminder contacted.
- Snooze, skip, contact and cancellation transitions create the expected audit records.
- Due alerts are in-app alerts, not OS push notifications.

## 6. Manual device verification

Test on an Android device or emulator:
- Sign-in and workspace onboarding.
- Workspace switching and session changes.
- Customer, vehicle, service and wash create/edit flows.
- Payment entry and outstanding balance display.
- Team invitation acceptance and role-specific controls.
- Reminder WhatsApp/SMS handoff and manual contact recording.
- Light and dark themes.
- Loading, empty, error, offline/network interruption and retry behavior.
- Keyboard, safe-area and small-screen layouts.

## 7. Change-specific test expectations

Every pull request should state which checks were run and which were not. Database policy or migration changes require database tests. Mobile navigation, native modules and build configuration changes require relevant Expo/Android validation. Documentation-only changes should at minimum be checked for valid Markdown, correct relative links and PHMS manifest consistency.
