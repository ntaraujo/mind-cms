# Conteúdo

## Responsabilidade
Jornadas (Flow, Focus, Mastery), cursos, módulos e aulas em blocos, com rascunho e versão publicada.

## Não faz
Não guarda progresso de ninguém, não indexa para o tutor (o Tutor faz isso ao ouvir a publicação).

## Dados que é dono
Jornadas, cursos, módulos, aulas, versões de aula (blocos), documentos de apoio do tutor (FAQ, glossário, política em linguagem simples, protocolo de crise).

## Publica / consome
Publica `aula.publicada`, `curso.publicado`, `documento_apoio.publicado`. Consome `gravacao.anexada` (de Eventos ao vivo) para criar a aula de vídeo a partir da gravação.

## Contrato
CRUD de jornada, curso, módulo e aula (plataforma); salvar rascunho; publicar; reordenar; ler catálogo e aula publicada (aluno, já filtrado por empresa).

## Telas
Catálogo, jornada, curso, aula (aluno); cursos, editor de curso, editor de aula (plataforma).

## Detalhes e decisões
- Tipos de aula: texto, vídeo e ao vivo (esta referencia uma sessão de Eventos ao vivo).
- A aula é uma lista de blocos tipados: texto rico, vídeo, imagem, citação, "aplique isso" (atividade), "reflita" (pergunta de reflexão), material.
- Editor em blocos (Tiptap ou BlockNote), mídia por arrastar, módulos e aulas reordenáveis.
- Rascunho e publicado separados. O aluno só vê o publicado. Publicar é um evento: dispara indexação no tutor e webhook de conteúdo novo. O tutor nunca usa texto não publicado.
- Cada curso mostra duração, formato e se tem live ou sessão presencial ligada.
