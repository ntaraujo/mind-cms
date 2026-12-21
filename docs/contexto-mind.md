# Contexto: quem é a Mind e o que isso muda no produto

Este documento explica por que a plataforma é desenhada do jeito que é. Todo agente que tomar uma decisão de produto deve lê-lo antes.

## Quem é a Mind

O ecossistema Mind reúne três frentes públicas:

- **Mind Summit**: eventos, presenciais e online, sobre saúde mental, bem-estar e liderança.
- **Mind Institute**: formações e certificações para líderes e times.
- **Mind Dash**: consultoria para empresas.

O posicionamento é tratar bem-estar e liderança como vantagem competitiva, com base em evidência científica (psicologia positiva aplicada, pesquisa sobre bem-estar no trabalho).

## Como a Mind ensina

- **Aprender, aplicar, refletir.** Cada ciclo combina conteúdo curto (vídeo ou leitura), aplicação prática no trabalho e reflexão. Os encontros ao vivo discutem casos reais.
- **Três pilares**, que neste produto viram as três jornadas exigidas pelo case:
  - **Flow · Você**: regulação sob pressão, foco, resiliência, conversas difíceis.
  - **Focus · Trabalho**: propósito, engajamento, produtividade sustentável, riscos psicossociais.
  - **Mastery · Time**: segurança psicológica, feedback, erro e aprendizagem, accountability.
- **Formações modulares que se somam.** Cada formação tem poucos módulos (cerca de quatro) e algumas semanas de duração; concluir várias forma uma certificação maior. Certificados vêm com selo digital compartilhável.
- **IA própria como copiloto.** A Mind já apresenta publicamente uma IA que responde com base no acervo dela, mostra em quais conteúdos a resposta se apoia e avisa quando o acervo não basta. O tutor deste produto segue o mesmo princípio.

## A ideia central: qualitativo e quantitativo

O trabalho da Mind tem dois lados que se completam:

- **Quantitativo**: bem-estar se mede. Indicadores curtos e repetidos (estresse, propósito, segurança para falar) permitem comparar antes e depois.
- **Qualitativo**: o que as pessoas escrevem e discutem mostra como elas mudaram e por quê.

Consequência para o produto: a plataforma não é só um lugar de aula. Ela é **a intervenção que pode ser medida**. Ela gera eventos de aprendizagem (o que foi feito, quando, por quem) e recebe sinais de fora (o que priorizar para quem). Por isso tudo é exposto por API e eventos, e o módulo de bem-estar interno é apenas um cliente substituível dessa mesma API.

## Clientes corporativos e LGPD

A Mind vende para empresas. Empresas grandes avaliam fornecedores pela proteção de dados e pela segurança da infraestrutura antes de contratar. E o tema da Mind é saúde mental: o que um aluno escreve no tutor ou numa reflexão pode ser **dado pessoal sensível** pela LGPD (dado de saúde).

Consequências obrigatórias:

1. Nenhum dado pessoal identificável sai para provedor de IA. O filtro roda antes, no aparelho do aluno e de novo no servidor.
2. A empresa cliente nunca lê o texto cru de um aluno. Só vê agregados, e só de grupos com pelo menos cinco pessoas.
3. Uma empresa nunca vê dados de outra, garantido no banco (RLS) e no tipo do código.
4. O aluno exerce os direitos de titular: cópia, correção, exclusão e explicação de por que vê o que vê.
5. Tudo que importa fica em registro de auditoria.

## Eventos são porta de entrada

A Mind faz muitos eventos. Hoje quem vai a um evento pode não continuar depois. Neste produto, live e sessão presencial são itens da trilha: a presença vira progresso, a gravação vira aula, a transcrição alimenta o tutor e cada sessão está ligada a uma jornada, que puxa o próximo curso.

## Hábito sem culpa

Sequência diária que zera ao faltar um dia gera culpa, o oposto do que a Mind ensina. Aqui a meta é semanal, escolhida pelo aluno, e faltar um dia não zera nada.

## O que isso NÃO é

- Não é a plataforma de análise de bem-estar da Mind. O módulo de bem-estar daqui é um exemplo funcional, desligável, que mostra como a integração funciona.
- Não usa conteúdo real da Mind. Todo conteúdo é original e fictício, escrito nos temas dela.
