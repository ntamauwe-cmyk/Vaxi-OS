# VAXI OS — Brand and user experience

## Scope

This document contains only approved naming, branding, terminology, and user experience requirements. It creates no architecture and changes no technical, infrastructure, cloud, database, API, security, orchestration, business, or product decision. The existing approved architecture remains the source of truth.

## Official names

- Company: **VAXI**.
- Platform: **VAXI OS**.
- Main dashboard: **VAXI Command Center**.
- Global search: **VAXI Command Bar**.
- Agent and workflow workspace: **VAXI Studio**.
- Learning workspace: **VAXI Academy**.
- Research hub: **VAXI Intelligence Center**; research division: **VAXI Labs**.
- Marketplace: **VAXI Market**.
- Admin console: **VAXI Enterprise Console**; enterprise suite: **VAXI Enterprise**.
- Infrastructure layer: **VAXI Cloud**.

## Official copy

- Primary tagline: **The Operating System for Intelligence**.
- Secondary tagline: **Build. Learn. Automate. Scale.**
- Mission: **Empowering people and organisations to build, learn, automate, and scale with intelligence.**
- Landing hero: **VAXI OS** / **The Operating System for Intelligence** / **Build. Learn. Automate. Scale.**
- Supporting statement: **One platform to learn AI, build AI, create agents, automate workflows, access research, compare models, and scale intelligent businesses.**

## User experience direction

Use the approved dark-first, modern, executive, AI-native, elegant, minimal, data-rich visual direction. Keep glass effects subtle, surfaces layered, spacing intentional, motion restrained and accessible. Avoid cartoon styling, excessive gradients, clutter, generic SaaS-card layouts, and imitation of another AI assistant.

The VAXI Command Center uses top navigation, a left navigation rail, a main workspace, a right assistant/activity panel, global search, a floating command bar, and persistent system status. Support keyboard command access (`Ctrl/⌘ K`), responsive layouts, dark and light appearance, accessibility, offline capability, and multilingual experience as specified by the approved UX requirements.

## Current UI implementation

The workspace now runs through the Next.js App Router with React, TypeScript, Tailwind CSS, Material UI theming, Redux Toolkit, and reduced-motion-aware Framer Motion. It retains the VAXI Command Center and product-domain screens, adds the complete agent-node palette and all specified model-family names, and provides local draft interactions. The complete UI is not yet fully converted to native React components and production backend-driven flows are not connected.

Provider account onboarding remains included. The requested “Micro One” is treated as **micro1**, the AI training expert platform, with its official opportunities and Talent account pages linked in the Accounts workspace. “Meridian” is treated as Meridian Microfinance Bank Limited in Lagos; its listed website currently reports that it is under construction, so users are directed to check the live CBN register and confirm official contact, account terms, and application requirements before sharing identity or banking details. No account is opened by VAXI OS.
