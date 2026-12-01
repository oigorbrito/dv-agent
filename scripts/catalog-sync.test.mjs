// Fingerprint de conteúdo do catálogo: ignora generatedAt, muda com qualquer arquivo alterado, não depende da ordem.
import assert from "node:assert/strict";
import { test } from "node:test";
import { contentFingerprint } from "./catalog-sync.mjs";

const base = {
	schemaVersion: 6,
	generatedAt: "2026-11-29T20:23:05.170Z",
	files: { "anthropic.json": "aaa", "openai.json": "bbb" },
};

test("generatedAt não entra no fingerprint", () => {
	const later = { ...base, generatedAt: "2026-12-01T09:00:00.000Z" };
	assert.equal(contentFingerprint(base), contentFingerprint(later));
});

test("um arquivo alterado muda o fingerprint", () => {
	const changed = { ...base, files: { ...base.files, "openai.json": "ccc" } };
	assert.notEqual(contentFingerprint(base), contentFingerprint(changed));
});

test("arquivo novo ou removido muda o fingerprint", () => {
	const added = { ...base, files: { ...base.files, "mistral.json": "ddd" } };
	const removed = { ...base, files: { "anthropic.json": "aaa" } };
	assert.notEqual(contentFingerprint(base), contentFingerprint(added));
	assert.notEqual(contentFingerprint(base), contentFingerprint(removed));
});

test("ordem das chaves não muda o fingerprint", () => {
	const reordered = { ...base, files: { "openai.json": "bbb", "anthropic.json": "aaa" } };
	assert.equal(contentFingerprint(base), contentFingerprint(reordered));
});
