# Métricas

## Responsabilidade
Calcular os indicadores do dashboard em SQL e servi-los rápido.

## Não faz
Não guarda fato de origem; mantém só projeções que consegue reconstruir a partir dos eventos.

## Dados que é dono
Projeções por empresa: matrículas, inícios e conclusões por aula, presenças, respostas do tutor.

## Publica / consome
Não publica. Consome `matricula.criada`, `aula.iniciada`, `aula.concluida`, `curso.concluido`, `presenca.registrada`, `inscricao.confirmada`, `tutor.respondido`.

## Contrato
Ler dashboard da empresa com filtros de período, jornada e (plataforma) empresa.

## Telas
Dashboard do admin; qualidade do tutor (parte de uso).

## Definições (cada uma é uma consulta SQL documentada aqui e no README)
- **Matrículas**: matrículas criadas no período.
- **Taxa de conclusão**: matriculados que concluíram ao menos um curso no período ÷ matriculados no período.
- **Aulas com mais abandono**: para cada aula, alunos que a iniciaram e não a concluíram nem iniciaram nenhuma aula posterior do mesmo curso ÷ alunos que a iniciaram. Ordenado do maior para o menor.
- **Inscritos e presentes por evento**.

## Detalhes
- Resultado em cache por empresa e filtro, invalidado pelo evento que altera o número (nunca por tempo fixo sozinho).
- Índices nas colunas de empresa, aula, curso e data usadas nas consultas.
