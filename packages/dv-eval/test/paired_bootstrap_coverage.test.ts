// Validade estatística do bootstrap pareado: o IC de 95% deve cobrir a diferença verdadeira na frequência nominal.
// Usa dados simulados com diferença verdadeira conhecida. Se a cobertura cair muito, todo IC publicado está errado.
import assert from "node:assert/strict";
import { test } from "node:test";
import { computePairedBootstrap } from "../src/bench/paired_bootstrap.ts";
import type { BenchReport, RunRecord } from "../src/bench/report.ts";

function rng(seed: number): () => number {
	let s = seed >>> 0;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 0x1_0000_0000;
	};
}

function record(task: string, policy: "single" | "ladder", solved: boolean): RunRecord {
	return {
		task_id: task,
		repeat: 0,
		tier: "easy",
		policy,
		final_outcome: solved ? "solved" : "unsolved",
		solved,
		escalated: null,
		steps: [
			{
				rung: 0,
				role: "executor",
				model: "anthropic/test-model",
				reasoning_effort: null,
				verdict: solved ? "PASS" : "FAIL",
				run_status: "completed",
				ceiling_status: "within_verified",
				spent_lower_bound_usd: 0,
				ledger_path: "l.jsonl",
				ledger_sha256: "0".repeat(64),
				metrics: {
					calls: 1,
					telemetry_complete: true,
					telemetry_status: "MEASURED",
					prompt_tokens: 0,
					completion_tokens: 0,
					total_tokens: 0,
					uncached_input_tokens: 0,
					cache_read_tokens: 0,
					cache_write_tokens: 0,
					cost_usd: 0,
				},
				conformance_status: "PASS",
			},
		],
		conformance_status: "PASS",
		conformance_violations: [],
	} as unknown as RunRecord;
}

function bench(runs: RunRecord[]): BenchReport {
	return { schema: "dv-bench-summary-v2", runs } as unknown as BenchReport;
}

test("bootstrap pareado: IC de 95% cobre a diferença verdadeira na frequência nominal", () => {
	const TASKS = 20;
	const EXPERIMENTS = 200;
	const TRUE_DIFF = 0.1; // baseline resolve 0.5, tratamento 0.6
	const draw = rng(12345);
	let covered = 0;
	for (let e = 0; e < EXPERIMENTS; e += 1) {
		const runs: RunRecord[] = [];
		for (let t = 0; t < TASKS; t += 1) {
			const task = `t-${String(t).padStart(2, "0")}`;
			runs.push(record(task, "single", draw() < 0.5));
			runs.push(record(task, "ladder", draw() < 0.6));
		}
		const r = computePairedBootstrap([bench(runs)], {
			policyA: "single",
			policyB: "ladder",
			seed: 1000 + e,
			resamples: 400,
		});
		const ci = r.pass_rate_difference.ci95;
		assert.ok(ci !== null, "IC indefinido");
		if (ci[0] <= TRUE_DIFF && TRUE_DIFF <= ci[1]) covered += 1;
	}
	const coverage = covered / EXPERIMENTS;
	// Nominal 0,95. Com 200 experimentos, o erro-padrão da cobertura é ~0,015; aceito 0,88 a 0,99 para evitar falso alarme.
	assert.ok(coverage >= 0.88 && coverage <= 0.99, `cobertura do IC ${coverage.toFixed(3)} fora de [0,88; 0,99]`);
});
