// Fatia carregada só com pin: o dataset_sha256 precisa bater com um valor fixado fora do manifesto.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { loadVerifiedSlice } from "../src/intake/slice.ts";

const ROOT = resolve(import.meta.dirname, "../../..");
const SLICE_V1 = join(ROOT, "experiments/p1/external-terminal-bench-slice-v1.json");

test("fatia commitada carrega com o pin versionado", () => {
	const loaded = loadVerifiedSlice(SLICE_V1);
	assert.equal(loaded.manifest.slice_id, "external-terminal-bench-slice-v1");
});

test("fatia com dataset_sha256 diferente do pin é recusada", () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-pins-"));
	try {
		const pins = join(dir, "pins.json");
		writeFileSync(
			pins,
			JSON.stringify({ schema: "dv-slice-pins-v1", pins: { "external-terminal-bench-slice-v1": "f".repeat(64) } }),
		);
		assert.throws(() => loadVerifiedSlice(SLICE_V1, { pinsPath: pins }), /pin/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("fatia sem entrada no arquivo de pins é recusada", () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-pins-none-"));
	try {
		const pins = join(dir, "pins.json");
		writeFileSync(pins, JSON.stringify({ schema: "dv-slice-pins-v1", pins: {} }));
		assert.throws(() => loadVerifiedSlice(SLICE_V1, { pinsPath: pins }), /sem pin/);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
