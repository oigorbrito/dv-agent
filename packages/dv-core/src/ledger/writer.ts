// Writer do ledger dv-run-ledger-v2: um evento JSON por linha, LF, com flush e fsync antes de a execução prosseguir.

import { createHash } from "node:crypto";
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { LEDGER_SCHEMA } from "../contract.ts";
import { canonicalJson } from "../util/canonical.ts";
import type {
	CallFinishedPayload,
	CallStartedPayload,
	RouteDecidedPayload,
	RunFinishedPayload,
	RunStartedPayload,
	ToolFinishedPayload,
} from "./events.ts";
import { redactValue } from "./redact.ts";

/** Ledger append-only de uma execução (um degrau = um ledger). Não grava nada que não passe pela redação. */
export class RunLedger {
	readonly path: string;
	private fd: number | undefined;

	constructor(path: string) {
		this.path = path;
		mkdirSync(dirname(path), { recursive: true });
		// "wx": falha se o ledger já existir. Evidência de run nunca é anexada nem sobrescrita.
		this.fd = openSync(path, "wx");
	}

	appendRunStarted(payload: RunStartedPayload): void {
		this.append("run_started", payload);
	}

	appendRouteDecided(payload: RouteDecidedPayload): void {
		this.append("route_decided", payload);
	}

	appendCallStarted(payload: CallStartedPayload): void {
		this.append("call_started", payload);
	}

	appendCallFinished(payload: CallFinishedPayload): void {
		this.append("call_finished", payload);
	}

	appendToolFinished(payload: ToolFinishedPayload): void {
		this.append("tool_finished", payload);
	}

	appendRunFinished(payload: RunFinishedPayload): void {
		this.append("run_finished", payload);
	}

	/** Fecha o arquivo. Idempotente. O ledger_sha256 só deve ser lido depois disso. */
	close(): void {
		if (this.fd === undefined) return;
		closeSync(this.fd);
		this.fd = undefined;
	}

	private append(event: string, payload: object): void {
		if (this.fd === undefined) throw new Error(`ledger fechado: ${this.path}`);
		const line = canonicalJson({ schema: LEDGER_SCHEMA, event, ...(redactValue(payload) as object) });
		writeAllSync(this.fd, Buffer.from(`${line}\n`, "utf8"));
		fsyncSync(this.fd);
	}
}

/**
 * Escreve o buffer inteiro. writeSync pode escrever menos bytes que o pedido; sem repetir, a linha do ledger
 * sai truncada. Um escritor que devolve 0 bytes não avança: falha em vez de laçar para sempre.
 */
export function writeAllSync(
	fd: number,
	buffer: Buffer,
	write: (fd: number, buf: Buffer, offset: number, length: number) => number = (f, b, o, l) => writeSync(f, b, o, l),
): void {
	let offset = 0;
	while (offset < buffer.length) {
		const written = write(fd, buffer, offset, buffer.length - offset);
		if (written <= 0) throw new Error(`escrita do ledger sem progresso após ${offset} de ${buffer.length} bytes`);
		offset += written;
	}
}

/** SHA-256 dos bytes exatos do ledger (contrato v4, regra d: ledger_sha256). Chamar após close(). */
export function ledgerSha256(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}
