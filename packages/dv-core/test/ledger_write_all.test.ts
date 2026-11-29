// Escrita completa do ledger: writeSync pode escrever parcialmente; a linha não pode sair truncada.
import assert from "node:assert/strict";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { writeAllSync } from "../src/ledger/writer.ts";

test("escrita parcial: escritor que devolve 3 bytes por chamada ainda grava a linha inteira", () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-ledger-write-"));
	const path = join(dir, "ledger.jsonl");
	const fd = openSync(path, "w");
	try {
		const payload = Buffer.from(
			`${JSON.stringify({ event: "run_finished", text: "ação çã 🚀 ".repeat(20) })}\n`,
			"utf8",
		);
		let calls = 0;
		writeAllSync(fd, payload, (f, buf, offset, length) => {
			calls += 1;
			return writeSync(f, buf, offset, Math.min(3, length));
		});
		closeSync(fd);
		assert.ok(calls > 1, "o escritor parcial deveria precisar de várias chamadas");
		assert.equal(readFileSync(path).equals(payload), true, "linha truncada ou corrompida");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("escritor sem progresso (0 bytes) falha em vez de laçar para sempre", () => {
	assert.throws(() => writeAllSync(0, Buffer.from("abc"), () => 0), /sem progresso após 0 de 3 bytes/);
});
