// Conteúdo externo gravado em markdown: sem link, HTML ou esquema perigoso injetado.
import assert from "node:assert/strict";
import { test } from "node:test";
import { escapeMarkdownText, safeUrl } from "../src/intake/markdown.ts";

test("markdown: título externo não injeta link nem HTML", () => {
	const out = escapeMarkdownText("[x](http://evil.example) <script>alert(1)</script>");
	assert.ok(!out.includes("](http"), "link injetado");
	assert.ok(!out.includes("<script>"), "HTML injetado");
});

test("markdown: URL só aceita http(s) e não fecha o destino do link", () => {
	assert.equal(safeUrl("javascript:alert(1)"), null);
	assert.equal(safeUrl("not a url"), null);
	const ok = safeUrl("https://arxiv.org/abs/2608.06370");
	assert.equal(ok, "https://arxiv.org/abs/2608.06370");
	assert.ok(!String(safeUrl("https://example.org/a)b")).includes(")"), "parêntese fecha o link");
});

test("ingestão: documento de descobertas não recebe link injetado por título externo", async () => {
	const { mkdtempSync, rmSync, writeFileSync, readFileSync } = await import("node:fs");
	const { tmpdir } = await import("node:os");
	const { join } = await import("node:path");
	const { updateFindingsDocument } = await import("../../../scripts/dv-ingest-studies.ts");
	const dir = mkdtempSync(join(tmpdir(), "dv-findings-"));
	try {
		const doc = join(dir, "findings.md");
		writeFileSync(doc, "# Descobertas\n\n<!-- BEGIN:AUTO-INGEST -->\n<!-- END:AUTO-INGEST -->\n", "utf8");
		updateFindingsDocument(
			doc,
			[
				{
					id: "x1",
					canonical_url: "https://example.org/a)[evil](http://evil.example",
					title: "Título [evil](http://evil.example) <img src=x onerror=1>",
					authors: ["Autor *negrito*"],
					published_at: "2026-11-28",
					summary: "",
					source: "arxiv",
					query: "q",
					is_duplicate: false,
				},
			],
			"0".repeat(64),
			"2026-11-28",
		);
		const out = readFileSync(doc, "utf8");
		assert.ok(!out.includes("](http://evil.example)"), "link injetado no título");
		assert.ok(!/(^|[^\\])<img/.test(out), "HTML injetado sem escape");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
