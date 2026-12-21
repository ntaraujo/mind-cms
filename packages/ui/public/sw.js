// Service worker do app instalado. Só reage a eventos do navegador (instalar,
// ativar, buscar); não consulta nada em intervalo.
//
// - Arquivos com hash em /assets/ não mudam: vêm do cache e entram nele na
//   primeira vez que são buscados, o que deixa o app instalado rápido.
// - Todo o resto (páginas, contrato em /rpc, vídeos) vai direto à rede.

const VERSOES_DO_APP = ["trilhas-v1"];
const VERSAO = VERSOES_DO_APP[0];

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => VERSOES_DO_APP.includes(nome) && nome !== VERSAO)
            .map((nome) => caches.delete(nome)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/assets/")) return;
  evento.respondWith(
    caches.open(VERSAO).then(async (cache) => {
      const guardada = await cache.match(pedido);
      if (guardada !== undefined) return guardada;
      const resposta = await fetch(pedido);
      if (resposta.ok) await cache.put(pedido, resposta.clone());
      return resposta;
    }),
  );
});
