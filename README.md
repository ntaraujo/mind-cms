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

### Geração das aulas em vídeo

O mock atual usa os 18 pares silenciosos MP4/VTT versionados em
`packages/ui/public/midia` pela [#178](https://github.com/ntaraujo/mind-cms/pull/178).
Eles foram gerados com DejaVu Sans Bold; o catálogo atual informa sete segundos
por frase do roteiro usado nesses arquivos.

A produção narrada é uma etapa posterior e depende de autorização para fontes,
ferramentas e execução, conforme a [#154](https://github.com/ntaraujo/mind-cms/issues/154).
O lote narrado é preparado em destino novo fora do repositório, separado dos
pares atuais. Use uma fonte com licença e autorização de uso e distribuição
verificadas; Arial Regular local é uma candidata cuja autorização ainda precisa
de comprovação.

Com Bun, as dependências do workspace e `ffmpeg` disponível no PATH, prepare:

- O roteiro `packages/seed/conteudo/demonstracao/roteiros-aulas.json` com as 18
  aulas do catálogo e seus 95 slides previstos para esta produção. Cada entrada
  contém `slug` e `slides`; cada slide tem
  `indice` inteiro sequencial começando em 1, `titulo`, `visual` e `narracao`
  preenchidos. O gerador valida os 18 slugs e os slides, mas não exige o total
  de 95. O campo `visual` orienta a arte e não é exibido literalmente.
- Um manifesto visual JSON externo com uma entrada por slide, contendo `slug`,
  `indice`, `visual` idêntico ao roteiro e `sha256` dos bytes do PNG em
  hexadecimal minúsculo. A cobertura, o texto e o hash são conferidos; a
  fidelidade da arte à orientação depende de revisão humana.
- Uma arte PNG estática de 480 × 380 pixels por slide, produzida e autorizada
  pelo responsável visual, em
  `<pasta-artes>/<slug>/<indice-com-quatro-dígitos>.png`. O arquivo é exibido
  a partir de x=704, y=160 no quadro 1280 × 720. O título é quebrado por
  palavras em linhas de até 18 caracteres e desenhado em plano separado de
  640 × 360 com margem, depois reduzido proporcionalmente para 560 × 315 em
  x=96, y=200. Palavras maiores permanecem inteiras. O rótulo permanece no
  topo. As medidas dos 95 títulos com Arial Regular orientaram essa escolha;
  outras fontes e textos exigem nova avaliação. A renderização do FFmpeg e a
  legibilidade final exigem revisão com a fonte aprovada.
- Um WAV por slide em `<pasta-wav>/<slug>/<indice-com-quatro-dígitos>.wav`,
  por exemplo `0001.wav`. Cada arquivo deve conter PCM linear de 16 bits,
  mono, 24.000 Hz, com amostras não vazias. A narração do JSON fornece o texto
  da legenda; áudio e texto devem corresponder. Cada WAV falado requer, ao
  lado, um JSON de marcas com o mesmo nome-base, por exemplo `0001.json`.
- Um destino novo fora do repositório, com pasta-pai existente e gravável.
  Cada tentativa cria nessa pasta-pai um diretório temporário exclusivo, no
  mesmo volume do destino, e preserva seus arquivos.

Formato de uma entrada do roteiro, a repetir para cada aula e slide:

```json
[
  {
    "slug": "<slug-da-aula>",
    "slides": [
      {
        "indice": 1,
        "titulo": "<título>",
        "visual": "<descrição visual>",
        "narracao": "<fala correspondente ao WAV>"
      }
    ]
  }
]
```

Formato do manifesto visual, com uma entrada para cada slide do roteiro:

```json
[
  {
    "slug": "<slug-da-aula>",
    "indice": 1,
    "visual": "<descrição visual idêntica à do roteiro>",
    "sha256": "<sha256-do-png-em-hexadecimal-minúsculo>"
  }
]
```

Execute a partir da raiz do repositório, substituindo os argumentos pelos
caminhos autorizados e pelo prazo inteiro do lote em milissegundos, de 1 a
2.147.483.647:

```powershell
bun packages/mock/scripts/gerar-videos.ts "<fonte.ttf>" "<pasta-wav>" "packages/seed/conteudo/demonstracao/roteiros-aulas.json" "<manifesto-visual.json>" "<pasta-artes>" "<pasta-saida-nova>" <prazo-lote-ms>
```

O processo prepara os pares `<slug>.mp4` e `<slug>.vtt` numa pasta de lote;
fonte, cópias das artes e arquivos de trabalho ficam em pasta separada dentro
do temporário. Esses arquivos temporários permanecem após sucesso ou falha e
não são redistribuídos.
Ao fim, move o lote completo para o destino. Após a produção e as verificações
autorizadas, a integração da [#26](https://github.com/ntaraujo/mind-cms/issues/26)
deve coordenar a ativação dos arquivos finais, do mapa público e das durações
medidas correspondentes no seed e no mock. Até essa ativação, os pares
silenciosos e as durações atuais permanecem associados. A gravação da live
segue uma produção separada, com seu próprio par e metadados.

#### Marcas das falas para legendas

Cada WAV falado das aulas e da gravação tem um JSON correspondente:

```json
{
  "sha256Wav": "<sha256-dos-bytes-do-wav>",
  "sha256Texto": "<sha256-do-texto-literal-em-utf8>",
  "trechos": [
    {
      "inicioTexto": 0,
      "fimTexto": 20,
      "inicioAmostra": 0,
      "fimAmostra": 48000
    }
  ]
}
```

Os valores numéricos são ilustrativos. Os hashes usam hexadecimal minúsculo;
o texto é a narração literal do slide ou a fala literal do manifesto, sem o
nome do falante. Os offsets de texto contam unidades UTF-16; os de áudio contam
amostras mono de 24.000 Hz relativas ao início do WAV. Cada intervalo é
semiaberto: inclui o início e exclui o fim. Os trechos devem ser ordenados,
cobrir integralmente o texto sem lacunas, respeitar fronteiras de grafemas e
palavras em português e manter compostos ligados por hífen ou apóstrofo.
Os intervalos de áudio devem ser positivos, sem sobreposição e dentro do WAV.
Lacunas antes, entre ou após os cues precisam conter exclusivamente amostras
PCM16 de valor zero; pausas dedicadas também devem ser silêncio digital. Cada
trecho precisa ser compatível com um cue WebVTT; após conversão para
milissegundos, cues devem ter duração positiva e permanecer ordenados.

As marcas devem vir da produção do áudio: por exemplo, registrar a contagem
efetiva de amostras de cada trecho sintetizado ao concatená-los. A contagem de
caracteres não determina o tempo. A gravação acrescenta o falante aos cues;
pausas avançam a cronologia sem cue e não exigem JSON. Slides e cenas continuam
usando os limites do WAV inteiro. O texto canônico permanece no roteiro ou
manifesto; os offsets identificam seus trechos literais.

O vínculo por hash e a validação dos limites não comprovam a correspondência
acústica, a leitura confortável ou a sincronia final. Exigem conferência
auditiva e visual na produção autorizada. O Kokoro PT-BR consultado não
documenta marcas por palavra equivalentes às disponíveis para inglês.
As fronteiras linguísticas usam `Intl.Segmenter` do runtime; sua segmentação
depende da versão de Unicode/ICU. Silêncio digital difere de silêncio
perceptivo e exige amostras exatamente iguais a zero. A serialização WebVTT
arredonda os limites absolutos para milissegundos, com diferença de até meio
milissegundo em cada limite.

Se o prazo vencer durante o FFmpeg, a tentativa registra falha de prazo,
solicita o cancelamento e impede a publicação. Os eventos de erro e fechamento
posteriores continuam observados enquanto o processo permanecer ativo; o
encerramento do FFmpeg só é confirmado por `close`. Operações bloqueadas do
sistema ou do event loop podem atrasar a resposta ao prazo. Os diagnósticos
informam etapa e códigos reconhecidos do erro e de sua causa disponível, sem
reproduzir o stderr do FFmpeg; códigos fora da lista são identificados como não
reconhecidos. Em saída não zero do FFmpeg, ficam disponíveis a etapa, o código
de saída e o sinal.

O prazo é verificado antes de publicar. Após o início do `rename`, o comando
aguarda o resultado real, inclusive após sinal cooperativo ou vencimento do
prazo. No Windows, operações de arquivo podem bloquear além do prazo; o
cancelamento de I/O é limitado e o `rename` não oferece prazo ou cancelamento
documentado no Bun. A verificação de destino existente tem uma janela de
concorrência antes do `rename`; não há garantia demonstrada de exclusividade
atômica. Interrupção forçada ou perda da resposta após a publicação pode deixar
o resultado indeterminado. Preserve diretórios existentes e resíduos de falha;
use destino novo para outra tentativa.

Este procedimento foi documentado por inspeção do código. Geração, reprodução,
sincronia, durações e licença da fonte ainda requerem comprovação na rodada
autorizada. A gravação fictícia da live é uma produção separada.

### Composição da gravação da live

A gravação usa uma tentativa própria, separada das 18 aulas. A produção e o
uso da fonte tipográfica, das vozes e dos demais recursos exigem autorização e
licenças verificadas conforme a [#154](https://github.com/ntaraujo/mind-cms/issues/154).
Para uma execução autorizada, forneça:

- O manifesto `packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json`
  e o Markdown `packages/seed/conteudo/demonstracao/gravacao-decisao.md`. O
  comando compara o SHA-256 do Markdown com o manifesto e confere as falas e
  orientações pelas linhas de origem.
- O plano `packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json`,
  com as oito orientações, as dez cenas de pausa e o destaque das perguntas
  38 e 39.
- A pasta externa dos WAVs `0001.wav` a `0043.wav` e `pausa-01.wav` a
  `pausa-10.wav`: PCM linear de 16 bits, mono, 24.000 Hz. As pausas avançam
  a cronologia sem criar cue de legenda. Suas durações previstas são metas
  editoriais; o comando usa as amostras efetivas sem bloquear por duração.
  Os WAVs falados requerem os JSONs de marcas de mesmo nome-base descritos
  acima; os WAVs de pausa dispensam JSON.
- Uma fonte tipográfica autorizada, nomes explícitos para o MP4 e o VTT e uma
  pasta de saída nova, fora do repositório e separada das entradas. A pasta-pai
  deve existir. O comando cria seu diretório temporário de tentativa nessa
  pasta-pai, no mesmo volume do destino.

Na raiz do repositório, com Bun e `ffmpeg` disponíveis, a interface é:

```powershell
bun packages/mock/scripts/gerar-gravacao.ts "packages/seed/conteudo/demonstracao/gravacao-decisao-falas.json" "packages/seed/conteudo/demonstracao/gravacao-decisao.md" "packages/seed/conteudo/demonstracao/plano-gravacao-decisao.json" "<pasta-wav>" "<fonte.ttf>" "<nome.mp4>" "<nome.vtt>" "<pasta-saida-nova>" <prazo-ms>
```

O prazo é inteiro em milissegundos, de 1 a 2.147.483.647. O vencimento durante
o FFmpeg registra falha e solicita cancelamento, impedindo a publicação. Os
eventos posteriores permanecem observados enquanto o processo estiver ativo;
o encerramento do FFmpeg só é confirmado por `close`. Antes de mover o par
completo ao destino, o comando verifica
o prazo novamente. Após iniciar o `rename`, aguarda o resultado real mesmo
após sinal cooperativo ou vencimento do prazo. No Windows, operações de arquivo
e `rename` podem ultrapassar o prazo, e a verificação prévia do destino possui
janela de concorrência. Interrupção forçada ou perda da resposta durante a
publicação pode deixar o resultado indeterminado.

O diretório temporário permanece após sucesso ou falha e contém PCM, fonte e
arquivos de texto intermediários. Preserve-o e trate-o conforme as licenças e
a política de retenção da produção. Uma nova tentativa exige outro destino.
O comando foi inspecionado estaticamente; reprodução, sincronia, legibilidade,
metadados e duração efetiva aguardam verificação autorizada.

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
