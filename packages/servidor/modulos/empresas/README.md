Módulo documentado em [docs/modulos/empresas.md](../../../../docs/modulos/empresas.md).

## Demonstração local

Com o PostgreSQL local e `MIND_ISSUE` apontando para o banco da issue,
recrie com `bun run db:local:reset` e rode `bun run db:local:seed-empresas`
uma vez, antes das operações de usuário. O seed instala Lumen Energia e Ponte
Seguros com pacotes distintos e retenção explícita. Quando Identidade estiver
presente, use seu seed oficial para as contas e os vínculos. Este seed não
cria login nem publica eventos.

O catálogo não lê essas tabelas. A composição do servidor fornece o pacote
por `obterPacoteContratado`; Conteúdo aplica suas políticas no PostgreSQL
sobre os IDs de jornadas e cursos. Tutor recebe a retenção de
`obterRetencaoEmpresa`, ou ambas as saídas por `obterConfiguracaoEmpresa`.
Essas operações só consultam a empresa da transação, sem elevação de papel.
