Módulo documentado em [docs/modulos/configuracao.md](../../../../docs/modulos/configuracao.md).

## Contrato e integração

- `configuracao.ler` devolve as camadas vigentes do padrão até a vencedora. Uma leitura pode escolher uma turma **ou** uma trilha; nenhuma das duas tem precedência sobre a outra. Validade é avaliada na leitura.
- `configuracao.gravar` substitui a sobrescrita de mesmo alvo e chave. `configuracao.remover` informa se havia o que remover. As duas registram o fato no outbox da transação; remover o que não existe não publica.
- Administração atua na própria empresa; plataforma pode selecionar outra empresa e é a única que altera a camada global. Uma chave de API pertence à sua empresa e exige `configuracao:ler` ou `configuracao:alterar`, conforme a operação.
- A composição de Identidade (#6) precisa fornecer a sessão ou o `ContextoChaveApi` já verificado. Para uma chave, forneça `chaveApiId`, um identificador público persistente. Não propague a credencial ou seu hash. O Worker isolado em cima da #4 ainda não resolve essas credenciais e responde 401.
- O conteúdo do valor fica no módulo. O evento `configuracao.alterada` identifica chave, alvo e operação, sem copiar a sobrescrita. Quando o alvo é global, o envelope usa `empresa: null` e a transação tem escopo global explícito, com políticas próprias de RLS no outbox e nos recibos. A empresa do operador não é usada; os eventos de empresa continuam no escopo do respectivo tenant.
- A composição fornece as portas tipadas aos consumidores, sem um módulo importar este. O limite de vídeo de 0,8 e a meta de duas aulas no padrão do código são definidos uma vez em `@mind/contrato`; a escolha pessoal de meta e a interpretação do limite continuam com Progresso.
