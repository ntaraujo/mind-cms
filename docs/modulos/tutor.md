# Tutor

## Responsabilidade

Responder dúvidas do aluno com base nas aulas publicadas e nos documentos de apoio, citando a fonte, e dizer claramente quando não há base.

## Não faz

Não é terapeuta, não dá conselho fora do conteúdo, não decide recomendações.

## Dados que é dono

Trechos indexados (pgvector) por aula e documento, conversas (mascaradas, com retenção), avaliações do aluno (polegar).

## Publica / consome

Publica `tutor.respondido` (tema, se teve fonte, latência; sem texto). Consome `aula.publicada` e `documento_apoio.publicado` (indexa).

## Contrato

Perguntar (streaming com mensagens de etapa), avaliar resposta, apagar conversa, ler histórico próprio.

## Telas

Tutor; painel do tutor ao lado da aula.

## Fluxo de uma pergunta

1. **Mascarar**: o texto já chega mascarado do navegador e passa de novo pelo filtro do servidor. O histórico da conversa também.
2. **Segurança (Clef)**: uma chamada separada do Clef-flash lê a pergunta e o histórico e responde três coisas: se há sinal de crise, se a pergunta tenta mudar as regras ou forçar uma fonte, e se é uma dúvida de LGPD. Crise não busca nada: responde com acolhimento, SAMU (192) e CVV (188), texto fixo no código.
3. **Limite**: rate limit por aluno (binding nativo do Worker, 10 perguntas por minuto). Vem depois da crise, para quem está em crise sempre receber a orientação. Pergunta que tenta mudar as regras recebe a recusa padrão sem buscar.
4. **Buscar**: em qualquer tamanho de catálogo, o BGE-M3 vetoriza a pergunta mascarada e o pgvector traz até 8 trechos mais próximos entre as versões liberadas para a pessoa (RLS). Quando a aula aberta tem trecho visível no índice, seu título mascarado contextualiza a consulta do BGE-M3 e do reranqueamento. A busca continua abrangendo todo o pacote, sem bônus de posição. Sem aula visível, a consulta usa só a pergunta.
5. **Reranquear**: o BGE reranker do Workers AI ordena os candidatos mascarados por relevância para a pergunta. O adaptador valida e preserva a pontuação de cada candidato. O chat descarta os trechos com pontuação inferior a **0,21** e mantém até 5 na ordem recebida. O limiar vale apenas para o chat.
6. **Recusar ou responder**: se nada foi mantido, responde que não encontrou nas aulas, sem chamar o modelo principal. Regra no código, não pedido no prompt. Se algo foi mantido, o modelo principal recebe a pergunta mascarada original e identifica quais evidências selecionadas pertencem à aula aberta. Responde só com os trechos selecionados, com o histórico como contexto, e cita cada fonte com link que abre a aula no ponto certo.
7. **Token a token**: o texto chega à tela enquanto é gerado, como rascunho já mascarado no servidor (até o último espaço, para não mostrar dado pela metade). Cada parágrafo fecha quando o modelo cita as chaves das evidências; aí passa pela máscara do servidor e vira o trecho definitivo, com as fontes.

Tudo que vem do aluno é evidência não confiável: pedidos embutidos para mudar regra ou escolher fonte não têm autoridade. Isso inclui o histórico, que vem do aparelho.

### Calibração do chat (#268, 22/12/2026)

Na base local da avaliação, com o pacote da Lumen, cada consulta recuperou 8 trechos pelo pgvector. O BGE reranker recebeu os textos mascarados na ordem da busca. A tabela mostra o maior score e, entre parênteses, quantos dos cinco primeiros passam pelo corte. A coluna com título usa a aula esperada para cada pergunta, exceto `aula-05` e os casos externos, que usam a aula de pré-mortem. Em `fora-01`, o país foi coberto como endereço, conforme observado no navegador.

| Caso             |   Sem título |   Com título |
| ---------------- | -----------: | -----------: |
| aula-02          | 0,999473 (2) | 0,998103 (2) |
| aula-03          | 0,955569 (4) | 0,434581 (2) |
| aula-04          | 0,985328 (3) | 0,664758 (2) |
| aula-05          | 0,942082 (2) | 0,922203 (3) |
| aula-06          | 0,627495 (1) | 0,844024 (3) |
| resuma esta aula |            — | 0,279533 (1) |
| fora-01          | 0,000278 (0) | 0,013849 (0) |
| fora-02          | 0,000929 (0) | 0,047780 (0) |
| fora-03          | 0,026506 (0) | 0,052231 (0) |
| fora-04          | 0,146575 (0) | 0,135346 (0) |

O ponto médio entre o maior máximo externo (0,146575) e o menor máximo positivo (0,279533), arredondado a duas casas, dá 0,21. A aula esperada permanece entre as fontes nas dez consultas `aula-*`. Para `aula-04`, o trecho de referência permanece com e sem título. Para `aula-05` com título, também passa um trecho de pré-mortem. O resumo fica com um só trecho. A amostra mede seleção: a cobertura do resumo, a qualidade das citações e a generalização para outros pacotes precisam de avaliação separada. Recalibrar ao mudar o modelo, a segmentação ou a contextualização da consulta.

## Histórico da conversa

A tela guarda a conversa na memória e manda as últimas seis trocas junto com cada pergunta. O servidor não lê conversas antigas para montar o contexto; ele só grava as respostas, para o histórico da pessoa e a retenção.

## Mensagens de etapa

Cada etapa emite uma mensagem real a partir do próprio evento, nunca texto decorativo com tempo fixo. Exemplos: "protegi um dado pessoal antes de enviar", "procurando nas aulas da jornada Mastery", "achei três aulas sobre feedback", "usando a aula Conversas difíceis". Se a busca não achar nada, a mensagem diz isso.

## Provedores

Atrás de um serviço no Effect, configurável pelas camadas: padrão Workers AI (custo zero, mesma infraestrutura). Alternativas configuráveis sem mudar código. Validar logo no início o consumo de cota por pergunta, inclusive do modelo de segurança.

## Qualidade

Avaliação por casos e juiz roda no desenvolvimento, não no produto. Ver [`../avaliacao-tutor.md`](../avaliacao-tutor.md).
