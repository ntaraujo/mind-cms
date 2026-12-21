import { useId, useState } from "react";
import { Check, CircleAlert, Layers, Sparkles } from "lucide-react";

import type {
  CursoEditor,
  CursoId,
  Jornada,
  JornadaId,
  PacoteContratado,
  Pilar,
} from "@mind/contrato";

import { corDoPilar } from "@/componentes/pilar";
import { RotuloSecao } from "@/componentes/plataforma/estados";
import { Badge } from "@/componentes/ui/badge";
import { Button } from "@/componentes/ui/button";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Label } from "@/componentes/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/componentes/ui/toggle-group";
import { plural } from "@/lib/formato";
import { cn } from "@/lib/utils";

/** O que a equipe pode pôr num pacote: as jornadas e todos os cursos delas. */
export type CatalogoPacote = {
  readonly jornadas: readonly Jornada[];
  readonly cursos: readonly CursoEditor[];
};

/** Quanto de uma jornada entra no pacote de uma empresa. */
export type ModoJornada = "fora" | "alguns" | "inteira";

export type JornadaNoPacote = {
  readonly jornada: Jornada;
  readonly modo: ModoJornada;
  /** Todos os cursos da jornada no catálogo da equipe. */
  readonly cursos: readonly CursoEditor[];
  /** Os cursos da jornada que os alunos da empresa recebem. */
  readonly liberados: readonly CursoEditor[];
};

export type LeituraPacote = {
  readonly porJornada: readonly JornadaNoPacote[];
  readonly liberados: readonly CursoEditor[];
  /** Liberados que já têm versão publicada: são os que o aluno vê hoje. */
  readonly publicados: number;
  readonly jornadasInteiras: number;
  readonly cursosAvulsos: number;
  /** Ids que o pacote cita e que não existem mais no catálogo. */
  readonly jornadasAusentes: readonly JornadaId[];
  readonly cursosAusentes: readonly CursoId[];
};

const ordemPilar: Readonly<Record<Pilar, number>> = {
  flow: 0,
  focus: 1,
  mastery: 2,
};

export const ordenarJornadas = (jornadas: readonly Jornada[]) =>
  [...jornadas].sort((a, b) => ordemPilar[a.pilar] - ordemPilar[b.pilar]);

/** Lê um pacote contra o catálogo: o que cada jornada libera e o que sobrou. */
export const lerPacote = (
  pacote: PacoteContratado,
  catalogo: CatalogoPacote,
): LeituraPacote => {
  const porJornada = ordenarJornadas(catalogo.jornadas).map((jornada) => {
    const cursos = catalogo.cursos.filter(
      (curso) => curso.rascunho.jornadaId === jornada.id,
    );
    if (pacote.jornadas.includes(jornada.id))
      return { jornada, modo: "inteira" as const, cursos, liberados: cursos };
    const liberados = cursos.filter((curso) =>
      pacote.cursos.includes(curso.id),
    );
    return {
      jornada,
      modo: liberados.length > 0 ? ("alguns" as const) : ("fora" as const),
      cursos,
      liberados,
    };
  });
  const liberados = porJornada.flatMap((item) => item.liberados);
  return {
    porJornada,
    liberados,
    publicados: liberados.filter((curso) => curso.publicado !== null).length,
    jornadasInteiras: porJornada.filter((item) => item.modo === "inteira")
      .length,
    cursosAvulsos: porJornada
      .filter((item) => item.modo === "alguns")
      .reduce((total, item) => total + item.liberados.length, 0),
    jornadasAusentes: pacote.jornadas.filter(
      (id) => !catalogo.jornadas.some((jornada) => jornada.id === id),
    ),
    cursosAusentes: pacote.cursos.filter(
      (id) => !catalogo.cursos.some((curso) => curso.id === id),
    ),
  };
};

/**
 * Tira os cursos avulsos que já chegam pela jornada inteira: a jornada
 * inteira cobre todos os cursos dela, então o avulso ali não muda nada.
 */
export const limparPacote = (
  pacote: PacoteContratado,
  cursos: readonly CursoEditor[],
): PacoteContratado => ({
  jornadas: pacote.jornadas,
  cursos: pacote.cursos.filter((cursoId) => {
    const curso = cursos.find((item) => item.id === cursoId);
    return (
      curso === undefined || !pacote.jornadas.includes(curso.rascunho.jornadaId)
    );
  }),
});

/** "2 jornadas inteiras e 1 curso avulso", ou o que houver. */
export const resumoDoPacote = (inteiras: number, avulsos: number) => {
  const partes = [
    inteiras > 0
      ? plural(inteiras, "jornada inteira", "jornadas inteiras")
      : null,
    avulsos > 0 ? plural(avulsos, "curso avulso", "cursos avulsos") : null,
  ].filter((parte) => parte !== null);
  return partes.length === 0 ? "Pacote vazio" : partes.join(" e ");
};

const mesmosIds = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

export const mesmoPacote = (a: PacoteContratado, b: PacoteContratado) =>
  mesmosIds(a.jornadas, b.jornadas) && mesmosIds(a.cursos, b.cursos);

/** Etiquetas curtas do pacote, para a linha de uma empresa na lista. */
export function MarcasDoPacote({ leitura }: { leitura: LeituraPacote }) {
  const presentes = leitura.porJornada.filter((item) => item.modo !== "fora");
  if (presentes.length === 0)
    return (
      <Badge variant="aviso">
        <CircleAlert aria-hidden />
        Nenhum curso no pacote
      </Badge>
    );
  return (
    <ul className="flex flex-wrap gap-2">
      {presentes.map(({ jornada, modo, cursos, liberados }) => (
        <li key={jornada.id}>
          <Badge
            className={cn(
              "text-foreground",
              modo === "inteira"
                ? corDoPilar[jornada.pilar].tom16
                : corDoPilar[jornada.pilar].tom8,
            )}
          >
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-redondo",
                corDoPilar[jornada.pilar].preenchimento,
              )}
            />
            {modo === "inteira"
              ? `${jornada.nome} inteira`
              : `${jornada.nome} · ${liberados.length} de ${plural(cursos.length, "curso", "cursos")}`}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

const rotuloModo: Readonly<Record<ModoJornada, string>> = {
  fora: "Fora",
  alguns: "Alguns cursos",
  inteira: "Jornada inteira",
};
const modos: readonly ModoJornada[] = ["fora", "alguns", "inteira"];

/**
 * O editor visual do pacote: cada jornada é um cartão que pode ficar fora,
 * entrar inteira ou entrar com cursos escolhidos. Um curso de jornada
 * inteira já está no pacote, então aparece marcado e sem caixa.
 */
export function EditorPacote({
  catalogo,
  pacote,
  aoMudar,
  desabilitado,
  superficie,
}: {
  catalogo: CatalogoPacote;
  pacote: PacoteContratado;
  aoMudar: (pacote: PacoteContratado) => void;
  desabilitado: boolean;
  /** Na página os cartões são brancos; dentro de um diálogo, cinza. */
  superficie: "pagina" | "dialogo";
}) {
  const idBase = useId();
  const leitura = lerPacote(pacote, catalogo);
  // Jornadas em "Alguns cursos" que ainda não têm curso marcado: o pacote
  // sozinho não guarda essa escolha, então ela vive aqui até marcar o primeiro.
  const [abertas, setAbertas] = useState<readonly JornadaId[]>([]);

  const mudarModo = (item: JornadaNoPacote, modo: ModoJornada) => {
    const idsDaJornada = item.cursos.map((curso) => curso.id);
    const semAvulsosDaJornada = pacote.cursos.filter(
      (id) => !idsDaJornada.includes(id),
    );
    const semJornada = pacote.jornadas.filter((id) => id !== item.jornada.id);
    setAbertas((atuais) =>
      modo === "alguns"
        ? [...atuais.filter((id) => id !== item.jornada.id), item.jornada.id]
        : atuais.filter((id) => id !== item.jornada.id),
    );
    if (modo === "inteira") {
      aoMudar({
        jornadas: [...semJornada, item.jornada.id],
        cursos: semAvulsosDaJornada,
      });
      return;
    }
    if (modo === "fora") {
      aoMudar({ jornadas: semJornada, cursos: semAvulsosDaJornada });
      return;
    }
    // De inteira para alguns, começa com todos marcados: a pessoa tira o que
    // não quer. De fora para alguns, começa sem nenhum.
    aoMudar({
      jornadas: semJornada,
      cursos:
        item.modo === "inteira"
          ? [...semAvulsosDaJornada, ...idsDaJornada]
          : pacote.cursos,
    });
  };

  const alternarCurso = (
    jornadaId: JornadaId,
    cursoId: CursoId,
    marcado: boolean,
  ) => {
    // Desmarcar o último curso não tira a jornada do modo "Alguns cursos".
    setAbertas((atuais) => [
      ...atuais.filter((id) => id !== jornadaId),
      jornadaId,
    ]);
    aoMudar({
      jornadas: pacote.jornadas,
      cursos: marcado
        ? [...pacote.cursos.filter((id) => id !== cursoId), cursoId]
        : pacote.cursos.filter((id) => id !== cursoId),
    });
  };

  if (leitura.porJornada.length === 0)
    return (
      <p className="rounded-cartao bg-card p-6 text-muted-foreground">
        Ainda não há jornadas no catálogo. Crie a primeira em Cursos e jornadas
        para montar pacotes.
      </p>
    );

  return (
    <ul className="flex flex-col gap-3">
      {leitura.porJornada.map((item) => {
        const { jornada, cursos } = item;
        const modo: ModoJornada =
          item.modo === "fora" && abertas.includes(jornada.id)
            ? "alguns"
            : item.modo;
        const cor = corDoPilar[jornada.pilar];
        const idTitulo = `${idBase}-${jornada.id}`;
        return (
          <li key={jornada.id}>
            <section
              aria-labelledby={idTitulo}
              className={cn(
                "relative flex flex-col gap-4 overflow-hidden rounded-cartao p-5 pl-7 transition-colors md:p-6 md:pl-8",
                superficie === "pagina" ? "bg-card" : "bg-background",
                modo === "inteira" && cor.tom8,
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-0 left-0 w-2 transition-opacity",
                  cor.preenchimento,
                  modo === "fora" && "opacity-30",
                )}
              />
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col">
                  <h3 id={idTitulo} className="text-titulo-3">
                    {jornada.nome}
                  </h3>
                  <p className="text-sm font-bold text-muted-foreground">
                    {jornada.tema} · {plural(cursos.length, "curso", "cursos")}
                  </p>
                </div>
                <ToggleGroup
                  type="single"
                  aria-label={`Quanto da jornada ${jornada.nome} entra no pacote`}
                  value={modo}
                  disabled={desabilitado}
                  onValueChange={(valor) => {
                    const escolhido = modos.find((m) => m === valor);
                    if (escolhido !== undefined && escolhido !== modo)
                      mudarModo(item, escolhido);
                  }}
                  variant="outline"
                  size="sm"
                  spacing={1}
                  className="flex-wrap justify-start"
                >
                  {modos.map((opcao) => (
                    <ToggleGroupItem
                      key={opcao}
                      value={opcao}
                      disabled={opcao === "alguns" && cursos.length === 0}
                      className="px-4"
                    >
                      {rotuloModo[opcao]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              {cursos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Esta jornada ainda não tem cursos.
                  {modo === "inteira"
                    ? " Os que forem criados nela entram no pacote."
                    : null}
                </p>
              ) : modo === "fora" ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum curso desta jornada no pacote.
                </p>
              ) : modo === "inteira" ? (
                <div className="flex flex-col gap-2">
                  <ul className="flex flex-col">
                    {cursos.map((curso) => (
                      <li
                        key={curso.id}
                        className="flex min-h-11 items-center gap-3"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-redondo",
                            cor.preenchimento,
                            cor.textoSobrePreenchimento,
                          )}
                        >
                          <Check className="size-3.5" />
                        </span>
                        <TituloCurso curso={curso} />
                      </li>
                    ))}
                  </ul>
                  <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0" />
                    Cursos novos desta jornada entram sozinhos no pacote quando
                    forem publicados.
                  </p>
                </div>
              ) : (
                <fieldset className="flex flex-col" disabled={desabilitado}>
                  <legend className="sr-only">
                    Cursos avulsos de {jornada.nome}
                  </legend>
                  {cursos.map((curso) => {
                    const idCurso = `${idBase}-${curso.id}`;
                    return (
                      <div
                        key={curso.id}
                        className="flex min-h-11 items-center gap-3"
                      >
                        <Checkbox
                          id={idCurso}
                          checked={pacote.cursos.includes(curso.id)}
                          disabled={desabilitado}
                          onCheckedChange={(valor) =>
                            alternarCurso(jornada.id, curso.id, valor === true)
                          }
                        />
                        <Label
                          htmlFor={idCurso}
                          className="flex min-h-11 flex-1 cursor-pointer items-center text-base leading-snug"
                        >
                          <TituloCurso curso={curso} />
                        </Label>
                      </div>
                    );
                  })}
                  <p className="mt-1 text-sm text-muted-foreground">
                    {plural(
                      item.liberados.length,
                      "curso escolhido",
                      "cursos escolhidos",
                    )}{" "}
                    de {cursos.length}. Cursos novos desta jornada não entram
                    sozinhos.
                  </p>
                </fieldset>
              )}
            </section>
          </li>
        );
      })}
    </ul>
  );
}

function TituloCurso({ curso }: { curso: CursoEditor }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-bold">
      <span className="min-w-0">{curso.rascunho.titulo}</span>
      {curso.publicado === null ? (
        <Badge variant="outline" className="h-6 font-bold">
          Não publicado
        </Badge>
      ) : null}
    </span>
  );
}

/**
 * O catálogo como o aluno da empresa vai ver: quantos cursos, de quais
 * jornadas, e quais ainda esperam publicação. Com `antes`, mostra também
 * quanto muda em relação ao pacote salvo.
 */
export function OQueOAlunoVe({
  leitura,
  antes,
  aoTirarAusentes,
}: {
  leitura: LeituraPacote;
  antes: LeituraPacote | null;
  aoTirarAusentes: (() => void) | null;
}) {
  const total = leitura.liberados.length;
  const naoPublicados = total - leitura.publicados;
  const ausentes =
    leitura.jornadasAusentes.length + leitura.cursosAusentes.length;
  const presentes = leitura.porJornada.filter(
    (item) => item.liberados.length > 0 || item.modo === "inteira",
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <RotuloSecao>O que o aluno vê</RotuloSecao>
        <p className="flex items-baseline gap-3">
          <span className="text-numero font-black">{leitura.publicados}</span>
          <span className="font-bold text-muted-foreground">
            {leitura.publicados === 1
              ? "curso no catálogo"
              : "cursos no catálogo"}
          </span>
        </p>
        {antes === null || antes.publicados === leitura.publicados ? null : (
          <p className="text-sm font-bold">
            Hoje são {antes.publicados}. Depois de salvar,{" "}
            {leitura.publicados > antes.publicados ? "mais" : "menos"}{" "}
            {plural(
              Math.abs(leitura.publicados - antes.publicados),
              "curso",
              "cursos",
            )}
            .
          </p>
        )}
        {naoPublicados > 0 ? (
          <p className="text-sm text-muted-foreground">
            {naoPublicados === 1
              ? "Mais 1 curso do pacote ainda não foi publicado e aparece quando for."
              : `Mais ${naoPublicados} cursos do pacote ainda não foram publicados e aparecem quando forem.`}
          </p>
        ) : null}
      </div>

      {presentes.length === 0 ? (
        <p className="flex items-start gap-3 rounded-quadro bg-amarelo px-4 py-3 text-sm font-bold">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          Sem nenhum curso, os alunos entram e encontram o catálogo vazio.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {presentes.map(({ jornada, modo, liberados }) => (
            <li key={jornada.id} className="flex flex-col gap-2">
              <p className="flex items-center gap-2 font-bold">
                <span
                  aria-hidden
                  className={cn(
                    "size-3 rounded-redondo",
                    corDoPilar[jornada.pilar].preenchimento,
                  )}
                />
                {jornada.nome}
                <span className="text-sm text-muted-foreground">
                  {modo === "inteira"
                    ? "jornada inteira"
                    : plural(
                        liberados.length,
                        "curso avulso",
                        "cursos avulsos",
                      )}
                </span>
              </p>
              {liberados.length === 0 ? (
                <p className="pl-5 text-sm text-muted-foreground">
                  Ainda sem cursos.
                </p>
              ) : (
                <ul className="flex flex-col gap-1 pl-5 text-sm">
                  {liberados.map((curso) => (
                    <li
                      key={curso.id}
                      className={cn(
                        curso.publicado === null && "text-muted-foreground",
                      )}
                    >
                      {curso.rascunho.titulo}
                      {curso.publicado === null ? " (não publicado)" : null}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {ausentes === 0 ? null : (
        <div className="flex flex-col gap-3 rounded-quadro bg-amarelo px-4 py-3 text-sm">
          <p className="flex items-start gap-3 font-bold">
            <Layers aria-hidden className="mt-0.5 size-4 shrink-0" />
            {ausentes === 1
              ? "O pacote cita 1 item que não existe mais no catálogo."
              : `O pacote cita ${ausentes} itens que não existem mais no catálogo.`}{" "}
            Eles não liberam nada para os alunos.
          </p>
          {aoTirarAusentes === null ? null : (
            <div>
              <Button size="sm" variant="outline" onClick={aoTirarAusentes}>
                Tirar do pacote
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** O pacote sem os ids que não existem mais no catálogo. */
export const semAusentes = (
  pacote: PacoteContratado,
  leitura: LeituraPacote,
): PacoteContratado => ({
  jornadas: pacote.jornadas.filter(
    (id) => !leitura.jornadasAusentes.includes(id),
  ),
  cursos: pacote.cursos.filter((id) => !leitura.cursosAusentes.includes(id)),
});
