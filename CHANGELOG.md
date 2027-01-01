# Changelog

All notable changes to Washing Centre Manager are documented here.

## [Unreleased]

### Changed
- Introduce a PHMS 0.1 project manifest and structured product, architecture, data, security, UX, operations and testing documentation.

## [1.0.2] - 2026-12-30

### Added
- Customer retention reminders for follow-ups after 7 days and inactive-customer reminders after 30 days.
- Customer-configurable reminder preferences and editable message templates.
- Reminder history and status tracking, with WhatsApp and SMS handoff for manual sending.
- Native Android phone-number contact picker for selecting a customer's phone number.
- Dedicated Appearance and Workspace screens.

### Improved
- Workspace selection is persisted and validated against the signed-in user's memberships.
- Customer lists are sorted by customer number.
- Reminder processing handles newer visits, reopened or deleted wash records, and archived customers to avoid stale reminders.

### Notes
- WhatsApp and SMS reminders open the relevant app with a prefilled message; the user still sends the message manually.
- In-app reminder alerts are shown while the app is active. Background push delivery is not included in this release.
