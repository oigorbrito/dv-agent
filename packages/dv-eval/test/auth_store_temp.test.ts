// Armazenamento de credenciais: uma escrita que falha não pode deixar arquivo temporário para trás.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FileCredentialStore } from "../src/auth/file_credential_store.ts";

test("armazenamento de credenciais: escrita que falha não deixa temporário no diretório", async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-cred-tmp-"));
	try {
		const store = new FileCredentialStore(join(dir, "auth.json"));
		// Gatilho determinístico: BigInt não serializa em JSON, então a escrita falha depois de criar o temporário.
		await assert.rejects(
			store.modify("anthropic", async () => ({ type: "api_key", key: 1n }) as never),
			/BigInt/,
		);
		const leftovers = readdirSync(dir).filter((name) => name.endsWith(".tmp"));
		assert.deepEqual(leftovers, [], "temporário restou após falha de escrita");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
