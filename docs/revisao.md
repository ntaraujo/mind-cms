# Revisão independente

Você é o revisor. Você não implementou este PR e começou com contexto limpo: não recebeu a conversa, o raciocínio nem um resumo de quem implementou. Se recebeu, diga isso no início do parecer e peça outro revisor. Leia [`AGENTS.md`](../AGENTS.md) inteiro, a issue, o PR inteiro (diff e arquivos gerados) e as seções do estado final citadas.

Resultado: comente no PR **aprovado** ou **devolvido**, com cada problema citando arquivo, linha e a regra violada (número da seção do `AGENTS.md`). Não corrija você mesmo. Na dúvida, devolva com a pergunta.

## Como o parecer entra no GitHub

- O PR é aberto pelo implementador **antes** de o revisor começar. O parecer é publicado como comentário de review no próprio PR (`gh pr review <número> --comment` ou equivalente), identificado no início como **"Revisão independente — <plataforma/modelo>"**.
- A aprovação também fica registrada no PR, com a decisão explícita.
- Cada apontamento precisa ser acionável, mostrar arquivo/linha/regra e caber no escopo da issue e do estado final.
- O coordenador avalia se cada apontamento procede e está no escopo. Ele pode aceitar, pedir esclarecimento ao revisor ou recusar justificando no próprio PR; apontamento fora do escopo ou que contrarie decisão registrada não é aplicado. A palavra final sobre o que entra no escopo é do coordenador.

## Checklist

**Análise (AGENTS.md § 1)**
- [ ] O PR traz responsabilidade, entradas, saída, evento, consumidores e o comportamento fora de ordem.
- [ ] A análise bate com o código.

**Escopo**
- [ ] Faz o que a issue pede, e só isso; toca só o módulo da issue (ou o contrato).
- [ ] Não altera `docs/` como efeito colateral.

**Regras indivisíveis (AGENTS.md § 2)**
- [ ] 2.1 Typecheck integral passa, com comando e escopo informados; nenhum `any`, `as`, `!`, supressão, opcional por conveniência, `try/catch` que engole, fallback; zero diagnóstico novo.
- [ ] 2.2 Mudança de forma propagada a todos os produtores e consumidores, inclusive mock, UI e seed.
- [ ] 2.3 Validação só na fronteira; nenhuma regra de produto inventada; nenhuma validação "ajustada para passar".
- [ ] 2.4 Falhas explícitas, com causa original; efeito secundário não bloqueia o principal.
- [ ] 2.5 Toda operação nova termina em resultado definitivo; espera tem prazo; pausa e falha distintas; nenhuma dependência circular.
- [ ] 2.6 Nenhum polling, inclusive dentro de dependência; nenhuma leitura redundante.
- [ ] 2.7 Eventos registrados na transação do fato e publicados só após o commit; rollback descarta; consumidores idempotentes.
- [ ] 2.8 Nenhum import ou leitura entre módulos; nenhum utilitário que acople módulos; tentativas isoladas.
- [ ] 2.9 Nenhuma rota, tela ou botão de resgate; nenhuma edição de estado ao vivo.
- [ ] 2.10 Mudança de banco por migration gerada; sem preservação de dado; sem SQL avulso.
- [ ] 2.11 Nada fora do pedido: CI ou checagem nele, dependência, infraestrutura, tela.
- [ ] 2.12 Nenhum segredo exposto; dados fictícios; texto de aluno passa pelo filtro de privacidade.

**Dados e segurança**
- [ ] Toda operação de banco exige o contexto de empresa pelo tipo; tabela nova tem RLS.
- [ ] Papel checado no servidor em toda rota nova.

**Verificação (AGENTS.md § 3)**
- [ ] Nenhum teste automatizado criado ou rodado.
- [ ] Teste manual descrito, pelo fluxo real desde a tela inicial, com prints, incluindo uma ordem fora do comum.

**Padrões conhecidos (AGENTS.md § 8)**
- [ ] Nenhum dos padrões da lista aparece no diff.
