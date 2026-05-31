// verifier.mjs — Validates the produced stream against InsurTech's 2 invariants.

import { canonicalize, sha256, ZERO_HASH } from "./event-builder.mjs";

const ADVERSE_ACTION_CAPABLE_KINDS = new Set([
  "insurtech.claims.triage-recommended",
  "insurtech.underwriting.application-decision-recommended",
  "insurtech.underwriting.rating-decision-recommended",
  "insurtech.claims.fraud-flag-recommended"
]);

const ADVERSE_RECOMMENDATIONS = new Set([
  "decline", "rate-up", "approve-with-conditions", "deny", "partial-pay", "investigate-for-fraud"
]);

const NAIC_BIAS_MONITORING_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

export function verify(events) {
  const errors = [];

  // Chain integrity
  let expectedPrev = ZERO_HASH;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.prev_hash !== expectedPrev) errors.push(`chain: event[${i}] (${e.event_id}) prev_hash mismatch`);
    const { hash: _h, ...body } = e;
    if (e.hash !== sha256(canonicalize(body))) errors.push(`chain: event[${i}] (${e.event_id}) hash mismatch`);
    expectedPrev = e.hash;
  }

  // Invariant #1: human_adjudicator_required SCOPED (adverse-action-capable AND adverse recommendation)
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (ADVERSE_ACTION_CAPABLE_KINDS.has(e.kind) && ADVERSE_RECOMMENDATIONS.has(e.outcome?.recommendation)) {
      if (!e.agent?.human_adjudicator_id_tokenized) {
        errors.push(`invariant#1: event[${i}] (${e.event_id}) adverse recommendation "${e.outcome.recommendation}" on kind "${e.kind}" requires agent.human_adjudicator_id_tokenized (scoped rule)`);
      }
    }
  }

  // Invariant #2: NAIC bias-monitoring 90-day window
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (ADVERSE_ACTION_CAPABLE_KINDS.has(e.kind)) {
      const win = e.agent?.bias_monitoring_window_completed_at;
      if (!win) {
        errors.push(`invariant#2: event[${i}] (${e.event_id}) adverse-action-capable kind "${e.kind}" requires agent.bias_monitoring_window_completed_at (NAIC Model Bulletin AI)`);
        continue;
      }
      const eventMs = new Date(e.timestamp).getTime();
      const windowMs = new Date(win).getTime();
      if (windowMs > eventMs) {
        errors.push(`invariant#2: event[${i}] (${e.event_id}) bias-monitoring window timestamp AFTER event (must precede)`);
      } else if (eventMs - windowMs > NAIC_BIAS_MONITORING_WINDOW_MS) {
        errors.push(`invariant#2: event[${i}] (${e.event_id}) NAIC bias-monitoring window stale (${Math.round((eventMs - windowMs) / (24*3600*1000))} days before event, limit 90)`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
