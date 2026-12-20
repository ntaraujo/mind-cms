import {
  criarEventoAoVivoSchema,
  criarSessaoAoVivoSchema,
  dadosAulaSchema,
  dadosCursoSchema,
  dadosDocumentoApoioSchema,
  dadosJornadaSchema,
  dadosModuloSchema,
  sessaoAoVivoSchema,
  type AulaId,
  type CursoId,
  type JornadaId,
  type DocumentoApoioId,
  type ClienteContrato,
  type CriarEventoAoVivo,
  type CriarSessaoAoVivo,
  type DadosAula,
  type DadosCurso,
  type DadosDocumentoApoio,
  type DadosJornada,
  type DadosModulo,
  type EmpresaId,
  type NovaEmpresa,
} from "@mind/contrato";

type CursoDemonstracao = {
  readonly dados: Omit<DadosCurso, "jornadaId">;
  readonly modulos: readonly {
    readonly dados: DadosModulo;
    readonly aulas: readonly DadosAula[];
  }[];
};

export interface ConteudoDemonstracaoParaRotas {
  readonly jornadas: readonly {
    readonly dados: DadosJornada;
    readonly cursos: readonly CursoDemonstracao[];
  }[];
  readonly documentos: readonly DadosDocumentoApoio[];
}

type EventoDemonstracaoParaRotas = {
  readonly evento: CriarEventoAoVivo;
  readonly sessoes: readonly (CriarSessaoAoVivo extends infer Sessao
    ? Sessao extends CriarSessaoAoVivo
      ? Omit<Sessao, "eventoId" | "empresaId">
      : never
    : never)[];
};

const unico = <A>(
  itens: readonly A[],
  corresponde: (item: A) => boolean,
  chave: string,
) => {
  const encontrados = itens.filter(corresponde);
  if (encontrados.length > 1)
    throw new Error(`Chave de demonstração ambígua: ${chave}`);
  return encontrados[0];
};

const conferir = <A>(existente: A, esperado: A, chave: string) => {
  if (JSON.stringify(existente) !== JSON.stringify(esperado)) {
    throw new Error(`Dado existente difere da demonstração: ${chave}`);
  }
};

const pacoteOrdenado = (pacote: NovaEmpresa["pacote"]) => ({
  jornadas: [...pacote.jornadas].sort(),
  cursos: [...pacote.cursos].sort(),
});

/** Adaptador do runner existente: sem conexão, credencial, reset ou escrita direta. */
export const materializarEmpresasDemonstracao = async (
  cliente: Pick<ClienteContrato["empresas"], "listar" | "criar">,
  empresas: readonly NovaEmpresa[],
) => {
  const objetos = await cliente.listar();
  const presentes = [...objetos];
  const retorno = [];
  for (const desejada of empresas) {
    const existente = unico(
      presentes,
      (item) => item.nome === desejada.nome,
      desejada.nome,
    );
    if (existente === undefined) {
      const gravada = await cliente.criar(desejada);
      presentes.push(gravada);
      retorno.push(gravada);
    } else {
      conferir(
        pacoteOrdenado(existente.pacote),
        pacoteOrdenado(desejada.pacote),
        desejada.nome,
      );
      conferir(existente.retencao, desejada.retencao, desejada.nome);
      retorno.push(existente);
    }
  }
  return retorno;
};

/** Idempotência dentro da mesma base; UUIDs são sempre retornados pelo contrato. */
export const materializarConteudoDemonstracao = async (
  cliente: ClienteContrato["conteudoGestao"],
  dados: ConteudoDemonstracaoParaRotas,
) => {
  const jornadas = [...(await cliente.listarJornadas())];
  const cursos = [...(await cliente.listarCursos())];
  const documentos = [...(await cliente.listarDocumentos())];
  const resultado = {
    jornadas: new Map<string, JornadaId>(),
    cursos: new Map<string, CursoId>(),
    aulas: new Map<string, AulaId>(),
    documentos: new Map<string, DocumentoApoioId>(),
  };
  for (const jornada of dados.jornadas) {
    const esperado = dadosJornadaSchema.parse(jornada.dados);
    const chave = esperado.nome;
    let item = unico(jornadas, (atual) => atual.nome === chave, chave);
    if (item === undefined) {
      item = await cliente.criarJornada(esperado);
      jornadas.push(item);
    } else {
      const { id: _id, ...dadosExistentes } = item;
      conferir(dadosJornadaSchema.parse(dadosExistentes), esperado, chave);
    }
    resultado.jornadas.set(chave, item.id);
    for (const curso of jornada.cursos) {
      const esperado = dadosCursoSchema.parse({
        ...curso.dados,
        jornadaId: item.id,
      });
      const chaveCurso = `${chave}/${esperado.titulo}`;
      let registro = unico(
        cursos,
        ({ rascunho }) =>
          rascunho.jornadaId === item.id && rascunho.titulo === esperado.titulo,
        chaveCurso,
      );
      if (registro === undefined) {
        registro = await cliente.criarCurso(esperado);
        cursos.push(registro);
      } else {
        conferir(
          dadosCursoSchema.parse(registro.rascunho),
          esperado,
          chaveCurso,
        );
        if (registro.publicado !== null)
          conferir(
            dadosCursoSchema.parse(registro.publicado),
            esperado,
            chaveCurso,
          );
      }
      resultado.cursos.set(chaveCurso, registro.id);
      const modulos = [
        ...(await cliente.listarModulos({ cursoId: registro.id })),
      ];
      for (const modulo of curso.modulos) {
        const esperado = dadosModuloSchema.parse(modulo.dados);
        const chaveModulo = `${chaveCurso}/${esperado.titulo}`;
        let moduloAtual = unico(
          modulos,
          (atual) => atual.titulo === esperado.titulo,
          chaveModulo,
        );
        if (moduloAtual === undefined) {
          moduloAtual = await cliente.criarModulo({
            cursoId: registro.id,
            dados: esperado,
          });
          modulos.push(moduloAtual);
        } else {
          const {
            id: _id,
            cursoId: _curso,
            posicao: _posicao,
            ...dadosExistentes
          } = moduloAtual;
          conferir(
            dadosModuloSchema.parse(dadosExistentes),
            esperado,
            chaveModulo,
          );
        }
        const aulas = [
          ...(await cliente.listarAulas({ moduloId: moduloAtual.id })),
        ];
        for (const aula of modulo.aulas) {
          const esperado = dadosAulaSchema.parse(aula);
          const chaveAula = `${chaveModulo}/${esperado.titulo}`;
          let aulaAtual = unico(
            aulas,
            (atual) => atual.rascunho.titulo === esperado.titulo,
            chaveAula,
          );
          if (aulaAtual === undefined) {
            aulaAtual = await cliente.criarAula({
              moduloId: moduloAtual.id,
              dados: esperado,
            });
            aulas.push(aulaAtual);
          } else {
            const { id: _id, ...rascunho } = aulaAtual.rascunho;
            conferir(dadosAulaSchema.parse(rascunho), esperado, chaveAula);
            if (aulaAtual.publicada !== null) {
              const { id: _publicado, ...publicada } = aulaAtual.publicada;
              conferir(dadosAulaSchema.parse(publicada), esperado, chaveAula);
            }
          }
          if (aulaAtual.publicada === null)
            await cliente.publicarAula({ aulaId: aulaAtual.id });
          resultado.aulas.set(chaveAula, aulaAtual.id);
        }
      }
      if (registro.publicado === null)
        await cliente.publicarCurso({ cursoId: registro.id });
    }
  }

  for (const documento of dados.documentos) {
    const esperado = dadosDocumentoApoioSchema.parse(documento);
    const chave = esperado.tipo;
    let atual = unico(
      documentos,
      ({ rascunho }) => rascunho.tipo === chave,
      chave,
    );
    if (atual === undefined) {
      atual = await cliente.criarDocumento(esperado);
      documentos.push(atual);
    } else {
      conferir(
        dadosDocumentoApoioSchema.parse(atual.rascunho),
        esperado,
        chave,
      );
      if (atual.publicado !== null)
        conferir(
          dadosDocumentoApoioSchema.parse(atual.publicado),
          esperado,
          chave,
        );
    }
    if (atual.publicado === null)
      await cliente.publicarDocumento({ documentoId: atual.id });
    resultado.documentos.set(chave, atual.id);
  }
  return resultado;
};

type PortasEventos = Pick<
  ClienteContrato["eventosAoVivo"],
  "agenda" | "detalhe" | "criarEvento" | "criarSessao"
>;

export const materializarEventosDemonstracao = async (
  paraEmpresa: (empresaId: EmpresaId) => PortasEventos,
  fatos: readonly EventoDemonstracaoParaRotas[],
) => {
  const resultado = [];
  for (const { evento, sessoes } of fatos) {
    const esperado = criarEventoAoVivoSchema.parse(evento);
    const cliente = paraEmpresa(esperado.empresaId);
    const chave = `${esperado.empresaId}/${esperado.titulo}/${esperado.inicio}`;
    const agenda = await cliente.agenda({ empresaId: esperado.empresaId });
    let atual = unico(
      agenda,
      (e) =>
        e.titulo === esperado.titulo &&
        Date.parse(e.inicio) === Date.parse(esperado.inicio),
      chave,
    );
    if (atual === undefined) {
      atual = await cliente.criarEvento(esperado);
    } else {
      const { id: _id, ...resumo } = atual;
      conferir(
        criarEventoAoVivoSchema.parse({
          ...resumo,
          empresaId: esperado.empresaId,
        }),
        esperado,
        chave,
      );
    }
    const detalhe = await cliente.detalhe({
      eventoId: atual.id,
      empresaId: esperado.empresaId,
    });
    const existentes = [...detalhe.sessoes];
    for (const sessao of sessoes) {
      const desejada = criarSessaoAoVivoSchema.parse({
        ...sessao,
        eventoId: atual.id,
        empresaId: esperado.empresaId,
      });
      const chaveSessao = `${chave}/${desejada.titulo}/${desejada.inicio}`;
      const encontrada = unico(
        existentes,
        (s) =>
          s.titulo === desejada.titulo &&
          Date.parse(s.inicio) === Date.parse(desejada.inicio),
        chaveSessao,
      );
      if (encontrada === undefined) {
        existentes.push(await cliente.criarSessao(desejada));
      } else {
        const { id: _id, gravacaoId: _gravacao, ...visivel } = encontrada;
        const { link: _link, empresaId: _alvo, ...comparavel } = desejada;
        const schemaVisivel = sessaoAoVivoSchema.omit({
          id: true,
          gravacaoId: true,
        });
        conferir(
          schemaVisivel.parse(visivel),
          schemaVisivel.parse(comparavel),
          chaveSessao,
        );
        if (desejada.link !== null) {
          throw new Error(
            `O contrato não expõe o link da sessão preexistente: ${chaveSessao}`,
          );
        }
      }
    }
    resultado.push({ evento: atual, sessoes: existentes });
  }
  return resultado;
};
