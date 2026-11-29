// Lock do credential store: o dono só remove o lock que ainda é dele. Um lock tomado por outro processo depois de
// expirar não pode ser apagado pelo dono antigo ao terminar.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { withLock } from "../src/auth/file_credential_store.ts";

test("lock é removido quando o próprio dono termina", async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-lock-owner-"));
	try {
		const path = join(dir, "auth.json");
		const result = await withLock(path, undefined, async () => "feito");
		assert.equal(result, "feito");
		assert.equal(existsSync(`${path}.lock`), false);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("dono antigo não apaga lock tomado por outro processo depois de expirar", async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-lock-takeover-"));
	try {
		const path = join(dir, "auth.json");
		const lockDir = `${path}.lock`;
		await withLock(path, undefined, async () => {
			// Simula a expiração: outro processo remove o lock velho e cria o seu próprio.
			rmSync(lockDir, { recursive: true, force: true });
			mkdirSync(lockDir);
			writeFileSync(join(lockDir, "owner"), "outro-processo", "utf8");
		});
		assert.equal(existsSync(lockDir), true, "o dono antigo apagou o lock de outro processo");
		assert.equal(readFileSync(join(lockDir, "owner"), "utf8"), "outro-processo");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
