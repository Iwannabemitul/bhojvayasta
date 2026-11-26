# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

### 1. Commercial Food Donors
- **Who they are:** Banquet hall managers, highway dhaba proprietors, corporate cafeteria operators, university dining supervisors, and commercial caterers along the Delhi/NCR cluster and Punjab NH-44 corridor.
- **Situation:** Operating under intense end-of-event time constraints with 20–150 kg of hot or chilled cooked surplus food remaining post-service. They face immediate kitchen cleanup deadlines and risk discarding edible nutrition if pickup logistics cannot be arranged rapidly.
- **Job to be done:** Dispatch surplus food in under 2 minutes through a validated intake flow, record verifiable temperature/preparation telemetry, ensure full compliance with FSSAI Surplus Food Regulations (2019), and receive a verified digital dispatch pass with mutual PIN verification.

### 2. Volunteer Couriers
- **Who they are:** Civic volunteers, university students (notably along the Chaheru / Phagwara / LPU education corridor), independent motorists, and community responders operating two-wheelers and four-wheelers.
- **Situation:** Seeking high-impact community service within their daily commuting routes; navigating urban congestion or highway stretches without complex dispatch overhead.
- **Job to be done:** Browse real-time surplus food listings, inspect dynamic Arrhenius thermal decay safe-windows, select an accredited shelter with geofenced distance calculations, navigate turn-by-turn routing via integrated OpenStreetMap/OSRM GIS maps, and complete verified mutual 4-digit PIN handovers.
- **Safety & Age Consent:** Couriers confirm they are 18+ years of age or operating under direct parental/guardian supervision before claiming perishable consignments.

### 3. Shelter Coordinators & Beneficiary Custodians
- **Who they are:** Administrators of verified community hunger relief shelters, orphanages, destitute care homes, night shelters (Rain Baseras), and langar institutions.
- **Situation:** Caring for vulnerable populations with unpredictable caloric supply; requiring absolute assurance that incoming surplus donations are microbiologically safe and traceable.
- **Job to be done:** Receive timely nutritional surplus with clear cold/hot chain custody logs, verify courier dispatch passes via mutual 4-digit PIN exchange, and confirm intake without administrative or financial overhead.

---

## Product Purpose

BhojVayasta is a zero-backend, client-side civic logistics and surplus food recovery platform engineered to bridge the temporal and geographic friction between commercial food generators and verified community shelters across Northern India's high-density transit corridors:
1. **The Delhi/NCR Metropolitan Mega-Cluster** (Connaught Place, Lajpat Nagar, Dwarka, Rohini, Noida Sector 62, Gurugram CyberCity).
2. **The Punjab NH-44 Grand Trunk Highway Corridor** (Jalandhar Civil Lines/Model Town, Phagwara, Chaheru, and the Lovely Professional University campus perimeter).

The platform prevents edible nutrition from decomposing in municipal landfills—reducing municipal solid waste and methane emissions—while systematically feeding destitute communities within safe microbiological consumption windows.

Success is defined as:
- Eliminating food waste at verified donor sites.
- 100% adherence to FSSAI thermal food safety thresholds with zero distributed spoilage incidents.
- Seamless, traceable handovers using mutual PIN verification across distributed browser clients without central server dependencies.

---

## Positioning

**Deterministic Arrhenius Kinetic Safe-Window Tracking under FSSAI Surplus Food Regulations 2019.**

Unlike conventional donation bulletin boards that rely on arbitrary countdown timers or unverified claims, BhojVayasta implements an empirical thermodynamic decay engine (`js/foodSafety.js`). The safe consumption window is continuously calculated using the **Arrhenius kinetic rate law**, evaluating:
- Thermal state: Hot holding (> 60°C), refrigerated cold-chain (< 5°C), or ambient danger-zone exposure (5°C – 60°C).
- Time elapsed since preparation and thermal transition timestamps.
- Food category perishability coefficients (e.g., high-moisture dairy/gravies vs. low-water breads/grains).

If a donation exceeds safe microbiological consumption thresholds, the platform dynamically locks out volunteer claims, flagging the batch for composting rather than human consumption.

---

## Operating Context

- **Workflow Lifecycle:**
  1. *Donor Dispatch Wizard (`donate.html`):* 4-step progressive disclosure covering Food & Quantity, FSSAI Thermal Safety Gate, Geocoded Map Pinpoint, and Dispatch Confirmation.
  2. *Volunteer Courier Console (`volunteer.html`):* Real-time reactive feed, dynamic geofenced shelter matching, interactive Leaflet/OSRM routing, and live transit simulator.
  3. *Handover & Custody Verification:* Mutual 4-digit PIN generation verified at donor pickup and shelter drop-off, generating a verifiable digital dispatch pass.
  4. *Public Transparency Ledger (`index.html`):* Real-time impact dashboard visualizing recovered kilograms, meal equivalents, verified deliveries, and active corridor activity.
- **Physical Environment:** Rushed commercial banquet back-of-house, roadside dhabas with intermittent mobile connectivity, couriers navigating urban traffic on two-wheelers, and low-resource shelter intake counters.
- **Regulatory Framework:** 
  - FSSAI *Food Safety and Standards (Recovery & Distribution of Surplus Food) Regulations, 2019*.
  - Section 134A of the *Motor Vehicles Act* and Indian Good Samaritan protection directives shielding bona fide volunteer food couriers.

---

## Capabilities and Constraints

### Core Capabilities
- **Local-First Distributed Architecture:** Runs entirely in the client browser with zero server installation, zero database spin-up, and zero proprietary API key requirements.
- **Cross-Tab Reactive Synchronization:** State synchronizes across open tabs and windows in real time using `BroadcastChannel` and `StorageEvent` IPC.
- **SafeStorage Resilience:** Gracefully degrades from `localStorage` to an in-memory storage fallback if storage quotas are exceeded or private browsing restrictions block disk persistence.
- **Optimistic Concurrency Control (OCC):** Prevents split-brain double claims when multiple couriers view and claim the same batch simultaneously.
- **Corridor Geofencing:** Hard-filtered dual-corridor isolation preventing illogical cross-state matches between Delhi/NCR and Punjab NH-44.
- **Mutual PIN Proof of Delivery:** Mathematical 4-digit seed verification guaranteeing verified physical custody transfer.

### Constraints & Honesty
- **Zero Fake Reviews & Testimonials:** No fabricated quotes, fictitious partner logos, or fake user avatars.
- **Zero Unsupported Marketing Claims:** No unmeasured "guaranteed sub-15-minute delivery" promises; all transit metrics reflect verifiable route calculations.
- **Civic Demonstration Pilot Notice:** Prominently and truthfully designated as an open-source civic technology pilot and demonstration prototype.
- **No Monetization or Paid API Gates:** Built on open standards without commercial software entrapment.

---

## Brand Commitments

- **Name:** BhojVayasta (*Bhoj* = nutritious feast/food, *Vyavastha* = systematic order/governance).
- **Voice:** Pragmatic, civic, operational, authoritative, and scientifically grounded.
- **Visual Design System (Anti-Slop Standard):**
  - *Palette:* Warm Editorial Paper (`#F7F5F0`), Pure White cards (`#FFFFFF`), Deep Forest Ink (`#141E18`), Terracotta Clay accent (`#C84B31`), Botanical Green (`#1B4332`), Warm Ochre status (`#B45309`), and Structural Hairline borders (`#DCD9D0`).
  - *Typography:* High-contrast Editorial Display Serif (`Fraunces`), Crisp Neo-Grotesque Sans (`Plus Jakarta Sans`), and Tabular Monospace (`JetBrains Mono`).
  - *Rules:* Strictly no dark navy/black default backgrounds, no text-clip gradients, no floating glassmorphism blur cards, no generic bouncing animations, and no non-functional decorative widgets. Disciplined 4-point spatial grid and 4px–6px structural card radii.

---

## Evidence on Hand

- **Authentic Seed Data:** Real geographic coordinates, corridor institutions, and accredited shelters across Delhi/NCR and Punjab NH-44 embedded in `js/store.js`.
- **System Evaluation Guide:** 1,140+ lines of comprehensive architectural documentation and academic defense catalog in `BHOJVAYASTA_EVALUATION_GUIDE.md`.
- **Automated Verification:** Comprehensive test suites in `tests/` validating state transitions, safe storage degradation, OCC locks, and FSSAI thermal calculations.
- **True Absences:** No live centralized cloud database, no SMS gateway, and no proprietary telematics server. All interactions operate through standard browser primitives and public ODbL mapping services.

---

## Product Principles

1. **Thermodynamic Reality Over Arbitrary Timers:** Food safety is dictated by microbiological kinetics under FSSAI 2019 legal standards, not arbitrary aesthetic countdowns.
2. **Absolute Civic Honesty:** We present verifiable logistics data and clear demonstration disclaimers. We never fabricate reviews, metrics, or contact details.
3. **Local-First Architectural Dignity:** A civic emergency tool must function reliably on low-bandwidth devices without server crashes or costly infrastructure.
4. **Ergonomic Clarity for High-Stress Realities:** Clear, left-aligned typography, high-contrast visual cues, and single primary action flows tailored for busy donors and mobile couriers.

---

## Accessibility & Inclusion

- **Standard:** WCAG 2.1 AA compliant across all views and interactive states.
- **Color Contrast:** Contrast ratios meet or exceed 4.5:1 for body copy and 3:1 for large display headers and interface boundaries in both Day Paper and Night Radar modes.
- **Keyboard & Assistive Tech:** Accessible modal focus trapping with Escape key dismissal, semantic HTML5 landmarks, and ARIA live regions for real-time status changes.
- **Touch Targets:** Minimum 44×44px interactive touch targets in compliance with Fitts's Law.
- **Youth Volunteer Protection:** Explicit age confirmation and parental/guardian consent verification on courier registration.
