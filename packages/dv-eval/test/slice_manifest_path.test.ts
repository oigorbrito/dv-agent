// Manifesto de fatia: tasks_dir precisa ficar dentro da pasta do manifesto.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { verifySliceManifest } from "../src/intake/slice.ts";

test("fatia: tasks_dir que sai da pasta do manifesto é recusado", () => {
	const root = mkdtempSync(join(tmpdir(), "dv-slice-path-"));
	try {
		const base = join(root, "slice");
		mkdirSync(base);
		// Tarefas fora da fatia: o manifesto aponta para elas com tasks_dir relativo que sobe um nível.
		mkdirSync(join(root, "external-tasks"));
		const manifest = {
			schema: "dv-external-slice-manifest-v1",
			slice_id: "x",
			gate: { name: "intake_gate", fail_closed: true, dry_run_auth_mode: "faux" },
			tasks_dir: "../external-tasks",
			dataset_sha256: "0".repeat(64),
			tasks: [{ task_id: "t", manifest_sha256: "0".repeat(64), files: [], tier: "easy" }],
		};
		writeFileSync(join(base, "manifest.json"), JSON.stringify(manifest));
		const result = verifySliceManifest(join(base, "manifest.json"));
		assert.equal(result.ok, false);
		assert.ok(
			result.errors.some((e) => e.includes("tasks_dir")),
			`esperado erro de tasks_dir, obtido: ${result.errors.join("; ")}`,
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
