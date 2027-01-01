---
phms_version: "0.1"
type: "security"
title: "Security and Privacy"
status: "active"
updated_at: "2027-01-02"
---

# Security and Privacy

## 1. Security objectives

WCM stores business and customer records for multiple independent workspaces. The primary security objective is to prevent one workspace or user from accessing data outside their authorized membership and role.

The database is the authorization authority. Client-side route guards, hidden buttons and local state are not security controls.

## 2. Authentication

- Clerk authenticates users.
- The Clerk user ID is the canonical application user ID and is stored as the profile identifier.
- The mobile Supabase client forwards the current Clerk session JWT using the Supabase client's `accessToken` callback.
- Supabase Third-Party Auth validates the Clerk JWT for database access.
- The app must not authorize users from Clerk `user_metadata` or other client-controlled profile fields.

## 3. Authorization and tenant isolation

- Row-level security is enabled on workspace and operational tables.
- Policies evaluate the verified current user and workspace membership/role.
- Tenant-owned records include `workspace_id`.
- Composite foreign keys and constraints protect cross-workspace relationships.
- Protected workspace IDs cannot be changed through ordinary updates.
- Database functions perform sensitive operations such as workspace creation, membership role changes and member removal.
- The invitation workflow uses a trusted server-side service; clients must not directly create arbitrary privileged memberships.

### Workspace authority

| Authority | Boundary |
|---|---|
| Primary owner | Holds the primary-owner invariant and is the only member who can grant or revoke another member's owner role. |
| Secondary owner | Can manage ordinary membership and permitted manager/viewer roles; cannot change primary-owner status or manage another owner's role. |
| Manager | Performs permitted day-to-day operational work; does not receive owner-only workspace administration. |
| Viewer | Does not receive owner-level or manager-level write authority. |

Exact permissions remain defined by the current SQL policies and trusted functions. This table is a role overview, not an exhaustive endpoint permission matrix.

## 4. Secrets and client configuration

- Never commit Clerk secret keys, Supabase service-role keys, database passwords, signing keystores or private signing credentials.
- Never put server secrets in `EXPO_PUBLIC_*` variables. Expo public variables are embedded in the client bundle.
- Mobile configuration uses the Clerk publishable key, Supabase URL and Supabase publishable key.
- Production signing material and private environment files must remain outside Git and outside the application bundle.
- Use separate development and production backend projects and credentials. Do not copy development customer data into production or production customer data into development.

## 5. Sensitive workflows

### Membership
- The database enforces exactly one primary owner for every live workspace.
- The primary owner cannot be demoted or removed through ordinary member-management operations.
- Owner role changes and removals use database functions with authority checks and row locks.
- Test authorization with multiple users and multiple workspaces.

### Payments
- Payment amounts must be positive.
- Payments cannot exceed the remaining wash balance.
- Cancelled washes cannot receive payments.
- Financial corrections must use the implemented reversal mechanism rather than silently modifying historical payment rows.

### Customer reminders
- Reminder messages are not sent automatically.
- WhatsApp and SMS handoff opens an external app/composer with prefilled text.
- Opening the external app does not prove delivery and must not mark the reminder contacted.
- Customer reminder preferences and opt-out metadata must be respected.
- Do not introduce unofficial background messaging automation.

## 6. Privacy

WCM handles customer names, optional phone numbers, vehicle details, wash history, payment/expense records and workspace membership data. Collect only information required for the product's business workflows and avoid placing real customer data in issues, pull requests, screenshots or test fixtures.

The public web companion contains privacy, terms and account-deletion routes. Keep those pages aligned with actual data collection, third-party services and deletion behavior. This document is engineering guidance and is not a substitute for the published privacy policy or legal review.

## 7. Security verification

- Run Supabase database tests after changes to RLS, grants, triggers or security-definer functions.
- Test cross-workspace read and write denial.
- Test role boundaries, including secondary-owner restrictions.
- Verify that revoked memberships lose access and stale client caches are cleared.
- Verify that public mobile configuration contains no private credentials.
- Review database function search paths, execute grants and caller authority when adding privileged functions.

## 8. Incident handling

If a credential is exposed, revoke or rotate it immediately and investigate its use. Do not merely delete the value from the latest commit. For suspected cross-tenant exposure, restrict the affected access path, preserve relevant logs, identify impacted workspaces and correct the underlying policy before restoring access.

Report suspected vulnerabilities privately to the repository maintainer; do not publish exploit details in public issues.
