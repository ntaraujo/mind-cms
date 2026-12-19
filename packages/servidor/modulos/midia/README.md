Módulo documentado em [docs/modulos/midia.md](../../../../docs/modulos/midia.md).

- Configure `MIDIA_CHAVE_LEITURA` como segredo aleatório de pelo menos 32 bytes, exclusivo da assinatura dos links de leitura. Em desenvolvimento use uma chave efêmera.
- Na implantação, `MIDIA_DOMINIO` é o hostname próprio do Worker e `MIND_APP_ORIGEM` é a origem HTTPS do navegador autorizado no CORS do bucket. O bucket é privado; Alchemy fornece a credencial de escrita restrita e o endpoint S3 em ambos os ambientes.
- Use o método PUT no endereço devolvido por `midia.pedirUrlUpload`, com os dois cabeçalhos de `cabecalhosUpload` e o arquivo como corpo. Depois confirme o envio pelo contrato. Para leitura, só use a URL temporária devolvida por `midia.pedirUrlLeitura`; a entrega aceita `Range` no vídeo.

`catalogo` tem proprietário global (`empresaId: null`); `privada` tem a empresa da sessão como proprietária. Só plataforma emite/confirma upload nesta API. Na leitura, RLS oculta mídia privada alheia. Para catálogo, a composição injeta `AutorizarCatalogo`, já vinculada à decisão de aula/pacote do consumidor; o cliente não envia autorização e Mídia não consulta Conteúdo nem Empresas. Sem essa composição, a leitura direta do catálogo permanece fechada para aluno/admin. A empresa do envelope `midia.enviada` é o contexto da ação, não a proprietária do catálogo.

O assinador `@distilled.cloud/aws4signer` é a mesma versão já presente via Alchemy. A referência direta permite assinar `If-None-Match: *` além do tipo de conteúdo no Worker assíncrono existente, para o PUT não sobrescrever um objeto confirmado.

[Captura sanitizada da prova local com duas empresas](evidencias/catalogo-e-privada.png): o trecho foi extraído do terminal de Alchemy/R2/Postgres 17, com perfis fictícios e a decisão do consumidor injetada no servidor. Não é prova de login real, interface ou decisão real do pacote de Conteúdo. O mesmo catálogo foi lido por A e B, a mídia privada de A ficou invisível para B, e a URL da empresa B teve leitura por faixa e expiração verificadas.

[Recorte renderizado do registro de QA no Worker integrado anterior](evidencias/worker-integrado-midia-privada.png), snapshot `9de10b195522c2afccf3ad107f8fbfafbb8971d8`: mídia privada em Alchemy/R2/PostgreSQL locais com sessão real Better Auth, dois contextos de empresa e entrega parcial HTTP 206. É uma prova complementar e não cobre catálogo global, UI, deploy nem a ponta atual do PR.
