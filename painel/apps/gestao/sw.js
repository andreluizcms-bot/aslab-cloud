/* Service worker do Gestão de Alunos.
   Estratégia: network-first para o "casco" do app (HTML/CSS/JS/ícones) — sempre
   pega a versão fresca quando o servidor está acessível e cai pro cache só quando
   offline; network-only para /api/ (dados sempre do servidor).
   Obs.: só registra em contexto seguro (localhost ou HTTPS). */
const CACHE = "gestao-alunos-v20";
const SHELL = [
  "/", "/index.html", "/style.css", "/app.js", "/extrato.js", "/relatorio.js",
  "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png",
  "/fonts/barlow-700i.woff2", "/fonts/barlow-700.woff2", "/fonts/barlow-600.woff2",
  "/fonts/inter-var.woff2", "/fonts/mono-500.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Dados: sempre rede (não faz sentido servir pagamento/aula em cache).
  if (url.pathname.startsWith("/api/")) return;

  // Casco: network-first, cai pro cache quando offline.
  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.status === 200 && url.origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
