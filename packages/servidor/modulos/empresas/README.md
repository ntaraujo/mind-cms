Módulo documentado em [docs/modulos/empresas.md](../../../../docs/modulos/empresas.md).

Conteúdo e Tutor consomem a rota tipada `empresas.configuracao`, que
retorna somente o pacote contratado e a política de retenção da própria
empresa de um aluno ou admin autenticado. A rota não aceita empresa como
entrada. A rota `empresas.propria` continua reservada a admins.

### Prova manual da rota

[Captura do registro do teste](evidencias/configuracao-da-propria-empresa.png).
PostgreSQL local recriado sem seed privilegiado; dados fictícios criados
pela rota de plataforma. As chamadas com papel de aluno/admin passaram
pelo registrador oRPC com contextos de demonstração; a chamada anônima
foi feita no Worker local. A captura é do log, não de UI ou de login.

1. Chamar sem sessão (401) e ler a configuração em contexto de empresa
   ainda não cadastrada (404).
2. Criar duas empresas pela rota de plataforma, ler como aluno de A,
   alterar o pacote de A e ler de novo. Ler como admin de B e observar
   que a configuração de B não foi alterada.
3. Enviar um ID de outra empresa na chamada à rota de configuração
   (400, pois a rota não aceita entrada).
