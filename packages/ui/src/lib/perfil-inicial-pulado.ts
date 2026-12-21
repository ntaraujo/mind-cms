import type { UsuarioId } from "@mind/contrato";

/**
 * O contrato não guarda que o aluno pulou o perfil inicial, então a escolha
 * fica só neste navegador: em outro aparelho, a tela abre de novo enquanto o
 * perfil estiver pendente.
 */
const chave = (usuarioId: UsuarioId) =>
  `trilhas:perfil-inicial-pulado:${usuarioId}`;

export const perfilInicialFoiPulado = (usuarioId: UsuarioId): boolean =>
  window.localStorage.getItem(chave(usuarioId)) === "sim";

export const marcarPerfilInicialPulado = (usuarioId: UsuarioId) =>
  window.localStorage.setItem(chave(usuarioId), "sim");
