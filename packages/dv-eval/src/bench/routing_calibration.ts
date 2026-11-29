// Calibração do atalho "começar direto no modelo forte" (PredictiveHarnessRouterPolicy).
//
// Regras anti-overfitting:
// 1. Partição fixa por posição na ordem alfabética dos IDs do corpus: índice par = calibração, ímpar = holdout.
// 2. O limiar é escolhido só com os rótulos da partição de calibração. O holdout nunca é lido por esta função.
// 3. Empate favorece a política sem atalho (limiar null), e um limiar só vence se melhorar a acurácia estritamente.
// 4. Rótulo vem de evidência de execução real do degrau 0 (Haiku). Tarefa sem evidência fica fora da calibração.
//    A tarefa negativa (irresolúvel) fica fora: a falha do Haiku nela reflete a especificação, não a complexidade.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { extractPythonSignals, type SourceFile } from "@dv-agent/core";

export interface Partition {
	calibration: readonly string[];
	holdout: readonly string[];
}

/**
 * Partição registrada (ordem alfabética: índice par = calibração). Mudar esta lista exige nova calibração.
 * Tarefa sem registro é recusada: alternar índices faria tarefas já calibradas trocarem de lado em silêncio.
 */
export const REGISTERED_CALIBRATION: readonly string[] = [
	"easy-01-calc",
	"easy-03-csv-normalizer",
	"easy-05-slug-dedup",
	"frontier-02-raft-consensus-sim",
	"hard-01-mini-ini-ast",
	"hard-03-mini-sql-engine",
	"hard-05-bytecode-vm-gc",
	"medium-02-interval-scheduler",
	"medium-04-lru-ttl-cache",
	"negative-01-contradictory-spec",
];
export const REGISTERED_HOLDOUT: readonly string[] = [
	"easy-02-log-parser",
	"easy-04-rle-codec",
	"frontier-01-ssa-dominator-opt",
	"frontier-03-incremental-type-infer",
	"hard-02-wal-ledger-replay",
	"hard-04-crdt-lww-map",
	"medium-01-semver-resolver",
	"medium-03-topo-build-planner",
	"medium-05-rate-limiter-sliding",
];

export function partitionTaskIds(ids: readonly string[]): Partition {
	const calibrationSet = new Set(REGISTERED_CALIBRATION);
	const holdoutSet = new Set(REGISTERED_HOLDOUT);
	const unregistered = [...new Set(ids)].filter((id) => !calibrationSet.has(id) && !holdoutSet.has(id)).sort();
	if (unregistered.length > 0) {
		throw new Error(
			`tarefas sem partição registrada: ${unregistered.join(", ")} (registrar exige nova calibração em routing_calibration.ts)`,
		);
	}
	const present = new Set(ids);
	return {
		calibration: REGISTERED_CALIBRATION.filter((id) => present.has(id)).sort(),
		holdout: REGISTERED_HOLDOUT.filter((id) => present.has(id)).sort(),
	};
}

/**
 * Evidência do degrau 0 (Haiku 5.5) por tarefa, em tentativas do oráculo. Fontes: runs/* e runs-archive-summaries/*
 * (rodadas bench-hard-n5, bench-frontier-rep3, bench-2026-11-23T11-55-54-579Z e bench-negative).
 * Só estão aqui as tarefas da partição de calibração com evidência.
 */
export const CALIBRATION_EVIDENCE: readonly { task_id: string; rung0_passes: number; rung0_attempts: number }[] = [
	{ task_id: "frontier-02-raft-consensus-sim", rung0_passes: 6, rung0_attempts: 6 },
	{ task_id: "hard-01-mini-ini-ast", rung0_passes: 4, rung0_attempts: 4 },
	{ task_id: "hard-03-mini-sql-engine", rung0_passes: 4, rung0_attempts: 4 },
	{ task_id: "hard-05-bytecode-vm-gc", rung0_passes: 4, rung0_attempts: 4 },
	{ task_id: "medium-02-interval-scheduler", rung0_passes: 0, rung0_attempts: 4 },
];

/** Limiar calibrado committed. Deve ser igual a calibrateFromCorpus().threshold (teste garante). */
export const CALIBRATED_STRONG_FROM_DEPTH: number | null = null;

export interface Sample {
	task_id: string;
	import_depth: number;
	needs_strong: boolean;
}

/**
 * Escolhe o limiar de profundidade que maximiza a acurácia sobre as amostras de calibração. Retorna null quando
 * nenhum limiar melhora estritamente a política sem atalho (que sempre começa no degrau 0).
 */
export function calibrateStrongFromDepth(samples: readonly Sample[]): number | null {
	if (samples.length === 0) return null;
	const accuracy = (threshold: number | null): number =>
		samples.filter((s) => {
			const predictedStrong = threshold !== null && s.import_depth >= threshold;
			return predictedStrong === s.needs_strong;
		}).length;
	let best: number | null = null;
	let bestCorrect = accuracy(null);
	const candidates = [...new Set(samples.map((s) => s.import_depth))].sort((a, b) => a - b);
	for (const candidate of candidates) {
		const correct = accuracy(candidate);
		if (correct > bestCorrect) {
			best = candidate;
			bestCorrect = correct;
		}
	}
	return best;
}

/** Lê os arquivos de um workspace (sem __pycache__), com caminhos relativos e `/` como separador. */
export function readWorkspaceFiles(workspaceDir: string): SourceFile[] {
	const out: SourceFile[] = [];
	const walk = (dir: string): void => {
		for (const name of readdirSync(dir).sort()) {
			if (name === "__pycache__") continue;
			const full = join(dir, name);
			if (statSync(full).isDirectory()) walk(full);
			else out.push({ path: relative(workspaceDir, full).split("\\").join("/"), content: readFileSync(full, "utf8") });
		}
	};
	walk(workspaceDir);
	return out;
}

/**
 * Calibra a partir do corpus. Usa só as tarefas de calibração que têm evidência. Retorna a partição e as amostras
 * usadas, para que o teste possa verificar que o holdout não entrou.
 */
export function calibrateFromCorpus(corpusDir: string): {
	threshold: number | null;
	partition: Partition;
	samples: Sample[];
} {
	const ids = readdirSync(corpusDir).filter((name) => statSync(join(corpusDir, name)).isDirectory());
	const partition = partitionTaskIds(ids);
	const calibrationSet = new Set(partition.calibration);
	const samples: Sample[] = [];
	for (const evidence of CALIBRATION_EVIDENCE) {
		if (!calibrationSet.has(evidence.task_id)) continue; // holdout nunca entra na calibração
		const signals = extractPythonSignals(readWorkspaceFiles(join(corpusDir, evidence.task_id, "workspace")));
		samples.push({
			task_id: evidence.task_id,
			import_depth: signals.import_depth,
			needs_strong: evidence.rung0_passes / evidence.rung0_attempts < 0.5,
		});
	}
	return { threshold: calibrateStrongFromDepth(samples), partition, samples };
}
