# Vídeo de apresentação

O vídeo mostra o Trilhas por completo, pelos três perfis do mock: Marina (aluna), Renata (admin da empresa) e Laura (equipe da plataforma). É montado com [HyperFrames](https://github.com/heygen-com/hyperframes) (HTML renderizado em vídeo) a partir de gravações de tela e de uma narração gerada pelo ElevenLabs.

Este é um projeto Node à parte: não faz parte do workspace do Bun, do typecheck nem do deploy. Só o roteiro e os scripts ficam no git; gravações, narração e vídeos ficam em `assets/` e `renders/`, que o git ignora.

O texto está em [`roteiro.json`](roteiro.json), e [`ROTEIRO.md`](ROTEIRO.md) é a versão para ler (gerada por `npm run roteiro`).

## Requisitos

- Node 22.19 ou mais novo
- FFmpeg e FFprobe no PATH
- Chrome: o HyperFrames baixa o dele no primeiro render; `HYPERFRAMES_BROWSER_PATH` aponta um já instalado

```sh
cd video
npm install
```

## Passo a passo

1. **Gravações de tela.** Copie a pasta de gravações para `video/assets/gravacoes/`, ou grave de novo: suba a UI no modo mock (`bun run --cwd packages/ui dev`) e rode, com as senhas das contas de demonstração do mock:

   ```sh
   npx playwright install chromium
   VIDEO_SENHA_ALUNA=... VIDEO_SENHA_ADMIN=... VIDEO_SENHA_PLATAFORMA=... npm run gravar
   ```

   `VIDEO_URL` muda o endereço da UI (padrão `http://localhost:3000`). Passe ids de cena para gravar só até elas, por exemplo `npm run gravar -- admin-dashboard`.

2. **Narração.** Confira quantos caracteres serão gastos, sem chamar a API:

   ```sh
   npm run narrar -- --seco
   ```

   Depois gere com a sua chave, que fica só na variável de ambiente:

   ```sh
   ELEVENLABS_API_KEY=... npm run narrar
   ```

   No PowerShell: `$env:ELEVENLABS_API_KEY="..."; npm run narrar`.

   Cenas que já têm áudio em `assets/narracao/` são puladas, então uma falha no meio não gasta crédito de novo. Para refazer uma cena, passe o id: `npm run narrar -- aluna-tutor`. `ELEVENLABS_VOICE_ID` troca a voz (padrão: uma voz pronta da biblioteca que fala português) e `ELEVENLABS_MODEL_ID` troca o modelo (padrão: `eleven_multilingual_v2`).

3. **Montagem e render.**

   ```sh
   npm run montar
   npm run render
   ```

   O vídeo sai em `renders/trilhas.mp4`. `npm run previa` abre a pré-visualização do HyperFrames no navegador, e `npm run conferir` roda a checagem da composição.

   Tudo de uma vez, com a chave: `ELEVENLABS_API_KEY=... npm run video`.

Sem narração, `npm run montar` usa a duração estimada de cada cena e o vídeo sai só com legendas. Com narração, a duração de cada cena segue o áudio e as legendas seguem o tempo de cada palavra que o ElevenLabs devolve.

## Mudar o roteiro

Edite `roteiro.json`, rode `npm run roteiro` para atualizar o `ROTEIRO.md` e a contagem, e `npm run narrar -- <id>` para refazer só as cenas mudadas. As ações de tela de cada cena estão em `scripts/gravar.mjs`.
