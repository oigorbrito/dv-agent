// Ponte Harbor: uma chamada de ferramenta sem resposta do adaptador não pode deixar a execução parada para sempre.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

const MODULE = join(import.meta.dirname, "../src/tools/harbor_remote_tools.ts");

test("ponte Harbor: chamada sem resposta do adaptador é recusada por tempo limite", async () => {
	// O filho cria a ferramenta e chama read_file; o stdin fica aberto e nada responde.
	const script = `
		import { createHarborRemoteWorkspaceTools } from ${JSON.stringify(MODULE)};
		const tool = createHarborRemoteWorkspaceTools().find((t) => t.name === "read_file");
		tool.execute("id", { path: "a.txt" }).then(
			() => { process.stderr.write("resolvido\\n"); process.exit(0); },
			(error) => { process.stderr.write("rejeitado: " + error.message + "\\n"); process.exit(0); },
		);
	`;
	const child = spawn(process.execPath, ["--experimental-strip-types", "-e", script], {
		env: { ...process.env, DV_HARBOR_TOOL_TIMEOUT_MS: "1000" },
		stdio: ["pipe", "pipe", "pipe"],
	});
	let stderr = "";
	child.stderr.on("data", (chunk: Buffer) => {
		stderr += chunk.toString("utf8");
	});
	const exited = await new Promise<"saiu" | "travou">((resolve) => {
		const timer = setTimeout(() => resolve("travou"), 15_000);
		child.on("exit", () => {
			clearTimeout(timer);
			resolve("saiu");
		});
	});
	child.kill("SIGKILL");
	assert.equal(exited, "saiu", "a chamada ficou pendente sem tempo limite");
	assert.match(stderr, /rejeitado: .*não respondeu/);
});
