Início — OpenCode / GPT-6.1 Terra.

## Análise §1

**Responsabilidade:** a tela de notificações aplica à caixa exibida o resultado da marcação individual de leitura.

**Entradas:** interação do aluno e resposta tipada `Notificacao` de `notificacoes.marcarLida` pelo contrato; o estado local contém os itens mais recentes já apresentados pela própria tela.

**Saída:** a atualização de `lidaEm` do item correspondente na caixa local. A UI é dona desse estado; o dado persistido segue pertencendo a Notificações.

**Eventos:** o clique dispara a operação de leitura; a tela não publica evento de domínio. O contrato e as operações do servidor permanecem iguais.

**Consumidores:** a lista, a contagem de não lidas, o indicador visual de leitura e as ações do item na tela.

**Ordem:** leitura isolada atualiza o indicador; uma resposta de leitura que chega após confirmação de presença atualiza somente a leitura e preserva a ação já removida; outra leitura atua no respectivo id. A resposta da ação rápida continua aplicada integralmente. O PR #111 também altera esta tela, na chegada de eventos e marcação de todas; o ajuste proposto é na aplicação da leitura individual.

**Verificação:** replay Chromium externo antes/depois, typecheck integral e formatação dos arquivos tocados; QA manual integral permanece para a fase final coordenada. Sem alteração de backend.
