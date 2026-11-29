# Especificação-alvo: escada, roteamento e harness do dv-agent

**Status:** rascunho para revisão. Versão 0.1, 2026-11-29.

**Para quem é:** o agente de código que trabalha neste repositório. Este documento diz o que o projeto **deve ser**, derivado da evidência externa. Não descreve o que o código faz hoje. Diferenças entre o código e esta especificação devem ser tratadas como trabalho a fazer, não como comportamento correto.

## 0. Regras para o agente ao usar este documento

1. Não atribua a um artigo um número que não esteja marcado como **lido no texto** (nível A). Números de resumo, de busca ou de fonte secundária ficam como nível B ou C e não podem ser citados como fato.
2. Cada regra abaixo tem um **nível de confiança**. Uma regra de confiança baixa é uma hipótese a testar, não um requisito.
3. Não trate esta especificação como prova. Ela organiza o que a evidência sustenta e o que ainda não sustenta.
4. Qualquer mudança nas regras, nas métricas ou nos critérios de decisão exige nova versão deste documento, com data.

## 1. Níveis de evidência usados

- **A:** o texto da fonte foi lido e o número ou a frase foi conferido no texto.
- **B:** a informação veio de página lida parcialmente, de resumo ou de fonte secundária. Precisa de confirmação antes de ser citada como fato.
- **C:** sem evidência verificada.

**Níveis de confiança das regras:** alta, média ou baixa. Confiança alta exige evidência A em mais de uma fonte, ou evidência interna reprodutível.

## 2. Escopo

**Dentro do escopo:**
- escada de modelos com escalonamento por falha verificada;
- roteamento por passo e roteamento de recuperação, como candidatos;
- medição de custo, qualidade e incerteza;
- isolamento e reprodutibilidade do verificador.

**Fora do escopo, por falta de evidência:**
- **Roteamento entre harnesses diferentes.** Nenhuma fonte lida testa roteamento de resultado entre harnesses. O estudo da Berkeley mede custo por harness, não ganho de qualidade por roteamento (ver R9).
- **Limiar de compactação de 85%.** Não há fonte verificada. A compactação atual é por regra, sem limiar de ocupação.
- **Orçamento pré-chamada baseado em estado de autorização.** A fonte citada (arXiv 2611.06764) é um survey e não foi verificada nesse ponto.

## 3. Regras

### R1. Escalonar só depois de falha verificada

**Regra:** o modelo barato é a primeira tentativa. O modelo forte entra só quando a verificação objetiva reprova a saída do barato. Escalonar por outro sinal (como confiança declarada pelo modelo) não está coberto pela evidência.

**Evidência externa:**
- *Reducing Inference Cost of Coding Agents with Timeout Cascades* (arXiv 2611.24324), **nível A**. Modelo pequeno (GLM-4.7-Flash) primeiro; escalonamento para o modelo grande (GLM-4.7) em falha ou timeout; reinício frio no modelo grande. Benchmark SWE-bench Verified (500 tarefas), harness mini-swe-agent. Redução de custo de 33,5% nas tarefas fáceis e 16,4% no total, em horas de GPU. Os autores escrevem que tratam o resultado principal como "cost reduction without accuracy loss", com a ressalva de que cada par modelo-tarefa foi executado **uma vez**.
- *CodeRescue* (arXiv 2607.19338), **nível A**. Escalonamento para um modelo forte depois de falha. Um ponto de operação com solve rate de 0,717 contra 0,686 de sempre escalonar, a 35% do custo. Em outra família de modelos (Gemini), o mesmo método não superou sempre escalonar.

**Evidência interna:** `docs/research/STUDY-ADAPTIVE-HARNESS-SCALING.md` §8.7 registra que, no holdout, um único escalonamento custou cerca de 5,4 vezes o degrau barato.

**Confiança:** média. Duas fontes lidas no texto apontam na mesma direção, com ressalvas de execução única e de uma família de modelos.

### R2. Teto de custo no degrau barato antes de escalar

**Regra:** antes de escalar, o degrau barato tem um teto de consumo. A unidade do teto (tokens, tempo de parede ou dólares) deve ser fixada antes da medição e declarada no relatório.

**Evidência externa:**
- O timeout cascade usa tempo como gatilho de escalonamento, nível A.

**Evidência interna:** o estudo registra que o escalonamento caro motivou o teto. Nenhuma fonte lida compara tetos em tokens com tetos em tempo.

**Confiança:** média quanto à necessidade de teto; baixa quanto à unidade. A unidade é uma decisão a tomar, não um fato.

### R3. Custo por tarefa resolvida como métrica principal

**Regra:** a comparação de custo usa custo por tarefa resolvida. A taxa de resolução é a restrição de qualidade. Custo por chamada não basta.

**Evidência externa:**
- *Terminal-Bench 2.1, SUBMIT.md*, **nível A**. "Errored trials count as reward 0 — they are not excluded from the metric." Erros entram no denominador como falha.
- *Engineering Reliable Coding Agents* (arXiv 2608.13867), **nível B**, via busca. Recomenda custo por resultado aceito. Não foi lido no texto.

**Evidência interna:** o contrato v4 proíbe tratar `null` como zero (`FREE != ZERO_COST`). Isso é regra do próprio repositório.

**Confiança:** alta para erro como falha e `null` diferente de zero. Média para a escolha de custo por tarefa resolvida como métrica principal.

### R4. Unidade de custo declarada, sem misturar

**Regra:** cada relatório declara a unidade de custo (USD, tokens, tempo de parede ou horas de GPU). Não se comparam unidades diferentes como se fossem a mesma.

**Evidência externa:**
- O estudo da Berkeley usa **USD por chamada**, com preço por tipo de token, **nível A** para o trecho lido.
- O timeout cascade usa **horas de GPU**, **nível A**. A fonte diz que a soma de GPU-horas pode superar o consumo real de hardware, dependendo do paralelismo.

**Confiança:** alta. As duas fontes usam unidades diferentes, e isso precisa ser declarado.

### R5. Tamanho de amostra e repetições

**Regra:** uma comparação só é conclusiva com um número mínimo de repetições por tarefa, e com intervalo de incerteza calculado por reamostragem pareada por tarefa ou erro padrão agrupado por tarefa. Uma execução por par não basta para afirmar diferença.

**Evidência externa:**
- *Terminal-Bench 2.1, SUBMIT.md*, **nível A**: "at least 5 trials per task", e o cálculo de erro padrão ("Submission Summary").
- *Timeout cascade*, **nível A**: os autores reconhecem que uma execução por par pode confundir variação entre execuções com diferença real entre modelos.
- *CodeRescue*, **nível A**: não encontrei intervalo de confiança nem teste de significância. Uma diferença de 3 pontos com n=360 não é testada.

**Evidência interna:** o estudo do holdout registra que a mesma configuração variou quase três vezes em tokens entre execuções idênticas (§8.6).

**Confiança:** alta.

### R6. Verificação objetiva fixa e validada antes da medição

**Regra:** o oráculo de cada tarefa é validado antes de qualquer medição: a solução de referência passa, a versão com erro reprova, e o veredito é estável em repetições. Tarefas sem validação não entram em comparações.

**Evidência externa:**
- *Terminal-Bench 4.1*, via página do Snorkel, **nível B**: a versão 4.1 revisou verificadores, e reavaliar os trials da 4.0 com os verificadores novos inverteu cerca de 1% das recompensas, sem mudar o ranking dentro do intervalo previamente reportado.
- O repositório `terminal-bench` recomenda rodar as soluções de referência 5 vezes (`-k 5`) para confirmar que a tarefa funciona, **nível B**, via busca.

**Evidência interna:** a validação do corpus, feita nesta rodada, passou em 37 de 37 verificações com 5 repetições.

**Confiança:** média. A evidência externa é de página lida parcialmente.

### R7. Mudança no harness exige regressão em tarefas antigas

**Regra:** qualquer alteração no harness (prompt, lógica de execução ou ferramentas) é aceita só depois de rodar um conjunto fixo de tarefas anteriores. Uma mudança que melhora uma tarefa nova e piora uma antiga é rejeitada ou revista.

**Evidência externa:**
- *Can Coding Agents Sustain Continual Evolution without Forgetting?* (arXiv 2611.03219), **nível A** para o trecho lido. Um harness evoluído em SWE-Bench, depois evoluído em FeatureBench, caiu de 94,0% para 32,0% em SWE-Bench (queda relativa de 66%). Em SWT-Bench, de 100% para 62%.
- O mesmo artigo **não testa** nenhum gate de regressão. Não o cite como prova de que o gate funciona.

**Ressalva:** o artigo lido usa 50, 50 e 30 instâncias por benchmark, uma única família de modelo e nenhum intervalo de confiança.

**Confiança:** alta para o risco de esquecimento; baixa para a eficácia do gate. A eficácia do gate é hipótese a testar.

### R8. Verificador isolado: usuário sem privilégio e sem rede

**Regra:** o código do agente roda sob uma identidade sem privilégio, e o verificador roda sem rede. Quando o isolamento não está disponível, o relatório declara a ausência.

**Evidência externa:**
- *Terminal-Bench 4.1*, via página do Snorkel, **nível B**: o "Worker" executa código submetido como usuário sem privilégio, sem acesso aos testes e sem escrever a recompensa. O artigo ressalva que não é um sandbox geral.
- *Harbor*, `verifier.py`, **nível A** para o trecho lido: o verificador roda como `default_user` e a limpeza de arquivos de recompensa roda como root. Não lemos a parte de rede.

**Evidência interna:** o repositório tem as opções `verifierIdentity` e `networkIsolation`, testadas em ambiente com root. O padrão ainda é desligado.

**Confiança:** média.

### R9. Roteamento de recuperação e por passo: candidatos, não obrigatórios

**Regra:** roteamento por passo e roteamento de recuperação são **candidatos**. Não são obrigatórios. Só entram se um experimento pré-registrado mostrar ganho em custo por tarefa resolvida, com a taxa de resolução dentro da margem.

**Evidência externa:**
- *AgentRouter* (arXiv 2609.22951), **nível A** para o que foi lido. Quatro camadas de modelo, classificador de 12 milhões de parâmetros, restrição de qualidade de 97% da fronteira. Resultado: 71,8% de redução de custo, 97,3% de qualidade. Dados de um conjunto próprio de 2.400 trajetórias. Não há intervalo de confiança no texto lido. Degradação de 6 a 9% quando testado em framework não visto (AutoGen).
- *CodeRescue*, **nível A** (ver R1).
- *Berkeley, harness cost* (arXiv 2611.12122), **nível A** para o trecho lido. Claude Code e Codex custaram cerca de 2 vezes mais que harnesses básicos, com acurácia parecida. Isso é custo de harness, não roteamento de qualidade.

**Confiança:** baixa. Cada fonte tem um conjunto próprio, sem replicação independente.

### R10. Baselines obrigatórias em qualquer comparação

**Regra:** qualquer afirmação de ganho compara com pelo menos: o modelo forte sozinho, o modelo barato sozinho, e a cascata. Sem as três, o resultado não atribui o efeito à cascata.

**Evidência externa:** o timeout cascade e o AgentRouter usam baselines de modelo fixo e de outros roteadores, **nível A**.

**Evidência interna:** o protocolo da cascata com modelos gratuitos (`docs/research/CASCADE-FREE-TIER-PROTOCOL.md`) já define os três braços.

**Confiança:** alta.

## 4. Lacunas declaradas

- Não há evidência verificada de que o roteamento entre harnesses melhore resultado de qualidade.
- Não há evidência verificada para o limiar de 85% de compactação.
- Não há evidência verificada de que um gate de regressão reduza esquecimento. Há evidência de que o esquecimento acontece.
- Os resultados citados vêm de poucas famílias de modelo e de benchmarks próprios ou pequenos. Nenhum deles substitui um experimento local.

## 5. Como esta especificação muda

- Nova evidência A que contradiga uma regra exige revisão da regra, com data.
- Evidência B só muda uma regra depois de confirmada no texto completo.
- Mudança de métrica ou de critério de decisão invalida os experimentos que dependem dela.
