// Harbor: sessão por assinatura exige teto de tokens, como o benchmark (assertGovernance).
import assert from "node:assert/strict";
import { test } from "node:test";
import { runDVTask } from "../src/harbor/run_dv_task.ts";

test("harbor: assinatura sem DV_HARBOR_MAX_TOKENS é recusada antes de qualquer sessão", async () => {
	const saved = { ...process.env };
	process.env.DV_HARBOR_MODEL = "anthropic/test-model";
	process.env.DV_HARBOR_AUTH_MODE = "subscription";
	delete process.env.DV_HARBOR_MAX_TOKENS;
	try {
		await assert.rejects(
			runDVTask({ instruction: "x", tools: [] as never, emitTelemetry: () => {} }),
			/DV_HARBOR_MAX_TOKENS/,
		);
	} finally {
		process.env = saved;
	}
});
