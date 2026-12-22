# Carga da demonstração

Para explorar a interface use o [mock local](../README.md#como-reproduzir).
Para a infraestrutura hospedada siga o [deploy](deploy.md).
Os comandos abaixo partem da raiz do repositório, com Bun 1.4.4.

## Recriação local com PostgreSQL

Após confirmar o alvo e preparar as variáveis abaixo, execute:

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
- `MIND_DEMO_MIDIAS`: conteúdo JSON do [manifesto de mídias](../packages/seed/midias-demonstracao.json), em vez do caminho do arquivo.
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

## Preparação dos metadados públicos para um novo lote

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

O [preparador](../packages/seed/src/preparar-midias-publicas.ts) recebe um
[inventário de durações](../packages/contrato/src/duracoes-videos-demonstracao.ts)
externo. O caminho de distribuição previsto para um lote narrado é
`packages/ui/public/midia/midias-publicas.json` (`/midia/midias-publicas.json`).
O mock do [README](../README.md) usa os arquivos versionados diretamente.
Antes de publicar, confira a versão
final de cada MP4/VTT, as licenças, a reprodução e a sincronia, as durações
fracionárias e suas conversões aprovadas, e a correspondência entre os arquivos
medidos, os identificadores e a configuração do ambiente. O comando prepara
metadados e sua execução não comprova essas evidências nem publica arquivos.
