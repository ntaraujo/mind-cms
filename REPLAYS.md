# Guia de reprodução

Prepare as duas pastas conforme [HANDOFF.md](HANDOFF.md). Execute de `tear/`, com o checkout irmão em `df9b062`. `--twice` compara duas execuções. Um token `tpbt1_` representa escolhas dentro de uma versão de um ensaio. Combine arquivo, ID e token; o mesmo token pode aparecer em arquivos diferentes. Mudanças em `choices`, ordenação ou estado inicial podem invalidá-lo.

## Seis regressões

```powershell
$env:TEAR_LAB = (Get-Location).Path
bun test agenda/convite.test.js
bun run tear test painel/apresentacao.tear.ts --test contagens-independentes-renderizadas --replay tpbt1_VFBCVAEBsxiADk5zZUMBAAADAAAAABeM6Pg --twice
bun run tear test sala/encerramento.tear.tsx --test sala-encerrada --replay tpbt1_VFBCVAEDAAAAAAAAAAABAAABAAAAAMpRdCg --twice
bun run tear test notificacoes-ui/ordem.tear.tsx --test leitura-acao-em-ordens --replay tpbt1_VFBCVAEBqgarYNsGQZEDAAACAAAAAAAAAgAAAAAAAAEAAAAAbsItLw --twice
bun run tear test aula-ui/aula.tear.tsx --test navegacao-durante-conclusao --replay tpbt1_VFBCVAEBqgarYNsGQZECAAACAAAAAAAAAgAAAAD09ajv --twice
bun run tear test tutor-ui/revisao.tear.tsx --test revisao-apagamento --replay tpbt1_VFBCVAEDuZ_BvOBXct0GAAABAAAAAAAAAQAAAAAAAAEAAAAAAAABAAAAAAAAAQAAAAAAAQgAAAAAgwO1BA --twice
bun run tear test tutor-ui/revisao.tear.tsx --test revisao-apagamento --replay tpbt1_VFBCVAEDCSNejJBYmx8GAAABAAAAAAAAAQAAAAAAAAEAAAAAAAABAAAAAAAAAQAAAAAAAggAAAAAnz6kgQ --twice
```

O convite usa duas propriedades em `bun:test`. O diretório `.tear-failures` estava vazio no empacotamento. O token original da propriedade de agenda não apareceu nos registros públicos coletados. As demais sequências estão indexadas em [tokens-publicos.json](tokens-publicos.json) por URL de origem, com duplicações intencionais. Consulte [gravações](gravacoes.json) para os IDs, caminhos e veredictos históricos. Há sete gravações, cinco com falha e duas com sucesso, incluindo 20 PNGs e os respectivos manifests, eventos e visualizadores. As gravações que falharam preservam a evidência anterior à correção.

## Rodadas maiores

```powershell
bun run tear test progresso/avanco.tear.ts progresso/curso-jornada.tear.ts progresso/decisoes-servidor.tear.ts progresso/presenca.tear.ts presenca/credenciamento.tear.ts presenca/horario.tear.ts conteudo/sobreposicao.tear.ts conteudo/versoes.tear.ts configuracao/atribuicoes.tear.ts configuracao/mock-rotas.tear.ts --fixed --runs 12 --jobs 2
bun run tear test catalogo-ui/catalogo.tear.tsx catalogo-ui/tardio.tear.tsx --fixed --runs 20 --jobs 2
bun run tear test aula-ui/retorno.tear.tsx aula-ui/retorno-curso.tear.tsx aula-ui/seguranca.tear.tsx aula-ui/atualizacao.tear.tsx --runs 12 --jobs 2
bun run tear test tutor-ui/painel.tear.tsx --runs 5
bun run tear test tutor-ui/navegacao.tear.tsx --runs 1 --twice
```

Para registrar uma nova execução, acrescente `--record ../registro-novo` a um alvo individual e guarde a saída fora dos registros históricos. Para uso programático, `--json --out ../resultado.json`. Os códigos da CLI são 0 (passou), 1 (falha), 2 (inconclusivo) e 3 (uso ou infraestrutura). Confira os passos e a cobertura mesmo com saída 0. `cover: { rótulo: 0 }` exige ao menos uma ocorrência em exploração. Um replay isolado exercita a fita escolhida.

## Ensaios históricos e diagnósticos

- `painel/eventos.tear.ts` registra a hipótese original `presentes <= inscritos`. O mock permite datas independentes, portanto a hipótese é falsa. Preserve esse contraexemplo e use `painel/apresentacao.tear.ts` para julgar a correção. `PAINEL_BASE=1` carrega `dashboard-base.txt` em memória para reproduzir a apresentação antiga; abra um terminal limpo para voltar à versão do checkout.
- `aula-ui/transporte.tear.tsx` espera a mensagem técnica intermediária do commit `e9295fe`. Em `df9b062` use `seguranca.tear.tsx` e `atualizacao.tear.tsx` para as mensagens seguras. O primeiro roteiro de navegação foi preservado em `aula-original.txt` com caminhos portáveis. Na cópia limpa ele exibia “Provedor de conclusão ausente” e podia passar com zero passos. O alvo `aula.tear.tsx` agora monta a rota real do aluno como os ensaios de retorno e exige uma aula montada.
- `tutor-ui/apagar.tear.tsx` é a tentativa via rede controlada com timeout. `apagar-local.tear.tsx` utiliza promessas locais e observa a duplicação. `revisao.tear.tsx` é a versão de referência para a revisão final. As primeiras fitas do teclado e da exceção foram registradas antes da ampliação das escolhas.
- `tutor-ui/montagem.tear.tsx`, `sonda.tear.tsx`, `teclado.tear.tsx` e `streaming.tear.tsx` ajudam a isolar o `Sheet`. Execute individualmente com prazo externo ao processo. `presenca/qr.system.ts` depende de `qr-worker.ts`; o ambiente original parou na importação de Cloudflare.
- `notificacoes-ui/*.md` contém os textos de trabalho da investigação. A versão publicada de cada issue e PR é a referência para decisões posteriores.

## Verificação do pacote em `df9b062` (Windows)

Em checkout separado, `bun run tear doctor` passou. O `bun run typecheck` do Mind passou com 383 arquivos em cinco projetos. Agenda passou em duas propriedades com 400 asserções. O painel renderizou 0 inscrições e 9 presenças separadamente. Os replays duplos foram consistentes no encerramento da sala (12 trocas), notificações (25), navegação entre aulas (19) e Tutor (43 em cada fita de retenção e autenticação). O retorno pelo curso cumpriu 48 passos em 12 sequências: 6 erros, 4 certificados e 2 sucessos simples. Os dois lotes curtos de domínio e apresentação passaram em 15 alvos. Esses resultados se referem à base histórica; repita na base que será entregue.

## Procedência e portabilidade

O arquivo de trabalho original tinha 99 arquivos fora das dependências. Foram preservados os modelos, scripts de apoio, manifests, lockfile, configurações, anotações, gravações e imagens. Os imports de diferentes worktrees foram reunidos no checkout irmão `mind-cms`. O Tutor usa `TEAR_LAB` para o Vite porque o Tear gera entradas em seu cache. O painel usa caminhos relativos ao módulo. O Bun fmt foi aplicado aos fontes. As capturas representam componentes em ensaios isolados; a aparência final do produto exige QA separado.

O pacote exclui instalações, navegadores, caches, credenciais, logs privados e worktrees de desenvolvimento. O produto e as seis correções permanecem no histórico Git do projeto. Os fontes do laboratório são exploratórios e executados pelo Tear; o typecheck do produto cobre os cinco projetos do Mind.
