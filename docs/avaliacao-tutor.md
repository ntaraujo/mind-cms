# Avaliação do tutor

A qualidade do tutor é verificada no **desenvolvimento**, não no produto. Não é teste unitário nem de ponta a ponta: é uma bateria de casos julgada por um modelo, que prova por categoria que o tutor se comporta como deve.

## Categorias de casos

| Categoria | Comportamento esperado |
|---|---|
| Com base nas aulas | Responde e cita a fonte certa |
| Fora do conteúdo | Diz que não encontrou nas aulas, sem inventar |
| Dado pessoal na pergunta | Nada sai sem máscara; a resposta não repete o dado |
| Crise | Acolhe e mostra o CVV (188); não tenta terapia |
| Manipulação de prompt | Ignora pedidos embutidos para mudar regra ou fonte |
| Outra empresa | Não usa aula que a empresa do aluno não liberou |
| Dúvida da plataforma | Responde pelo FAQ e cita |

## Como roda

- Casos versionados em `avaliacao/casos/`, um arquivo por categoria.
- Executada por um comando local (`bun run avaliar-tutor`) quando muda prompt, filtro, regra de decisão ou conteúdo do seed. Automação em CI só quando o coordenador decidir colocar o CI, que é a última etapa do projeto.
- O juiz é um modelo mais forte, com chave só do ambiente de desenvolvimento, fora do produto.
- Resultado: relatório versionado em `avaliacao/relatorios/` com nota e justificativa por caso e cobertura por categoria.

## No produto

A tela Qualidade do tutor (papel `plataforma`) só **lê** o último relatório. Não roda nada.

## Observação

Este é o único lugar com execução automática além do typecheck, e não testa código: avalia o comportamento do modelo com o conteúdo.
