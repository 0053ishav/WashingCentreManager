---
phms_version: "0.1"
type: "data-model"
title: "Data Model"
status: "active"
updated_at: "2027-01-02"
---

# Data Model

## 1. Scope

This document describes the main relational entities visible in the current Supabase migration history. The SQL migrations are authoritative. This is a conceptual guide, not a substitute for inspecting the current database schema.

## 2. Identity and tenancy

| Entity | Purpose | Important relationships |
|---|---|---|
| `profiles` | Application profile synchronized from Clerk identity | Profile ID corresponds to the Clerk user ID. |
| `workspaces` | A business workspace and tenant boundary | Created by a profile; owns operational records. |
| `workspace_members` | Membership and role in a workspace | Links a profile to a workspace; role is owner, manager or viewer. |

Each live workspace has exactly one membership marked as primary owner. A primary owner must have the owner role. The database enforces the invariant at transaction commit.

## 3. Operational entities

| Entity | Purpose | Notes |
|---|---|---|
| `customers` | Customer identity and contact details | Workspace-scoped; phone number is optional. |
| `vehicles` | Vehicle identity and attributes | Workspace-scoped; can be linked to a customer. |
| `wash_services` | Configurable services offered by a workspace | Supports vehicle-category selection and car pricing dimensions where configured. |
| `wash_records` | A wash job and its lifecycle | Stores status, price and service-name snapshot; vehicle association is optional in the evolved schema. |
| `payments` | Money received against a wash record | Positive amounts and supported payment methods; payment balance is enforced by a database trigger. |
| `workspace_expenses` | Expenses recorded for a workspace | Workspace-scoped business expense records. |

Wash states are `pending`, `in_progress`, `completed` and `cancelled`. A payment cannot be added to a cancelled wash and cannot exceed the wash's remaining balance.

## 4. Customer retention entities

| Entity | Purpose |
|---|---|
| `customer_reminder_preferences` | Per-customer reminder enabled/paused state and preferred channel. |
| `customer_reminders` | Scheduled reminder tied to a workspace, customer and wash record. |
| `customer_reminder_events` | Audit events for reminder creation and lifecycle changes. |
| `customer_reminder_templates` | Workspace-specific post-visit and inactive-customer message bodies. |

Reminder types are `post_visit` and `inactive`. Reminder statuses are `scheduled`, `due`, `contacted`, `snoozed`, `skipped` and `cancelled`.

The reminder processor uses the latest completed, non-deleted wash for a customer. It schedules a post-visit reminder for seven days after completion and an inactive-customer reminder for thirty days after completion. A newer completed visit invalidates outstanding reminders associated with an older visit.

## 5. Relationships and integrity

- Tenant-owned records reference a workspace.
- Composite workspace-aware foreign keys prevent customer, vehicle, wash and payment relationships from crossing tenant boundaries where defined.
- Workspace IDs on protected records cannot be changed through ordinary updates.
- Vehicle registration numbers are normalized for workspace-level uniqueness.
- Wash service name and price are copied to the wash record as historical snapshots.
- Payment amounts must be positive; the database serializes payment checks against the wash row and rejects amounts above the remaining balance.
- Reminder uniqueness prevents duplicate reminders for the same workspace/customer/wash/type combination.

## 6. Data ownership and lifecycle

- The workspace owns its business records.
- Membership determines access; removing a member removes their workspace access but does not imply deletion of historical business records.
- Customer and vehicle archival/deletion behavior is distinct from physical workspace deletion.
- Wash recycle-bin behavior uses soft deletion; reminder processing excludes deleted washes.
- Payment history is not silently rewritten to correct a financial record. Use the implemented reversal flow.

## 7. Schema change policy

All schema changes must be made through version-controlled Supabase migrations. Update this document when a migration changes a primary entity, relationship, invariant or lifecycle rule. Do not treat this prose as a second schema definition.
