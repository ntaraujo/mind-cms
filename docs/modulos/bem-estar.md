# Bem-estar

## Responsabilidade
Exemplo funcional e desligável de medição: check-ins curtos de bem-estar, antes e depois da trilha, agregados protegidos e sinais para a Recomendação.

## Não faz
Não é a plataforma de análise da Mind. É um cliente da mesma API e dos mesmos eventos que uma plataforma externa usaria; pode ser desligado e substituído por ela.

## Dados que é dono
Questionários (perguntas, escala, pilar de cada pergunta) como dado, respostas com consentimento, agregados.

## Publica / consome
Publica `checkin.respondido`, `sinal.recebido` (ex.: estresse alto). Consome `trilha.concluida` (pede check-in final), `reflexao.enviada` (só para temas agregados).

## Contrato
Ler questionário ativo, responder check-in, ler minha evolução, ler agregados (admin, grupos com 5 ou mais).

## Telas
Perfil inicial (parte quantitativa e pergunta aberta), meu progresso (antes e depois), bem-estar das turmas (admin).

## Detalhes e decisões
- Quantitativo: cinco ou seis perguntas de escala por pilar (você, trabalho, time).
- Qualitativo: uma pergunta aberta ("qual desafio você vive agora?") e temas das reflexões, resumidos sem identificar ninguém.
- Opcional, com consentimento explícito; tratado como potencial dado sensível.
- Grupo com menos de cinco respondentes não aparece.
- Ligado ou desligado por configuração (padrão, empresa).
