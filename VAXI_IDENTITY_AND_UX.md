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
- Official website: **https://vaxi-os.com**.
- Support contact: **support@vaxi-os.com**.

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

The Accounts workspace retains only the optional external micro1 AI work opportunity guide requested at project start. It is clearly separate from VAXI OS account onboarding and does not open an account.
