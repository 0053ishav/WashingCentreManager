# Washing Centre Manager 1.0.1

## What's new

### Wash history and dashboard
- Redesigned wash-history cards to make vehicle registration, customer, wash number, date, service, amount, wash status, and payment status easier to scan.
- Added a compact wash-row layout on the Home dashboard.
- Separated wash completion status from payment status, including outstanding due amounts.

### Customer and vehicle management
- Added phone-contact selection when creating customers from both New Customer and New Wash.
- Improved customer and vehicle editing, linking, and unlinking flows.
- Added configurable vehicle categories with selectable icons.
- Refined vehicle-category and wash-service selection with compact controls and centered modals.
- Improved archive/recycle-bin handling, list layouts, and loading states across relevant tabs.

### Exports and Android notifications
- Added direct PDF, TXT, and CSV export to Android Downloads.
- Added download-completion notifications, Android 13+ notification permission handling, and tap-to-open exported files.
- Improved PDF branding and changed export filenames to use local device timestamps.

### Fixes and release readiness
- Fixed native Android download-module integration and autolinking configuration.
- Updated the Play Store checklist for contacts, downloads, notifications, permissions, and production manifest verification.

## Notes
- This release includes native Android changes. Build a fresh production AAB; do not reuse an AAB built before these changes.
- EAS production builds use remote app-version management and automatic Android build-number increments.
