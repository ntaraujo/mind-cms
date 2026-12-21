# Telas

Mapa de telas do estado final. Cada tela cita os módulos que a alimentam. O protótipo visual inicial é só referência de organização; a fonte da verdade é este documento.

Linguagem visual, tokens e contraste: [`design.md`](design.md). Regras de toda tela: funciona no celular primeiro, acessível (contraste, foco visível, alvos de toque de 44 px, legendas nos vídeos), e quando um dado vem de outro módulo a tela fala com o contrato, nunca com o módulo direto.

## Aluno

| Tela | O que tem | Módulos |
|---|---|---|
| Login | E-mail e senha, esqueci a senha; instalar app | Identidade |
| Perfil inicial (opcional) | Cargo, objetivos, tempo por semana; check-in de bem-estar com consentimento; uma pergunta aberta; resultado com trilha sugerida e o porquê | Configuração, Bem-estar, Recomendação |
| Início | Obrigatórios da empresa com prazo; continuar de onde parou; próximo evento com confirmar presença ou ingresso; lembrete de reflexão ("conseguiu aplicar?"); recomendado para você | Recomendação, Progresso, Eventos ao vivo |
| Catálogo | Três jornadas (Flow · Você, Focus · Trabalho, Mastery · Time), só o pacote da empresa, ordenado pelas prioridades; cards com duração, formato, live ligada; busca semântica | Conteúdo, Recomendação, Tutor (índice) |
| Jornada | Cursos em ordem, progresso, lives e eventos ligados, certificado da jornada | Conteúdo, Progresso, Eventos ao vivo |
| Curso | Módulos e aulas, progresso por aula, certificado com selo | Conteúdo, Progresso |
| Aula | Vídeo ou texto em blocos; aprender, aplicar, refletir; reflexão privada; marcar concluída (vídeo exige assistir a maior parte); tutor ao lado com a aula como contexto | Conteúdo, Mídia, Progresso, Tutor |
| Tutor | Conversa em streaming; mensagens de etapa reais; tarja animada nos dados mascarados; fontes clicáveis; recusa clara; avaliar resposta; limite de uso visível; apagar conversa | Tutor, Privacidade |
| Evento | Sessões, modalidade, local ou link, confirmar presença, adicionar à agenda | Eventos ao vivo |
| Ingresso | QR do aluno para a entrada; leitor de QR da sala | Eventos ao vivo |
| Meu progresso | Aulas, trilhas, horas, certificados, presenças, meta semanal; minha evolução (antes e depois dos check-ins); diário de reflexões | Progresso, Bem-estar |
| Perfil e privacidade | Dados, consentimentos, preferências de notificação, pedir cópia, corrigir, excluir, "por que estou vendo isso?" | Privacidade, Configuração, Notificações |
| Notificações | Lista e ações rápidas | Notificações |

## Admin da empresa

| Tela | O que tem | Módulos |
|---|---|---|
| Dashboard | Matrículas, taxa de conclusão, aulas com mais abandono, inscritos e presentes por evento; filtros; definição de cada número | Métricas |
| Alunos | Lista, progresso de cada um, matrículas | Progresso, Identidade |
| Atribuições | Trilhas obrigatórias com prazo, prioridades com validade e texto visível | Configuração, Recomendação |
| Bem-estar | Pulso agregado e temas das reflexões, grupos com 5 ou mais | Bem-estar |
| Integrações | Chaves de API com escopos, destinos de webhook, entregas | Integrações, Identidade |
| Ver como aluno | Tela do aluno com camada mostrando a origem de cada item | Configuração, Recomendação |

## Equipe da plataforma

| Tela | O que tem | Módulos |
|---|---|---|
| Cursos e jornadas | Lista, situação (rascunho ou publicado) | Conteúdo |
| Editor de curso | Dados, jornada, módulos e aulas reordenáveis | Conteúdo |
| Editor de aula | Blocos, mídia por arrastar, rascunho e publicar, situação da indexação no tutor | Conteúdo, Mídia, Tutor |
| Documentos de apoio | FAQ, glossário, política em linguagem simples, protocolo de crise | Conteúdo |
| Eventos | Criar evento e sessões, anexar gravação | Eventos ao vivo |
| Credenciamento | Leitor de QR de ingresso na entrada | Eventos ao vivo |
| Empresas | Empresas, pacotes, retenção | Empresas |
| Qualidade do tutor | Último relatório da avaliação por categoria; temas sem resposta; avaliações dos alunos | Tutor, Métricas |
| Segurança e LGPD | Pedidos de titulares, mascaramentos por tipo, acessos negados, auditoria | Privacidade |
