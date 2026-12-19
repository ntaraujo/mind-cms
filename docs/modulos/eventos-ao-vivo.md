# Eventos ao vivo

## Responsabilidade
Lives e eventos presenciais (como um Summit com várias sessões): agenda, inscrição, ingresso, presença e gravação.

## Não faz
Não conta progresso (publica a presença e o Progresso decide).

## Dados que é dono
Eventos, sessões (data, hora, modalidade online, presencial ou híbrida, sala, link, jornada ligada), inscrições, ingressos, presenças.

## Publica / consome
Publica `evento.agendado`, `inscricao.confirmada`, `presenca.registrada`, `gravacao.anexada`. Não consome.

## Contrato
Criar evento e sessões (plataforma), inscrever-se, ler ingresso, registrar presença por QR, credenciar na entrada, anexar gravação.

## Telas
Início (próximo evento), página do evento, ingresso, credenciamento (plataforma), dashboard (inscritos e presentes).

## Detalhes e decisões
- Online: presença ao entrar pelo link da plataforma, ou por webhook do serviço de vídeo informando quem entrou e por quanto tempo.
- Presencial: QR por sala, válido só no horário da sessão e trocado a cada poucos minutos. Um Durable Object por sessão guarda o segredo que gira e quem já escaneou.
- Entrada do evento: ingresso com QR no app; a equipe escaneia pelo celular no modo credenciamento.
- Depois: a gravação anexada vira aula de vídeo (Conteúdo), a transcrição alimenta o tutor, e a sessão sugere a trilha da sua jornada.
- Ao confirmar presença, o aluno recebe convite para a agenda e lembretes.
