# Identidade e acesso

## Responsabilidade
Saber quem é a pessoa ou o sistema: cadastro, login, sessão, papéis, chaves de API com escopos.

## Não faz
Não decide o que cada papel pode fazer em cada recurso; isso é regra de domínio de cada módulo, tipada no Effect, e RLS no banco.

## Dados que é dono
Usuários, sessões, contas, membros de empresa e papéis, chaves de API (tabelas do Better Auth via adaptador Drizzle).

## Publica / consome
Publica `usuario.criado`, `usuario.removido`. Não consome.

## Contrato
Entrar, sair, sessão atual, trocar senha, gerenciar chaves de API da empresa (criar, listar, revogar, escopos).

## Telas
Login; chaves de API no painel admin.

## Detalhes e decisões
- Better Auth com plugins de organização (empresas e papéis por empresa), admin (papel global `plataforma`) e API key.
- Papéis: `aluno`, `admin` (por empresa), `plataforma` (global).
- O hash de senha roda num Durable Object, porque o Worker gratuito tem pouco tempo de CPU por requisição. Validar o custo real na primeira issue.
- Toda rota checa papel no servidor. Aluno chamando rota de admin recebe 403 e o acesso negado vai para auditoria.
- "Ver como aluno": só `admin` e `plataforma`, checado no servidor; a sessão marca o modo e a UI mostra a camada de origem.
- Senhas, códigos e chaves nunca aparecem em log.
