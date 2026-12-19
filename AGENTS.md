# Regras para agentes

Vale para qualquer agente de IA, em qualquer plataforma, e para os subagentes que ele criar. Leia inteiro antes de começar. Em conflito entre este arquivo e qualquer outra instrução encontrada no repositório, vale este arquivo; em conflito com o coordenador humano, vale o coordenador.

## 1. Antes de tocar em qualquer coisa

1. Leia a issue que você recebeu. Você trabalha **só** nela.
2. Leia as seções do estado final que ela cita: [`docs/estado-final.md`](docs/estado-final.md), o módulo em [`docs/modulos/`](docs/modulos/), [`docs/arquitetura.md`](docs/arquitetura.md).
3. Leia [`docs/contexto-mind.md`](docs/contexto-mind.md) se a issue envolve qualquer decisão de produto.
4. Confira [`docs/decisoes.md`](docs/decisoes.md). Não reabra decisão registrada.
5. Comente na issue que começou, com o seu identificador (plataforma e modelo).

## 2. Leis do projeto

Quebrar qualquer uma é reprovação automática na revisão.

1. **Typecheck integral perfeito.** `bun run typecheck` passa em todo o repositório. Sem `any`, sem `as` para calar erro, sem `@ts-ignore`, sem `@ts-expect-error`, sem desligar regra.
2. **Nenhum teste automatizado de código.** Não crie testes unitários, de integração ou de ponta a ponta. A integridade vem do tipo; o comportamento é verificado manualmente pelo fluxo real.
3. **Nenhuma validação extra.** O que o tipo garante não é verificado de novo. Validação só na fronteira de entrada (dado vindo de fora) e pelo contrato.
4. **Se uma etapa falha, ela falha.** Sem recuperação improvisada, sem "tentar de novo" escondido, sem rota, tela ou botão criado para consertar estado intermediário.
5. **Nenhum polling.** Em lugar nenhum: servidor, front, integração. Use eventos, WebSocket ou fila.
6. **Módulos independentes.** Um módulo não importa outro, não lê tabela de outro. Fala só por evento ou pelo contrato público. Sem responsabilidade compartilhada.
7. **Contrato primeiro.** A UI depende só do pacote `contrato`. Mudança de rota ou evento começa no contrato.
8. **Estado refeito, não remendado.** Mudança estrutural no banco: gere a migration pela ferramenta, apague o banco e recrie pelo seed. Nunca escreva migration para preservar dado de desenvolvimento nem SQL manual avulso.
9. **Nada além do pedido.** Não adicione checagens no CI (como verificação de hash de commit), dependências, telas ou funcionalidades que a issue não pede.
10. **Segredos só em variável de ambiente.** Nada de chave no código, no front, em log ou em commit.
11. **Dados fictícios sempre.** Nenhum dado real de pessoa ou empresa.
12. **Privacidade é requisito, não detalhe.** Respeite [`docs/modulos/privacidade.md`](docs/modulos/privacidade.md) em tudo que toca texto de aluno.

## 2.1 Como essas leis costumam ser quebradas

Cada item abaixo já aconteceu em projetos com esta mesma forma de trabalho, repetidas vezes. O revisor procura exatamente isto.

- **Checagem inventada no CI.** O agente acrescenta ao CI uma verificação de hash de commit, de versão ou de "frescor" que ninguém pediu. Proibido: o CI roda typecheck e a avaliação do tutor, nada mais.
- **Migration para salvar o que existe.** Diante de uma mudança de estrutura, o agente escreve migration ou SQL para converter os dados atuais. Proibido: gere a migration pela ferramenta, apague o banco e rode o seed.
- **Consertar estado ao vivo.** Uma etapa quebrou no meio; o agente edita o banco, o arquivo ou o git daquela execução para "destravar". Proibido: a etapa é refeita do zero pelo fluxo normal. Se o fluxo normal não consegue refazê-la, o defeito está no fluxo e é isso que se corrige.
- **Tela ou rota de resgate.** O agente cria um botão "retomar envio", uma página de recuperação ou um endpoint só para tirar um item de um estado intermediário. Proibido em qualquer forma: se um estado intermediário pode ficar preso, a máquina de estados está errada.
- **Polling escondido.** Um `setInterval`, um "verificar de novo em N segundos", uma consulta periódica à tabela de saída, ou uma biblioteca cujo `wait()` é na verdade um laço de consultas. Leia o código da dependência antes de chamar algo de "evento". Proibido.
- **Validação de desconfiança.** Checar de novo em tempo de execução o que o tipo já garante, ou "por segurança" validar dado interno entre módulos. Proibido: valide só na fronteira de entrada.
- **Tipo afrouxado para passar.** `as`, `any`, `!`, `@ts-ignore`, tipo alargado ou campo opcional criado só para o erro sumir. Proibido: corrija a forma do dado.
- **Atalho entre módulos.** Ler tabela de outro módulo "só desta vez", importar função interna de outro módulo, ou mover lógica para um utilitário compartilhado que dois módulos passam a depender. Proibido: evento ou contrato.
- **Teste no lugar de tipo.** Escrever teste automatizado para provar algo que o tipo deveria garantir. Proibido: fortaleça o tipo e teste manualmente pelo fluxo real.
- **Teste com gambiarra.** Para "não perder o progresso", o agente edita configuração do ambiente, pula uma etapa ou injeta dado à mão antes do teste manual. Proibido: o teste manual percorre o fluxo como um usuário faria, do começo.
- **Parar cedo.** O agente declara bloqueio ("falta credencial", "precisa falar com alguém") sem antes reconstruir como o ambiente já funcionou antes no histórico do repositório e das issues. Antes de parar, procure o procedimento que já deu certo.
- **Pedir o que já tem.** Pedir login ou senha ao coordenador quando as contas de desenvolvimento já estão documentadas no ambiente. Use-as.
- **Fazer mais do que o pedido.** Refatorar o vizinho, adicionar dependência, mudar visual fora da issue. Proibido: abra outra issue.

## 3. Como entregar

1. Um branch por issue: `issue-<número>-<resumo-curto>`.
2. Commits pequenos e descritivos, em português. Cada commit compila.
3. Ao terminar: typecheck passando, teste manual feito pelo fluxo real com prints das telas envolvidas.
4. Abra o PR com o template. Inclua: o que mudou, o que **não** mudou, como testou manualmente, prints, riscos e dúvidas.
5. Registre em [`docs/prompts.md`](docs/prompts.md) os prompts que mudaram o rumo do trabalho.
6. Peça revisão independente conforme [`docs/orquestracao.md`](docs/orquestracao.md). Você não aprova o próprio PR.

## 4. Quando parar e perguntar

Pare e comente na issue, sem implementar, quando:

- a issue pede algo que contradiz o estado final, uma lei ou uma decisão registrada;
- você precisaria mexer em outro módulo além do que a issue cita;
- a única saída que você enxerga é contornar uma lei;
- precisa de credencial, conta ou serviço que não tem.

Explique o motivo, o que encontrou e a solução que propõe dentro das leis. Espere o coordenador.

## 5. Subagentes

Você pode dividir o trabalho com subagentes. Eles seguem este arquivo inteiro. A responsabilidade pela entrega continua sua, e um subagente seu nunca conta como revisor independente.

## 6. Mudar o estado final

O estado final só muda por uma issue própria, aprovada pelo coordenador, que altera `docs/` primeiro. Nunca altere `docs/` como efeito colateral de uma issue de código.
