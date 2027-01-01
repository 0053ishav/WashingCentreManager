---
phms_version: "0.1"
project:
  id: "washing-centre-manager"
  name: "Washing Centre Manager"
  description: "Android-first, multi-tenant software for managing car wash customers, vehicles, services, wash operations, payments, expenses, teams and customer follow-ups."
  status: "active"
  repository: "https://github.com/0053ishav/WashingCentreManager"
  default_branch: "main"
  website: "https://wash.ishav.space"
  owner: "0053ishav"
  tags: ["car-wash", "business-management", "multi-tenant", "android", "operations"]
documents:
  - id: "product-requirements"
    type: "prd"
    title: "Product Requirements"
    path: "docs/PRD.md"
    section: "Product"
    required: true
  - id: "technical-architecture"
    type: "architecture"
    title: "Technical Architecture"
    path: "docs/ARCHITECTURE.md"
    section: "Engineering"
    required: true
  - id: "data-model"
    type: "data-model"
    title: "Data Model"
    path: "docs/DATA_MODEL.md"
    section: "Engineering"
    required: true
  - id: "security"
    type: "security"
    title: "Security and Privacy"
    path: "docs/SECURITY.md"
    section: "Engineering"
    required: true
  - id: "user-experience"
    type: "ux"
    title: "User Experience and Workflows"
    path: "docs/UX.md"
    section: "Product"
    required: true
  - id: "operations"
    type: "operations"
    title: "Development and Operations"
    path: "docs/OPERATIONS.md"
    section: "Engineering"
    required: true
  - id: "testing"
    type: "testing"
    title: "Testing and Quality"
    path: "docs/TESTING.md"
    section: "Engineering"
    required: true
  - id: "customer-retention-reminders"
    type: "operations"
    title: "Customer Retention and Revisit Reminders"
    path: "docs/CUSTOMER_RETENTION_REMINDERS.md"
    section: "Product Operations"
  - id: "ui-styling-guidelines"
    type: "ux"
    title: "UI Styling Guidelines"
    path: "docs/UI-STYLING-GUIDELINES.md"
    section: "Design"
  - id: "adr-001-workspaces"
    type: "architecture"
    title: "ADR-001: Public Multi-Tenant Workspaces"
    path: "docs/architecture-decisions/ADR-001-public-multi-tenant-workspaces.md"
    section: "Architecture Decisions"
  - id: "adr-002-primary-owner"
    type: "architecture"
    title: "ADR-002: Primary Owner and Delegated Owners"
    path: "docs/architecture-decisions/ADR-002-primary-owner-model.md"
    section: "Architecture Decisions"
---

# Washing Centre Manager

This PHMS manifest is the authoritative index for project documentation. The repository remains the source of truth for product and engineering decisions.
