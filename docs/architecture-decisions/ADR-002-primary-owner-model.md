---
phms_version: "0.1"
type: "architecture"
title: "ADR-002: Primary Owner and Delegated Owners"
status: "accepted"
updated_at: "2027-01-02"
---

# ADR-002: Primary owner and delegated owners

- **Status:** Accepted
- **Date:** 2026-12-27
- **Supersedes:** The single-owner membership assumption in ADR-001.

## Context

A workspace needs one person with ultimate authority while allowing trusted co-owners to handle day-to-day team administration. A plain `owner` role cannot distinguish the ultimate owner from delegated owners.

## Decision

1. Keep the existing `owner`, `manager`, and `viewer` role vocabulary.
2. Add `workspace_members.is_primary_owner`. Exactly one membership per live workspace must have this flag and the `owner` role.
3. Existing workspace owners are migrated as their workspace's primary owner. New workspaces assign the creator as primary owner.
4. All membership writes remain RPC-only. Mobile clients cannot write `workspace_members` directly.
5. Every owner can invite members and manage ordinary membership. Owners other than the primary owner can promote viewers to managers, demote managers to viewers, and remove non-owner members.
6. Only the primary owner can promote a manager to owner, demote a secondary owner, or remove a secondary owner.
7. The primary owner cannot be demoted or removed through member-management operations. A deferred database constraint trigger and a unique partial index enforce exactly one primary owner for every live workspace.
8. The database, not UI visibility, is the authority for every permission decision.

## Security and implementation notes

- `private.is_primary_workspace_owner(uuid)` resolves primary-owner status from the current verified Clerk JWT subject.
- `public.update_workspace_member_role(uuid, text)` performs role changes after checking the actor and target under row locks.
- `public.remove_workspace_member(uuid)` applies the same authority hierarchy for removals.
- The primary-owner invariant is checked at transaction commit so multi-row operations can remain atomic.
- No service-role credential is exposed to the mobile application.

## Consequences

- Team Members shows a distinct Primary Owner label.
- Secondary owners see ordinary member-management controls but not owner promotion/demotion controls.
- The primary owner sees controls to promote managers to owners and demote/remove secondary owners.
- The primary owner role is intentionally non-transferable in this release. A future ownership-transfer workflow must be a separate, explicit, atomic operation.
