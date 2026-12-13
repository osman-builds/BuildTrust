# BuildTrust

**Global renovation milestone escrow, verified site progress, and automated scope review.**

[Launch Live Platform →](https://buildtrust.mysubshield.me) · [Full HD Video (WebM)](./docs/media/buildtrust-demo.webm)

---

BuildTrust gives property owners, lead contractors, and independent project mediators one private workspace to protect renovation budgets, verify on-site work before releasing funds, and review scope changes with complete clarity from day one to handover.

---

## Live Product Walkthrough

![BuildTrust Live Product Walkthrough](./docs/media/buildtrust-demo.gif)

---

## The Problem BuildTrust Solves

High-value property renovations and fit-outs routinely break down because money, site progress, and scope changes live in scattered chats and spreadsheets:

- **Property Owners (Clients)** wire large upfront deposits (30–50%), piece together progress from unverified chat photos, and get blindsided by surprise variation charges or stalled sites.
- **Honest Contractors** finish stages on schedule and purchase materials out of pocket, then wait weeks for clients to inspect scattered updates and release earned payments.
- **Disputes Escalate** because neither side has a single, tamper-evident record connecting the original agreed Bill of Quantities, timestamped site proof, approved changes, and escrow disbursements.

BuildTrust closes this trust gap by uniting **locked scope**, **verified on-site proof**, **automated cost review**, and **milestone-based escrow releases** in one seamless platform.

---

## Screen Map & Product Flow

```mermaid
flowchart LR
    Splash["3D Splash & Overview"]
    Map["Interactive International Project Map\n(9 Global Hubs & People In Charge)"]
    Portal["Account Sign In / Onboarding"]
    Workspace["Role-Based Workspace"]
    Overview["Overview\n(Budget, Escrow & Progress)"]
    Milestones["Milestones\n(Fund, Submit, Release, Dispute, PDF Receipt)"]
    Photos["Site Photos\n(Verified Proof & Offline Mobile Capture)"]
    Scope["Scope & Changes\n(Locked BOQ & Automated Cost Review)"]
    Statements["Statements\n(Balanced Ledger & Activity History)"]
    Global["Global Projects\n(30 Stakeholders & 30 Site Milestones)"]

    Splash --> Map
    Splash --> Portal
    Map -->|"Click Any City → Open as Client / Contractor / Mediator"| Workspace
    Portal --> Workspace
    Workspace --> Overview
    Workspace --> Milestones
    Workspace --> Photos
    Workspace --> Scope
    Workspace --> Statements
    Workspace --> Global
```

### Experience by Screen

| Screen | Role Access | Experience |
| :--- | :--- | :--- |
| **3D Splash & International Project Map** | Public | Explore BuildTrust and click any of the **9 global hubs** (Zurich, London, Paris, Moscow, Shanghai, Singapore, Dubai, Nairobi, Toronto) to view active projects and launch directly into the workspace as that project's **Property Owner**, **Lead Contractor**, or **Independent Mediator**. |
| **Overview** | Client · Contractor · Mediator | Executive property snapshot covering contract value, protected escrow balance, released payouts, locked scope status, recent site photos, and latest activity. |
| **Milestones** | Client · Contractor · Mediator | Clear stage progression (`Draft → Funded → In Progress → Submitted → Released` or `Disputed`) with instant milestone funding, downloadable PDF completion receipts, and independent dispute arbitration. |
| **Site Photos** | Client · Contractor · Mediator | Timestamped on-site completion gallery with full-screen inspection and offline mobile capture for low-connectivity job sites. |
| **Scope & Changes** | Client · Contractor · Mediator | Locked Bill of Quantities baseline paired with automated Variation Order reviews that surface duplicate baseline items, markup anomalies, or out-of-scope additions while keeping final approval strictly human. |
| **Statements** | Client · Contractor · Mediator | Transparent, balanced escrow statements and chronological project history with need-to-know participant confidentiality. |
| **Global Projects** | All Roles | Role-aware access overview, interactive global project map, and filterable showcase of **30 international stakeholders** and **30 real renovation milestone sites**. |
| **Floating Accessibility & Currency Control** | Always Available | Left-side circular panel for text scaling (`100%` / `112%` / `125%`), high contrast, reduced motion, and preferred ISO-4217 display currency selection. |

---

## Core Capabilities

- **Protected Milestone Escrow** — Stage-by-stage funding and release tied directly to verified site completion, complete with downloadable release certificates.
- **Role-Based Access Control (RBAC)** — Distinct permission boundaries for **Property Owners**, **Lead Contractors**, and **Independent Mediators**.
- **Global Multi-Currency Settlement** — Close deals in **15 ISO-4217 currencies** (`USD`, `EUR`, `GBP`, `CHF`, `AED`, `KES`, `UGX`, `TZS`, `RWF`, `ETB`, `ZAR`, `CAD`, `AUD`, `SGD`, `JPY`) with user-selectable display currency preferences.
- **Offline-Ready Mobile Experience** — Installable mobile experience built for real construction sites with automatic background upload once connectivity returns.
- **Unified All-Dark Design** — Calm, distraction-free dark interface crafted for clarity across desktop and mobile screens.

---

## Security & Privacy

BuildTrust is built with confidentiality, strict role isolation, and zero hardcoded secrets. See [SECURITY.md](./SECURITY.md) for our vulnerability disclosure and incident response policy.

---

## Copyright

Copyright © 2026 **BuildTrust (Osman Builds)**. All rights reserved.

This software, including its design, visual assets, documentation, and source code, is proprietary and confidential. Unauthorized copying, reproduction, modification, distribution, or commercial use without prior written permission from the copyright holder is strictly prohibited.
