# Diagnóstico e roteiro ampliado

## Identifique o ambiente

- **Mock na aba:** siga o [README](../README.md#como-reproduzir). Se perder uma alteração após recarregar a página, o estado em memória foi recriado. Confira a porta que o Vite anunciou e a seleção de `mock` em [`.env.development`](../packages/ui/.env.development).
- **Mock HTTP para integração manual:** na raiz, após instalar as dependências, execute `bun run packages/seed/src/mock-http-local.ts`. O [processo](../packages/seed/src/mock-http-local.ts) atende RPC e mídia em `http://127.0.0.1:8788`, lê o acervo e os [arquivos de mídia](../packages/ui/public/midia/) e reinicia o estado quando é encerrado e aberto novamente. A UI em modo mock usa a própria aba.
- **Servidor real:** confira o [deploy](deploy.md) e o [manifesto de carga](carga-demonstracao.md). Se um curso faltar, confira publicação e pacote da empresa. Se a resposta esperada faltar, confira a indexação e a permissão do aluno antes de avaliar o modelo.

Na busca de cursos do Tutor, o mock compara termos, radicais e títulos dos trechos autorizados e exclui os que não têm correspondência lexical. O [servidor](../packages/servidor/modulos/tutor/busca-cursos.ts) vetoriza a consulta mascarada e usa distância cosseno no pgvector, agregando por curso. Mesmo com o contrato oRPC compartilhado, ordem e cobertura podem diferir. O [chat](modulos/tutor.md) tem seleção própria.

## Percurso no servidor

Use os acessos recebidos por e-mail, somente dados fictícios e saia da conta antes de trocar de perfil. Faça alterações no pacote apenas em ambiente autorizado: a seleção afeta outros alunos.

**Pré-requisitos:** candidato hospedado em HTTPS; contas de demonstração;
seed com progresso parcial, aula textual pendente e conteúdo publicado e
indexado; Tutor real e painel da plataforma disponíveis; pacote da empresa
acessível para edição.

**Aluno**

1. Entre em `/entrar` como aluno. Em `/inicio`, observe o curso em andamento e
   abra a opção para continuar. Se abrir uma aula de vídeo, volte ao curso e
   escolha uma aula textual pendente.
2. Leia a aula e selecione **Marcar como concluída**. Volte ao curso e confira
   o progresso da aula e do curso. Em `/progresso`, confira totais e certificados.
3. Abra a aula e, no **Tutor**, pergunte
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

1. Entre como plataforma e abra **Cursos e jornadas** em `/plataforma`.
2. Em **Novo curso**, preencha os dados, selecione **Criar e abrir** e confira
   a situação de rascunho.
3. Informe o nome do módulo e selecione **Criar módulo**. No módulo, abra
   **Nova aula**, preencha os dados para uma aula de texto e selecione
   **Criar e escrever**.
4. Escreva, salve e publique a aula. Volte ao curso, selecione **Publicar curso**
   e confira a situação publicada.
5. Em **Empresas**, escolha a empresa do aluno e confira o pacote. Se a jornada
   inteira estiver liberada, o novo curso já está incluído. Para uma seleção
   parcial, acrescente o curso, preserve as demais escolhas e selecione
   **Salvar pacote**.
6. Entre como aluno da empresa escolhida e confira o curso publicado no catálogo.

Registre ambiente, perfil e resultado observado, preservando os dados de acesso.
O [pré-voo de release](preflight-release.md) reúne os demais aceites.
