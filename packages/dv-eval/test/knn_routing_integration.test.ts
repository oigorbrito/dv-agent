import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { checkLedgerConformance } from "@dv-agent/core";
import { loadRoutingHistory } from "../src/bench/routing_history.ts";
import { REGISTERED_CALIBRATION, REGISTERED_HOLDOUT } from "../src/bench/routing_calibration.ts";
import { runSmoke } from "../src/smoke/runner.ts";

// Histórico sintético com a mesma forma de um dv-bench-summary-v2. Não depende de runs/ (ignorado pelo git).
// Negative-01 fica de fora: é controle irresolvível e não entra nas execuções de calibração positivas.
const CALIBRATION_POSITIVE = REGISTERED_CALIBRATION.filter((id) => !id.startsWith("negative-"));

function tierOf(taskId: string): string {
	return taskId.split("-")[0] ?? "";
}

function writeHistory(dir: string, taskIds: readonly string[] = CALIBRATION_POSITIVE): string {
	const runs = taskIds.map((taskId, i) => ({
		task_id: taskId,
		tier: tierOf(taskId),
		policy: "single",
		repeat: 0,
		steps: [
			{
				rung: 0,
				model: "anthropic/faux-cheap",
				verdict: i % 2 === 0 ? "PASS" : "FAIL",
				ledger_sha256: createHash("sha256").update(`history:${taskId}`).digest("hex"),
			},
		],
	}));
	const path = join(dir, "summary.json");
	writeFileSync(
		path,
		`${JSON.stringify({ schema: "dv-bench-summary-v2", contract_id: "p1-run-accounting-v4", runs }, null, 2)}\n`,
		"utf8",
	);
	return path;
}

test("routing_history: reconstrói knnExamples apenas da partição calibration", () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-knn-history-"));
	try {
		const history = writeHistory(dir);
		const index = loadRoutingHistory([history], {
			corpusDir: "packages/dv-eval/corpus",
			partition: "calibration",
		});
		const examples = index.knnExamples ?? [];
		assert.equal(examples.length, CALIBRATION_POSITIVE.length);
		assert.ok(examples.every((e) => e.partition === "calibration"));
		assert.equal(index.knnHoldoutIds?.length, REGISTERED_HOLDOUT.length);
		for (const holdId of index.knnHoldoutIds ?? []) {
			assert.equal(
				examples.some((e) => e.taskId === holdId),
				false,
				`vazamento de holdout detectado: ${holdId}`,
			);
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("routing_history: histórico com tarefa de holdout é recusado como vazamento", () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-knn-leak-"));
	try {
		const history = writeHistory(dir, [...CALIBRATION_POSITIVE, REGISTERED_HOLDOUT[0] as string]);
		assert.throws(
			() => loadRoutingHistory([history], { corpusDir: "packages/dv-eval/corpus", partition: "calibration" }),
			/data leakage recusado/,
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("runSmoke: --auth-mode offline-faux com --routing-history grava route_decided.knn_evidence e passa v4", async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-knn-smoke-history-"));
	const outdir = join(dir, "out");
	try {
		const history = writeHistory(dir);
		const summary = await runSmoke({
			taskDir: resolve("packages/dv-eval/corpus/easy-01-calc"),
			policy: "predictive-harness-router",
			authMode: "offline-faux",
			routingHistory: [history],
			routingHistoryPartition: "calibration",
			outdir,
			maxCostUsd: 1,
			probesDir: resolve("packages/dv-eval/probe-results"),
		});
		assert.equal(summary.final_outcome, "solved");
		assert.ok(summary.steps.length >= 1);
		const ledgerLines = readFileSync(summary.steps[0].ledger_path, "utf8")
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line) as Record<string, unknown>);
		const routeEvent = ledgerLines.find((ev) => ev.event === "route_decided");
		assert.ok(routeEvent !== undefined, "evento route_decided ausente no ledger");
		assert.ok(routeEvent.knn_evidence !== undefined, "knn_evidence ausente em route_decided");
		const audit = checkLedgerConformance(summary.steps[0].ledger_path);
		assert.equal(audit.ok, true, `falha v4: ${JSON.stringify(audit.violations)}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
