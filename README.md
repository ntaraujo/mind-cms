# Plataforma de trilhas · case AI Engineer

Plataforma de cursos com trilhas para liderança e bem-estar no trabalho, construída do zero com IA como case técnico para o Mind Institute.

Este repositório começa pela documentação: o **estado final** é descrito primeiro, e as fases de implementação são consequência dele. O código é escrito por um conjunto de agentes de IA coordenados por issues, com revisão independente obrigatória em toda mudança.

## Como rodar

```sh
bun install
bun run typecheck
bun run --cwd packages/ui dev   # app do aluno em http://localhost:3000, contra o mock
```

No modo mock (`VITE_CONTRATO=mock` em `packages/ui/.env.development`), o contrato é atendido dentro da aba, com o conteúdo de `packages/seed/conteudo`: recarregar a página volta ao estado inicial. As contas de acesso não ficam no repositório.

Para integração HTTP manual, `bun run packages/seed/src/mock-http-local.ts` inicia uma instância mock em `http://127.0.0.1:8788`. O processo lê o acervo de demonstração e os arquivos de `packages/ui/public/midia`; RPC e URLs de mídia compartilham a mesma origem. Reiniciar o processo recria o estado em memória.

O repositório usa a versão de Bun indicada em `package.json`. O comando
`bun run typecheck` verifica os projetos do workspace; `bun run format`
formata os pacotes e arquivos de configuração listados no script. A reprodução
contra o servidor e os serviços configurados depende do ambiente autorizado,
das migrations e dos recursos descritos em [`docs/arquitetura.md`](docs/arquitetura.md).
O mock permite explorar a interface localmente com estado em memória.

Na busca de cursos do Tutor, o mock simula a relevância por correspondência
lexical entre a consulta e os trechos autorizados, usando termos, radicais e
títulos. Trechos sem correspondência lexical ficam fora do resultado. O servidor
real gera um embedding da consulta mascarada e ordena os trechos autorizados por
distância cosseno no pgvector, agregando por curso. A ordenação e a cobertura
semânticas entre as implementações permanecem diferentes; a necessidade e a
solução para paridade do mock aguardam decisão na
[#14](https://github.com/ntaraujo/mind-cms/issues/14). O contrato oRPC é
compartilhado pelas implementações.

Os vídeos das aulas em vídeo não ficam no repositório. Para gerá-los (precisa de `ffmpeg` e de um arquivo de fonte, que também não é versionado):

Os vídeos das aulas em vídeo do modo mock ficam em `packages/ui/public/midia`, gerados com a fonte DejaVu Sans Bold (licença livre), com a mesma duração que o mock informa. Para refazê-los (precisa de `ffmpeg` e de um arquivo de fonte):

```sh
bun packages/mock/scripts/gerar-videos.ts <fonte.ttf ou .otf> packages/ui/public/midia
```

### Recriação local da demonstração

Após a liberação do ambiente, o comando de recriação é:

```sh
bun run db:local:recriar-demonstracao
```

**Operação destrutiva:** o comando apaga e recria o banco local
`mind_cms_issue_<MIND_ISSUE>`, aplica as migrations e carrega a história de
demonstração. O alvo é exclusivamente o PostgreSQL em `127.0.0.1:55432`;
`MIND_ISSUE` identifica a issue em andamento com um inteiro positivo de até
10 dígitos, sem zeros à esquerda.
Confirme o banco e a liberação do ambiente antes de executar. O comando também
acessa o armazenamento R2 e o Workers AI configurados para a carga.

São necessários Bun, dependências instaladas, PostgreSQL local com pgvector e
as migrations do repositório, acesso ao armazenamento e ao serviço de embeddings,
além das seguintes variáveis de ambiente:

- `MIND_ISSUE`: número da issue.
- `MIND_DEMO_REFERENCIA`: data e hora ISO 8601 com fuso, referentes ao dia
  da demonstração. Essa referência preserva as janelas da história e posiciona
  o evento futuro em D+7.
- `MIND_APP_ORIGEM`: origem da aplicação para a entrada da conta de plataforma.
- `BETTER_AUTH_SECRET`: segredo de autenticação com ao menos 32 caracteres.
- `MIND_DEMO_SENHA_ALUNO`, `MIND_DEMO_SENHA_ADMIN` e
  `MIND_DEMO_SENHA_PLATAFORMA`: senhas das contas de demonstração, respeitando
  os limites do contrato de identidade.
- `MIND_DEMO_MIDIAS`: manifesto JSON das mídias da demonstração.
- `MIDIA_UPLOAD`: JSON de acesso ao R2, com `endpoint`, `bucketName`,
  `region` igual a `auto`, `accessKeyId` e `secretAccessKey`.
- `MIND_CARGA_IA_CONTA` e `MIND_CARGA_IA_CHAVE`: conta e chave do serviço
  de embeddings Workers AI.

O manifesto `MIND_DEMO_MIDIAS` tem esta forma, com identificadores, nomes e
links próprios do ambiente:

```jsonc
{
  "gravacao": {
    "arquivoId": "<id do vídeo da gravação>",
    "legendaId": "<id da legenda da gravação>",
    "duracaoSegundos": <duração medida em segundos inteiros>
  },
  "linkPassado": "https://exemplo.invalid/passado",
  "linkFuturo": "https://exemplo.invalid/futuro",
  "arquivos": {
    "<id do vídeo da gravação>": "<nome do vídeo>",
    "<id da legenda da gravação>": "<nome da legenda>",
    "<id de outra mídia>": "<nome do arquivo>"
  }
}
```

`arquivos` associa cada identificador de mídia necessário ao nome correspondente
no armazenamento; inclua vídeos e legendas das aulas publicadas e ambos os
arquivos da gravação. Para cada aula do acervo, o slug é o nome do Markdown sem
`.md` e sem o prefixo da jornada (`flow-`, `focus-` ou `mastery-`); os IDs são
`midia-video-<slug>` e `midia-legenda-<slug>`. Os IDs da gravação e da legenda
da live são os informados em `gravacao`.
Os nomes usam segmentos separados por `/`, sem caminhos absolutos, barras
invertidas, caracteres de controle ASCII (U+0000 a U+001F e U+007F) ou segmentos
`.` e `..`. Para cada par ID e nome, a chave exata no R2 é
`midia/catalogo/a-${encodeURIComponent(id)}/n-${encodeURIComponent(nome)}`:
o nome inteiro é codificado como um único componente, inclusive suas barras.
Os objetos de vídeo devem ter `Content-Type: video/mp4` e as legendas
`Content-Type: text/vtt`.

Pela decisão #26/#89, `gravacao` é a referência canônica obrigatória;
a sessão deriva seu `gravacaoId` de `arquivoId`. A duração usa o teto da duração
efetiva medida, em segundos, e deve ser um inteiro positivo de 32 bits até
2.147.483.647. Para as 18 aulas, a decisão é usar o piso da duração reproduzível
medida, com evidência fracionária preservada e conferência dos arquivos finais.
O catálogo ainda usa `roteiro.length * 7` segundos como estimativa para os
blocos de vídeo das aulas; a integração das durações medidas permanece pendente.
Os links usam HTTPS. O QR do evento é aleatório a cada recriação.
Mantenha segredos e contas fora do repositório e de registros compartilhados.

#### Preparação dos metadados públicos

Com `MIND_DEMO_MIDIAS` definido no ambiente, execute separadamente da recriação:

```powershell
bun packages/seed/src/preparar-midias-publicas.ts <caminho-absoluto-duracoes-videos.json> <caminho-absoluto-externo-novo.json>
```

O destino deve estar em diretório existente fora do repositório e ainda não
existir. A operação valida as entradas pelo contrato e confere as referências
das aulas com o inventário autoral antes de gravar com
criação exclusiva e preserva no JSON público durações, referências da gravação
e nomes dos vídeos e legendas do inventário e da gravação. Os links do manifesto
ficam fora da projeção. Os nomes
presentes no mapa serão distribuídos ao host; use somente nomes autorizados
para divulgação. Uma falha durante a gravação pode deixar arquivo incompleto:
preserve-o e escolha outro destino para nova tentativa.

O destino de distribuição decidido é
`packages/ui/public/midia/midias-publicas.json`, disponível ao navegador pelo
caminho `/midia/midias-publicas.json`. O mock HTTP usará o arquivo local
equivalente. A geração continua em destino externo exclusivo, e o seed usa o
`duracoes-videos.json` medido. A disponibilização dos metadados e a leitura
pelos hosts aguardam integração isolada. Antes de publicar, confira a versão
final de cada MP4/VTT, as licenças, a reprodução e a sincronia, as durações
fracionárias e suas conversões aprovadas, e a correspondência entre os arquivos
medidos, os identificadores e a configuração do ambiente. O comando prepara
metadados e sua execução não comprova essas evidências nem publica arquivos.

### Roteiro para o avaliador

Este roteiro apresenta ações e resultados esperados para o candidato integrado.
A equipe de entrega fornecerá o endereço HTTPS e os acessos pelo canal privado.
Use somente dados fictícios e saia da conta antes de trocar de perfil.

**Pré-requisitos:** candidato hospedado em HTTPS; contas de demonstração;
seed com progresso parcial, aula textual pendente e conteúdo publicado e
indexado; Tutor real e painel da plataforma disponíveis; pacote da empresa
acessível para edição. A disponibilidade desses itens e os resultados do
roteiro aguardam confirmação no aceite.

**Aluno**

1. Entre em `/entrar` como aluno. Em `/inicio`, observe o curso em andamento e
   abra a opção para continuar. Se abrir uma aula de vídeo, volte ao curso e
   escolha uma aula textual pendente.
2. Leia a aula e selecione **Marcar como concluída**. Volte ao curso e confira
   o progresso da aula e do curso. Em `/progresso`, confira totais e certificados.
3. Abra a aula e selecione **Perguntar ao tutor sobre esta aula**. Pergunte
   “Quais são as ideias principais desta aula e como posso aplicá-las no trabalho?”.
   Confira a resposta com fonte clicável e abra a aula citada.
4. Em `/tutor`, pergunte “Qual é a previsão do tempo para Marte amanhã?” e
   confira a resposta de que o tutor não encontrou base nas aulas.

**Admin da empresa**

1. Entre em `/entrar` como admin e acesse `/admin`; confira o redirecionamento
   para **Dashboard**.
2. Observe matrículas, taxa de conclusão e aulas com mais abandono. Altere o
   período ou a jornada e confira os indicadores e suas definições diante da
   história fictícia.
3. Abra **Alunos** e confira as matrículas e o progresso de um aluno da empresa.

**Plataforma**

1. Entre em `/entrar` como plataforma. Abra `/plataforma`, selecione **Cursos**
   e confira **Cursos e jornadas**.
2. Em **Criar curso**, informe jornada, título, subtítulo, descrição, objetivos
   e duração. Selecione **Criar curso** e confira a situação **Rascunho**.
3. Abra o curso, preencha **Novo módulo** e selecione **Criar módulo**. No
   módulo, selecione **Criar aula**; informe título e duração, escolha **Texto**,
   preencha o texto inicial e selecione **Criar rascunho**.
4. Abra **Editar aula**, selecione **Publicar aula**, volte ao curso e selecione
   **Publicar curso**. Confira a situação publicada.
5. Em **Empresas**, escolha a empresa do aluno e selecione **Editar pacote e
   retenção**. Em **Cursos no pacote**, acrescente o curso, preserve as demais
   seleções e selecione **Salvar pacote**.
6. Entre como aluno da empresa escolhida e confira o curso publicado no catálogo.

A resposta fundamentada requer aula indexada e acessível ao aluno; publicação
e edição do pacote dependem das funcionalidades integradas. Este roteiro foi
preparado por leitura documental e revisão, com validação prática pendente.
O [pré-voo de release](docs/preflight-release.md) reúne os demais aceites.

## Por onde começar

| Você é                             | Leia, nesta ordem                                                                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Avaliador                          | Este README → [`docs/contexto-mind.md`](docs/contexto-mind.md) → [`docs/estado-final.md`](docs/estado-final.md) → [`docs/arquitetura.md`](docs/arquitetura.md) → [`docs/prompts.md`](docs/prompts.md) |
| Agente de IA (qualquer plataforma) | [`AGENTS.md`](AGENTS.md) inteiro → a issue que recebeu → as seções do estado final que ela cita                                                                                                       |
| Coordenador                        | [`docs/orquestracao.md`](docs/orquestracao.md) → [`docs/fases.md`](docs/fases.md) → [`docs/revisao.md`](docs/revisao.md)                                                                              |

## Mapa da documentação

| Documento                                                                                                      | Conteúdo                                                                     |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`docs/contexto-mind.md`](docs/contexto-mind.md)                                                               | Quem é a Mind, como ensina, e o que isso muda no produto                     |
| [`docs/estado-final.md`](docs/estado-final.md)                                                                 | O alvo: pessoas, módulos, quem fala com quem, funcionalidades, seed          |
| [`docs/modulos/`](docs/modulos/)                                                                               | Um documento por módulo: responsabilidade, dados, eventos, contrato          |
| [`docs/telas.md`](docs/telas.md)                                                                               | Todas as telas e os módulos que as alimentam                                 |
| [`docs/design.md`](docs/design.md)                                                                             | Linguagem visual: tokens, contraste, princípios, skills de design            |
| [`docs/arquitetura.md`](docs/arquitetura.md)                                                                   | Princípios, contrato, eventos, isolamento, configuração em camadas           |
| [`docs/stack.md`](docs/stack.md)                                                                               | Cada tecnologia e o motivo; limites gratuitos                                |
| [`docs/conteudo.md`](docs/conteudo.md)                                                                         | Catálogo fictício, vídeos, documentos do tutor, história do seed             |
| [`docs/avaliacao-tutor.md`](docs/avaliacao-tutor.md)                                                           | Como a qualidade do tutor é provada                                          |
| [`docs/fases.md`](docs/fases.md)                                                                               | Fases, dependências e o que roda em paralelo                                 |
| [`docs/paralelismo.md`](docs/paralelismo.md)                                                                   | Worktrees, Postgres e node_modules compartilhados, revisão e merge delegados |
| [`docs/decisoes.md`](docs/decisoes.md)                                                                         | Escolhas e alternativas descartadas                                          |
| [`docs/proximos-passos.md`](docs/proximos-passos.md)                                                           | Fora do escopo agora                                                         |
| [`AGENTS.md`](AGENTS.md), [`docs/orquestracao.md`](docs/orquestracao.md), [`docs/revisao.md`](docs/revisao.md) | Regras e fluxo dos agentes                                                   |
| [`docs/prompts.md`](docs/prompts.md)                                                                           | Prompts usados no desenvolvimento                                            |

## O que o case pede e onde está

| Exigência do case                                                                                                    | Onde está no estado final                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Login com perfis aluno e administrador, permissão checada no servidor                                                | Módulo Identidade e acesso; Módulo Empresas e isolamento                                        |
| Catálogo em três jornadas (Flow, Focus, Mastery), aulas em texto ou vídeo, progresso por aula, admin cadastra cursos | Módulos Conteúdo e Progresso                                                                    |
| Dashboard do admin: matrículas, taxa de conclusão, aulas com mais abandono, calculados em SQL                        | Módulo Métricas                                                                                 |
| Tutor com IA que cita a aula de origem e diz quando não sabe                                                         | Módulo Tutor                                                                                    |
| Bônus: trilhas personalizadas por cargo, objetivos ou histórico                                                      | Módulo Recomendação                                                                             |
| Funciona no celular, dados fictícios, custo zero, segredos no servidor                                               | Arquitetura; Seed de demonstração                                                               |
| README com stack, banco, arquitetura e prompts                                                                       | Este README, [`docs/arquitetura.md`](docs/arquitetura.md), [`docs/prompts.md`](docs/prompts.md) |

Além do pedido: proteção de dados pessoais (LGPD) de ponta a ponta, isolamento por empresa cliente, eventos ao vivo e presenciais, notificações no celular, integração por API e webhooks e avaliação contínua do tutor.

## Stack e arquitetura

- **Interface:** TanStack Start, React e componentes shadcn; o navegador acessa
  o contrato oRPC, com implementação em memória no mock ou servidor real.
- **Contrato e servidor:** oRPC e Zod definem as fronteiras tipadas; Effect
  organiza serviços e erros, XState modela fluxos e Better Auth cuida da identidade.
- **Dados e infraestrutura:** PostgreSQL com Drizzle, RLS e pgvector; o desenho
  de hospedagem usa Neon, Hyperdrive e Cloudflare Workers, Durable Objects,
  Queues, R2 e Workers AI. Bun gerencia os workspaces e as verificações locais.

O repositório separa `packages/contrato`, `packages/ui`, `packages/mock`,
`packages/servidor` e `packages/seed`. Cada módulo é responsável por seus
dados e expõe capacidades por contrato ou eventos. A arquitetura registra o
fato e o evento na mesma transação e prevê publicação após o commit. O contexto
de empresa e as políticas RLS delimitam o acesso aos dados; o pgvector dá suporte
à busca semântica do tutor. O desenho completo está em
[`docs/arquitetura.md`](docs/arquitetura.md), e as escolhas e limites planejados
estão em [`docs/stack.md`](docs/stack.md).

O código e o desenho de infraestrutura no repositório identificam os componentes
da solução. A validação do candidato hospedado, dos serviços reais e dos
percursos de release permanece sujeita aos aceites do pré-voo.

### Limites operacionais

O case tem como alvo planos gratuitos. Cotas e disponibilidade dos provedores
precisam ser conferidas no ambiente autorizado: Workers AI compartilha cota entre
modelos, Queues tem limite de operações e o processamento de mídia depende do
armazenamento configurado. A carga local gera embeddings usando Workers AI.
Essas dependências e as condições de acesso ao ambiente limitam a reprodução
integral; o mock local possui estado independente e volátil.

### Prompts

[`docs/prompts.md`](docs/prompts.md) registra os prompts que orientaram o
desenvolvimento, as mudanças de rumo e as saídas relatadas. O documento permite
acompanhar as decisões junto com [`docs/decisoes.md`](docs/decisoes.md).

## Estado

O estado final e as fases estão documentados em [`docs/estado-final.md`](docs/estado-final.md)
e [`docs/fases.md`](docs/fases.md). A evidência local anterior e os aceites
pendentes de banco, percursos, instalação e Push estão no
[pré-voo de release](docs/preflight-release.md). Credenciais de demonstração
seguem pelo canal acordado.

## Dados

Todo conteúdo, aluno, empresa e progresso deste repositório é fictício.

## Consultas do dashboard

O schema e as migrations do servidor ficam em `packages/servidor`; o Drizzle
mantém as definições de banco. As consultas do dashboard operam sobre projeções
alimentadas por eventos, com isolamento conforme o contexto autorizado.

O dashboard lê apenas [projeções do módulo Métricas](packages/servidor/modulos/metricas/schema.ts).
O [SQL das consultas](packages/servidor/modulos/metricas/dashboard.ts) usa a empresa autorizada e as duas pontas do período inclusivas:

- **Matrículas**: `count(*)` de matrículas criadas no período e na jornada selecionada.
- **Taxa de conclusão**: alunos distintos matriculados no recorte que concluíram pelo menos um curso no mesmo recorte, divididos pelos alunos distintos matriculados. Sem matriculados, a taxa é nula.
- **Abandono**: começa pelos alunos distintos que iniciaram cada aula no recorte. Dois `NOT EXISTS` verificam o histórico: um exclui quem concluiu a aula, o outro quem iniciou uma aula posterior do mesmo curso. A taxa é a proporção restante, ordenada da maior para a menor.
- **Eventos**: união de inscrições e presenças no recorte. Cada evento conta pessoas distintas em cada categoria, inclusive quando só uma categoria tem registros.

Para contas de empresa, grupos com menos de cinco pessoas não são exibidos:
matrículas e taxa ficam nulas quando a coorte matriculada não atinge o mínimo;
aulas e eventos abaixo do mínimo são omitidos. Para aula, a coorte é a de quem
iniciou; para evento, é a união entre inscritos e presentes. Plataforma mantém
os números exatos. Essa visibilidade é calculada no SQL e faz parte da chave
de cache, separada do filtro de jornada e período.

## Pré-voo de release

Consulte o [roteiro de QA manual da #27](docs/preflight-release.md) para
distinguir instalação limpa, upgrade e os aceites de login, PWA e Push.
