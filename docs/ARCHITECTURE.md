---
phms_version: "0.1"
type: "architecture"
title: "Technical Architecture"
status: "active"
updated_at: "2027-01-02"
---

# Technical Architecture

## 1. Context and constraints

WCM is a multi-tenant business application with an Android-first mobile client and a small web companion. It uses a dedicated Clerk application and Supabase project. A user may belong to multiple workspaces; all operational data must remain isolated by workspace.

The database is the authority for tenant isolation, role permissions, membership invariants and financial constraints. Mobile UI visibility is not a security boundary.

## 2. Architecture overview

```text
Android device
  Expo / React Native / Expo Router
       |
       | Clerk session JWT
       v
  Supabase JS client
       |
       v
Supabase Postgres
  - profiles and workspaces
  - memberships and role checks
  - operational and financial records
  - row-level security
  - trusted database functions
  - scheduled reminder processing

Web companion
  Next.js App Router
  - public product pages
  - invitation routes
  - privacy, terms and account-deletion pages
```

### Mobile application
- Expo and React Native provide the Android-first application runtime.
- Expo Router owns file-based navigation.
- TypeScript provides static type checking.
- TanStack Query manages server state, caching, mutations and invalidation.
- The workspace provider loads memberships, restores the active workspace selection from Expo SecureStore, and refreshes membership data.
- The Supabase provider creates a client using the public project URL/key and supplies the current Clerk session token through `accessToken`.

### Web companion

The Next.js App Router application contains the public root page, invitation route, privacy policy, terms of service and account-deletion route. It is not documented as a separate operational dashboard.

### Backend and database

Supabase Postgres is the persistence and authorization layer. SQL migrations define tables, constraints, functions, triggers, indexes and row-level-security policies. Clerk is integrated through Supabase Third-Party Auth.

## 3. System boundaries and integrations

| System | Responsibility | Boundary |
|---|---|---|
| Clerk | Authentication and canonical user identity | Clerk user ID is the application user ID. |
| Supabase Auth/JWT integration | Makes the verified Clerk session available to Postgres policies and functions | The database reads the verified JWT subject. |
| Supabase Postgres | Application data, tenant isolation and business invariants | Workspace-scoped policies and database constraints. |
| WhatsApp | Optional manual customer-message handoff | WCM opens a prefilled chat; the user sends the message. |
| Device SMS app | Optional manual customer-message handoff | WCM opens the SMS composer; the user sends the message. |
| Next.js web companion | Public pages and invitation-related web routes | Not a replacement for the mobile operational client. |

## 4. Data architecture

Primary entities include:
- `profiles`, `workspaces` and `workspace_members` for identity and tenancy.
- `customers` and `vehicles` for customer and vehicle records.
- `wash_services` and `wash_records` for the service catalogue and operational work.
- `payments` and `workspace_expenses` for money tracking.
- `customer_reminder_preferences`, `customer_reminders`, `customer_reminder_events` and `customer_reminder_templates` for retention workflows.
- Workspace invitation records and invitation service operations for team onboarding.

Operational records carry a `workspace_id`. Composite foreign keys are used where needed to prevent records from linking across workspaces. Workspace IDs are immutable on protected operational records.

Wash records preserve service name and price snapshots so later service-catalogue edits do not rewrite historical wash charges. Payment records are append-oriented; corrections use the database reversal mechanism.

## 5. Key decisions

| Decision | Choice | Rationale | Status |
|---|---|---|---|
| Identity | Clerk | Dedicated identity provider and verified session JWTs. | Accepted |
| Persistence | Supabase Postgres | Relational constraints, SQL migrations, RLS and database functions. | Accepted |
| Tenant model | Public multi-tenant workspaces | Users can create workspaces and belong to multiple workspaces. | Accepted |
| Owner hierarchy | One primary owner plus delegated owners | Makes high-impact ownership operations explicit. | Accepted |
| Client state | TanStack Query | Centralized server-state caching and mutation invalidation. | Accepted |
| Reminder delivery | Manual WhatsApp/SMS handoff | Avoids representing an opened composer as delivered communication. | Accepted |

See [ADR-001](architecture-decisions/ADR-001-public-multi-tenant-workspaces.md) and [ADR-002](architecture-decisions/ADR-002-primary-owner-model.md).

## 6. Security and privacy

- The mobile app uses public/publishable credentials only.
- The Clerk session JWT is passed to Supabase through the client access-token callback.
- RLS is enabled on tenant-owned tables.
- Membership and role operations use trusted database functions or the invitation service.
- The primary-owner invariant is enforced by a database constraint trigger and unique partial index.
- Reminder messages are not sent by a background job.
- See [Security and Privacy](SECURITY.md) for the security model and operational requirements.

## 7. Reliability and operations

- Schema changes are tracked in `supabase/migrations`.
- CI starts a local Supabase stack, applies migrations and runs database tests.
- CI runs mobile type checking, Expo Doctor, Android JavaScript export and a debug Android build.
- Release automation validates that the pushed tag matches the root package version and publishes GitHub release notes using the repository's release notes.
- Customer reminder processing is scheduled inside Supabase Postgres using pg_cron.

## 8. Risks and trade-offs

- A mobile client is an untrusted environment; all sensitive authorization must remain server/database-side.
- Multi-workspace selection adds client cache and session-transition complexity.
- Database functions and RLS are powerful but require migration-level regression tests.
- Manual messaging avoids delivery claims but does not provide delivery receipts or automated campaign execution.
- The web companion and mobile app have different responsibilities and should not be presented as feature-equivalent clients.

## 9. Open questions

- Define an explicit and auditable workspace ownership-transfer operation before introducing transfer UI.
- Define the long-term backup, restore and disaster-recovery policy for production Supabase data.
- Decide whether a separate web operational client is a product priority; current web routes do not establish that capability.
