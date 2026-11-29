// Política de trials: mínimo de réplicas por tarefa (regra de leaderboard: >= 5) e erro padrão agrupado por tarefa.
import assert from "node:assert/strict";
import { test } from "node:test";
import { assertGovernance, type BenchOptions } from "../src/bench/ablation.ts";
import { type RunRecord, seCell, taskClusteredSe } from "../src/bench/report.ts";

function run(taskId: string, solved: boolean): RunRecord {
	return { task_id: taskId, solved, steps: [] } as unknown as RunRecord;
}

test("erro padrão agrupado por tarefa: valor calculado à mão", () => {
	// Tarefa A: 3/3 resolvidas (taxa 1). Tarefa B: 0/3 (taxa 0). Média 0,5; variância amostral 0,5; SE = sqrt(0,5/2) = 0,5.
	const runs = [run("A", true), run("A", true), run("A", true), run("B", false), run("B", false), run("B", false)];
	assert.equal(taskClusteredSe(runs), 0.5);
});

test("erro padrão agrupado por tarefa é maior que o binomial ingênuo quando trials se correlacionam", () => {
	// Mesma taxa global (0,5) em 6 execuções, mas concentrada por tarefa. Binomial ingênuo: sqrt(0,25/6) ≈ 0,2041.
	const runs = [run("A", true), run("A", true), run("A", true), run("B", false), run("B", false), run("B", false)];
	const clustered = taskClusteredSe(runs);
	const naive = Math.sqrt((0.5 * 0.5) / 6);
	assert.ok(clustered !== null && clustered > naive, `esperado SE agrupado > ${naive.toFixed(4)}, obtido ${clustered}`);
});

test("erro padrão é nulo com menos de 2 tarefas", () => {
	assert.equal(taskClusteredSe([run("A", true), run("A", false)]), null);
	assert.equal(taskClusteredSe([]), null);
});

const base = {
	authMode: "offline-faux",
	maxCostUsd: 1,
	outdir: "/tmp/dv-trials-policy-unused",
} as unknown as BenchOptions;

test("trava de trials: repetições abaixo do mínimo são recusadas antes de qualquer execução", () => {
	assert.throws(
		() => assertGovernance({ ...base, repeats: 3, minRepeats: 5 }),
		/abaixo do mínimo de 5 trials por tarefa/,
	);
});

test("trava de trials: repetições iguais ou acima do mínimo passam", () => {
	assert.doesNotThrow(() => assertGovernance({ ...base, repeats: 5, minRepeats: 5 }));
	assert.doesNotThrow(() => assertGovernance({ ...base, repeats: 3, minRepeats: 1 }));
});

test("relatório: célula se_tarefa mostra o erro padrão em p.p., ou n/a sem dado", () => {
	assert.equal(seCell({ solve_rate_se: 0.5 }), "±50.0 p.p.");
	assert.equal(seCell({ solve_rate_se: null }), "n/a");
});
