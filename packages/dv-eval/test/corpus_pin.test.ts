// Pin do corpus: o corpus atual bate com o pin registrado, e qualquer edição, remoção ou inclusão é detectada.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { CORPUS_PINS_PATH, computeCorpusPins, verifyCorpusPins } from "../src/bench/corpus_pin.ts";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");
const CORPUS = resolve(REPO_ROOT, "packages/dv-eval/corpus");
const PINS = resolve(REPO_ROOT, CORPUS_PINS_PATH);

test("corpus atual bate com o pin registrado em experiments/p1", () => {
	const check = verifyCorpusPins(CORPUS, PINS);
	assert.deepEqual(check, { ok: true, changed: [], missing_from_corpus: [], not_pinned: [] });
});

test("editar um arquivo de tarefa muda o pin só dessa tarefa", () => {
	const tmp = mkdtempSync(join(tmpdir(), "dv-corpus-pin-"));
	try {
		const copy = join(tmp, "corpus");
		cpSync(CORPUS, copy, { recursive: true });
		const before = computeCorpusPins(copy).tasks;
		writeFileSync(join(copy, "easy-01-calc", "oracle", "check.py"), "# alterado\n", { flag: "a" });
		const check = verifyCorpusPins(copy, PINS);
		assert.equal(check.ok, false);
		assert.deepEqual(check.changed, ["easy-01-calc"]);
		assert.notEqual(computeCorpusPins(copy).tasks["easy-01-calc"], before["easy-01-calc"]);
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
});

test("tarefa nova sem pin e tarefa removida são reportadas", () => {
	const tmp = mkdtempSync(join(tmpdir(), "dv-corpus-pin-"));
	try {
		const copy = join(tmp, "corpus");
		cpSync(CORPUS, copy, { recursive: true });
		rmSync(join(copy, "medium-05-rate-limiter-sliding"), { recursive: true, force: true });
		cpSync(join(copy, "easy-01-calc"), join(copy, "easy-99-novo"), { recursive: true });
		const check = verifyCorpusPins(copy, PINS);
		assert.equal(check.ok, false);
		assert.deepEqual(check.missing_from_corpus, ["medium-05-rate-limiter-sliding"]);
		assert.deepEqual(check.not_pinned, ["easy-99-novo"]);
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
});
