# Roadmap de migração para um repositório limpo

**Status:** proposta para aprovação. Versão 0.1, 2026-11-29.

**Objetivo:** montar uma base nova, com o que foi verificado, sem arrastar o histórico de conflitos, PRs e experimentos interrompidos. O repositório atual fica como arquivo somente leitura de referência.

## 1. Medições que sustentam o roteiro

Medidas com `git ls-files` e `npm view` nesta data, não estimadas:

| Parte | Código (linhas) | Testes (linhas) | Observação |
|---|---|---|---|
| `packages/dv-core` | 4.903 | 4.204 | Ledger, guards, políticas de escada, ferramentas de workspace, provedores |
| `packages/dv-eval` | 5.760 | 5.801 | Oráculo, intake, bench, estatística, autenticação, probe |
| `scripts/` | 952 | — | CLIs: `dv-smoke`, `dv-bench`, `dv-regrade`, `dv-validate-corpus` |

- **Dependência externa do núcleo:** `dv-core` importa `@earendil-works/pi-ai` e `@earendil-works/pi-agent-core`.
- **Essas bibliotecas estão publicadas no npm na versão exata que vendorizamos (1.7.0).** Consultado com `npm view`.
- **O pacote publicado de `pi-ai` já traz os dados do catálogo** (`dist/providers/data/`), verificado com `npm pack --dry-run`. Por isso a base nova não precisa do `runtime-pi` vendorizado, nem do passo de hidratação que exige rede.
- **Acoplamento:** 25 arquivos de `dv-eval` e `scripts` importam `@dv-agent/core`. A fronteira entre núcleo e avaliador precisa ser preservada.

## 2. Decisões que dependem de você

1. **Nome e local do novo repositório.** Criar um repositório no GitHub é uma ação externa. Precisa da sua aprovação explícita.
2. **Histórico.** Recomendo começar sem o histórico do repositório atual e manter o atual como arquivo somente leitura. O histórico continua acessível, com as datas e os commits.
3. **Comportamento durante a migração.** Recomendo migrar **sem mudar comportamento**. As decisões de política (gatilho de escalonamento, teto de consumo) entram depois, em commits separados, com o protocolo correspondente.

## 3. O que migrar, e o que não

**Migrar:**
- `contracts/run-accounting-contract-v4.json` e `v5.json`, **byte a byte**, com os hashes de `contracts/PROVENANCE*.json` conferidos.
- `corpus/` (19 tarefas), `experiments/p1/corpus-pins-v1.json`, `MANIFEST.md` do corpus.
- `packages/dv-core/src` e `test` completos.
- `packages/dv-eval/src` e `test` completos, exceto `probe-results/` e artefatos gerados.
- `scripts/` (CLIs).
- `AGENTS.md`, `CLAUDE.md`, `docs/architecture/SPEC-ESCADA-HARNESS.md`, `docs/architecture/MIGRATION-ROADMAP.md`.
- `claims/claims-v1.json`, como registro de evidências.

**Não migrar (fica no arquivo):**
- `packages/runtime-pi/` (substituído pelo pacote publicado).
- `runs/`, resultados de pilotos interrompidos e `experiments/external-queue/`.
- `experiments/p1/external-terminal-bench-slice-*` e `free-tier-*`: só migrar depois de decidir se são usados.
- Histórico de PRs, branches e conflitos.

**Migrar como documento de referência, sem reescrever:** `BENCHMARK-REPORT.md` e `docs/research/*`. Eles contêm resultados e decisões passadas, e reescrevê-los apagaria o registro.

## 4. Fases

Cada fase termina com um commit que passa typecheck, lint e testes num checkout limpo.

**F0. Esqueleto.** Criar o repositório com `package.json`, `tsconfig`, `biome.json`, `AGENTS.md`, `CLAUDE.md` e a especificação. Conferir os hashes dos contratos contra `PROVENANCE`.
*Aceite:* `npm ci`, typecheck e lint passam sem código ainda.

**F1. Corpus e validador.** Migrar `corpus/`, os pins e `dv-validate-corpus`.
*Aceite:* `dv-validate-corpus --repeats 5` dá 37 de 37, igual ao resultado deste repositório.

**F2. Núcleo.** Migrar `dv-core` com os testes. Trocar a dependência de `runtime-pi` pelas versões publicadas, pinadas em 1.7.0.
*Aceite:* os testes de `dv-core` passam com a mesma contagem. Cada teste que existia continua existindo.

**F3. Avaliador.** Migrar `dv-eval` com os testes. Depende de F2.
*Aceite:* a suíte completa passa; o número de testes é igual ao daqui, menos os que dependem de `runs/`, que ficam marcados como integração opcional.

**F4. CLIs.** Migrar `scripts/` e confirmar que cada comando de `AGENTS.md` roda.
*Aceite:* `dv-smoke` com `--auth-mode faux`, `dv-bench` offline e `dv-regrade` sobre uma execução gerada no próprio repositório novo.

**F5. Reprodução.** Rodar o bench offline nos dois repositórios com as mesmas tarefas e comparar os ledgers, normalizando o identificador aleatório do provedor faux e as datas, como já foi feito na PR #30.
*Aceite:* ledgers idênticos após a normalização. Qualquer diferença é investigada antes de seguir.

**F6. Só então, decisões de política.** Gatilho de escalonamento, teto de consumo e outras decisões da especificação entram em commits separados, cada um com o protocolo correspondente.

## 5. Critérios de aceite da migração

- Checkout limpo passa `npm ci`, typecheck, lint e testes, sem nenhum passo de rede além do `npm ci`.
- Nenhum teste de segurança ou de correção foi perdido. A contagem de testes é igual ou maior, com a lista de exclusões justificada.
- Os contratos têm hashes conferidos contra `PROVENANCE`.
- O relatório de reprodução (F5) está anexado ao repositório novo.

## 6. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Perder uma correção de segurança sem perceber | Migrar testes junto com o código; checar a lista de correções do histórico contra os testes |
| Mudar comportamento sem querer ao trocar a dependência | F2 mede a contagem de testes e os ledgers antes de qualquer mudança de política |
| Contratos com bytes diferentes | Conferir SHA-256 contra `PROVENANCE` antes de commitar |
| Repetir a mesma contradição de política | F6 só depois de a especificação e o protocolo estarem escritos e revisados |
| Versões do `pi-ai` divergirem do vendorizado | Pinar exatamente em 1.7.0 e registrar a versão no `package.json` |

## 7. O que preciso de você

1. Aprovação para criar o repositório novo (nome e local).
2. Confirmação da decisão 2 (sem histórico, com o atual como arquivo) e da decisão 3 (migrar sem mudar comportamento).
3. Depois disso, eu executo F0 e paro para revisão antes de F1.
