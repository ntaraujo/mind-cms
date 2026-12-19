import type { BlocoAula, Pilar } from "@mind/contrato";

/**
 * Forma em que o conteúdo do catálogo é escrito. O mock deriva dela os ids, as
 * durações e as saídas do contrato; nada aqui cruza fronteira.
 */
interface AulaSementeBase {
  /** Identificador legível, único no curso, em kebab-case. */
  readonly slug: string;
  readonly titulo: string;
  /** Uma frase que diz o que a aula entrega. */
  readonly resumo: string;
  readonly duracaoMinutos: number;
  readonly blocos: readonly BlocoAula[];
}

export interface AulaTextoSemente extends AulaSementeBase {
  readonly formato: "texto";
}

export interface AulaVideoSemente extends AulaSementeBase {
  readonly formato: "video";
  /** Falas da narração, uma por slide; viram o vídeo e as legendas. */
  readonly roteiro: readonly string[];
}

export type AulaSemente = AulaTextoSemente | AulaVideoSemente;

export interface ModuloSemente {
  readonly slug: string;
  readonly titulo: string;
  readonly aulas: readonly AulaSemente[];
}

export interface CursoSemente {
  readonly slug: string;
  readonly pilar: Pilar;
  readonly titulo: string;
  readonly subtitulo: string;
  readonly descricao: string;
  readonly objetivos: readonly string[];
  readonly modulos: readonly ModuloSemente[];
}
