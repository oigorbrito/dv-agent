// Feeds externos: uma consulta sem resposta não pode travar a ingestão.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { fetchWithTimeout } from "../src/intake/http.ts";

test("fetchWithTimeout recusa servidor que não responde dentro do prazo", async () => {
	const server = createServer(() => {
		/* nunca responde */
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
	const { port } = server.address() as AddressInfo;
	const started = Date.now();
	try {
		await assert.rejects(fetchWithTimeout(`http://127.0.0.1:${port}/feed`, {}, 500));
		assert.ok(Date.now() - started < 5_000, "a espera passou do prazo");
	} finally {
		server.closeAllConnections();
		server.close();
	}
});
