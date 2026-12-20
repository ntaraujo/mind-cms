import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { aplicarMascaramento, type CategoriaDadoPessoal } from "@mind/contrato";

import {
  respostaFiltroSchema,
  type EntidadeDetectada,
  type PedidoFiltro,
} from "./protocolo";

export type EstadoFiltro =
  | { readonly fase: "parado" }
  | {
      readonly fase: "carregando";
      readonly carregado: number;
      readonly total: number;
    }
  | { readonly fase: "pronto"; readonly dispositivo: "webgpu" | "wasm" }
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

/** Como cada rótulo do modelo vira uma categoria do contrato. */
const categoriaDoRotulo = (rotulo: string): CategoriaDadoPessoal | null => {
  const nome = rotulo.toLowerCase();
  if (nome.includes("person")) return "nome";
  if (nome.includes("address")) return "endereco";
  if (nome.includes("email")) return "email";
  if (nome.includes("phone")) return "telefone";
  if (nome.includes("account") || nome.includes("secret")) {
    return "chaves_segredos";
  }
  return null;
};

const escaparRegex = (texto: string) =>
  texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface TextoProtegido {
  readonly texto: string;
  readonly categorias: readonly CategoriaDadoPessoal[];
}

/**
 * Troca cada trecho que o modelo achou pela tarja da categoria e, depois,
 * aplica as regras fixas do contrato (CPF, CNPJ, e-mail, telefone, chaves).
 */
export const protegerTexto = (
  texto: string,
  entidades: readonly EntidadeDetectada[],
): TextoProtegido => {
  let resultado = texto;
  const categorias = new Set<CategoriaDadoPessoal>();
  for (const entidade of entidades) {
    const categoria = categoriaDoRotulo(entidade.rotulo);
    if (categoria === null) continue;
    const padrao = new RegExp(escaparRegex(entidade.trecho), "gi");
    if (!padrao.test(resultado)) continue;
    resultado = resultado.replace(padrao, tarjaDaCategoria[categoria]);
    categorias.add(categoria);
  }
  const regras = aplicarMascaramento(resultado).saida;
  for (const categoria of regras.tiposMascarados) categorias.add(categoria);
  return { texto: regras.texto, categorias: [...categorias] };
};

/**
 * Um worker por aba, criado só quando uma tela precisa do filtro. O modelo
 * fica no cache do navegador depois da primeira vez.
 */
class FiltroNoAparelho {
  #estado: EstadoFiltro = { fase: "parado" };
  readonly #ouvintes = new Set<() => void>();
  readonly #pendentes = new Map<
    number,
    {
      resolver: (entidades: readonly EntidadeDetectada[]) => void;
      rejeitar: (erro: Error) => void;
    }
  >();
  #porta: MessagePort | null = null;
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

  #abrirPorta(): MessagePort {
    if (this.#porta !== null) return this.#porta;
    const worker = new Worker(new URL("./filtro.worker.ts", import.meta.url), {
      type: "module",
    });
    const canal = new MessageChannel();
    worker.postMessage(null, [canal.port2]);
    const porta = canal.port1;
    porta.addEventListener("message", (evento: MessageEvent) => {
      const resposta = respostaFiltroSchema.parse(evento.data);
      switch (resposta.tipo) {
        case "progresso": {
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
          this.#mudar({ fase: "pronto", dispositivo: resposta.dispositivo });
          return;
        case "falhou":
          this.#mudar({ fase: "falhou", motivo: resposta.motivo });
          return;
        case "detectado":
        case "falhou_deteccao": {
          const pendente = this.#pendentes.get(resposta.id);
          if (pendente === undefined) return;
          this.#pendentes.delete(resposta.id);
          if (resposta.tipo === "detectado") {
            pendente.resolver(resposta.entidades);
          } else {
            pendente.rejeitar(new Error(resposta.motivo));
          }
          return;
        }
      }
    });
    worker.addEventListener("error", (evento) => {
      this.#mudar({ fase: "falhou", motivo: evento.message });
    });
    porta.start();
    this.#porta = porta;
    return porta;
  }

  #enviar(pedido: PedidoFiltro) {
    this.#abrirPorta().postMessage(pedido);
  }

  /** Começa a carregar; quem chama de novo depois de uma falha tenta de novo. */
  carregar() {
    if (this.#estado.fase === "carregando" || this.#estado.fase === "pronto") {
      return;
    }
    this.#mudar({ fase: "carregando", carregado: 0, total: 0 });
    this.#enviar({ tipo: "carregar" });
  }

  detectar(texto: string): Promise<readonly EntidadeDetectada[]> {
    this.#sequencia += 1;
    const id = this.#sequencia;
    return new Promise((resolver, rejeitar) => {
      this.#pendentes.set(id, { resolver, rejeitar });
      this.#enviar({ tipo: "detectar", id, texto });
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
 * O filtro de dados pessoais do aparelho. A tela só envia texto depois que
 * ele está pronto; se falhar, a falha aparece com a causa.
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
  const proteger = useCallback(async (texto: string) => {
    const entidades = await obterFiltro().detectar(texto);
    return protegerTexto(texto, entidades);
  }, []);
  const tentarDeNovo = useCallback(() => obterFiltro().carregar(), []);
  return { estado, proteger, tentarDeNovo };
};
