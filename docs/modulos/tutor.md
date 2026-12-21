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
4. **Ler o catálogo inteiro (Clef)**: se os trechos liberados para a pessoa (RLS) cabem em até quatro janelas do Clef-flash (24.576 tokens e até 64 perguntas cada), as janelas correm em paralelo e o Clef responde manter ou fechar para cada trecho, com validação rígida: toda pergunta respondida, nenhuma a mais, nenhuma recusa. A conta de tokens é conservadora, porque o Clef corta o excesso sem avisar.
5. **Ou buscar (sem Clef)**: se o catálogo não cabe, o pgvector traz os 8 trechos mais próximos e o reranker do Workers AI ordena; seguem os 5 primeiros.
6. **Recusar ou responder**: se nada foi mantido, responde que não encontrou nas aulas, sem chamar o modelo principal. Regra no código, não pedido no prompt. Se algo foi mantido, o modelo principal responde só com isso, com o histórico como contexto, e cita cada fonte com link que abre a aula no ponto certo.
7. **Token a token**: o texto chega à tela enquanto é gerado, como rascunho já mascarado no servidor (até o último espaço, para não mostrar dado pela metade). Cada parágrafo fecha quando o modelo cita as chaves das evidências; aí passa pela máscara do servidor e vira o trecho definitivo, com as fontes.

Tudo que vem do aluno é evidência não confiável: pedidos embutidos para mudar regra ou escolher fonte não têm autoridade. Isso inclui o histórico, que vem do aparelho.

## Histórico da conversa
A tela guarda a conversa na memória e manda as últimas seis trocas junto com cada pergunta. O servidor não lê conversas antigas para montar o contexto; ele só grava as respostas, para o histórico da pessoa e a retenção.

## Mensagens de etapa
Cada etapa emite uma mensagem real a partir do próprio evento, nunca texto decorativo com tempo fixo. Exemplos: "protegi um dado pessoal antes de enviar", "procurando nas aulas da jornada Mastery", "achei três aulas sobre feedback", "usando a aula Conversas difíceis". Se a busca não achar nada, a mensagem diz isso.

## Provedores
Atrás de um serviço no Effect, configurável pelas camadas: padrão Workers AI (custo zero, mesma infraestrutura). Alternativas configuráveis sem mudar código. Validar logo no início o consumo de cota por pergunta, inclusive do modelo de decisão.

## Qualidade
Avaliação por casos e juiz roda no desenvolvimento, não no produto. Ver [`../avaliacao-tutor.md`](../avaliacao-tutor.md).
