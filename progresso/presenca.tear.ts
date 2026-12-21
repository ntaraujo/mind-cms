import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { aulaPublicadaSchema } from "../../mind-cms/packages/contrato/src/conteudo";
import {
  presencaRegistradaPayloadSchema,
  criarSessaoAoVivoSchema,
} from "../../mind-cms/packages/contrato/src/eventos-ao-vivo";
import { duracaoDoVideo } from "../../mind-cms/packages/mock/src/estado";
import { catalogo, criarEstado, empresaId, usuarioId } from "./catalogo";

const original = [...catalogo.cursos.values()].find(
  (c) => c.base.jornadaId === "jornada-flow",
);
const aulaOriginal = original.aulas[0];
const instante = new Date("2026-12-20T12:00:00.000Z");
const encontro = {
  id: "evento-tear-ficticio",
  jornadaId: original.base.jornadaId,
  titulo: "Encontro fictício",
  inicio: "2026-12-20T12:00:00.000Z",
  duracaoMinutos: 60,
  modalidade: "online",
  local: "Online",
};
const publicada = aulaPublicadaSchema.parse({
  id: aulaOriginal.publicada.id,
  titulo: aulaOriginal.publicada.titulo,
  duracaoMinutos: aulaOriginal.publicada.duracaoMinutos,
  blocos: aulaOriginal.publicada.blocos,
  tipo: "ao_vivo",
  encontro,
});
const aoVivo = {
  ...aulaOriginal,
  publicada,
  resumo: { ...aulaOriginal.resumo, tipo: "ao_vivo" },
};
const curso = { ...original, aulas: [aoVivo, ...original.aulas.slice(1)] };
const catalogoCenario = {
  ...catalogo,
  cursos: new Map(catalogo.cursos).set(curso.base.id, curso),
  aulas: new Map(catalogo.aulas).set(aoVivo.resumo.id, aoVivo),
};
const payload = presencaRegistradaPayloadSchema.parse({
  eventoId: encontro.id,
  jornadaId: encontro.jornadaId,
  cursoId: curso.base.id,
  aulaId: aoVivo.resumo.id,
  usuarioId,
});
criarSessaoAoVivoSchema.parse({
  empresaId,
  eventoId: encontro.id,
  titulo: encontro.titulo,
  inicio: encontro.inicio,
  fim: "2026-12-20T13:00:00.000Z",
  jornadaId: encontro.jornadaId,
  cursoId: curso.base.id,
  aulaId: aoVivo.resumo.id,
  modalidade: "online",
  sala: null,
  link: "https://example.invalid/sessao",
});

const progresso = host({
  open: () => criarEstado(catalogoCenario),
  act: ({ estado, saida }, acao) => {
    if (acao.tipo === "presenca") {
      const entrega = saida.registrar(empresaId, instante, {
        tipo: "presenca.registrada",
        payload,
      });
      if (entrega.estado !== "entregue") throw new Error("Falha na entrega");
      return null;
    }
    if (acao.tipo === "matricular") {
      estado.matricular(usuarioId, curso, instante);
      return null;
    }
    const aula = curso.aulas[acao.indice];
    if (aula.publicada.tipo === "texto")
      estado.concluirTexto(usuarioId, aula, instante);
    else if (aula.publicada.tipo === "video") {
      const duracao = duracaoDoVideo(aula);
      estado.registrarVideo(
        usuarioId,
        aula,
        duracao,
        [{ inicioSegundos: 0, fimSegundos: duracao }],
        instante,
      );
    } else throw new Error("Aula ao vivo exige presença");
    return null;
  },
  observe: ({ estado, saida }) => ({
    curso: estado.progressoCurso(usuarioId, curso),
    certificados: estado.aluno(usuarioId).certificados,
    eventos: saida.eventos,
    falhas: saida.falhas.length,
  }),
});

export default test({
  id: "presenca-mock",
  maxSteps: 25,
  cover: { presenca: 0, "curso-concluido": 0 },
  hosts: { progresso },
  choices: () => [
    choice({ tipo: "presenca" }, 5),
    choice({ tipo: "matricular" }),
    ...curso.aulas
      .slice(1)
      .map((_, i) => choice({ tipo: "aula", indice: i + 1 }, 3)),
  ],
  act: (w, acao) => w.hosts.progresso.send(acao),
  check: (w) => {
    const {
      curso: atual,
      certificados,
      eventos,
      falhas,
    } = w.snapshots.progresso;
    const presencas = eventos.filter(
      (e) => e.tipo === "presenca.registrada",
    ).length;
    const iniciadas = eventos.filter(
      (e) =>
        e.tipo === "aula.iniciada" && e.payload.aulaId === aoVivo.resumo.id,
    ).length;
    const concluidas = eventos.filter(
      (e) =>
        e.tipo === "aula.concluida" && e.payload.aulaId === aoVivo.resumo.id,
    ).length;
    const situacao = atual.aulas.find(
      (a) => a.aulaId === aoVivo.resumo.id,
    ).situacao;
    assert(falhas === 0, "entrega-presenca");
    assert(
      iniciadas === Number(presencas > 0) &&
        concluidas === Number(presencas > 0),
      "presenca-inicia-conclui-uma-vez",
    );
    assert(
      (situacao === "concluida") === presencas > 0,
      "presenca-conta-progresso",
    );
    const cursoConcluido = atual.aulasConcluidas === atual.totalAulas;
    assert(
      certificados.filter(
        (c) => c.tipo === "curso" && c.cursoId === curso.base.id,
      ).length === Number(cursoConcluido),
      "presenca-certificado-curso-unico",
    );
    if (presencas > 0) w.collect("presenca");
    if (cursoConcluido) w.collect("curso-concluido");
  },
});
