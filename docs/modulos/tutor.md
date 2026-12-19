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
1. **Mascarar**: o texto já chega mascarado do navegador e passa de novo pelo filtro do servidor.
2. **Limite**: rate limit por aluno (binding nativo do Worker).
3. **Crise**: se a mensagem indica risco à vida, não busca nada; responde com acolhimento e o CVV (188). Regra fixa no código.
4. **Buscar**: pgvector traz as aulas mais próximas, só das que a empresa liberou (RLS).
5. **Reordenar**: reranker do Workers AI.
6. **Decidir**: modelo de decisão (Clef-flash no Workers AI) recebe a pergunta, a aula aberta e o catálogo de candidatos (aulas encontradas, documentos de apoio, habilidades como "fora do escopo" e "LGPD") e responde manter ou fechar para cada um, com validação rígida: toda pergunta respondida, nenhuma duplicada, nenhuma recusa.
7. **Recusar ou responder**: se nada foi mantido, responde que não encontrou nas aulas, sem chamar o modelo principal. Regra no código, não pedido no prompt. Se algo foi mantido, o modelo principal responde só com isso e cita cada fonte com link que abre a aula no ponto certo.

Tudo que vem do aluno é evidência não confiável: pedidos embutidos para mudar regra ou escolher fonte não têm autoridade.

## Mensagens de etapa
Cada etapa emite uma mensagem real a partir do próprio evento, nunca texto decorativo com tempo fixo. Exemplos: "protegi um dado pessoal antes de enviar", "procurando nas aulas da jornada Mastery", "achei três aulas sobre feedback", "usando a aula Conversas difíceis". Se a busca não achar nada, a mensagem diz isso.

## Provedores
Atrás de um serviço no Effect, configurável pelas camadas: padrão Workers AI (custo zero, mesma infraestrutura). Alternativas configuráveis sem mudar código. Validar logo no início o consumo de cota por pergunta, inclusive do modelo de decisão.

## Qualidade
Avaliação por casos e juiz roda no desenvolvimento, não no produto. Ver [`../avaliacao-tutor.md`](../avaliacao-tutor.md).
