# Estado final

Este é o alvo. Fases, issues e revisões existem para chegar aqui. Quando o alvo mudar, este documento muda primeiro, numa issue própria aprovada pelo coordenador.

Leitura complementar obrigatória: [`contexto-mind.md`](contexto-mind.md) (por quê), [`arquitetura.md`](arquitetura.md) (como), [`modulos/`](modulos/) (quem faz o quê), [`telas.md`](telas.md) (o que o usuário vê).

## Em uma frase

Uma plataforma de trilhas para empresas clientes da Mind, em que o aluno aprende, aplica e reflete; a empresa acompanha só agregados; um tutor responde a partir das aulas sem nunca enviar dado pessoal a provedor de IA; e tudo é administrável por API e eventos, para se ligar a outras plataformas.

## Pessoas

| Pessoa               | Papel no sistema         | O que faz                                                   |
| -------------------- | ------------------------ | ----------------------------------------------------------- |
| Aluno                | `aluno` numa empresa     | Faz trilhas, vai a eventos, conversa com o tutor, reflete   |
| Admin da empresa     | `admin` numa empresa     | Vê métricas da empresa, atribui trilhas, gerencia alunos    |
| Equipe da plataforma | `plataforma` (global)    | Cadastra conteúdo, eventos, empresas; vê qualidade do tutor |
| Sistema externo      | chave de API com escopos | Lê progresso, recebe webhooks, envia sinais e prioridades   |

## Módulos

| Módulo                | Responsabilidade                                                   | Documento                                                  |
| --------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| Identidade e acesso   | Quem é a pessoa, sessão, papéis, chaves de API                     | [`modulos/identidade.md`](modulos/identidade.md)           |
| Empresas e isolamento | Empresas clientes, pacotes contratados, contexto e RLS             | [`modulos/empresas.md`](modulos/empresas.md)               |
| Configuração          | Camadas de padrão e sobrescrita, com origem e validade             | [`modulos/configuracao.md`](modulos/configuracao.md)       |
| Privacidade           | Filtro de dados pessoais, direitos do titular, retenção, auditoria | [`modulos/privacidade.md`](modulos/privacidade.md)         |
| Mídia                 | Upload e entrega de vídeo, imagem e anexo                          | [`modulos/midia.md`](modulos/midia.md)                     |
| Conteúdo              | Jornadas, cursos, módulos, aulas em blocos, rascunho e publicação  | [`modulos/conteudo.md`](modulos/conteudo.md)               |
| Progresso             | Matrícula, progresso real por aula, conclusão, certificados, metas | [`modulos/progresso.md`](modulos/progresso.md)             |
| Eventos ao vivo       | Lives e sessões presenciais, inscrição, ingresso, presença por QR  | [`modulos/eventos-ao-vivo.md`](modulos/eventos-ao-vivo.md) |
| Tutor                 | Perguntas sobre as aulas, com fonte e recusa                       | [`modulos/tutor.md`](modulos/tutor.md)                     |
| Recomendação          | O que mostrar a quem, e quando                                     | [`modulos/recomendacao.md`](modulos/recomendacao.md)       |
| Métricas              | Indicadores do dashboard em SQL                                    | [`modulos/metricas.md`](modulos/metricas.md)               |
| Notificações          | Push no celular, lembretes, ações rápidas                          | [`modulos/notificacoes.md`](modulos/notificacoes.md)       |
| Integrações           | API pública, webhooks de saída, sinais de entrada                  | [`modulos/integracoes.md`](modulos/integracoes.md)         |
| Bem-estar             | Check-ins, antes e depois, agregados protegidos                    | [`modulos/bem-estar.md`](modulos/bem-estar.md)             |

Quem fala com quem (resumo; o detalhe está em cada módulo):

| Evento                            | Publicado por          | Consumido por                                     |
| --------------------------------- | ---------------------- | ------------------------------------------------- |
| `aula.publicada`                  | Conteúdo               | Tutor (indexa), Integrações                       |
| `matricula.criada`                | Progresso              | Métricas, Recomendação, Integrações               |
| `aula.iniciada`, `aula.concluida` | Progresso              | Métricas, Recomendação, Notificações, Integrações |
| `trilha.concluida`                | Progresso              | Bem-estar, Recomendação, Integrações              |
| `reflexao.enviada`                | Progresso              | Bem-estar (só agregados), Integrações (sem texto) |
| `presenca.registrada`             | Eventos ao vivo        | Progresso, Métricas, Integrações                  |
| `evento.agendado`                 | Eventos ao vivo        | Notificações, Recomendação                        |
| `gravacao.anexada`                | Eventos ao vivo        | Conteúdo (cria a aula de vídeo)                   |
| `documento_apoio.publicado`       | Conteúdo               | Tutor (indexa)                                    |
| `tutor.respondido`                | Tutor                  | Métricas                                          |
| `checkin.respondido`              | Bem-estar              | Integrações                                       |
| `sinal.recebido`                  | Integrações, Bem-estar | Recomendação                                      |
| `prioridade.definida`             | Recomendação           | Notificações                                      |

## Funcionalidades por área

Detalhe visual em [`telas.md`](telas.md).

**Aluno**

- Entra com e-mail e senha, instala o app no celular.
- Perfil inicial opcional: cargo, objetivos, tempo por semana e check-in de bem-estar com consentimento.
- Início: obrigatórios da empresa com prazo, continuar de onde parou, próximo evento, lembrete de reflexão, recomendado para você.
- Catálogo nas três jornadas, só com o que a empresa contratou, ordenado pelas prioridades do aluno, com busca semântica.
- Curso com módulos, progresso por aula e certificado com selo.
- Aula com aprender, aplicar e refletir; vídeo conta como concluído só quando boa parte foi assistida; tutor ao lado, com a aula como contexto.
- Tutor com mensagens de etapa reais, tarja animada nos dados mascarados, fonte clicável e recusa clara. No chat, Clef atua só na segurança; a busca usa pgvector e reranqueamento BGE em qualquer tamanho de catálogo.
- Eventos: confirmar presença, ingresso com QR, lembretes, gravação depois.
- Meu progresso: aulas, trilhas, horas, certificados, presenças, meta semanal, evolução própria e diário de reflexões privado.
- Privacidade: dados, consentimentos, cópia, correção, exclusão e "por que estou vendo isso?".

**Admin da empresa**

- Dashboard: matrículas, taxa de conclusão, aulas com mais abandono, inscritos e presentes por evento, filtros por período e jornada.
- Atribuir trilhas obrigatórias com prazo.
- Alunos e progresso.
- Bem-estar agregado (grupos com 5 ou mais).
- Chaves de API e webhooks da empresa.
- Ver como aluno, com camada que mostra a origem de cada item.

**Equipe da plataforma**

- Editor de curso e de aula em blocos, mídia por arrastar, rascunho e publicado.
- Eventos e sessões, credenciamento por QR na entrada.
- Empresas e pacotes contratados.
- Qualidade do tutor: último relatório da avaliação, temas sem resposta, avaliações dos alunos.
- Segurança e LGPD: pedidos de titulares, mascaramentos, acessos negados, auditoria.

## Seed de demonstração

O avaliador tem poucos minutos. O seed conta uma história e é recriável do zero com um comando. Detalhes em [`conteudo.md`](conteudo.md).

- Duas empresas fictícias, para provar isolamento.
- Cerca de trinta alunos com progresso realista; abandono concentrado em aulas específicas, para o dashboard ter o que mostrar.
- Uma live passada com presença e gravação; uma futura com inscrições; uma sessão presencial com credenciamento.
- Check-ins antes e depois numa turma com mais de cinco pessoas.
- Contas de demonstração: um admin, um aluno (e uma conta de plataforma), enviadas por e-mail.

O README final terá um roteiro: "entre como aluno, faça isto; entre como admin, veja aquilo".

## Fora do escopo agora

Ver [`proximos-passos.md`](proximos-passos.md).
