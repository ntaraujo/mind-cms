# Prompts usados no desenvolvimento

O case pede o registro dos principais prompts de IA. Cada entrada tem data, ferramenta, objetivo, o prompt (ou resumo fiel, se muito longo) e o que saiu dele, incluindo correções.

Agentes: ao terminar uma issue, acrescente aqui os prompts que mudaram o rumo do trabalho (não cada mensagem). Prompts do próprio tutor ficam em `packages/servidor/modulos/tutor/` e são referenciados aqui.

## 2026-12-19 · Planejamento do estado final

- **Ferramenta**: assistente de IA em conversa por voz e texto.
- **Objetivo**: ler o case, pesquisar o contexto público da Mind e desenhar o estado final, a stack e a orquestração.
- **Prompt (resumo fiel)**: ler o e-mail e o PDF do case; abrir o site da Mind e os perfis públicos dos executivos; levantar assuntos aproveitáveis; depois revisar tela a tela um protótipo HTML, discutir cada módulo, a stack e as restrições de custo zero e LGPD, e documentar tudo como estado final, sem misturar com fases.
- **Correções feitas no caminho**: identificação errada da plataforma atual; descrição errada do modelo de decisão (corrigida para manter ou fechar por candidato); busca incompleta de filtros de dados pessoais no navegador (havia opções); mapa de módulos refeito para mostrar quem fala com quem.
- **Saída**: esta pasta `docs/`.
