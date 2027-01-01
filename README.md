# Washing Centre Manager

**Washing Centre Manager (WCM)** is an Android-first, multi-tenant operations app for independent car wash businesses. It brings customer and vehicle records, wash services, daily wash operations, payments, expenses, team access and customer follow-ups into one workspace.

- **Product:** [wash.ishav.space](https://wash.ishav.space)
- **Documentation:** [PHMS project documentation](PROJECT_HUB.md)
- **Release history:** [CHANGELOG.md](CHANGELOG.md)

## What it covers

- **Workspace management:** multiple workspaces per user, team invitations and role-based access.
- **Customers and vehicles:** customer records, vehicle records, visit history and sequential identifiers.
- **Wash services:** workspace-managed services with vehicle-category and supported car size/colour pricing options.
- **Wash operations:** create and track wash records through pending, in-progress, completed and cancelled states.
- **Money tracking:** payments, outstanding balances, payment history and workspace expenses.
- **Customer retention:** scheduled 7-day revisit and 30-day inactive-customer reminders, editable message templates and manual WhatsApp/SMS handoff.

Customer messages are not sent automatically. WCM opens WhatsApp or the device SMS composer with a prepared message; a workspace user must review and send it.

## Technology

- **Mobile:** Expo, React Native, Expo Router and TypeScript.
- **Web companion:** Next.js App Router.
- **Identity:** Clerk.
- **Database and authorization:** Supabase Postgres, Clerk JWT integration and row-level security.
- **Client data:** TanStack Query.

## Development

Requirements: Node.js `>=22.13.0` and pnpm `11.15.1`.

```bash
pnpm install
pnpm --filter mobile start:dev
```

For Android development:

```bash
pnpm --filter mobile android:dev
```

Run the mobile TypeScript check:

```bash
pnpm --filter mobile typecheck
```

The mobile app requires the public Clerk and Supabase values documented in [apps/mobile/.env.example](apps/mobile/.env.example). Never put Clerk secret keys or Supabase service-role keys in the mobile environment.

## Project documentation

WCM uses [PHMS 0.1](https://github.com/0053ishav/PHMS) to organize project documentation. Start at [PROJECT_HUB.md](PROJECT_HUB.md), then use its registered documents for product requirements, architecture, data, security, workflows, operations and testing.

The root `CHANGELOG.md` is maintained separately according to the PHMS changelog convention and is intentionally not registered in the manifest.
