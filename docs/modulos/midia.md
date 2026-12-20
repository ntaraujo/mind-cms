# Mídia

## Responsabilidade
Receber e entregar arquivos: vídeo, imagem, anexo e transcrição.

## Não faz
Não sabe a que aula o arquivo pertence; quem referencia é o Conteúdo.

## Dados que é dono
Registros de arquivo: chave no R2, tipo, tamanho, duração, empresa (quando privado).

## Publica / consome
Publica `midia.enviada`. Não consome.

## Contrato
Pedir URL assinada de upload, confirmar upload, pedir URL assinada de leitura. A plataforma também pode verificar uma gravação para Eventos com `verificarGravacao({empresaId,arquivoId})`: sucesso sem dados para vídeo confirmado global ou privado da empresa selecionada. Não assina URL nem revela metadados do arquivo; pendente, tipo incorreto e empresa incompatível dão o mesmo 404.

## Telas
Editor de aula (arrastar mídia), player de aula.

## Detalhes e decisões
- Upload direto do navegador ao R2 com URL assinada; o arquivo não passa pelo Worker.
- Vídeo em MP4 servido com leitura por faixa (`Range`) por domínio próprio; nunca `r2.dev`.
- Conteúdo de curso nunca é público: leitura por link assinado com validade.
- Imagens redimensionadas pela Cloudflare na entrega.
- Streaming adaptativo pago fica fora (custo zero).
