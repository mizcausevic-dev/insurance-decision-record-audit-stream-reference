// insurance-vault.mjs — Mock insurance-decisioning vault.
//
// InsurTech contrasts deliberately with PropTech: human-adjudicator is SCOPED
// rather than universal. A clean approve doesn't need an adjudicator — but
// any decline, rate-up, or conditional acceptance does.
//
// NAIC Model Bulletin on AI (adopted Dec 2023; ~25 states adopted/in-progress)
// requires insurers to monitor for bias on a defined cadence. We encode a
// quarterly cadence (90 days) — each adverse-action-capable event must declare
// a bias-monitoring window timestamp within the last 90 days.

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

export function requestInsuranceAccess({ kind, outcome_recommendation, human_adjudicator_id_tokenized, bias_monitoring_window_completed_at, event_timestamp }) {
  // Invariant #1: human_adjudicator_required SCOPED (adverse-action-capable kind AND adverse recommendation)
  if (ADVERSE_ACTION_CAPABLE_KINDS.has(kind) && ADVERSE_RECOMMENDATIONS.has(outcome_recommendation)) {
    if (!human_adjudicator_id_tokenized) {
      return { allowed: false, reason: `Adverse recommendation "${outcome_recommendation}" on adverse-action-capable kind "${kind}" requires human_adjudicator_id_tokenized (NAIC Model Bulletin AI + unfair-discrimination posture)` };
    }
  }

  // Invariant #2: NAIC bias-monitoring window (90-day backward-looking) for adverse-action-capable kinds
  if (ADVERSE_ACTION_CAPABLE_KINDS.has(kind) && event_timestamp) {
    if (!bias_monitoring_window_completed_at) {
      return { allowed: false, reason: `Adverse-action-capable kind "${kind}" requires bias_monitoring_window_completed_at (NAIC Model Bulletin on AI bias monitoring — defined cadence)` };
    }
    const eventMs = new Date(event_timestamp).getTime();
    const windowMs = new Date(bias_monitoring_window_completed_at).getTime();
    if (eventMs - windowMs > NAIC_BIAS_MONITORING_WINDOW_MS) {
      return { allowed: false, reason: `NAIC bias-monitoring window stale — last monitoring window completed ${Math.round((eventMs - windowMs) / (24*3600*1000))} days before event (limit 90)` };
    }
    if (windowMs > eventMs) {
      return { allowed: false, reason: `NAIC bias-monitoring window timestamp is AFTER the event — monitoring must precede the AI decision` };
    }
  }

  return { allowed: true, reason: null };
}

export { ADVERSE_ACTION_CAPABLE_KINDS, ADVERSE_RECOMMENDATIONS, NAIC_BIAS_MONITORING_WINDOW_MS };
