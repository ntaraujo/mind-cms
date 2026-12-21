# Issue 154 — nota de tipografia para produção

Especificação relacionada: `issue-producao-audiovisual.md`. Inventário editorial: `issue-154-mapa-editorial-20261221.md`; entrada: `issue-154-roteiros-producao-20261221.json`.

## Fonte candidata

O coordenador adotou Arial Regular da instalação Windows como candidata para texto rasterizado nos vídeos. Caminho local identificado: `C:\Windows\Fonts\arial.ttf`. A versão exata do arquivo permanece pendente de identificação.

A FAQ oficial da Microsoft, https://learn.microsoft.com/en-us/typography/fonts/font-faq, permite texto em vídeos quando rasterizado como imagem e quando o arquivo de fonte não é incorporado ao vídeo. A FAQ restringe a redistribuição dos arquivos de fonte; aplicam-se também os termos do Windows e dos programas utilizados.

Para a entrega dos artefatos audiovisuais compostos, limitar os arquivos aos MP4 e VTT; manter o arquivo da fonte fora da entrega e dos vídeos. O gerador atual mantém uma cópia da fonte no diretório de trabalho, que deve permanecer fora da entrega. Esta restrição trata da entrega dos vídeos e legendas e preserva a exigência separada de WAVs por fala da especificação #154.

## Pré-voo pendente

Antes da produção, verificar o enquadramento dos 95 títulos literais de slides e dos respectivos rótulos de curso, incluindo acentos e demais glifos. O gerador usa 42 px para títulos, 24 px para rótulos e margem horizontal de 96 px em um quadro de 1280 px, com 1088 px entre as margens. Conferir também os limites verticais e a legibilidade.

Uma medição com `Graphics.MeasureString`, documentada em https://learn.microsoft.com/en-us/dotnet/api/system.drawing.graphics.measurestring, permite estimar larguras com a fonte e os tamanhos escolhidos sem produzir vídeo. A API inclui margem para glifos salientes e emprega um mecanismo diferente do `drawtext` do FFmpeg: a estimativa não comprova as medidas efetivas nem o enquadramento final. A confirmação pelo fluxo de renderização e a inspeção visual dependem de autorização para a etapa correspondente.

Esta nota registra a escolha e as verificações pendentes. Nenhuma medição, geração de mídia ou verificação visual foi realizada nesta etapa. A escolha da fonte candidata preserva as demais condições de autorização de produção da #154.
