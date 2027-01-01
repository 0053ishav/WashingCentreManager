---
phms_version: "0.1"
type: "ux"
title: "User Experience and Workflows"
status: "active"
updated_at: "2027-01-02"
---

# User Experience and Workflows

## 1. Experience principles

WCM is used in an operational environment where speed, clarity and reliable record keeping matter more than decorative UI. The mobile application is the primary operational interface.

- Keep frequent actions easy to find and complete.
- Show the active workspace clearly.
- Make financial amounts, wash states and customer/vehicle identity easy to scan.
- Preserve user input and explain validation errors.
- Make destructive or financially significant actions explicit.
- Support light and dark themes using shared semantic theme tokens.
- Never imply that an operation succeeded before the server confirms it.

## 2. Primary navigation

The mobile app uses a tab-based main area with additional stack screens for detail and management workflows. Current primary areas include Home/dashboard, Customers, Washes, Vehicles, and More/workspace settings.

The More area provides access to secondary workflows such as financials, services, reminders, team members, workspace settings and account preferences. Routes and visibility can vary by role.

## 3. Core journeys

### Workspace onboarding and switching
1. Sign in through Clerk.
2. If the user has no workspace membership, create a workspace.
3. The creator becomes the primary owner through the database function.
4. If the user has multiple memberships, select the workspace to operate in.
5. WCM persists the selected workspace locally and validates it against current memberships.

### Customer and vehicle management
1. Open Customers or Vehicles.
2. Search or browse workspace records.
3. Create or edit a customer and optionally add contact information.
4. Add a vehicle and associate it with a customer when appropriate.
5. Open a customer or vehicle to inspect its related operational history.

### Wash workflow
1. Choose a vehicle category and an applicable configured service.
2. Select relevant service options, including supported car size/colour variants.
3. Create the wash record with its service/price snapshot.
4. Track the wash through pending, in-progress, completed or cancelled.
5. Record one or more payments against the wash, subject to its outstanding balance.

### Financial workflow
1. Review the financial overview.
2. Inspect payments and outstanding balances.
3. Record a payment against the appropriate wash.
4. Record workspace expenses separately.
5. Use the supported reversal flow for payment corrections.

### Team workflow
1. An authorized owner opens Team Members.
2. Invite a manager or viewer through the invitation workflow.
3. The invitee follows the invitation link and completes the supported acceptance flow.
4. Owners manage member roles within the primary-owner authority rules.
5. Removing a member revokes workspace access; historical business records remain.

### Customer retention workflow
1. Open More → Customer reminders.
2. Review due, upcoming, history or all non-cancelled reminders.
3. Review the customer's phone number and reminder preference.
4. Open WhatsApp or SMS with the workspace's prepared message.
5. Send the message manually in the external app.
6. Return to WCM and explicitly mark the reminder contacted with the channel used.

## 4. States and feedback

Lists and forms should provide clear loading, empty, error and success states. A failed server write must never be presented as a successful save. Retry actions should only be offered where repeating the operation is safe.

Wash status is business state, not a decorative badge. Reminder status also represents a lifecycle; opening WhatsApp/SMS does not transition a reminder to contacted.

## 5. Accessibility and responsive behavior

- Use descriptive accessibility labels and roles for interactive controls.
- Provide practical touch targets, preferably at least 44 × 44 points for newly styled controls.
- Keep important content readable on narrow Android screens.
- Respect device safe areas, keyboard visibility and scroll behavior.
- Do not communicate status using colour alone.
- Keep primary and destructive actions distinguishable.

## 6. Visual system

The existing [UI Styling Guidelines](UI-STYLING-GUIDELINES.md) document the app's shared visual language, spacing, typography, surfaces, semantic colours, form treatment and acceptance checklist. Use the existing theme system instead of introducing per-screen palettes.

## 7. UX constraints

- Preserve existing navigation and business behavior when making visual changes.
- Do not imply background push notifications; current reminder alerts are in-app alerts while the app is active.
- Do not imply automatic WhatsApp/SMS delivery.
- Do not imply government verification, government payment processing or official vehicle compliance integration.
