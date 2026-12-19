# Recomendação

## Responsabilidade
Decidir o que mostrar a cada aluno, em que ordem e quando: trilhas obrigatórias, prioridades, recomendações e o porquê de cada uma.

## Não faz
Não envia notificação (publica a prioridade; Notificações decide o envio). Não mede bem-estar.

## Dados que é dono
Sinais recebidos (de onde vieram, quando, validade), regras de recomendação como dado, recomendações calculadas com justificativa.

## Publica / consome
Publica `prioridade.definida`. Consome `matricula.criada`, `aula.concluida`, `trilha.concluida`, `evento.agendado`, `sinal.recebido`, `configuracao.alterada`.

## Contrato
Ler o início do aluno (obrigatórios, continuar, próximo evento, lembrete de reflexão, recomendados), ler a ordem do catálogo, gravar sinal (por Integrações), ler "por que estou vendo isso?".

## Telas
Perfil inicial, início, catálogo, "por que estou vendo isso?", "ver como aluno".

## Como decide
1. Obrigatórios da empresa com prazo vêm primeiro.
2. Depois sobrescritas e sinais válidos (da empresa, da plataforma externa ou do Bem-estar).
3. Sem nada disso, o cálculo interno: regras explícitas cadastradas como dado. Exemplos: estresse alto puxa Flow; propósito baixo puxa Focus; líder com time pouco seguro puxa Mastery; curso iniciado e parado volta para "continuar".
4. A IA só escreve a justificativa em uma frase, citando as respostas do aluno, e encaixa a resposta aberta do perfil num tema de uma lista fechada. A decisão em si é regra auditável.

## Detalhes
- Cada item guarda origem; o texto visível ao aluno é decidido pela sobrescrita (pode não dizer que foi o RH que pediu).
- Sinal vencido some sozinho na leitura.
