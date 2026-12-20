# Empresas e isolamento

## Responsabilidade
Empresas clientes, o pacote de conteúdo que cada uma contratou, e o contexto de empresa usado por todo o sistema (tipo no Effect e RLS no banco).

## Não faz
Não gerencia login (Identidade) nem conteúdo (Conteúdo). Só diz o que cada empresa pode ver.

## Dados que é dono
Empresas, pacotes contratados (quais jornadas e cursos), políticas de retenção por empresa.

## Publica / consome
Publica `empresa.criada`, `pacote.alterado`. Não consome.

## Contrato
Listar e criar empresas (plataforma), alterar pacote (plataforma), ver a própria empresa (admin).

## Telas
Empresas (plataforma); cabeçalho do painel admin.

## Detalhes e decisões
- Um banco só, com `empresa_id` em toda tabela de dado de empresa e política RLS em cada uma.
- O contexto é criado a partir da sessão e é obrigatório pelo tipo em toda operação de banco.
- Cada transação faz `SET LOCAL` do contexto; papel de banco da aplicação sem `BYPASSRLS` e tabelas com `FORCE ROW LEVEL SECURITY`.
- O catálogo que o aluno vê já vem filtrado pelo pacote no banco, não escondido na tela.
- Silos físicos (banco ou subdomínio por empresa) ficam fora do escopo; o desenho permite chegar lá sem mudar os módulos.

A operação `existe({empresaId})` confirma só a existência da empresa selecionada, sem metadados. É exclusiva da plataforma e não publica eventos.
