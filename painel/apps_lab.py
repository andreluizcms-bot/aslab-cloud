# -*- coding: utf-8 -*-
"""Os outros apps do Lab dentro do painel, como seções do menu.

- Alunos e pagamentos: a MESMA tela do Gestão de Alunos (~/gestao-alunos/static; na nuvem,
  painel/apps/gestao copiado por publicar_nuvem.sh). Os dados continuam no Supabase: cada
  pedido /api/ vai para a função gestao-painel com um token de sessão criado aqui depois da
  senha do painel, e ela repassa para a gestao-api de sempre.
- Estratégia de prova: no Mac, o próprio app (127.0.0.1:8660) num quadro. Na nuvem, uma casca
  que leva cada página, formulário e PDF pela fila até o Mac (função gerador-api, rota
  /estrategia/ do worker), porque é lá que estão o TrainingPeaks, o redator e o WhatsApp.
"""
import hashlib, json, os, re, secrets, urllib.request
import streamlit as st
import streamlit.components.v1 as components
import nuvem

BASE = os.path.dirname(os.path.abspath(__file__))
ESTRATEGIA_LOCAL = "http://127.0.0.1:8660"


def _funcoes():
    u = nuvem._db_url()
    m = re.search(r"//postgres\.([a-z0-9]+):", u) or re.search(r"@db\.([a-z0-9]+)\.supabase\.co", u)
    return f"https://{m.group(1)}.supabase.co/functions/v1/"


def _gravar_sessao(sql, token):
    import psycopg2
    con = psycopg2.connect(nuvem._db_url(), connect_timeout=15)
    try:
        with con, con.cursor() as c:
            c.execute(sql, (hashlib.sha256(token.encode()).hexdigest(),))
    finally:
        con.close()


@st.cache_resource(ttl=6 * 86400, show_spinner=False)
def _sessao_gestao(_url):
    """Sessão do Gestão de Alunos (mesma tabela do login do site), aberta pela senha do painel."""
    token = secrets.token_hex(32)
    _gravar_sessao("INSERT INTO gestao_sessoes(token_hash, expira_em) VALUES(%s, now() + interval '7 days')", token)
    return token


@st.cache_resource(ttl=6 * 86400, show_spinner=False)
def _sessao_ponte(_url):
    """Sessão da passagem para o Mac (a mesma do Gerador online)."""
    token = secrets.token_urlsafe(32)
    _gravar_sessao("INSERT INTO gerador_sessoes(token_hash, expira) VALUES(%s, now() + interval '7 days')", token)
    return token


# o quadro ocupa a altura da tela, do ponto onde começa até o fim da janela
ALTURA = r"""
(function () {
  try {
    const f = window.frameElement, W = window.parent;
    const ajusta = () => { f.style.height = Math.max(640, W.innerHeight - f.getBoundingClientRect().top - 12) + "px"; };
    ajusta(); W.addEventListener("resize", ajusta);
  } catch (e) {}
})();
"""

# endereço dos arquivos fixos do painel (fontes, pdf.js): /app/static/ no Mac, /~/+/app/static/ na nuvem
BASE_ESTATICO = r"""
(function () {
  const p = window.parent.location.pathname, i = p.indexOf("/~/+/");
  document.write('<base href="' + window.parent.location.origin + (i >= 0 ? p.slice(0, i + 5) : "/") + 'app/static/">');
})();
"""


# ---------------- Alunos e pagamentos ----------------
def _pasta_gestao():
    local = os.path.expanduser("~/gestao-alunos/static")
    return local if not nuvem.NUVEM and os.path.isdir(local) else os.path.join(BASE, "apps", "gestao")


PONTE_ALUNOS = r"""
(function () {
  const FN = __FN__, TOKEN = __TOKEN__, real = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    if (typeof url !== "string" || !url.startsWith("/api/")) return real(url, opts);
    opts = Object.assign({}, opts || {});
    const h = new Headers(opts.headers || {});
    h.set("x-gestao-sessao", TOKEN);
    opts.headers = h;
    // a função pode estar fria no primeiro pedido: tenta de novo antes de desistir
    const tenta = (t) => real(FN + url, opts).catch((e) => {
      if (t >= 3) throw new Error("Sem conexão com a nuvem. Confira a internet e tente de novo.");
      return new Promise((r) => setTimeout(r, 700 * (t + 1))).then(() => tenta(t + 1));
    });
    return tenta(0);
  };
})();
"""


def _html_alunos():
    G = _pasta_gestao()
    ler = lambda n: open(os.path.join(G, n), encoding="utf-8").read()
    app = ler("app.js")
    for a, b in [('window.location = "/login"; throw new Error("Sessão expirada");',
                  'toast("A sessão expirou. Recarregue a página."); throw new Error("Sessão expirada");'),
                 ('if ("serviceWorker" in navigator) {', 'if (false) {')]:
        if a not in app: raise RuntimeError(f"tela do Gestão de Alunos mudou, não achei: {a[:40]}")
        app = app.replace(a, b)
    ponte = PONTE_ALUNOS.replace("__FN__", json.dumps(_funcoes() + "gestao-painel")).replace(
        "__TOKEN__", json.dumps(_sessao_gestao(nuvem._db_url())))
    h = ler("index.html")
    trocas = [
        ("<head>", "<head><script>" + BASE_ESTATICO + "</script>"),
        ('<link rel="manifest" href="manifest.webmanifest">', ""),
        ('<link rel="stylesheet" href="style.css">',
         "<style>" + ler("style.css") + "\n#logoutBtn{display:none!important}</style>"),
        ('<script src="extrato.js"></script>', "<script>" + ler("extrato.js") + "</script>"),
        ('<script src="relatorio.js"></script>', "<script>" + ler("relatorio.js") + "</script>"),
        ('<script src="app.js"></script>', "<script>" + ALTURA + ponte + "</script><script>" + app + "</script>"),
    ]
    for a, b in trocas:
        if a not in h: raise RuntimeError(f"tela do Gestão de Alunos mudou, não achei: {a}")
        h = h.replace(a, b, 1)
    return h


def pagina_alunos():
    import acessos
    if not acessos.e_admin():
        st.error("Esta seção é só do administrador."); return
    try:
        components.html(_html_alunos(), height=900, scrolling=True)
    except Exception as e:
        st.error(f"Não consegui abrir Alunos e pagamentos: {e}")


# ---------------- Estratégia de prova ----------------
CASCA_ESTRATEGIA = r"""
<style>html,body{margin:0;height:100%;background:#0a2026}#v{display:block;border:0;width:100%;height:100%}
#msg{position:fixed;left:12px;right:12px;top:12px;padding:12px 14px;border-radius:10px;background:#cf4a5a;color:#fff;
font:600 14px Inter,system-ui,sans-serif;z-index:9}#msg[hidden]{display:none}</style>
<div id="msg" hidden></div><iframe id="v" title="Estratégia de prova"></iframe>
<script>
__ALTURA__
(function () {
  const FN = __FN__, TOKEN = __TOKEN__, real = window.fetch.bind(window);
  const v = document.getElementById("v"), msg = document.getElementById("msg");
  const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
  async function chamar(b) {
    let r;
    for (let t = 0; ; t++) {
      try {
        r = await real(FN, { method: "POST", headers: { "Content-Type": "application/json" },
                             body: JSON.stringify({ token: TOKEN, ...b }) });
        break;
      } catch (e) {
        if (t >= 3) throw new Error("Sem conexão com a nuvem. Confira a internet e tente de novo.");
        await dorme(800 * (t + 1));
      }
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw new Error("A sessão expirou. Recarregue a página.");
    if (!r.ok) throw new Error(j.erro || "Falha na passagem para o Mac.");
    return j;
  }
  // um pedido ao app no Mac: devolve {status, tipo, url, corpo, b64}
  async function pedir(metodo, caminho, corpo, tipo) {
    const { id } = await chamar({ acao: "pedir", metodo, caminho, corpo: corpo || null, tipo: tipo || null });
    const ini = Date.now();
    let espera = 200;
    for (;;) {
      await dorme(espera);
      espera = Math.min(espera * 1.25, 1500);
      const r = await chamar({ acao: "ver", id });
      if (r.status === "ok") return JSON.parse(r.resultado);
      if (r.status === "erro") throw new Error(r.resultado || "O Mac devolveu um erro.");
      if (r.status === "pendente" && (r.mac_s === null || r.mac_s > 150) && Date.now() - ini > 6000) {
        await chamar({ acao: "cancelar", id }).catch(() => {});
        throw new Error("O Mac está desligado ou sem internet. Ligue o Mac e tente de novo.");
      }
      if (Date.now() - ini > 900000) throw new Error("O Mac não respondeu a tempo.");
    }
  }
  const aviso = (t) => { msg.textContent = t; msg.hidden = false; setTimeout(() => { msg.hidden = true; }, 8000); };
  const blob = (r) => new Blob([Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0))], { type: r.tipo || "application/octet-stream" });
  function salvar(r) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob(r)); a.download = decodeURIComponent((r.url || "arquivo").split("/").pop());
    document.body.appendChild(a); a.click(); a.remove();
  }
  let atual = "/estrategia/", css = null;
  const GANCHO = __GANCHO__;
  const E = window.__est = {};
  E.atual = () => atual;
  E.resolver = (h) => {
    const u = new URL(h, "https://lab" + atual);
    const p = u.pathname + u.search;
    return p.startsWith("/estrategia") ? p : "/estrategia" + p;
  };
  E.navegar = async (metodo, caminho, corpo, tipo) => {
    try {
      const r = await pedir(metodo, caminho, corpo, tipo);
      if (r.b64) { salvar(r); return; }
      if (!(r.tipo || "").startsWith("text/html")) throw new Error("O app devolveu uma resposta que não é página.");
      if (css === null) css = (await pedir("GET", "/estrategia/static/app.css")).corpo || "";
      atual = r.url || caminho;
      let h = r.corpo
        .replace(/<link[^>]+href="\/static\/app\.css[^"]*"[^>]*>/, () => "<style>" + css + "</style>")
        .replace(/(^|[^\w.$])location\s*=(?!=)/g, "$1__ir=")
        .replace(/<iframe class="pdf" src="/g, '<iframe class="pdf" data-pdf="');
      v.srcdoc = h.replace(/<head>/i, () => "<head><script>" + GANCHO + "<\/script>");
    } catch (e) {
      aviso(e.message);
      try { v.contentDocument.getElementById("loading").classList.remove("on"); } catch (x) {}
    }
  };
  E.fetch = async (url, opts) => {
    opts = opts || {};
    const r = await pedir((opts.method || "GET").toUpperCase(), E.resolver(String(url)), opts.body || null,
                          (opts.headers && (opts.headers["Content-Type"] || opts.headers["content-type"])) || null);
    return new Response(r.b64 ? blob(r) : r.corpo, { status: r.status, headers: { "Content-Type": r.tipo || "text/plain" } });
  };
  E.pdf = async (caminho) => URL.createObjectURL(blob(await pedir("GET", caminho)));
  E.baixar = async (caminho) => { try { const r = await pedir("GET", caminho); if (r.b64) salvar(r); } catch (e) { aviso(e.message); } };
  E.navegar("GET", "/estrategia/");
})();
</script>
"""

# roda dentro de cada página do app: links, formulários, fetch e location passam pela casca
GANCHO = r"""
(function () {
  var E = parent.__est;
  Object.defineProperty(window, "__ir", { set: function (v) { E.navegar("GET", E.resolver(String(v))); } });
  window.fetch = function (u, o) { return E.fetch(u, o); };
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var h = a.getAttribute("href");
    if (!h || h.charAt(0) === "#") return;
    if (/^[a-z]+:/i.test(h)) { a.target = "_blank"; return; }
    e.preventDefault();
    var p = E.resolver(h);
    if (a.hasAttribute("download") || /\/pdf\//.test(p)) E.baixar(p); else E.navegar("GET", p);
  });
  document.addEventListener("submit", function (e) {
    if (e.defaultPrevented) return;
    e.preventDefault();
    var f = e.target, fd = new FormData(f);
    if (e.submitter && e.submitter.name) fd.append(e.submitter.name, e.submitter.value);
    var q = new URLSearchParams(fd).toString(), act = E.resolver(f.getAttribute("action") || E.atual());
    if ((f.getAttribute("method") || "GET").toUpperCase() === "GET") E.navegar("GET", act.split("?")[0] + "?" + q);
    else E.navegar("POST", act, q, "application/x-www-form-urlencoded");
  });
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("iframe[data-pdf]").forEach(function (f) {
      E.pdf(E.resolver(f.getAttribute("data-pdf"))).then(function (u) { f.src = u; });
    });
  });
})();
"""


def _estrategia_no_ar():
    try:
        with urllib.request.urlopen(ESTRATEGIA_LOCAL + "/static/app.css", timeout=3):
            return True
    except Exception:
        return False


def pagina_estrategia():
    if not nuvem.NUVEM:
        if not _estrategia_no_ar():
            st.error("O app Estratégia de Prova não está respondendo no Mac (porta 8660). "
                     "Reinicie com: launchctl kickstart -k gui/$(id -u)/com.andresantos.estrategia.prova")
            return
        components.html('<style>html,body{margin:0;height:100%}</style>'
                        f'<iframe src="{ESTRATEGIA_LOCAL}/" style="display:block;border:0;width:100%;height:100%"></iframe>'
                        f"<script>{ALTURA}</script>", height=900)
        return
    try:
        h = (CASCA_ESTRATEGIA.replace("__ALTURA__", ALTURA)
             .replace("__FN__", json.dumps(_funcoes() + "gerador-api"))
             .replace("__TOKEN__", json.dumps(_sessao_ponte(nuvem._db_url())))
             .replace("__GANCHO__", json.dumps(GANCHO)))
        components.html(h, height=900)
    except Exception as e:
        st.error(f"Não consegui abrir a Estratégia de prova: {e}")
