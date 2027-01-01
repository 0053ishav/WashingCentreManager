---
phms_version: "0.1"
type: "operations"
title: "Development and Operations"
status: "active"
updated_at: "2027-01-02"
---

# Development and Operations

## 1. Toolchain

The root package declares Node.js `>=22.13.0` and pnpm `11.15.1`. The mobile app uses Expo SDK 58, React Native and Expo Router. The web companion uses Next.js.

Install dependencies from the repository root:

```bash
pnpm install
```

## 2. Environment configuration

Copy `apps/mobile/.env.example` to the local environment file used by the mobile app and provide the values for the dedicated WCM Clerk and Supabase projects.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for the WCM Clerk application. |
| `EXPO_PUBLIC_SUPABASE_URL` | WCM Supabase project URL. |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key. |
| `EXPO_PUBLIC_APP_WEBSITE_URL` | Optional public product website link. |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | Public privacy-policy URL opened by the app. |
| `EXPO_PUBLIC_TERMS_OF_SERVICE_URL` | Public terms URL opened by the app. |

Values prefixed with `EXPO_PUBLIC_` are client-visible. Do not put secrets in them. Do not commit local environment files, Clerk secret keys, Supabase service-role keys, database passwords or signing credentials.

## 3. Local development

Start the development variant:

```bash
pnpm --filter mobile start:dev
```

Build/run the Android development variant:

```bash
pnpm --filter mobile android:dev
```

Run mobile TypeScript validation:

```bash
pnpm --filter mobile typecheck
```

The root `typecheck` script runs workspace typecheck scripts:

```bash
pnpm typecheck
```

The web companion exposes Next.js `dev`, `build`, `start` and `lint` scripts from `apps/web`.

## 4. App variants and builds

The Expo app configuration supports three app variants:

| Variant | App name | Android application ID |
|---|---|---|
| Development | Washing Centre Dev | `com.strngelabs.washingcentre.dev` |
| Preview | Washing Centre Preview | `com.strngelabs.washingcentre.preview` |
| Production | Washing Centre Manager | `com.strngelabs.washingcentre` |

The EAS configuration includes development, preview and production profiles. Production Android builds use the app-bundle output. A separate production-apk profile extends the production configuration for internal distribution.

Use the repository's variant scripts and EAS profiles rather than manually changing the application ID. Keep local signing material outside Git.

## 5. Database migrations

Database schema changes are version-controlled in `supabase/migrations`.

1. Review the migration and its authorization implications.
2. Apply migrations to the development Supabase project first.
3. Run local database reset/tests where applicable.
4. Verify the affected workflow with the relevant roles and more than one workspace.
5. Apply the reviewed migration to production only after development validation.
6. Keep development and production customer data separate.

Never make an undocumented production-only schema change. Do not use a service-role key in the mobile app.

## 6. Customer reminder scheduler

Customer reminders are processed by a Supabase Postgres/pg_cron job. The current feature documentation records the schedule, expected behavior and deployment checks in [Customer Retention and Revisit Reminders](CUSTOMER_RETENTION_REMINDERS.md).

The job materializes reminder records; it does not send WhatsApp or SMS messages. Verify the cron job and reminder generation after applying the relevant migrations.

## 7. CI

The repository CI workflow currently defines checks for:
- Mobile TypeScript type checking.
- Local Supabase startup, migration reset and database authorization/RLS tests.
- Expo Doctor and Android JavaScript export.
- Android debug APK generation.
- A final required-check verification job.

CI configuration is in `.github/workflows/ci.yml`. A workflow definition describes what CI attempts to run; it does not imply that a particular run has passed.

## 8. Releases

The release workflow is tag-driven. It validates the pushed tag against the root package version and publishes a GitHub Release using the repository's release notes. Keep `CHANGELOG.md` aligned with the PHMS changelog convention and ensure release notes are reviewed before tagging.

## 9. Operational safeguards

- Keep Clerk and Supabase projects dedicated to WCM.
- Keep private keys and signing files outside the repository.
- Verify RLS and workspace membership after changes to auth or database policies.
- Back up and restore production data according to the Supabase project's configured operational policy; the repository does not define a complete disaster-recovery procedure.
- Do not claim automated message delivery or OS push delivery where only manual handoff/in-app alerts exist.
