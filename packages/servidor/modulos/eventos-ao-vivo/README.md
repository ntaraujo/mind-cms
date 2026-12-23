Módulo documentado em [docs/modulos/eventos-ao-vivo.md](../../../../docs/modulos/eventos-ao-vivo.md).

## Composição

- A agenda e o detalhe têm contexto de empresa; as ações de aluno e plataforma exigem os respectivos papéis. O detalhe não revela o link do serviço de vídeo; o aluno o recebe no comando que registra presença.
- `criarRotasAoVivo` recebe os definidores autenticados da aplicação, o serviço de banco e as leituras autenticadas de pacote e empresa pelo contrato público de Empresas. No branch isolado sobre #4 o Worker ainda nega contextos não resolvidos; na integração use o resolvedor de sessão e chave da #6, sem cabeçalho de identidade alternativo.
- `agendaDetalhada({})` devolve os encontros de `agenda({})`, cada um com as sessões que `detalhe({eventoId})` mostraria a quem lê, numa transação só: mesmo papel, mesma visibilidade por pacote (ou da plataforma) e mesma RLS do detalhe. As telas do aluno projetam o encontro de cada curso com ela, sem um detalhe por evento.
- A agenda do aluno e a inscrição respeitam o pacote da empresa (jornada ou curso). A agenda e o detalhe operacionais da plataforma e a emissão do QR não filtram por pacote, mas continuam limitados a uma empresa por operação. As ações de aluno sempre filtram por pacote, inclusive se a conta acumular papéis. `daEmpresa` só admite admin e retorna o histórico da própria empresa, mesmo que o pacote tenha mudado.
- Servidor e mock adotam a regra que já existia no mock: novas inscrições param no encerramento, sem retirar ingressos existentes; o link abre 15 minutos antes do início e fecha no fim da sessão.
- A inscrição disputa a chave de empresa, evento e titular antes da decisão de encerramento. Uma inscrição nova encerrada falha e reverte; uma tentativa concorrente aguarda a decisão da inscrição anterior até o limite de lock do banco. O ingresso existente é devolvido com o credenciamento atual, após autorização e visibilidade vigentes.
- O sinal de cancelamento recebido pela rota de inscrição solicita a interrupção do Effect. A resposta do transporte e a interrupção da fibra não comprovam rollback ou cancelamento do commit; o prazo total e o desfecho da publicação dependem da infraestrutura compartilhada.
- Na inscrição, abertura do banco e resolução do pacote têm limites separados de cinco segundos, sujeitos à conclusão de regiões ininterruptíveis e finalizadores. O sinal da resolução segue pelo cliente público de Empresas até a fibra da rota de configuração. A interrupção não comprova cancelamento da consulta de Empresas; o prazo da inscrição depois de chamar o banco e o resultado do commit permanecem dependências da infraestrutura.
- As rotas do QR distinguem timeout (`QR_PRAZO_EXCEDIDO`) de falha de coordenação (`QR_INDISPONIVEL`); falhas internas mantêm a causa para o diagnóstico, sem a expor como dado de resposta.
- O webhook de vídeo usa a rota do contrato com chave escopada em `eventos:presenca`. O provedor deve associar cada entrada à sessão e ao ID do aluno na empresa da chave. A operação registra a duração informada sem duplicar a presença já criada pelo link ou pelo QR; não há adaptador específico de provedor neste módulo.
- O ingresso fornece `codigoQr` para a superfície cliente codificar e ler. A equipe emite o QR da sala por uma rota distinta; o objeto `QR_SESSAO` é nomeado por empresa e sessão. O token gira em janelas de três minutos, capadas pelo fim da sessão. Não há laço de renovação no servidor: o comando de emissão retorna o token vigente e sua expiração. O alarme apenas apaga a coordenação ao encerrar; não publica presença.
- A gravação guarda o ID opaco da Mídia, não URL pública, bytes ou transcrição. Mídia detém resolução e controle de acesso ao arquivo; Conteúdo recebe o anexo para produzir a aula de vídeo. A rota não cria conteúdo e não acessa tabelas de outro módulo.

A gravação da live passada no mock aponta para o registro fictício de vídeo que já existe em Mídia. Isso comprova a referência do cenário, não o acesso a bytes ou a reprodução; a autorização continua pertencendo a Mídia.

## Fatos pós-commit

| Fato                   | Payload                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| `evento.agendado`      | `id, jornadaId, titulo, inicio, duracaoMinutos, modalidade, local`  |
| `inscricao.confirmada` | `eventoId, jornadaId, usuarioId`                                    |
| `presenca.registrada`  | `eventoId, jornadaId, usuarioId, aulaId, cursoId`                   |
| `gravacao.anexada`     | `sessaoId, eventoId, jornadaId, cursoId, aulaId, titulo, arquivoId` |

O envelope informa a empresa; o serviço de banco grava a saída na transação do fato e publica depois da confirmação. Cada inscrição/presença tem chave única por empresa e titular. O segundo credenciamento preserva a hora original; anexar novamente o mesmo arquivo não gera outro fato. Na integração do catálogo, Progresso e Métricas importam da fonte do contrato deste módulo, sem redeclarar os payloads.

As tabelas têm RLS obrigatória e referências compostas pela empresa. Na integração de migrations, gere novamente a sequência a partir do schema combinado; não reaproveite snapshots irmãos como se fossem uma sequência. O ID canônico de Mídia fica em `contrato/src/midia.ts`; o módulo de Eventos usa essa mesma definição.

## Seleção de empresa pelo painel da plataforma

- `agenda({empresaId})` e `qrSala({empresaId,sessaoId})` permitem à plataforma selecionar uma empresa. `agenda({})` e `qrSala({sessaoId})` continuam no recorte original da sessão; a emissão do QR continua exclusiva da plataforma.
- `criarEvento({...dados,empresaId})` e `credenciar({empresaId,eventoId,codigoQr})` exigem alvo explícito. A operação `empresas.existe({empresaId})` confirma apenas o alvo; Eventos abre uma transação RLS comum para esse alvo e mantém o usuário autenticado como ator. O envelope de `evento.agendado` pertence ao alvo.
- Não há listagem de todos os eventos de todos os tenants. `detalhe({eventoId})` preserva a visibilidade da sessão; `detalhe({empresaId,eventoId})` é exclusivo da plataforma.
- `criarSessao({...dados,empresaId})` e `anexarGravacao({empresaId,sessaoId,arquivoId})` exigem o alvo da plataforma. O ator permanece o da sessão. A Mídia verifica existência do alvo e confirma um vídeo já registrado, do catálogo global ou privado do alvo; não retorna metadados, chave ou URL. O vínculo só é gravado se a sessão pertence àquela empresa. Repetir o mesmo vínculo não gera outro evento; uma associação nova gera `gravacao.anexada` após o commit, na empresa-alvo.
