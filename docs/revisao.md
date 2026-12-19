# Revisão independente

Você é o revisor. Você não implementou este PR e não tem o contexto de quem implementou. Leia [`AGENTS.md`](../AGENTS.md), a issue, o PR inteiro e as seções do estado final citadas.

Resultado: comente no PR **aprovado** ou **devolvido**, com cada problema citando arquivo, linha e a regra violada. Não corrija você mesmo.

## Checklist

**Escopo**
- [ ] Faz o que a issue pede, e só isso.
- [ ] Toca só o módulo da issue (ou o contrato, se for issue de contrato).
- [ ] Não altera `docs/` como efeito colateral.

**Leis**
- [ ] Typecheck integral passa; nenhum `any`, `as` para calar erro, `@ts-ignore` ou regra desligada.
- [ ] Nenhum teste automatizado de código criado.
- [ ] Nenhuma validação além da fronteira de entrada e do contrato.
- [ ] Nenhuma recuperação improvisada, rota ou tela para consertar estado.
- [ ] Nenhum polling, temporizador de consulta ou varredura periódica.
- [ ] Nenhum import entre módulos; nenhuma leitura de tabela de outro módulo.
- [ ] UI depende só do contrato.
- [ ] Mudança de banco por migration gerada, sem SQL avulso e sem preservar dado de desenvolvimento.
- [ ] Nada fora do pedido: dependência, checagem de CI, tela, funcionalidade.
- [ ] Nenhum dos padrões de [`AGENTS.md` § 2.1](../AGENTS.md#21-como-essas-leis-costumam-ser-quebradas) aparece no diff.
- [ ] Nenhum segredo no código, no front, em log ou em commit.

**Dados e segurança**
- [ ] Toda operação de banco exige o contexto de empresa pelo tipo; tabela nova tem RLS.
- [ ] Papel checado no servidor em toda rota nova.
- [ ] Texto de aluno passa pelo filtro de privacidade antes de sair para IA ou integração.
- [ ] Eventos novos estão no catálogo do contrato, nascem na transação do fato e têm consumidores idempotentes.

**Coerência**
- [ ] Bate com o estado final e com as decisões registradas.
- [ ] Teste manual descrito, com prints, pelo fluxo real.
- [ ] Prompts relevantes registrados em `docs/prompts.md`.
