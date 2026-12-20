# Carga local de demonstração

`bun run db:seed` opera somente no PostgreSQL local em
`127.0.0.1:55432/mind_cms_issue_26`, com o papel de aplicação `mind_app`.
O banco descartável da issue precisa estar migrado. O comando não cria,
reseta ou derruba bancos, não lê URLs de ambiente e não usa credenciais reais.
Execute uma instância por vez.

O comando publica pelo contrato de Conteúdo o corpus textual existente e os
documentos de apoio, resolve os IDs reais para os pacotes das empresas fictícias
e cria uma sessão presencial por empresa por meio de Eventos ao vivo. O mock e
o seed interpretam os mesmos arquivos com os mesmos leitores. Uma segunda
execução reutiliza os IDs. Eventos são identificados pelo título dentro de
cada empresa e sessões pelo título dentro do evento; datas diferentes ou
títulos ambíguos fazem o comando falhar em vez de criar duplicatas. Conteúdo
existente diferente é reportado, não sobrescrito. Os eventos passam pelo outbox transacional local, sem entrega a
fila ou consumidores externos.

São publicadas 54 aulas de texto. As 18 aulas em vídeo ficam listadas no
resultado, sem URL, duração de arquivo ou embedding inventado. A carga não
cria contas ou sessões de login, matrículas, dados de progresso nem respostas de
bem-estar. Isso depende dos módulos correspondentes na base de integração.
A composição recebe um ator fictício apenas em memória, sem montar servidor
HTTP, alterar autenticação ou publicar aplicação.

O JSON da carga informa `conteudoPorReferencia.aulas` e
`conteudoPorReferencia.documentos`: os nomes dos arquivos autorais (sem
extensão) apontam para os IDs devolvidos pelo contrato desta base. Isso
permite ao comando de avaliação resolver as referências dos casos
versionados sem confundir o slug autoral com um ID do PostgreSQL. O mapa
lista apenas conteúdo publicado nesta carga, não prova indexação e não
substitui a verificação de pacote do aluno. Uma referência de vídeo não
publicado fica ausente, sem ID fabricado.
