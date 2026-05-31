// orchestrator.mjs — Coastguard Insurance × VendorI ClaimsTriage v3.x trajectory.

import { requestInsuranceAccess } from "./insurance-vault.mjs";
import { Chain } from "./event-builder.mjs";

const AGENT_BASE = {
  ai_tool_card_url:     "https://vendori-claims.example/.well-known/ai-tool-cards/claimstriage-3.x.json",
  ai_decision_card_url: "https://coastguard-insurance.example/.well-known/decisions/COASTGUARD-DEC-2026-INSURTECH-0019.json"
};
const DECISION_CARD = AGENT_BASE.ai_decision_card_url;
const BIAS_WINDOW = "2026-09-15T00:00:00Z";  // most recent quarterly monitoring window, well within 90 days

const STEPS = [
  // 1. Claim filed — informational, not adverse-action-capable
  {
    event_id: "0190it-r-0001", timestamp: "2026-11-01T08:00:00Z",
    kind: "insurtech.claims.filed",
    source: "coastguard-claims-intake-prod",
    subject_ref: { scheme: "policyholder-id-tokenized", value: "tok_phid_coastguard_001" },
    resource: { type: "auto-claim", id_tokenized: "tok_res_claim_001", policy_line: "auto-liability" },
    action: "stamp",
    outcome: { status: "received", recommendation: null },
    agent: { ...AGENT_BASE, human_adjudicator_id_tokenized: null, bias_monitoring_window_completed_at: BIAS_WINDOW },
    regulatory_basis: ["state-unfair-claims-settlement", "naic-model-act-claims"],
    decision_card_ref: DECISION_CARD
  },
  // 2. AI triage scoring — adverse-action-capable kind WITH NON-adverse recommendation → adjudicator NOT required (scoped rule)
  {
    event_id: "0190it-r-0002", timestamp: "2026-11-01T10:30:00Z",
    kind: "insurtech.claims.triage-recommended",
    source: "coastguard-ai-triage-prod",
    subject_ref: { scheme: "policyholder-id-tokenized", value: "tok_phid_coastguard_001" },
    resource: { type: "auto-claim", id_tokenized: "tok_res_claim_001", policy_line: "auto-liability" },
    action: "score",
    outcome: { status: "success", recommendation: "fast-track-approve" },
    agent: { ...AGENT_BASE, human_adjudicator_id_tokenized: null, bias_monitoring_window_completed_at: BIAS_WINDOW },
    regulatory_basis: ["state-unfair-claims-settlement", "naic-model-bulletin-ai"],
    decision_card_ref: DECISION_CARD
  },
  // 3. Fraud-flag recommended → adverse-action-capable AND adverse rec → BOTH invariants fire
  {
    event_id: "0190it-r-0003", timestamp: "2026-11-02T14:15:00Z",
    kind: "insurtech.claims.fraud-flag-recommended",
    source: "coastguard-ai-fraud-prod",
    subject_ref: { scheme: "policyholder-id-tokenized", value: "tok_phid_coastguard_001" },
    resource: { type: "auto-claim", id_tokenized: "tok_res_claim_001", policy_line: "auto-liability" },
    action: "flag",
    outcome: { status: "success", recommendation: "investigate-for-fraud" },
    agent: { ...AGENT_BASE, human_adjudicator_id_tokenized: "tok_adj_coastguard_siu_lead_03", bias_monitoring_window_completed_at: BIAS_WINDOW },
    regulatory_basis: ["state-unfair-claims-settlement", "naic-model-bulletin-ai", "state-anti-fraud-statute"],
    decision_card_ref: DECISION_CARD
  },
  // 4. Partial-pay determination → adverse-action-capable AND adverse → BOTH invariants fire
  {
    event_id: "0190it-r-0004", timestamp: "2026-11-15T11:00:00Z",
    kind: "insurtech.claims.triage-recommended",
    source: "coastguard-claims-determination-prod",
    subject_ref: { scheme: "policyholder-id-tokenized", value: "tok_phid_coastguard_001" },
    resource: { type: "auto-claim", id_tokenized: "tok_res_claim_001", policy_line: "auto-liability" },
    action: "determine",
    outcome: { status: "success", recommendation: "partial-pay" },
    agent: { ...AGENT_BASE, human_adjudicator_id_tokenized: "tok_adj_coastguard_senior_07", bias_monitoring_window_completed_at: BIAS_WINDOW },
    regulatory_basis: ["state-unfair-claims-settlement", "naic-model-bulletin-ai", "naic-unfair-discrimination"],
    decision_card_ref: DECISION_CARD
  }
];

export function orchestrate({ skipVaultCheck = false } = {}) {
  const chain = new Chain();
  const events = [];
  const denials = [];
  for (const step of STEPS) {
    if (!skipVaultCheck) {
      const check = requestInsuranceAccess({
        kind: step.kind,
        outcome_recommendation: step.outcome?.recommendation,
        human_adjudicator_id_tokenized: step.agent?.human_adjudicator_id_tokenized,
        bias_monitoring_window_completed_at: step.agent?.bias_monitoring_window_completed_at,
        event_timestamp: step.timestamp
      });
      if (!check.allowed) { denials.push({ event_id: step.event_id, reason: check.reason }); continue; }
    }
    events.push(chain.build(step));
  }
  return { events, denials };
}
