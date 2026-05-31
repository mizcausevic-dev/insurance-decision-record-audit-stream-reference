# Changelog

## [0.1] — 2026-05-31

### Added

- Initial AGPL-3.0 reference implementation.
- **`insurance-vault.mjs`** — In-memory mock insurance-decisioning vault enforcing scoped adjudicator rule + NAIC 90-day bias-monitoring window check.
- **`event-builder.mjs`** — Canonical-JSON SHA-256 hash-chained `Chain` class.
- **`orchestrator.mjs`** — 4-step Coastguard Insurance × VendorI ClaimsTriage v3.x trajectory exercising claim intake, fast-track triage (proving scoped rule), fraud-flag (both fire), and partial-pay determination (both fire).
- **`verifier.mjs`** — Independent post-hoc verifier with 2 invariants:
  - **#1 SCOPED human-adjudicator** — fires only on adverse-action-capable kinds AND adverse recommendations
  - **#2 NAIC 90-day bias-monitoring window** — backward-looking precondition, must precede event
- **`cli.mjs`** — `npm start` orchestrates + writes stream + runs verifier.
- 11 unit tests covering: orchestrator output, verifier on canonical stream, key distinguishing test that fast-track-approve does NOT need adjudicator (scoped vs PropTech universal), missing-adjudicator denial on adverse rec, missing bias-window denial, stale bias-window denial (6-months-late case), AFTER-event bias-window denial, informational-kind permit, tampered hash detection, 2 verifier-trip cases.

### Notable

- **Completes the 10-vertical reference-impl set.** Suite now has working code proving spec invariants for HealthTech, LegalTech, EnergyTech, DefenseTech, GovTech, FinTech, HR Tech, EdTech, PropTech, and InsurTech.
- **InsurTech sits between FinTech and PropTech on the human-required dial.** FinTech and HR Tech use scoped human rules. PropTech uses a universal one. InsurTech uses scoped — matching FinTech's regulatory posture (adverse-action triggers human review under unfair-discrimination doctrine) without PropTech's Fair Housing + Reg B universal-trail requirement.
- **NAIC Model Bulletin on AI as wall-clock invariant.** Encodes "bias monitoring completed within prior 90 days" as a precondition. Different shape from EdTech's COPPA must-precede (no minimum window, just before) — here there's a hard ceiling AND a must-precede ordering. Fifth wall-clock pattern in the catalog.
- **`fast-track-approve` as canonical non-adverse recommendation.** The trajectory deliberately includes one to exercise the scoped-rule shield — proving the same `kind` can fire vs not fire invariants based on outcome.

### Not yet

- State-by-state NAIC adoption status enforcement (treat-all-states-as-adopted simplification).
- LIF (life)/LTC product-line-specific overlays.
- Reinsurance audit trail extension (treaty-level events).
- Replicated-vs-shadow-mode bias monitoring distinction.
- ed25519 event signing.
