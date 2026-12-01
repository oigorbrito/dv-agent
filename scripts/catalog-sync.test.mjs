// Fingerprint de conteúdo do catálogo: ignora a ordem das chaves e o generatedAt; muda com conteúdo alterado.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { canonicalFingerprint, canonicalJson } from "./catalog-sync.mjs";

function catalog(files, generatedAt = "2026-11-29T20:23:05.170Z") {
	const dir = mkdtempSync(join(tmpdir(), "catalog-fp-test-"));
	for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
	writeFileSync(join(dir, ".manifest.json"), JSON.stringify({ generatedAt, files: {} }));
	return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("ordem das chaves dentro do arquivo não muda o fingerprint", () => {
	const a = catalog({ "anthropic.json": '{"b":1,"a":{"y":2,"x":3}}' });
	const b = catalog({ "anthropic.json": '{"a":{"x":3,"y":2},"b":1}' });
	try {
		assert.equal(canonicalFingerprint(a.dir), canonicalFingerprint(b.dir));
	} finally {
		a.cleanup();
		b.cleanup();
	}
});

test("generatedAt do manifesto não entra no fingerprint", () => {
	const files = { "openai.json": '{"id":"gpt"}' };
	const a = catalog(files, "2026-11-29T20:23:05.170Z");
	const b = catalog(files, "2026-12-01T09:00:00.000Z");
	try {
		assert.equal(canonicalFingerprint(a.dir), canonicalFingerprint(b.dir));
	} finally {
		a.cleanup();
		b.cleanup();
	}
});

test("valor alterado muda o fingerprint", () => {
	const a = catalog({ "openai.json": '{"cost":{"input":1}}' });
	const b = catalog({ "openai.json": '{"cost":{"input":2}}' });
	try {
		assert.notEqual(canonicalFingerprint(a.dir), canonicalFingerprint(b.dir));
	} finally {
		a.cleanup();
		b.cleanup();
	}
});

test("arquivo novo ou removido muda o fingerprint", () => {
	const base = catalog({ "openai.json": "{}" });
	const added = catalog({ "openai.json": "{}", "mistral.json": "{}" });
	try {
		assert.notEqual(canonicalFingerprint(base.dir), canonicalFingerprint(added.dir));
	} finally {
		base.cleanup();
		added.cleanup();
	}
});

test("canonicalJson ordena chaves em todos os níveis e preserva arrays", () => {
	assert.equal(canonicalJson({ b: [{ d: 1, c: 2 }], a: null }), '{"a":null,"b":[{"c":2,"d":1}]}');
});
