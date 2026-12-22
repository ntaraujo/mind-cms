# Decisões

Registro das escolhas e das alternativas descartadas. Agentes não reabrem uma decisão daqui por conta própria: proponha numa issue e espere o coordenador.

Formato: decisão · por quê · alternativas descartadas.

## Infraestrutura

- **Alchemy para a infraestrutura Cloudflare**: recursos declarados em TypeScript e bindings tipados, então o typecheck pega recurso renomeado ou ausente; modo local com Miniflare. Descartado: `wrangler.toml` solto, sem tipo.

- **Cloudflare (Workers, Durable Objects, Queues, R2, Workers AI)**: custo zero, tudo perto do usuário, uma infraestrutura só. Descartado: hospedagem dividida em vários serviços gratuitos.
- **Worker é a porta; Durable Object só onde precisa de ponto único** (tempo real, QR de presença, hash de senha). Durable Object atende uma requisição por vez num lugar só; servir o app por ele viraria fila única.
- **Queues para eventos e webhooks**: nova tentativa e fila de mortas prontas. Descartado: fila própria em Durable Object.
- **Uma fila de eventos e uma DLQ compartilhada para Integrações** (#25/#53): `FilaEventos` recebe uma mensagem por entrega (destino, evento) com ACK/retry independentes, e `FilaEventosMorta` é a única dead-letter do Consumer existente; um destino lento não atrasa outro. Descartado: criar fila ou DLQ por destino.
- **Rate limit nativo do Worker para o tutor**. Descartado: um Durable Object por aluno só para contar.
- **Postgres (Neon) via Hyperdrive, não D1**: RLS para isolar empresas no banco, pgvector na mesma transação, folga de escrita para eventos. D1 não tem RLS e exigiria índice vetorial separado.
- **R2 para mídia**: compatível com S3, sem custo de saída, aceita leitura por faixa. Descartado: mídia no banco; streaming adaptativo pago.
- **`@distilled.cloud/aws4signer` como dependência direta para SigV4 do R2** (Mídia #12): assina o upload direto e a leitura assinada de mídia no R2; o pacote já está no lockfile como transitiva do Alchemy e o runtime do Worker não tem mecanismo nativo equivalente de presign S3/SigV4. Descartado: implementar SigV4 à mão; passar todo upload pelo Worker; depender de pacote transitivo sem declarar.
- **App no endereço grátis do workers.dev, sem domínio próprio**: o Worker se chama `mind-cms`, então o endereço é previsível e vai em `MIND_APP_ORIGEM`. Descartado: exigir um domínio próprio para implantar.
- **Estado do Alchemy na conta Cloudflare (`Cloudflare.state()`)**, e em disco só no modo local: o estado em disco ficava na máquina de quem implantou e se perdia com ela. Descartado: estado só local; bucket S3 de outra nuvem.
- **Durable Object guarda só estado de coordenação recriável**. Nada que o dashboard ou a LGPD precisem consultar fica fora do Postgres.

## Segurança e dados

- **Better Auth para identidade; autorização no domínio (Effect) e no banco (RLS)**. O Better Auth não aplica RLS; a ponte é nossa (`SET LOCAL` por transação).
- **Um banco com isolamento por empresa**, não banco por empresa: suficiente para o case, desenho permite evoluir.
- **Escopo global explícito para sobrescritas de Configuração** (#38): só sessão com papel plataforma grava ou remove esse alvo. A transação não assume empresa; o evento global de Configuração usa `empresa: null` na mesma saída transacional, com políticas próprias de RLS. Os demais eventos continuam vinculados a uma empresa. Descartado: atribuir a alteração global à empresa da sessão ou inventar uma empresa global.
- **Envelope cifrado para o segredo HMAC de destino de webhook** (#25/#53): Integrações é dona do envelope autenticado do destino; o segredo é recebido só no cadastro/rotação admin, nunca retorna em leitura/listagem/log, e fica persistido somente em AES-256-GCM (WebCrypto da plataforma, sem dependência nova) com a chave de proteção exclusivamente em variável de ambiente (`INTEGRACOES_CHAVE_PROTECAO`); ausência da chave falha explicitamente. Descartado: segredo em texto claro no banco ou em log; segredo só em ambiente por destino sem envelope; biblioteca nova de criptografia.
- **Filtro de dados pessoais no navegador e regras fixas no servidor**. Descartado: filtro só no servidor (o dado sairia do aparelho); filtro só no navegador (servidor confiaria no cliente).

## IA

- **Workers AI como provedor padrão do tutor**: cota gratuita, dados ficam na mesma infraestrutura. Provedor atrás de serviço configurável.
- **Gemma 4 26B A4B do Google para gerar as respostas do Tutor** (#252, coordenador): `@cf/google/gemma-4-26b-a4b-it` no Workers AI, com raciocínio desativado para reduzir a latência interativa. Substitui o Llama nessa operação.
- **Busca do chat sempre por pgvector e reranqueamento** (#264, coordenador): BGE-M3 vetoriza a pergunta mascarada, o Postgres retorna até 8 trechos autorizados e o BGE reranker ordena os candidatos para enviar até 5 ao Gemma. Substitui a leitura integral por janelas do Clef em catálogos pequenos. Trechos fora dos 8 mais próximos ficam fora da seleção.
- **Clef-flash exclusivo da segurança em uma única chamada** (crise, tentativa de mudar regras, LGPD), antes do limite de uso. Descartado: lista fixa de expressões para crise, que não reconhece o que foge das frases previstas.
- **Histórico da conversa na tela, em memória**, enviado a cada pergunta e mascarado de novo no servidor. Descartado: o servidor remontar o contexto pelas conversas gravadas.
- **Resposta token a token**, com o rascunho mascarado no servidor e o parágrafo fechado pela citação. Descartado: esperar o parágrafo inteiro.
- **Adiado**: framework de agente (Pi), ferramentas e cache de prompt. Cache de prompt não é desejado.
- **Relevância por trecho no chat** (#268, coordenador): preservar a pontuação do BGE e descartar os trechos abaixo do limiar calibrado com candidatos reais do pgvector, incluindo perguntas com e sem o título da aula. Manter até cinco na ordem do reranqueamento. Se nenhum passar, o código recusa sem fontes antes de chamar o Gemma. A seleção usa a mesma chamada de reranqueamento. A busca de cursos mantém sua ordenação independente.
- **Descartado: login com ChatGPT usando o plano do usuário**: só vale para assinantes pagos, o app pode precisar ser aceito pela OpenAI, e o dado da empresa passaria pela conta pessoal do aluno.
- **Descartado: modelos gratuitos de agregadores**: vários rodam em provedores que podem treinar com os prompts, sem alternativa de servidor, e somem em meses.
- **Descartado: IA embutida no navegador para gerar respostas**: só funciona em parte dos navegadores de computador, não no celular.
- **Descartado: harness de agente durável para o tutor**: o tutor é pergunta e resposta; Effect e XState já cuidam do estado.
- **Avaliação do tutor no desenvolvimento**: a coleta local preserva evidências sanitizadas para julgamento independente por agentes de IA. O fechamento recebe os pareceres por arquivo. O produto só lê o relatório publicado.
- **Reavaliação da mesma coleta** (#291, coordenador, 22/12/2026): preservar os 35 casos e as 148 posições, com 104 critérios mantidos e 44 revisados. A [rubrica aprovada](avaliacao-tutor.md#rubrica-aprovada-291) distingue recusa de segurança, resposta curricular e limites da evidência. Cada obrigação tem peso único. A reavaliação local confere a integridade da coleta e a equivalência dos estímulos, mantém os bloqueios de privacidade e gera um julgamento independente sem novas chamadas ao Tutor. Identificar a matriz original e a revisada no novo relatório e conservar o relatório datado anterior.

## Produto

- **Meta semanal escolhida pelo aluno, sem sequência diária nem ranking**: coerente com o tema de bem-estar.
- **Recomendação por regras explícitas como dado**; IA só justifica e classifica texto aberto em lista fechada.
- **Bem-estar interno é cliente substituível da API**: a plataforma é a intervenção que outros sistemas medem.
- **Evento ao vivo é tipo de aula**: presença vira progresso, gravação vira aula.
- **Origem sempre registrada, exibição decidida à parte**: o aluno não vê quem mandou, mas pode pedir explicação (direito do titular).

## Design

- **Linguagem visual pública da Mind** (Satoshi, coral, roxo e verde como cores dos pilares, cartões de 24 px, botões em pílula), sem logotipo nem nome da marca como identidade. Descartado: identidade visual própria genérica, que não conversa com o cliente.
- **Cor da jornada é semântica**: Flow coral, Focus roxo, Mastery verde, em toda a interface.

## Front-end

- **Parâmetros de URL opcionais na borda** (#41): `voltarPara`, `busca` e `pilar` permanecem opcionais em `packages/ui/src/routes/entrar.tsx` e `catalogo.tsx` por serem parâmetros de URL decodificados na borda; a ausência representa ausência real de redirecionamento ou filtro. Descartado: tornar os campos obrigatórios ou inventar valor padrão.
- **Exceção pontual para `packages/ui/src/routeTree.gen.ts` gerado pelo TanStack Router** (#41): o gerador 1.169.1 emite `as any`; remover gera 11 erros TS2353 e `disableTypes` apaga a tipagem das rotas. O arquivo gerado permanece incluído no typecheck, sem `@ts-nocheck` nem supressão manual; o código autoral continua sem `any`/`as`. Descartado: desligar a geração de tipos ou suprimir o typecheck do arquivo.

## Processo

- **CI só para publicar a `main`** (coordenador, 2026-12-21): cada push na `main` roda o typecheck e o deploy com Alchemy no mesmo stage do deploy manual, com os segredos do GitHub; migrations e cargas continuam manuais. Cada agente segue rodando o typecheck integral fechado antes de cada push. Descartado: rodar migrations no CI (o passo 3 do deploy pede confirmação do banco); verificações além do typecheck.
- **Só typecheck como verificação automática de código**; sem testes unitários ou de ponta a ponta. Teste é manual, pelo fluxo real.
- **Estado final antes das fases**.
- **Revisão independente obrigatória** em todo PR.
