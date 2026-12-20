Módulo documentado em [docs/modulos/metricas.md](../../../../docs/modulos/metricas.md).

## Responsabilidade e ordem (§1)

Métricas recebe fatos do catálogo pela fila e mantém apenas as próprias
projeções. A rota autenticada recebe empresa, jornada e período pelo contrato,
e retorna agregados; o módulo também é dono do resultado em cache. Produtores
dos fatos são Progresso, Eventos ao vivo e Tutor. Os consumidores do resultado
são o dashboard de empresas e a plataforma, pela mesma rota pública do
contrato. A projeção de respostas do tutor fica interna ao módulo e não é
consultada por essa rota. Métricas não publica eventos.

Leitura antes dos fatos é válida: retorna o recorte que já existe, com supressão
de coortes pequenas para a empresa. Uma conclusão entregue antes do início é
projetada sem esperá-lo e passa a contar quando o início chegar. Uma entrega de
novo com o mesmo ID não muda projeção nem cache; um novo fato altera apenas a
empresa do envelope. Novo recorte é calculado independentemente dos anteriores.

## QA no Worker integrado

No snapshot de integração `85b35d1`, recriamos um PostgreSQL local descartável,
carregamos o seed de Identidade e subimos o Worker via `alchemy dev`. Depois do
login real de admin e aluno, consultamos `POST /rpc/metricas/dashboard`: admin
na própria empresa recebeu **200**; o mesmo admin pedindo outra empresa recebeu
**403**; aluno recebeu **403**. A integração foi exercitada em uma árvore de
trabalho separada; este branch não altera Identidade.

[Captura do log HTTP sanitizado](evidencias/worker-integrado.png). Esta prova
cobre autenticação, autorização e a rota no Worker real; não é captura de UI
nem prova de login em empresas recém-cadastradas ou entrega pela fila externa.
