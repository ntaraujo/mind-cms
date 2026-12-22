# Anúncio sem voz

Um vídeo de 96 segundos, sem narração, que mostra o Trilhas pelos três lados: quem aprende, a empresa e quem cria. A história parte da pergunta do roteiro de demonstração, "quais são os riscos desse plano?", e é contada por cartelas de poucas palavras, grandes e sozinhas na tela, entre os cortes.

- **Telas:** gravações reais do produto em densidade 2, numa janela limpa sobre um fundo desfocado nas cores das jornadas. Nenhum texto por cima.
- **Câmera:** escrita à mão, cena a cena, depois de conferir os quadros de cada trecho: `cam` no `anuncio.json` lista `[t, cx, cy, zoom, duração]` em segundos do bloco (duração 0 é corte seco). Sem `cam`, a montagem usa a câmera automática que segue o mouse a partir das ações gravadas em `<id>.json`. `partes` emenda trechos do vídeo gravado num corte seco, para pular um carregamento sem perder a ação. Cada cartela apresenta a cena que vem logo depois dela.
- **3D:** a abertura, as viradas entre perfis e o fechamento acontecem num ambiente Three.js com notebook, tablet e celular sobre um tecido escuro que afunda sob cada aparelho, como os cartões da tela de entrada.
- **Som:** a trilha original e efeitos curtos nos cliques, nas cartelas e nas viradas.

Tudo segue o `docs/design.md`: Satoshi, fundo escuro, coral como acento e as três cores das jornadas.

O texto e os tempos ficam em [`anuncio.json`](anuncio.json), em compassos da música (4 tempos). Cada corte e cada frase caem numa batida; as trocas de perfil caem nas viradas da música, e o nome Trilhas entra no acento final.

## Música

A trilha é original, composta pelo [`scripts/musica.mjs`](../scripts/musica.mjs): eletrônica leve a 120 bpm, sintetizada nota a nota, sem amostras nem faixas de terceiros. É do projeto e pode ser usada sem atribuição. A estrutura dela está no cabeçalho do script.

Para trocar por outra música (de uma biblioteca livre para uso comercial, como a Pixabay Music ou a biblioteca de áudio do YouTube), guarde a faixa e rode:

```sh
npm run batidas -- caminho/da/faixa.mp3
npm run montar:anuncio
npm run render:anuncio
```

O `batidas` detecta o andamento e a primeira batida, e a montagem reencaixa os cortes. Registre aqui o nome, o autor, o link e a licença da faixa escolhida. O anúncio usa 48 compassos; com outra música, confira se as viradas dela caem nos compassos 6, 22, 32, 42 e 45, ou ajuste o `anuncio.json`.

## Passo a passo

Na pasta `video/`, com Node 22.19+, FFmpeg e `npm install`:

1. **Trechos de tela.** Com a UI no ar (o mock, ou o site com `VIDEO_URL`), grave com as senhas das contas de demonstração (Marina, Rafael da Ponte, Renata e Laura), que ficam só no ambiente:

   ```sh
   VIDEO_SENHA_ALUNA=... VIDEO_SENHA_ALUNO_PONTE=... VIDEO_SENHA_ADMIN=... VIDEO_SENHA_PLATAFORMA=... npm run gravar:anuncio
   ```

   Ou copie a pasta de trechos já gravados para `anuncio/assets/telas/` e as fotos para `anuncio/assets/fotos/`.

2. **Música, montagem e render.**

   ```sh
   npm run anuncio
   ```

   O vídeo sai em `anuncio/renders/trilhas-anuncio.mp4`. `npm run previa:anuncio` abre a pré-visualização.

A montagem baixa a Satoshi da Fontshare na primeira vez (licença gratuita para uso comercial) e copia o Three.js do `node_modules`.
