# Mockup inicial (histórico)

Protótipo HTML clicável feito no começo do planejamento, **antes** de o estado final ser fechado. Serviu para revisar tela a tela o que o case pede. Abra `index.html` no navegador; o seletor no topo alterna entre aluno e administrador.

**Não é especificação.** A fonte da verdade é [`docs/estado-final.md`](../../docs/estado-final.md) e [`docs/telas.md`](../../docs/telas.md). Quem implementar o front parte deste mockup como referência visual e de organização, corrigindo tudo abaixo.

## O que está desatualizado ou faltando

### Papéis
- O mockup tem só aluno e administrador. O estado final separa **admin da empresa** e **equipe da plataforma**. Editores de curso e aula, Empresas, Qualidade do tutor e Segurança e LGPD são da plataforma, não do admin da empresa.

### Aluno
- **Perfil inicial**: tem só cargo, objetivos e tempo. Falta o check-in de bem-estar (perguntas de escala por pilar, com consentimento explícito) e a pergunta aberta. A recomendação deve vir de regras cadastradas como dado, e a IA só escreve a justificativa.
- **Início**: falta a ordem certa: primeiro os obrigatórios da empresa com prazo, depois continuar de onde parou, próximo evento com confirmar presença ou ingresso, lembrete de reflexão ("conseguiu aplicar?") e recomendado para você.
- **Catálogo**: falta mostrar que só aparece o pacote da empresa, ordenar pelas prioridades do aluno, indicar live ou sessão presencial ligada no card e busca semântica.
- **Aula**: o tutor deve abrir num painel ao lado da aula, não em outra tela. Aula de vídeo só conclui depois de assistida a maior parte (o botão livre de concluir não vale para vídeo).
- **Tutor**: faltam as mensagens de etapa reais ("protegi um dado pessoal", "procurando nas aulas...", "usando a aula..."), a tarja animada aparecendo no próprio texto do aluno, o caso de crise com acolhimento e CVV (188), avaliar resposta e apagar conversa.
- **Meu progresso**: o card "Sequência" deve virar **meta semanal** escolhida pelo aluno (sem sequência diária). Faltam presenças em eventos, minha evolução (antes e depois dos check-ins) e o diário de reflexões.
- **Perfil e privacidade**: faltam "por que estou vendo isso?" e as preferências de notificação.
- **Telas que não existem**: Evento, Ingresso com QR (e leitor de QR da sala), Notificações.

### Admin da empresa
- **Dashboard**: falta inscritos e presentes por evento e a definição de cada número.
- **Telas que não existem**: Atribuições (trilhas obrigatórias com prazo, prioridades com validade), Integrações (chaves de API e webhooks), Ver como aluno (com a camada de origem).

### Equipe da plataforma
- **Qualidade do tutor**: deve só ler o último relatório da avaliação feita no desenvolvimento (nota e cobertura por categoria), além dos temas sem resposta e das avaliações dos alunos. Não roda nada.
- **Editor de aula**: deve ser editor em blocos (texto, vídeo, imagem, citação, aplique isso, reflita, material), com mídia por arrastar e rascunho separado do publicado.
- **Telas que não existem**: Documentos de apoio do tutor, Eventos e sessões, Credenciamento por QR.

### Visual
- A identidade visual é provisória (nome "Trilhas", cores próprias). Não copia a marca da Mind e não deve copiar.
