import { test } from "node:test";
import assert from "node:assert/strict";
import { orchestrate } from "../src/orchestrator.mjs";
import { verify } from "../src/verifier.mjs";
import { requestInsuranceAccess } from "../src/insurance-vault.mjs";

test("orchestrator produces 4 events with no vault denials", () => {
  const { events, denials } = orchestrate();
  assert.equal(events.length, 4);
  assert.equal(denials.length, 0);
});

test("produced stream passes verifier (chain + 2 invariants)", () => {
  const { events } = orchestrate();
  const r = verify(events);
  assert.ok(r.ok, JSON.stringify(r.errors, null, 2));
});

test("vault permits adverse-action-capable kind with NON-adverse rec WITHOUT adjudicator (scoped rule, NOT universal)", () => {
  // Key distinguishing test vs PropTech: InsurTech does NOT require adjudicator on every triage event,
  // only on adverse outcomes. Fast-track approve doesn't need one.
  const r = requestInsuranceAccess({
    kind: "insurtech.claims.triage-recommended",
    outcome_recommendation: "fast-track-approve",
    human_adjudicator_id_tokenized: null,
    bias_monitoring_window_completed_at: "2026-09-15T00:00:00Z",
    event_timestamp: "2026-11-01T10:30:00Z"
  });
  assert.equal(r.allowed, true);
});

test("vault denies adverse rec on adverse-action-capable kind WITHOUT adjudicator", () => {
  const r = requestInsuranceAccess({
    kind: "insurtech.claims.triage-recommended",
    outcome_recommendation: "partial-pay",
    human_adjudicator_id_tokenized: null,
    bias_monitoring_window_completed_at: "2026-09-15T00:00:00Z",
    event_timestamp: "2026-11-15T11:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /human_adjudicator_id_tokenized/);
});

test("vault denies adverse-action-capable kind WITHOUT bias-monitoring window stamp", () => {
  const r = requestInsuranceAccess({
    kind: "insurtech.underwriting.rating-decision-recommended",
    outcome_recommendation: "rate-up",
    human_adjudicator_id_tokenized: "tok_adj_1",
    bias_monitoring_window_completed_at: null,
    event_timestamp: "2026-11-01T00:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /bias_monitoring_window/);
});

test("vault denies bias-monitoring window stale (>90 days before event)", () => {
  const r = requestInsuranceAccess({
    kind: "insurtech.claims.fraud-flag-recommended",
    outcome_recommendation: "investigate-for-fraud",
    human_adjudicator_id_tokenized: "tok_adj_1",
    bias_monitoring_window_completed_at: "2026-05-01T00:00:00Z",  // 6 months stale
    event_timestamp: "2026-11-15T00:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /stale/);
});

test("vault denies bias-monitoring window timestamped AFTER event", () => {
  const r = requestInsuranceAccess({
    kind: "insurtech.claims.triage-recommended",
    outcome_recommendation: "decline",
    human_adjudicator_id_tokenized: "tok_adj_1",
    bias_monitoring_window_completed_at: "2027-01-01T00:00:00Z",  // future
    event_timestamp: "2026-11-15T00:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /AFTER the event/);
});

test("vault permits non-adverse-action-capable kind without anything", () => {
  // Claim filed is informational — no invariants fire
  const r = requestInsuranceAccess({
    kind: "insurtech.claims.filed",
    outcome_recommendation: null,
    human_adjudicator_id_tokenized: null,
    bias_monitoring_window_completed_at: null,
    event_timestamp: "2026-11-01T08:00:00Z"
  });
  assert.equal(r.allowed, true);
});

test("verifier catches tampered hash", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  tampered[2].hash = "0".repeat(64);
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("hash")));
});

test("verifier catches missing adjudicator on adverse rec (invariant #1)", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  delete tampered[2].agent.human_adjudicator_id_tokenized;  // fraud-flag event
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("invariant#1")));
});

test("verifier catches stale bias-monitoring window (invariant #2)", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  tampered[3].agent.bias_monitoring_window_completed_at = "2026-05-01T00:00:00Z";  // 6+ months stale
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("stale")));
});
