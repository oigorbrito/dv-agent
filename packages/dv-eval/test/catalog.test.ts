// Resolução de modelo no catálogo: modelo ausente deve falhar com a mensagem certa, antes de qualquer autenticação.
// Offline e independente do conteúdo do upstream: o catálogo é injetado pelo teste.
//
// Removido deste arquivo: a asserção de que openai-codex/gpt-6.1-luna "herda" api, janela e preços do gpt-6-luna.
// Nenhum código do repositório produz essa herança, e o modelo não está no catálogo do upstream de 2026-12-01.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openLiveSession } from "../src/auth/live_session.ts";

const emptyAuth = join(mkdtempSync(join(tmpdir(), "catalog-test-")), "auth.json");

test("modelo ausente no catálogo falha com a mensagem do catálogo, antes da autenticação", async () => {
	await assert.rejects(
		openLiveSession({
			authMode: "subscription",
			provider: "openai-codex",
			modelId: "modelo-que-nao-existe",
			authPath: emptyAuth,
			catalogLookup: () => undefined,
		}),
		/modelo ausente no catálogo pi-ai: openai-codex\/modelo-que-nao-existe/,
	);
});
