Módulo documentado em [docs/modulos/midia.md](../../../../docs/modulos/midia.md).

- Configure `MIDIA_CHAVE_LEITURA` como segredo aleatório de pelo menos 32 bytes, exclusivo da assinatura dos links de leitura. Em desenvolvimento use uma chave efêmera.
- Na implantação, `MIDIA_DOMINIO` é o hostname próprio do Worker e `MIND_APP_ORIGEM` é a origem HTTPS do navegador autorizado no CORS do bucket. O bucket é privado; Alchemy fornece a credencial de escrita restrita e o endpoint S3 em ambos os ambientes.
- Use o método PUT no endereço devolvido por `midia.pedirUrlUpload`, com os dois cabeçalhos de `cabecalhosUpload` e o arquivo como corpo. Depois confirme o envio pelo contrato. Para leitura, só use a URL temporária devolvida por `midia.pedirUrlLeitura`; a entrega aceita `Range` no vídeo.
