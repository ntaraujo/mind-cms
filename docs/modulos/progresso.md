# Progresso

## Responsabilidade
Matrícula, progresso real por aula, conclusão de curso e trilha, certificados com selo, meta semanal e reflexões do aluno.

## Não faz
Não calcula indicadores agregados (Métricas) nem recomenda (Recomendação).

## Dados que é dono
Matrículas, progresso por aula (posição de vídeo, tempo assistido), conclusões, certificados, metas semanais, reflexões (texto mascarado, privado do aluno).

## Publica / consome
Publica `matricula.criada`, `aula.iniciada`, `aula.concluida`, `curso.concluido`, `trilha.concluida`, `reflexao.enviada`, `certificado.emitido`. Consome `presenca.registrada` (conta presença em aula ao vivo).

## Contrato
Matricular, registrar avanço de vídeo, marcar aula de texto concluída, enviar reflexão, ler meu progresso, ler certificados, definir meta semanal.

## Telas
Início, curso, aula, meu progresso.

## Detalhes e decisões
- Vídeo só conta como concluído quando a maior parte foi assistida (limite configurável), senão o abandono no dashboard mente.
- Matrícula e conclusão são máquinas de estado (XState), sem estado intermediário solto.
- Meta semanal escolhida pelo aluno; faltar um dia não zera nada. Sem ranking.
- Reflexão passa pelo filtro de Privacidade; a empresa nunca lê o texto.
- Certificado por curso e por jornada, com link de selo compartilhável.
