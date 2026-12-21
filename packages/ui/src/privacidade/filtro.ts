import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { aplicarMascaramento, type CategoriaDadoPessoal } from "@mind/contrato";
import { resultadoDe, type Resultado } from "@/lib/operacao-tela";

import {
  respostaFiltroSchema,
  type EntidadeDetectada,
  type PedidoFiltro,
  type RespostaFiltro,
} from "./protocolo";

export type EstadoFiltro =
  | { readonly fase: "parado" }
  | {
      readonly fase: "carregando";
      readonly carregado: number;
      readonly total: number;
    }
  | { readonly fase: "pronto"; readonly dispositivo: "wasm" }
  | { readonly fase: "falhou"; readonly motivo: string };

/** A tarja que substitui cada categoria, a mesma das regras fixas do servidor. */
export const tarjaDaCategoria: Readonly<Record<CategoriaDadoPessoal, string>> =
  {
    nome: "[NOME]",
    cpf: "[CPF]",
    cnpj: "[CNPJ]",
    email: "[E-MAIL]",
    telefone: "[TELEFONE]",
    endereco: "[ENDEREÇO]",
    chaves_segredos: "[CHAVE]",
    relato_saude: "[SAÚDE]",
  };

/**
 * Como cada rótulo do modelo vira uma categoria do contrato: pessoa (PER)
 * é nome e lugar (LOC) é endereço. Organização (ORG) e outros (MISC) não
 * são dado pessoal e passam.
 */
const categoriaDoRotulo = (rotulo: string): CategoriaDadoPessoal | null => {
  switch (rotulo) {
    case "PER":
      return "nome";
    case "LOC":
      return "endereco";
    default:
      return null;
  }
};

const escaparRegex = (texto: string) =>
  texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface TextoProtegido {
  readonly texto: string;
  readonly categorias: readonly CategoriaDadoPessoal[];
}

/**
 * Um trecho que o modelo achou e que não aparece no texto original. Sem
 * saber onde ele está, não dá para tarjá-lo, então nada é enviado.
 */
export class TrechoNaoLocalizado extends Error {
  constructor(readonly categoria: CategoriaDadoPessoal) {
    super(
      `O filtro achou um dado pessoal (${categoria}) que não conseguiu localizar no texto`,
    );
    this.name = "TrechoNaoLocalizado";
  }
}

/**
 * Troca cada trecho que o modelo achou pela tarja da categoria e, depois,
 * aplica as regras fixas do contrato (CPF, CNPJ, e-mail, telefone, chaves).
 * Um trecho que já sumiu do resultado foi tarjado por uma ocorrência
 * anterior; um trecho que nem está no texto original falha.
 */
export const protegerTexto = (
  texto: string,
  entidades: readonly EntidadeDetectada[],
): Resultado<TextoProtegido> => {
  let resultado = texto;
  const categorias = new Set<CategoriaDadoPessoal>();
  for (const entidade of entidades) {
    const categoria = categoriaDoRotulo(entidade.rotulo);
    if (categoria === null) continue;
    const padrao = new RegExp(escaparRegex(entidade.trecho), "gi");
    if (!padrao.test(texto))
      return { ok: false, falha: new TrechoNaoLocalizado(categoria) };
    resultado = resultado.replace(padrao, tarjaDaCategoria[categoria]);
    categorias.add(categoria);
  }
  const regras = aplicarMascaramento(resultado).saida;
  for (const categoria of regras.tiposMascarados) categorias.add(categoria);
  return {
    ok: true,
    valor: { texto: regras.texto, categorias: [...categorias] },
  };
};

/**
 * Sem nenhum sinal do download por este tempo, o carregamento falha. O
 * modelo tem centenas de megabytes, então o prazo conta a partir do último
 * pedaço recebido, não do começo.
 */
export const PRAZO_SEM_PROGRESSO_MS = 120_000;
/** Uma detecção que passa disso falha, e o worker é refeito na próxima vez. */
export const PRAZO_DETECCAO_MS = 30_000;

interface Conexao {
  readonly worker: Worker;
  readonly porta: MessagePort;
}

/**
 * Um worker por aba, criado só quando uma tela precisa do filtro. O modelo
 * fica no cache do navegador depois da primeira vez. Qualquer falha do
 * worker derruba a conexão inteira: as detecções em andamento falham com a
 * causa, e tentar de novo cria outro worker e outra porta.
 */
export class FiltroNoAparelho {
  #estado: EstadoFiltro = { fase: "parado" };
  readonly #ouvintes = new Set<() => void>();
  readonly #pendentes = new Map<
    number,
    {
      readonly resolver: (entidades: readonly EntidadeDetectada[]) => void;
      readonly rejeitar: (erro: Error) => void;
      readonly prazo: ReturnType<typeof setTimeout>;
    }
  >();
  #conexao: Conexao | null = null;
  #prazoCarregamento: ReturnType<typeof setTimeout> | null = null;
  #sequencia = 0;

  get estado() {
    return this.#estado;
  }

  ouvir = (ouvinte: () => void) => {
    this.#ouvintes.add(ouvinte);
    return () => {
      this.#ouvintes.delete(ouvinte);
    };
  };

  #mudar(estado: EstadoFiltro) {
    this.#estado = estado;
    for (const ouvinte of this.#ouvintes) ouvinte();
  }

  #armarPrazoCarregamento() {
    this.#desarmarPrazoCarregamento();
    this.#prazoCarregamento = setTimeout(() => {
      this.#derrubar(
        `O download do filtro ficou ${PRAZO_SEM_PROGRESSO_MS / 1000} s sem avançar`,
      );
    }, PRAZO_SEM_PROGRESSO_MS);
  }

  #desarmarPrazoCarregamento() {
    if (this.#prazoCarregamento === null) return;
    clearTimeout(this.#prazoCarregamento);
    this.#prazoCarregamento = null;
  }

  /**
   * Encerra o worker e falha o que estava esperando. A causa técnica vai para
   * o console e fica no estado; a tela mostra ao aluno uma frase simples.
   */
  #derrubar(motivo: string) {
    console.error(`Filtro de dados pessoais: ${motivo}`);
    this.#desarmarPrazoCarregamento();
    const conexao = this.#conexao;
    this.#conexao = null;
    if (conexao !== null) {
      conexao.porta.close();
      conexao.worker.terminate();
    }
    const pendentes = [...this.#pendentes.values()];
    this.#pendentes.clear();
    for (const pendente of pendentes) {
      clearTimeout(pendente.prazo);
      pendente.rejeitar(new Error(motivo));
    }
    this.#mudar({ fase: "falhou", motivo });
  }

  #receber(resposta: RespostaFiltro) {
    switch (resposta.tipo) {
      case "progresso": {
        this.#armarPrazoCarregamento();
        const anterior =
          this.#estado.fase === "carregando" ? this.#estado : null;
        this.#mudar({
          fase: "carregando",
          carregado:
            anterior === null
              ? resposta.carregado
              : Math.max(anterior.carregado, resposta.carregado),
          total:
            anterior === null
              ? resposta.total
              : Math.max(anterior.total, resposta.total),
        });
        return;
      }
      case "pronto":
        this.#desarmarPrazoCarregamento();
        this.#mudar({ fase: "pronto", dispositivo: resposta.dispositivo });
        return;
      case "falhou":
        this.#derrubar(resposta.motivo);
        return;
      case "detectado":
      case "falhou_deteccao": {
        const pendente = this.#pendentes.get(resposta.id);
        if (pendente === undefined) return;
        this.#pendentes.delete(resposta.id);
        clearTimeout(pendente.prazo);
        if (resposta.tipo === "detectado") {
          pendente.resolver(resposta.entidades);
        } else {
          pendente.rejeitar(new Error(resposta.motivo));
        }
        return;
      }
    }
  }

  #abrir(): Conexao {
    const worker = new Worker(new URL("./filtro.worker.ts", import.meta.url), {
      type: "module",
    });
    const canal = new MessageChannel();
    worker.postMessage(null, [canal.port2]);
    const porta = canal.port1;
    const conexao: Conexao = { worker, porta };
    // Mensagens de um worker já derrubado não mexem no estado.
    const atual = () => this.#conexao === conexao;
    porta.addEventListener("message", (evento: MessageEvent) => {
      if (!atual()) return;
      const lida = respostaFiltroSchema.safeParse(evento.data);
      if (!lida.success) {
        this.#derrubar(
          `Resposta do filtro fora do protocolo: ${lida.error.message}`,
        );
        return;
      }
      this.#receber(lida.data);
    });
    porta.addEventListener("messageerror", () => {
      if (atual()) this.#derrubar("O filtro mandou uma mensagem ilegível");
    });
    worker.addEventListener("error", (evento) => {
      if (atual()) {
        this.#derrubar(
          evento.message === "" ? "O worker do filtro parou" : evento.message,
        );
      }
    });
    porta.start();
    return conexao;
  }

  /** Começa a carregar; quem chama de novo depois de uma falha tenta de novo. */
  carregar() {
    if (this.#estado.fase === "carregando" || this.#estado.fase === "pronto") {
      return;
    }
    const conexao = this.#abrir();
    this.#conexao = conexao;
    this.#mudar({ fase: "carregando", carregado: 0, total: 0 });
    this.#armarPrazoCarregamento();
    conexao.porta.postMessage({ tipo: "carregar" } satisfies PedidoFiltro);
  }

  /**
   * Espera o filtro ficar pronto, começando o carregamento se ninguém
   * começou. Uma falha anterior não é refeita aqui: ela volta como erro, e
   * só o aluno, pelo botão de tentar de novo, pede outra tentativa.
   */
  aguardarPronto(): Promise<void> {
    if (this.#estado.fase === "pronto") return Promise.resolve();
    if (this.#estado.fase === "falhou") {
      return Promise.reject(new Error(this.#estado.motivo));
    }
    this.carregar();
    return new Promise((resolver, rejeitar) => {
      const parar = this.ouvir(() => {
        const estado = this.#estado;
        if (estado.fase === "pronto") {
          parar();
          resolver();
        } else if (estado.fase === "falhou") {
          parar();
          rejeitar(new Error(estado.motivo));
        }
      });
    });
  }

  detectar(texto: string): Promise<readonly EntidadeDetectada[]> {
    const conexao = this.#conexao;
    if (conexao === null || this.#estado.fase !== "pronto") {
      return Promise.reject(new Error("O filtro ainda não está pronto"));
    }
    this.#sequencia += 1;
    const id = this.#sequencia;
    return new Promise((resolver, rejeitar) => {
      const prazo = setTimeout(() => {
        // O worker pode estar travado: refaz tudo na próxima tentativa.
        this.#derrubar(
          `A detecção passou de ${PRAZO_DETECCAO_MS / 1000} s e foi interrompida`,
        );
      }, PRAZO_DETECCAO_MS);
      this.#pendentes.set(id, { resolver, rejeitar, prazo });
      conexao.porta.postMessage({
        tipo: "detectar",
        id,
        texto,
      } satisfies PedidoFiltro);
    });
  }
}

let filtro: FiltroNoAparelho | null = null;
const obterFiltro = () => {
  if (filtro === null) filtro = new FiltroNoAparelho();
  return filtro;
};

const ESTADO_NO_SERVIDOR: EstadoFiltro = { fase: "parado" };

/**
 * Começa a preparar o filtro em segundo plano, quando o navegador estiver
 * ocioso, para ele já estar pronto quando o aluno abrir o tutor. Fica atrás
 * do carregamento da página: quem chama é a área do aluno, depois de montar.
 */
export const prepararFiltroEmSegundoPlano = (): (() => void) => {
  // Reflect.has não estreita o tipo: o DOM declara a função como sempre presente.
  if (Reflect.has(window, "requestIdleCallback")) {
    const pedido = window.requestIdleCallback(() => obterFiltro().carregar(), {
      timeout: 10_000,
    });
    return () => window.cancelIdleCallback(pedido);
  }
  // Safari não tem requestIdleCallback: espera a página terminar de carregar.
  const comecar = () => obterFiltro().carregar();
  if (document.readyState === "complete") {
    const pedido = setTimeout(comecar, 0);
    return () => clearTimeout(pedido);
  }
  window.addEventListener("load", comecar, { once: true });
  return () => window.removeEventListener("load", comecar);
};

/**
 * O filtro de dados pessoais do aparelho. Proteger espera o filtro ficar
 * pronto antes de detectar: nenhum texto sai sem passar por ele. Se falhar,
 * a falha aparece com a causa e nada é enviado.
 */
export const useFiltroPrivacidade = () => {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    setMontado(true);
    obterFiltro().carregar();
  }, []);
  const estado = useSyncExternalStore(
    (ouvinte) => (montado ? obterFiltro().ouvir(ouvinte) : () => undefined),
    () => (montado ? obterFiltro().estado : ESTADO_NO_SERVIDOR),
    () => ESTADO_NO_SERVIDOR,
  );
  const proteger = useCallback(
    async (texto: string): Promise<Resultado<TextoProtegido>> => {
      const deteccao = await resultadoDe(async () => {
        await obterFiltro().aguardarPronto();
        return obterFiltro().detectar(texto);
      });
      return deteccao.ok ? protegerTexto(texto, deteccao.valor) : deteccao;
    },
    [],
  );
  const tentarDeNovo = useCallback(() => obterFiltro().carregar(), []);
  return { estado, proteger, tentarDeNovo };
};
