/* Gestão de Alunos — SPA vanilla JS.
   Abas: Painel, Personal (aula dada em um toque), Agenda, Mensalidades, Alunos. */

const STATUS_AULA = {
  agendada: "Agendada", realizada: "Realizada", faltou: "Faltou",
  remarcada: "Remarcada", cancelada: "Cancelada",
};
const ABAS = ["painel", "personal", "agenda", "mensal", "alunos", "relatorio"];

// Data de hoje no fuso do aparelho (toISOString é UTC: à noite no Brasil já vira amanhã).
function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// O app abre na última aba usada (no celular costuma ser a Personal).
function abaSalva() {
  try { const a = localStorage.getItem("aba"); return ABAS.includes(a) ? a : "painel"; } catch (e) { return "painel"; }
}

const state = {
  tab: abaSalva(),
  mes: hojeISO().slice(0, 7), // YYYY-MM
};

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (v) => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Sem centavos quando o valor é redondo (R$ 1.200), para caber bem no celular.
const moneyCurto = (v) => {
  const n = Number(v || 0);
  return "R$ " + n.toLocaleString("pt-BR", Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const initials = (nome) => (nome || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const primeiroNome = (nome) => (nome || "").trim().split(/\s+/)[0];
const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const ICONS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  prev: '<path d="M14.5 6l-6 6 6 6"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

function fmtData(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
function fmtDataCurta(iso) {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}
function diaSemana(iso) {
  const dias = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  return dias[new Date(iso + "T12:00:00").getDay()];
}
const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
function nomeMes(mes) {
  const [y, m] = mes.split("-");
  return `${NOMES_MES[+m - 1]} ${y}`;
}
const soMes = (mes) => NOMES_MES[+mes.split("-")[1] - 1].toLowerCase();
function intervaloMes(mes) {
  const [y, m] = mes.split("-").map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return [`${mes}-01`, `${mes}-${String(ultimo).padStart(2, "0")}`, ultimo];
}
function somaMes(mes, delta) {
  const [y, m] = mes.split("-").map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}
function waLink(tel, msg) {
  const num = (tel || "").replace(/\D/g, "");
  if (!num) return null;
  // 11 dígitos só é Brasil se for celular (DDD + 9); senão é número de fora já com o código do país
  const full = num.length === 10 || (num.length === 11 && num[2] === "9") ? "55" + num : num;
  return `https://wa.me/${full}${msg ? "?text=" + encodeURIComponent(msg) : ""}`;
}

async function api(path, opts = {}) {
  const res = await fetch("/api" + path, {
    headers: { "Content-Type": "application/json" }, ...opts,
  });
  if (res.status === 401) { window.location = "/login"; throw new Error("Sessão expirada"); }
  if (!res.ok) {
    let msg = "Não deu para salvar. Tente de novo.";
    try { msg = (await res.json()).erro || msg; } catch (e) {}
    toast(msg); throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

// Aviso rápido; com `acao` ganha um botão (ex.: Desfazer) e fica mais tempo na tela.
let toastTimer;
function toast(msg, acao) {
  const t = $("#toast");
  t.textContent = msg;
  if (acao) {
    const b = el(`<button type="button">${esc(acao.rotulo)}</button>`);
    b.addEventListener("click", () => { t.classList.add("hidden"); acao.fn(); });
    t.appendChild(b);
  }
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), acao ? 6500 : 2600);
}

// ---------- modal ----------
let modalAoFechar = null;
function openModal(title, bodyEl, aoFechar = null) {
  $("#modalTitle").textContent = title;
  const body = $("#modalBody"); body.innerHTML = ""; body.appendChild(bodyEl);
  modalAoFechar = aoFechar;
  $("#modal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
function closeModal() {
  $("#modal").classList.add("hidden");
  document.body.style.overflow = "";
  const fn = modalAoFechar; modalAoFechar = null;
  if (fn) fn();
}

// ---------- pintura das telas ----------
// Cada tela é montada fora da página e trocada de uma vez: a rolagem fica onde
// estava quando só os dados mudam (marcar pago, registrar aula) e uma resposta
// atrasada de outra aba não pinta por cima da atual.
let pintura = 0, telaAtual = "";
function comecar() {
  const v = $("#view");
  if (!v.childElementCount) v.innerHTML = `<div class="empty">Carregando…</div>`;
  return { id: ++pintura, view: document.createElement("div") };
}
function mostrar(p) {
  if (p.id !== pintura) return false;
  const chave = state.tab + state.mes;
  const y = chave === telaAtual ? window.scrollY : 0;
  $("#view").replaceChildren(...p.view.childNodes);
  telaAtual = chave;
  window.scrollTo(0, y);
  return true;
}
// O mês já aparece no seletor do topo; o título diz só em que tela se está.
function titulo(secao, _mes, botao = "") {
  return el(`<div class="section-head"><h2>${esc(secao)}</h2>${botao}</div>`);
}
function irPara(tab) { state.tab = tab; switchTab(); }

// Depois de salvar uma aula, mostra o mês dela (senão aula de outro mês "some" da tela).
function irParaMesDe(dataISO) {
  const mes = (dataISO || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(mes) || mes === state.mes) return;
  state.mes = mes;
  atualizaMesUI();
}

// =====================================================================
// PAINEL
// =====================================================================
async function renderPainel() {
  const p = comecar(), view = p.view;
  const [d, cfg] = await Promise.all([api(`/dashboard?mes=${state.mes}`), api(`/config`)]);
  const f = d.financeiro, c = d.contadores;
  const falta = Math.max(0, f.total_previsto - f.total_recebido);
  const pct = f.total_previsto ? Math.round(100 * f.total_recebido / f.total_previsto) : 0;

  view.appendChild(titulo("Painel", nomeMes(state.mes)));

  view.appendChild(el(`<div class="card hero">
      <div>
        <div class="label">Recebido em ${soMes(state.mes)}</div>
        <div class="big"><small>R$</small>${Number(f.total_recebido).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</div>
        <div class="de">de ${moneyCurto(f.total_previsto)} previstos · ${pct}%</div>
      </div>
      <div>
        <div class="meter"><i class="pago" style="width:${pct}%"></i></div>
        <div class="meter-leg">
          <span>Mensalidades <b>${moneyCurto(f.mensal_recebido)}</b></span>
          <span>Personal avulso <b>${moneyCurto(f.avulso_recebido)}</b></span>
          <span>Falta receber <b>${moneyCurto(falta)}</b></span>
        </div>
      </div></div>`));

  view.appendChild(el(`<div class="grid cols-3" style="margin-top:12px">
      <div class="card stat"><div class="label">Atrasados</div>
        <div class="value ${d.atrasados.length ? "bad" : ""}">${d.atrasados.length}</div>
        <div class="sub2">${moneyCurto(d.atrasados.reduce((s, i) => s + i.valor, 0))} em aberto</div></div>
      <div class="card stat"><div class="label">Alunos ativos</div>
        <div class="value">${c.alunos_personal + c.alunos_corrida}</div>
        <div class="sub2">${c.alunos_personal} personal · ${c.alunos_corrida} corrida</div></div>
      <div class="card stat"><div class="label">Aulas dadas no mês</div>
        <div class="value">${c.aulas_realizadas_mes}</div>
        <div class="sub2">${c.aulas_mes} lançadas na agenda</div></div>
    </div>`));

  // Aulas de hoje, com atalho para registrar
  const th = el(`<div class="section-title"><span>Aulas de hoje</span><button class="link">Registrar aula</button></div>`);
  th.querySelector("button").addEventListener("click", () => irPara("personal"));
  view.appendChild(th);
  if (d.aulas_hoje.length === 0) {
    view.appendChild(el(`<div class="empty">Nenhuma aula lançada hoje.</div>`));
  } else {
    const list = el(`<div class="list"></div>`);
    d.aulas_hoje.forEach(a => list.appendChild(aulaRow(a)));
    view.appendChild(list);
  }

  // Mensalidades em aberto: mostra as primeiras e leva para a lista filtrada
  [["Mensalidades atrasadas", d.atrasados, "atrasado"],
   ["A vencer neste mês", d.a_vencer, "pendente"]].forEach(([nome, items, sit]) => {
    if (!items.length) return;
    const t = el(`<div class="section-title"><span>${nome} (${items.length})</span><button class="link">Ver todos</button></div>`);
    t.querySelector("button").addEventListener("click", () => { filtroMensal = sit; buscaMensal = ""; irPara("mensal"); });
    view.appendChild(t);
    const list = el(`<div class="list"></div>`);
    items.slice(0, 5).forEach(it => list.appendChild(el(`<div class="row compacta st-${sit}">
        <div class="avatar">${esc(initials(it.aluno))}</div>
        <div class="grow"><div class="title">${esc(it.aluno)}</div>
          <div class="meta">${sit === "atrasado" ? "venceu" : "vence"} ${fmtDataCurta(it.vencimento)}</div></div>
        <div class="side"><div class="amount">${moneyCurto(it.valor)}</div>
          <span class="badge ${sit}">${sit}</span></div></div>`)));
    view.appendChild(list);
  });

  // Cópia de segurança: a automática vai para o Mac toda semana; esta baixa na hora.
  const bk = el(`<div class="card backup">
      <div><div class="label">Cópia de segurança</div>
        <div class="bk-txt">${cfg.backup_em
          ? `Última cópia automática no Mac: ${fmtData(cfg.backup_em.slice(0, 10))} (${haQuanto(cfg.backup_em)}).`
          : "A cópia automática no Mac ainda não rodou."}</div></div>
      <button class="btn ghost sm">Baixar cópia agora</button></div>`);
  bk.querySelector("button").addEventListener("click", baixarBackup);
  view.appendChild(bk);
  mostrar(p);
}

// =====================================================================
// AGENDA (aulas do mês)
// =====================================================================
function aulaRow(a, comData = true) {
  const row = el(`<div class="row compacta clicavel st-${a.status}">
      <div class="avatar">${esc(initials(a.aluno_nome))}</div>
      <div class="grow">
        <div class="title">${esc(a.aluno_nome)}</div>
        <div class="meta">${[comData ? `${diaSemana(a.data)} ${fmtDataCurta(a.data)}` : "", esc(a.hora || ""), esc(a.observacao || "")].filter(Boolean).join(" · ")}</div>
      </div>
      <div class="side">
        ${a.valor ? `<div class="amount">${moneyCurto(a.valor)}</div>` : ""}
        <span class="badge ${a.status}">${STATUS_AULA[a.status]}</span>
      </div>
    </div>`);
  row.addEventListener("click", () => formAula(a));
  return row;
}

async function renderAgenda() {
  const p = comecar(), view = p.view;
  const [ini, fim] = intervaloMes(state.mes);
  const aulas = await api(`/aulas?inicio=${ini}&fim=${fim}`);

  const head = titulo("Agenda", nomeMes(state.mes), `<button class="btn" id="novaAula">${icon("plus")} Nova aula</button>`);
  head.querySelector("#novaAula").addEventListener("click", () => formAula());
  view.appendChild(head);

  const realizadas = aulas.filter(a => a.status === "realizada");
  const conta = (s) => aulas.filter(a => a.status === s).length;
  view.appendChild(el(`<div class="grid cols-3" style="margin-bottom:6px">
      <div class="card stat"><div class="label">Aulas dadas</div><div class="value">${realizadas.length}</div></div>
      <div class="card stat"><div class="label">Agendadas</div><div class="value">${conta("agendada")}</div></div>
      <div class="card stat"><div class="label">Faltas</div><div class="value">${conta("faltou")}</div></div>
    </div>`));

  if (aulas.length === 0) {
    const vazio = el(`<div class="empty" style="margin-top:14px">Nenhuma aula em ${soMes(state.mes)}.<br>
        Para lançar uma aula já dada, abra a aba <b>Personal</b>.</div>`);
    view.appendChild(vazio);
    mostrar(p);
    return;
  }
  // agrupa por dia, do mais recente para o mais antigo
  const porDia = {};
  aulas.forEach(a => { (porDia[a.data] ||= []).push(a); });
  Object.keys(porDia).sort().reverse().forEach(dia => {
    view.appendChild(el(`<div class="section-title"><span>${diaSemana(dia)}, ${fmtData(dia)}</span></div>`));
    const list = el(`<div class="list"></div>`);
    porDia[dia].forEach(a => list.appendChild(aulaRow(a, false)));
    view.appendChild(list);
  });
  mostrar(p);
}

async function formAula(aula = null) {
  const alunos = await api(`/alunos?tipo=personal`);
  if (alunos.length === 0) {
    toast("Cadastre um aluno de personal primeiro (aba Alunos).");
    state.tab = "alunos"; switchTab(); return;
  }
  const hoje = hojeISO();
  // Só é edição quando a aula já existe. O "Ajustar detalhes…" manda um
  // pré-preenchimento sem id, que tem de ser gravado como aula nova.
  const editando = !!(aula && aula.id);
  const a = aula || { aluno_id: alunos[0].id, data: hoje, hora: "", status: "realizada", valor: "", pago: 0, observacao: "" };
  const form = el(`<form>
      <div class="field"><label>Aluno</label>
        <select name="aluno_id">${alunos.map(al => `<option value="${al.id}" ${al.id == a.aluno_id ? "selected" : ""}>${esc(al.nome)}</option>`).join("")}</select></div>
      <div class="field-row junto">
        <div class="field"><label>Data</label><input type="date" name="data" value="${a.data}" required></div>
        <div class="field"><label>Hora</label><input type="time" name="hora" value="${a.hora || ""}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Status</label>
          <select name="status">${Object.entries(STATUS_AULA).map(([k, v]) => `<option value="${k}" ${k === a.status ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="field"><label>Valor (R$)</label><input type="number" step="0.01" name="valor" value="${a.valor}" placeholder="valor da aula"></div>
      </div>
      <div class="field"><label>Observação</label><input name="observacao" value="${esc(a.observacao || "")}" placeholder="opcional"></div>
      <div class="btn-group" style="justify-content:space-between;margin-top:8px">
        <div>${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ""}</div>
        <div class="btn-group">
          <button type="button" class="btn ghost" id="cancel">Cancelar</button>
          <button type="submit" class="btn">Salvar</button>
        </div>
      </div>
    </form>`);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      aluno_id: +fd.get("aluno_id"), data: fd.get("data"), hora: fd.get("hora"),
      status: fd.get("status"), valor: fd.get("valor") || 0,
      pago: a.pago ? 1 : 0, observacao: fd.get("observacao"),
    };
    if (editando) await api(`/aulas/${aula.id}`, { method: "PUT", body: JSON.stringify(payload) });
    else await api(`/aulas`, { method: "POST", body: JSON.stringify(payload) });
    toast(editando ? "Aula atualizada." : `Aula de ${fmtData(payload.data)} registrada.`);
    closeModal(); irParaMesDe(payload.data); renderCurrent();
  });
  form.querySelector("#cancel").addEventListener("click", closeModal);
  if (editando) form.querySelector("#del").addEventListener("click", async () => {
    if (!confirm("Excluir esta aula?")) return;
    await api(`/aulas/${aula.id}`, { method: "DELETE" });
    toast("Aula excluída."); closeModal(); renderCurrent();
  });
  openModal(editando ? "Editar aula" : "Nova aula", form);
}

// =====================================================================
// PERSONAL — registrar a aula dada em um toque
// =====================================================================
async function registrarAula(al, data) {
  // sem `valor`: o servidor usa o valor da aula do cadastro (avulsa) ou zero
  return api(`/aulas`, {
    method: "POST",
    body: JSON.stringify({ aluno_id: al.id, data, status: "realizada", pago: 0 }),
  });
}

async function renderPersonal() {
  const p = comecar(), view = p.view;
  const [ini, fim, ultimo] = intervaloMes(state.mes);
  const [aulas, personais, saldos] = await Promise.all([
    api(`/aulas?inicio=${ini}&fim=${fim}`),
    api(`/alunos?tipo=personal`),
    api(`/saldos`),
  ]);
  const saldoDe = new Map(saldos.map(s => [s.aluno_id, s]));
  const hoje = hojeISO();
  const mesAtual = state.mes === hoje.slice(0, 7);
  const [ano, mesNum] = state.mes.split("-").map(Number);

  view.appendChild(titulo("Personal", nomeMes(state.mes)));
  const dadas = aulas.filter(a => a.status === "realizada").length;
  view.appendChild(el(`<p class="lead">${dadas} ${dadas === 1 ? "aula dada" : "aulas dadas"} em ${soMes(state.mes)}. ${
    mesAtual ? "Terminou a aula? Toque em <b>Aula dada hoje</b>. Para outro dia, toque em <b>Outro dia</b>."
             : "Toque em <b>Lançar aula</b> para escolher o dia."}</p>`));

  if (personais.length === 0) {
    const vazio = el(`<div class="empty">Nenhum aluno de personal cadastrado.<br><br><button class="btn">Cadastrar aluno</button></div>`);
    vazio.querySelector("button").addEventListener("click", () => irPara("alunos"));
    view.appendChild(vazio);
    mostrar(p);
    return;
  }

  const cards = el(`<div class="pcards"></div>`);
  personais.forEach(al => {
    const doAluno = aulas.filter(a => a.aluno_id === al.id);
    const porDia = {};
    doAluno.forEach(a => { (porDia[a.data] ||= []).push(a); });
    const feitas = doAluno.filter(a => a.status === "realizada").length;
    const deHoje = (porDia[hoje] || []).find(a => a.status === "realizada");

    // fita do mês: um traço por dia; a semana começa na segunda
    let fita = "";
    for (let d = 1; d <= ultimo; d++) {
      const iso = `${state.mes}-${String(d).padStart(2, "0")}`;
      const doDia = porDia[iso] || [];
      const cls = [];
      if (doDia.some(a => a.status === "realizada")) cls.push("on");
      else if (doDia.some(a => a.status === "faltou")) cls.push("falta");
      else if (doDia.some(a => a.status === "agendada")) cls.push("ag");
      if (new Date(ano, mesNum - 1, d).getDay() === 1) cls.push("sem");
      if (iso > hoje) cls.push("fut");
      if (iso === hoje) cls.push("hoje");
      fita += `<i class="${cls.join(" ")}"></i>`;
    }

    const tipo = al.cobranca === "avulsa"
      ? `Aula avulsa${al.valor_aula ? " · " + moneyCurto(al.valor_aula) : ""}` : "Mensalidade";
    const avulso = al.cobranca === "avulsa";
    const fs = fraseSaldo(saldoDe.get(al.id));
    const principal = !mesAtual
      ? `<button class="btn" data-a="dia">${icon("cal")} Lançar aula</button>`
      : deHoje
        ? `<button class="btn feita" data-a="feita">${icon("check")} Feita hoje</button>`
        : `<button class="btn" data-a="hoje">${icon("check")} Aula dada hoje</button>`;
    const card = el(`<div class="pcard">
        <div class="pcard-top">
          <div><div class="nome">${esc(al.nome)}</div><div class="tipo">${tipo}</div></div>
          <div class="conta"><b>${feitas}</b><span>${feitas === 1 ? "aula" : "aulas"}</span></div>
        </div>
        <button class="fita" data-a="dia" aria-label="Ver os dias de aula de ${esc(al.nome)}">${fita}</button>
        ${avulso ? `<button class="saldo ${fs.cls}" data-a="conta"><span>${esc(fs.txt)}</span><b>Ver conta</b></button>` : ""}
        <div class="pcard-acoes" ${mesAtual ? "" : 'style="grid-template-columns:1fr"'}>
          ${principal}
          ${mesAtual ? `<button class="btn ghost" data-a="dia">${icon("cal")} Outro dia</button>` : ""}
        </div></div>`);

    card.querySelectorAll('[data-a="dia"]').forEach(b => b.addEventListener("click", () => calendarioAluno(al)));
    const bConta = card.querySelector('[data-a="conta"]');
    if (bConta) bConta.addEventListener("click", () => contaAluno(al));
    const bHoje = card.querySelector('[data-a="hoje"]');
    if (bHoje) bHoje.addEventListener("click", async () => {
      bHoje.disabled = true; // evita lançar duas vezes com toque duplo
      try {
        const nova = await registrarAula(al, hoje);
        toast(`Aula de hoje lançada para ${primeiroNome(al.nome)}.`, {
          rotulo: "Desfazer",
          fn: async () => { await api(`/aulas/${nova.id}`, { method: "DELETE" }); renderCurrent(); },
        });
        renderPersonal();
      } catch (e) { bHoje.disabled = false; }
    });
    const bFeita = card.querySelector('[data-a="feita"]');
    if (bFeita) bFeita.addEventListener("click", () => formAula(deHoje));
    cards.appendChild(card);
  });
  view.appendChild(cards);
  mostrar(p);
}

// Calendário do aluno: toque num dia para lançar a aula; num dia já lançado, para abrir a aula.
function calendarioAluno(al, mesInicial = state.mes) {
  const hoje = hojeISO();
  let mes = mesInicial;
  const corpo = el(`<div></div>`);

  async function pintar() {
    const [ini, fim, ultimo] = intervaloMes(mes);
    const aulas = await api(`/aulas?inicio=${ini}&fim=${fim}&aluno_id=${al.id}`);
    const [ano, m] = mes.split("-").map(Number);
    const porDia = {};
    aulas.forEach(a => { (porDia[a.data] ||= []).push(a); });

    corpo.innerHTML = "";
    const nav = el(`<div class="cal-nav">
        <button class="icon-btn" data-d="-1" aria-label="Mês anterior">${icon("prev")}</button>
        <b>${nomeMes(mes)}</b>
        <button class="icon-btn" data-d="1" aria-label="Próximo mês" ${mes >= hoje.slice(0, 7) ? "disabled style='visibility:hidden'" : ""}>${icon("next")}</button>
      </div>`);
    nav.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { mes = somaMes(mes, +b.dataset.d); pintar(); }));
    corpo.appendChild(nav);

    const grade = el(`<div class="cal">${["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map(d => `<div class="dow">${d}</div>`).join("")}</div>`);
    const vazios = (new Date(ano, m - 1, 1).getDay() + 6) % 7;
    for (let i = 0; i < vazios; i++) grade.appendChild(el(`<span></span>`));
    for (let d = 1; d <= ultimo; d++) {
      const iso = `${mes}-${String(d).padStart(2, "0")}`;
      const doDia = porDia[iso] || [];
      const aula = doDia.find(a => a.status === "realizada") || doDia[0];
      const cls = [];
      if (aula) cls.push(aula.status === "realizada" ? "on" : aula.status === "faltou" ? "falta" : "ag");
      if (iso === hoje) cls.push("hoje");
      const b = el(`<button type="button" class="${cls.join(" ")}" ${!aula && iso > hoje ? "disabled" : ""}
          aria-label="${d} de ${soMes(mes)}${aula ? ", " + STATUS_AULA[aula.status].toLowerCase() : ""}">${d}</button>`);
      b.addEventListener("click", async () => {
        if (aula) { closeModal(); formAula(aula); return; }
        b.disabled = true;
        try {
          await registrarAula(al, iso);
          toast(`Aula de ${fmtDataCurta(iso)} lançada para ${primeiroNome(al.nome)}.`);
          pintar();
        } catch (e) { b.disabled = false; }
      });
      grade.appendChild(b);
    }
    corpo.appendChild(grade);
    const n = aulas.filter(a => a.status === "realizada").length;
    corpo.appendChild(el(`<p class="cal-leg">${n} ${n === 1 ? "aula dada" : "aulas dadas"} em ${soMes(mes)}.
        Toque num dia para lançar a aula. Dia em coral já tem aula: toque para alterar ou excluir.</p>`));
  }

  openModal(al.nome, corpo, () => renderCurrent());
  pintar();
}

// =====================================================================
// MENSALIDADES (personal mensal + corrida)
// =====================================================================
let filtroMensal = "todos";   // todos | atrasado | pendente | pago
let buscaMensal = "";
let mensalDados = [];
let mensalUI = null;

const SIT = {
  todos: ["Todos", "Nenhuma mensalidade neste mês."],
  atrasado: ["Atrasados", "Ninguém atrasado em"],
  pendente: ["Pendentes", "Ninguém pendente em"],
  pago: ["Pagos", "Nenhum pagamento lançado em"],
};
const PESO_SIT = { atrasado: 0, pendente: 1, pago: 2 };

async function renderMensalidades() {
  const p = comecar(), view = p.view;
  const d = await api(`/pagamentos?mes=${state.mes}`);
  const pags = mensalDados = d.pagamentos;

  const nAtras = pags.filter(x => x.status_calc === "atrasado" && !x.herdado).length;
  const head = titulo("Mensalidades", "", `<div class="btn-group">
      ${nAtras ? `<button class="btn ghost" id="cobrar">Cobrar atrasados</button>` : ""}
      <button class="btn" id="importar">Importar extrato</button></div>`);
  head.querySelector("#importar").addEventListener("click", importarExtrato);
  if (nAtras) head.querySelector("#cobrar").addEventListener("click", cobrarAtrasados);
  view.appendChild(head);

  if (pags.length === 0) {
    const vazio = el(`<div class="empty">Nenhum aluno com mensalidade em ${soMes(state.mes)}.<br><br><button class="btn">Abrir alunos</button></div>`);
    vazio.querySelector("button").addEventListener("click", () => irPara("alunos"));
    view.appendChild(vazio);
    mostrar(p);
    return;
  }

  const de = (sit) => pags.filter(x => sit === "todos" || x.status_calc === sit);
  const soma = (l) => l.reduce((s, x) => s + x.valor, 0);
  const recebido = soma(de("pago")), previsto = soma(pags);
  const larg = (sit) => (100 * de(sit).length / pags.length).toFixed(2);

  view.appendChild(el(`<div class="card hero">
      <div>
        <div class="label">Recebido em ${soMes(state.mes)}</div>
        <div class="big"><small>R$</small>${recebido.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}</div>
        <div class="de">de ${moneyCurto(previsto)} previstos</div>
      </div>
      <div>
        <div class="meter" role="img" aria-label="${de("pago").length} pagos, ${de("pendente").length} pendentes, ${de("atrasado").length} atrasados">
          <i class="pago" style="width:${larg("pago")}%"></i><i class="pendente" style="width:${larg("pendente")}%"></i><i class="atrasado" style="width:${larg("atrasado")}%"></i>
        </div>
        <div class="meter-leg">
          <span><i class="dot pago"></i>Pagos <b>${de("pago").length}</b></span>
          <span><i class="dot pendente"></i>Pendentes <b>${de("pendente").length}</b></span>
          <span><i class="dot atrasado"></i>Atrasados <b>${de("atrasado").length}</b></span>
        </div>
      </div></div>`));

  // O resumo por situação é também o filtro da lista.
  const seg = el(`<div class="seg" role="group" aria-label="Filtrar por situação">
      ${["todos", "atrasado", "pendente", "pago"].map(s => `<button type="button" data-f="${s}">
        <span class="n">${de(s).length}</span><span class="t">${SIT[s][0]}</span>
        <span class="v">${moneyCurto(soma(de(s)))}</span></button>`).join("")}
    </div>`);
  seg.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    filtroMensal = b.dataset.f; pintarListaMensal();
  }));
  view.appendChild(seg);

  const busca = el(`<div class="search">${icon("search")}<input type="search" placeholder="Buscar aluno" value="${esc(buscaMensal)}" aria-label="Buscar aluno"></div>`);
  busca.querySelector("input").addEventListener("input", (e) => { buscaMensal = e.target.value; pintarListaMensal(); });
  view.appendChild(busca);

  const resumo = el(`<div class="section-title"><span></span></div>`);
  const lista = el(`<div class="list"></div>`);
  view.appendChild(resumo); view.appendChild(lista);
  mensalUI = { seg, lista, resumo: resumo.firstChild };
  pintarListaMensal();
  mostrar(p);
}

// Refaz só a lista (filtro e busca não precisam ir ao servidor).
function pintarListaMensal() {
  if (!mensalUI) return;
  const { seg, lista, resumo } = mensalUI;
  seg.querySelectorAll("button").forEach(b => {
    const on = b.dataset.f === filtroMensal;
    b.classList.toggle("active", on); b.setAttribute("aria-pressed", on);
  });
  const termo = semAcento(buscaMensal.trim());
  const vis = mensalDados
    .filter(x => filtroMensal === "todos" || x.status_calc === filtroMensal)
    .filter(x => !termo || semAcento(x.aluno_nome).includes(termo) || semAcento(x.pagador).includes(termo))
    .sort((a, b) => PESO_SIT[a.status_calc] - PESO_SIT[b.status_calc]
      || (a.status_calc === "pago" ? 0 : a.vencimento.localeCompare(b.vencimento))
      || a.aluno_nome.localeCompare(b.aluno_nome, "pt-BR"));

  lista.innerHTML = "";
  if (vis.length === 0) {
    resumo.textContent = "";
    const msg = termo ? `Nenhum aluno com "${esc(buscaMensal.trim())}" nesta lista.`
      : filtroMensal === "todos" ? SIT.todos[1] : `${SIT[filtroMensal][1]} ${soMes(state.mes)}.`;
    lista.appendChild(el(`<div class="empty">${msg}</div>`));
    return;
  }
  const total = vis.reduce((s, x) => s + x.valor, 0);
  resumo.textContent = `${vis.length} ${vis.length === 1 ? "aluno" : "alunos"} · ${moneyCurto(total)}`;
  vis.forEach(x => lista.appendChild(pagamentoRow(x)));
}

function pagamentoRow(p) {
  const sit = p.status_calc;
  const emoji = p.tipo === "corrida" ? "🏃" : "💪";
  const wa = sit === "pago" ? null
    : waLink(p.telefone, `Olá ${p.aluno_nome}! Passando pra lembrar da mensalidade (${money(p.valor)}), vencimento ${fmtData(p.vencimento)}. ${emoji}`);
  const partes = [esc(p.grupo || (p.tipo === "corrida" ? "Corrida" : "Personal"))];
  if (p.herdado) partes.push(`pago por ${esc(p.pagador)}`);
  else {
    partes.push(sit === "pago" && p.data_pagamento ? `pago em ${fmtDataCurta(p.data_pagamento)}`
      : `${sit === "atrasado" ? "venceu" : "vence"} ${fmtDataCurta(p.vencimento)}`);
    if (p.pagador) partes.push(`quem paga: ${esc(p.pagador)}`);
    if (p.forma_pagamento) partes.push(esc(p.forma_pagamento));
  }
  if (p.observacao) partes.push(esc(p.observacao));
  if (wa) partes.push(`<a class="wa-link" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`);

  const row = el(`<div class="row compacta clicavel st-${sit}">
      <div class="avatar">${esc(initials(p.aluno_nome))}</div>
      <div class="grow">
        <div class="title">${esc(p.aluno_nome)}</div>
        <div class="meta">${partes.join(" · ")}</div>
      </div>
      <div class="side">
        <div class="amount">${moneyCurto(p.valor)}</div>
        <span class="badge ${sit}">${sit}</span>
      </div>
    </div>`);
  const link = row.querySelector(".wa-link");
  if (link) link.addEventListener("click", (e) => e.stopPropagation());

  // Quem é pago por outro aluno acompanha o pagamento dele: sem botão próprio.
  if (!p.herdado) {
    const pago = p.status === "pago";
    const btn = el(`<button type="button" class="check ${pago ? "on" : ""}" aria-pressed="${pago}"
        title="${pago ? "Desmarcar pagamento" : "Marcar como pago"}"
        aria-label="${pago ? "Desmarcar pagamento de" : "Marcar como pago:"} ${esc(p.aluno_nome)}">${icon("check")}</button>`);
    const gravar = (status) => api(`/pagamentos`, {
      method: "POST",
      body: JSON.stringify({ aluno_id: p.aluno_id, mes: p.mes, valor: p.valor, vencimento: p.vencimento, status }),
    });
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (pago) {
        // desmarcar apaga a data do pagamento: pede confirmação
        if (!confirm(`Desmarcar o pagamento de ${p.aluno_nome} em ${soMes(p.mes)}?`)) return;
        await gravar("pendente");
        toast(`Pagamento de ${primeiroNome(p.aluno_nome)} desmarcado.`);
      } else {
        btn.disabled = true;
        await gravar("pago");
        toast(`${primeiroNome(p.aluno_nome)} marcado como pago.`, {
          rotulo: "Desfazer", fn: async () => { await gravar("pendente"); renderMensalidades(); },
        });
      }
      renderMensalidades();
    });
    row.appendChild(btn);
  }
  row.addEventListener("click", () => formPagamento(p));
  return row;
}

async function formPagamento(p) {
  const form = el(`<form>
      <div class="field-row">
        <div class="field"><label>Valor (R$)</label><input type="number" step="0.01" name="valor" value="${p.valor}"></div>
        <div class="field"><label>Vencimento</label><input type="date" name="vencimento" value="${p.vencimento}"></div>
      </div>
      <div class="field"><label>Status</label>
        <select name="status">
          <option value="pendente" ${p.status !== "pago" ? "selected" : ""}>Pendente</option>
          <option value="pago" ${p.status === "pago" ? "selected" : ""}>Pago</option>
        </select></div>
      <div class="field"><label>Observação</label><input name="observacao" value="${esc(p.observacao || "")}" placeholder="opcional"></div>
      <div class="btn-group" style="justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn ghost" id="cancel">Cancelar</button>
        <button type="submit" class="btn">Salvar</button>
      </div></form>`);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    await api(`/pagamentos`, {
      method: "POST",
      body: JSON.stringify({
        aluno_id: p.aluno_id, mes: p.mes, valor: fd.get("valor") || 0,
        vencimento: fd.get("vencimento"), status: fd.get("status"),
        observacao: fd.get("observacao"),
      }),
    });
    toast("Pagamento salvo."); closeModal(); renderMensalidades();
  });
  form.querySelector("#cancel").addEventListener("click", closeModal);
  form.prepend(fitaHistorico(p.aluno_id));
  openModal(`${p.aluno_nome} · ${soMes(p.mes)}`, form);
}

// =====================================================================
// ALUNOS
// =====================================================================
let filtroAlunos = "todos";
let buscaAlunos = "";
let alunosDados = [];
let alunosUI = null;
// grupos do TrainingPeaks (dez/2026)
const GRUPOS = ["Corrida", "Corrida e Força", "Força", "AS Endurance Lab", "Millenium", "Manakai Run"];

async function renderAlunos() {
  const p = comecar(), view = p.view;
  const [alunos, caixa] = await Promise.all([api(`/alunos?inativos=1`), cadastrosRecebidos()]);
  alunosDados = alunos;

  const head = titulo("Alunos", "", `<div class="btn-group">
      <button class="btn ghost" id="linkNovo">Link para aluno novo</button>
      <button class="btn ghost" id="linkCad">Links de cadastro</button>
      <button class="btn ghost" id="linkAnam">Links de anamnese</button>
      <button class="btn" id="novo">${icon("plus")} Novo aluno</button></div>`);
  head.querySelector("#novo").addEventListener("click", () => formAluno());
  head.querySelector("#linkCad").addEventListener("click", () => linksCadastro("cadastro"));
  head.querySelector("#linkNovo").addEventListener("click", () => linkAlunoNovo());
  head.querySelector("#linkAnam").addEventListener("click", () => linksCadastro("anamnese"));
  view.appendChild(head);

  if (caixa.novos.length) {
    const box = el(`<div class="card cad-caixa">
        <div class="label">Cadastros para conferir (${caixa.novos.length})</div>
        <p class="hint">Estes vieram pelo link de um aluno, mas o app não teve certeza de que foi ele quem preencheu. Confira e salve na ficha.</p></div>`);
    caixa.novos.forEach(c => box.appendChild(cartaoCadastro(c, alunos)));
    view.appendChild(box);
  }
  if (caixa.vinculados.length) {
    const nomeDe = (id) => (alunos.find(a => a.id === id) || {}).nome;
    const itens = caixa.vinculados.map(v => {
      const d = v.dados || {};
      const venc = d.venc_antes != null && d.venc_depois != null && +d.venc_antes !== +d.venc_depois
        ? ` · vencimento do dia ${+d.venc_antes} para o dia ${+d.venc_depois}` : "";
      return `<li><b>${esc(nomeDe(v.aluno_id) || d.nome || "")}</b> · ${fmtDataCurta(String(v.resolvido_em || "").slice(0, 10))}
        · ${d.auto ? "entrou sozinho" : "conferido por você"}${venc}</li>`;
    }).join("");
    view.appendChild(el(`<details class="cad-feitos"><summary>Últimos cadastros que entraram na ficha (${caixa.vinculados.length})</summary><ul>${itens}</ul></details>`));
  }

  const ativos = alunos.filter(a => a.ativo);
  const opcoes = [["todos", `Todos (${ativos.length})`],
    ...GRUPOS.map(g => [g, `${g} (${ativos.filter(a => a.grupo === g).length})`]),
    ["personal", `Personal (${ativos.filter(a => a.tipo === "personal").length})`],
    ["isentos", `Não pagam (${ativos.filter(a => a.isento).length})`],
    ["semficha", `Sem ficha (${ativos.filter(a => !fichaDe(a).recebido_em).length})`],
    ["inativos", `Inativos (${alunos.length - ativos.length})`]];
  const filtros = el(`<div class="pill-filter" role="group" aria-label="Filtrar alunos">
      ${opcoes.map(([f, lbl]) => `<button class="pill" data-f="${esc(f)}">${esc(lbl)}</button>`).join("")}
    </div>`);
  filtros.querySelectorAll(".pill").forEach(b => b.addEventListener("click", () => {
    filtroAlunos = b.dataset.f; pintarListaAlunos();
  }));
  view.appendChild(filtros);

  const busca = el(`<div class="search">${icon("search")}<input type="search" placeholder="Buscar aluno" value="${esc(buscaAlunos)}" aria-label="Buscar aluno"></div>`);
  busca.querySelector("input").addEventListener("input", (e) => { buscaAlunos = e.target.value; pintarListaAlunos(); });
  view.appendChild(busca);

  const lista = el(`<div class="list"></div>`);
  view.appendChild(lista);
  alunosUI = { filtros, lista };
  pintarListaAlunos();
  mostrar(p);
}

function pintarListaAlunos() {
  if (!alunosUI) return;
  const { filtros, lista } = alunosUI;
  filtros.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b.dataset.f === filtroAlunos));
  const termo = semAcento(buscaAlunos.trim());
  const vis = alunosDados.filter(a => {
    if (termo && !semAcento(a.nome).includes(termo)) return false;
    if (filtroAlunos === "inativos") return !a.ativo;
    if (filtroAlunos === "personal") return a.ativo && a.tipo === "personal";
    if (filtroAlunos === "isentos") return a.ativo && a.isento;
    if (filtroAlunos === "semficha") return a.ativo && !fichaDe(a).recebido_em;
    if (GRUPOS.includes(filtroAlunos)) return a.ativo && a.grupo === filtroAlunos;
    return a.ativo;
  });

  lista.innerHTML = "";
  if (vis.length === 0) {
    lista.appendChild(el(`<div class="empty">${termo ? `Nenhum aluno com "${esc(buscaAlunos.trim())}" aqui.` : "Nenhum aluno neste filtro."}</div>`));
    return;
  }
  vis.forEach(al => {
    let info = al.cobranca === "avulsa"
      ? `Aula avulsa${al.valor_aula ? " · " + moneyCurto(al.valor_aula) : ""}`
      : `${moneyCurto(al.plano_valor)}/mês · vence dia ${al.dia_vencimento}`;
    if (al.isento) info = "Não paga";
    else if (al.pagador) info = `Quem paga: ${esc(al.pagador)}` + (al.plano_valor ? ` · ${moneyCurto(al.plano_valor)}/mês` : "");
    if (!al.isento && al.forma_pagamento) info += ` · ${esc(al.forma_pagamento)}`;
    if (al.mes_inicio) info += ` · desde ${al.mes_inicio.slice(5)}/${al.mes_inicio.slice(0, 4)}`;
    if (al.telefone) info += ` · ${esc(al.telefone)}`;
    const marca = al.grupo || (al.tipo === "personal" ? "Personal" : "Corrida");
    const row = el(`<div class="row compacta clicavel">
        <div class="avatar">${esc(initials(al.nome))}</div>
        <div class="grow">
          <div class="title">${esc(al.nome)}${!al.ativo ? ' <span class="muted">(inativo)</span>' : ""}</div>
          <div class="meta">${esc(marca)} · ${info}</div>
        </div>
      </div>`);
    row.addEventListener("click", () => formAluno(al));
    // Excluir direto na lista, sem abrir o cadastro
    const del = el(`<button class="icon-btn danger-btn" title="Excluir aluno" aria-label="Excluir ${esc(al.nome)}">${icon("trash")}</button>`);
    del.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!confirm(`Excluir ${al.nome}? Isso apaga também as aulas e pagamentos dele. (Para só arquivar, abra o aluno e desmarque "ativo".)`)) return;
      await api(`/alunos/${al.id}`, { method: "DELETE" });
      toast("Aluno excluído."); renderAlunos();
    });
    row.appendChild(del);
    lista.appendChild(row);
  });
}

// Tabela de planos online de dezembro/2026 (valor por mês). Só sugere no cadastro de aluno novo:
// quem já é aluno continua com o valor que tem.
const TABELA_PLANOS = [
  ["Corrida ou força", "Corrida", [["Mensal", 359.90], ["Trimestral", 329.90], ["Semestral", 299.90], ["Anual", 259.90]]],
  ["Corrida + força", "Corrida e Força", [["Mensal", 609.90], ["Trimestral", 549.90], ["Semestral", 479.90], ["Anual", 409.90]]],
];

async function formAluno(aluno = null) {
  const a = aluno || { tipo: "personal", cobranca: "avulsa", nome: "", telefone: "", valor_aula: "", plano_nome: "", plano_valor: "", dia_vencimento: 5, data_renovacao: "", observacao: "", ativo: 1 };
  const modo = a.tipo === "corrida" ? "corrida" : (a.cobranca === "mensal" ? "personal_mensal" : "personal_avulsa");
  const form = el(`<form>
      <div class="field"><label>Modalidade</label>
        <select name="modo" id="modo">
          <option value="personal_avulsa" ${modo === "personal_avulsa" ? "selected" : ""}>Personal (aula avulsa)</option>
          <option value="personal_mensal" ${modo === "personal_mensal" ? "selected" : ""}>Personal (mensalidade)</option>
          <option value="corrida" ${modo === "corrida" ? "selected" : ""}>Corrida on-line (mensalidade)</option>
        </select></div>
      <div class="field"><label>Nome</label><input name="nome" value="${esc(a.nome)}" required autofocus></div>
      <div class="field"><label>Telefone / WhatsApp</label><input name="telefone" value="${esc(a.telefone || "")}" placeholder="(11) 99999-9999"></div>
      <div class="field"><label>Grupo</label>
        <select name="grupo">
          <option value="">Sem grupo</option>
          ${[...GRUPOS, ...(a.grupo && !GRUPOS.includes(a.grupo) ? [a.grupo] : [])].map(g => `<option value="${esc(g)}" ${a.grupo === g ? "selected" : ""}>${esc(g)}</option>`).join("")}
        </select></div>

      <div id="camposAvulsa" class="${modo === "personal_avulsa" ? "" : "hidden"}">
        <div class="field"><label>Valor da aula (R$)</label><input type="number" step="0.01" name="valor_aula" value="${a.valor_aula}"></div>
      </div>

      <div id="camposMensal" class="${modo !== "personal_avulsa" ? "" : "hidden"}">
        ${aluno ? "" : `<div class="field"><label>Plano da tabela (dezembro de 2026)</label>
          <select id="tabelaPlano">
            <option value="">Outro valor (preencher abaixo)</option>
            ${TABELA_PLANOS.map(([mod, grupo, prazos], i) => `<optgroup label="${mod}">${prazos.map(([pz, v], j) =>
              `<option value="${i}-${j}">${mod} · ${pz} · ${money(v)}/mês</option>`).join("")}</optgroup>`).join("")}
          </select>
          <div class="hint">Preenche plano, valor e grupo. Dá para mudar o valor depois.</div></div>`}
        <div class="field-row">
          <div class="field"><label>Plano</label><input name="plano_nome" value="${esc(a.plano_nome || "")}" placeholder="Ex: Mensal, Premium"></div>
          <div class="field"><label>Valor/mês (R$)</label><input type="number" step="0.01" name="plano_valor" value="${a.plano_valor}"></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Dia de vencimento</label><input type="number" min="1" max="31" name="dia_vencimento" value="${a.dia_vencimento || 5}"></div>
          <div class="field"><label>Renovação</label><input type="date" name="data_renovacao" value="${a.data_renovacao || ""}"></div>
        </div>
        <div class="field"><label>Paga desde (mês de início)</label>
          <input type="month" name="mes_inicio" value="${a.mes_inicio || ""}">
          <div class="hint">Nos meses anteriores o aluno não aparece nas mensalidades. Em branco, aparece em todos.</div></div>
      </div>

      <div class="field-row">
        <div class="field"><label>Quem paga (se for outra pessoa)</label><input name="pagador" value="${esc(a.pagador || "")}" placeholder="Ex: nome de outro aluno"></div>
        <div class="field"><label>Forma de pagamento</label>
          <select name="forma_pagamento">
            ${["", "Pix", "InfinityPay", "Wise", "Outro"].map(f => `<option value="${f}" ${(a.forma_pagamento || "") === f ? "selected" : ""}>${f || "—"}</option>`).join("")}
          </select></div>
      </div>
      <div class="field"><label><input type="checkbox" name="isento" ${a.isento ? "checked" : ""}> Não paga (fica fora das mensalidades)</label></div>
      <div class="field"><label>Observação</label><input name="observacao" value="${esc(a.observacao || "")}"></div>
      ${aluno ? `<div class="field"><label><input type="checkbox" name="ativo" ${a.ativo ? "checked" : ""}> Aluno ativo</label></div>` : ""}
      ${aluno && aluno.id && aluno.cadastro_token ? `<div class="field link-aluno"><label>Link de cadastro de ${esc(primeiroNome(a.nome))}</label>
        <input readonly value="${esc(linkDe(aluno))}" aria-label="Link de cadastro">
        <div class="btn-group">
          <button type="button" class="btn sm ghost" data-a="copiarLink">Copiar link</button>
          ${(a.telefone || "").replace(/\D/g, "") ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(waLink(a.telefone, textoConvite(modeloConvite(), aluno)))}">Abrir conversa</a>` : ""}
        </div>
        <div class="hint">${a.ativo ? "Só vale para este aluno. O que ele preencher entra direto na ficha." : "Aluno inativo: o link não funciona."}</div></div>
      <div class="field link-aluno" id="blocoAnam"><label>Anamnese de ${esc(primeiroNome(a.nome))}</label>
        <input readonly value="${esc(linkAnamnese(aluno))}" aria-label="Link da anamnese">
        <div class="btn-group">
          <button type="button" class="btn sm ghost" data-a="copiarAnam">Copiar link</button>
          ${(a.telefone || "").replace(/\D/g, "") ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(waLink(a.telefone, textoConvite(modeloConvite("anamnese"), aluno, "anamnese")))}">Mandar pelo WhatsApp</a>` : ""}
          <button type="button" class="btn sm" data-a="verAnam" hidden>Ver anamnese</button>
        </div>
        <div class="hint" id="anamSit">Conferindo se já respondeu…</div></div>` : ""}
      ${aluno && aluno.id ? blocoFicha(aluno) : ""}

      <div class="btn-group" style="justify-content:space-between;margin-top:8px">
        <div>${aluno ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ""}</div>
        <div class="btn-group">
          <button type="button" class="btn ghost" id="cancel">Cancelar</button>
          <button type="submit" class="btn">Salvar</button>
        </div>
      </div></form>`);

  const tabelaSel = form.querySelector("#tabelaPlano");
  if (tabelaSel) tabelaSel.addEventListener("change", () => {
    if (!tabelaSel.value) return;
    const [i, j] = tabelaSel.value.split("-").map(Number);
    const [mod, grupo, prazos] = TABELA_PLANOS[i];
    const [pz, v] = prazos[j];
    form.querySelector('[name="plano_nome"]').value = `${mod} · ${pz}`;
    form.querySelector('[name="plano_valor"]').value = v.toFixed(2);
    form.querySelector('[name="grupo"]').value = grupo;
    if (modoSel.value === "personal_avulsa") { modoSel.value = "corrida"; modoSel.dispatchEvent(new Event("change")); }
  });

  const modoSel = form.querySelector("#modo");
  modoSel.addEventListener("change", () => {
    const avulsa = modoSel.value === "personal_avulsa";
    form.querySelector("#camposAvulsa").classList.toggle("hidden", !avulsa);
    form.querySelector("#camposMensal").classList.toggle("hidden", avulsa);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {
      nome: fd.get("nome"), telefone: fd.get("telefone"),
      grupo: fd.get("grupo") || "",
      pagador: (fd.get("pagador") || "").trim(), forma_pagamento: fd.get("forma_pagamento") || "",
      isento: fd.get("isento") ? 1 : 0,
      valor_aula: fd.get("valor_aula") || 0,
      plano_nome: fd.get("plano_nome") || "", plano_valor: fd.get("plano_valor") || 0,
      dia_vencimento: fd.get("dia_vencimento") || 5,
      data_renovacao: fd.get("data_renovacao") || "", observacao: fd.get("observacao"),
      mes_inicio: fd.get("mes_inicio") || "",
    };
    const m = fd.get("modo");
    payload.tipo = m === "corrida" ? "corrida" : "personal";
    payload.cobranca = m === "personal_avulsa" ? "avulsa" : "mensal";
    if (aluno) {
      payload.ativo = fd.get("ativo") ? 1 : 0;
      await api(`/alunos/${aluno.id}`, { method: "PUT", body: JSON.stringify(payload) });
      // a ficha (CPF, contato, endereço) é gravada à parte, só se mudou
      const antes = fichaDe(aluno), ficha = {};
      CAMPOS_FICHA.forEach(([k]) => { const v = (fd.get("f_" + k) || "").trim(); if (v) ficha[k] = v; });
      if (CAMPOS_FICHA.some(([k]) => (ficha[k] || "") !== (antes[k] || ""))) {
        await api(`/cadastros/ficha/${aluno.id}`, { method: "PUT", body: JSON.stringify({ ficha: { ...ficha, nome: antes.nome || "" } }) });
      }
      toast("Aluno atualizado.");
    } else {
      await api(`/alunos`, { method: "POST", body: JSON.stringify(payload) });
      toast("Aluno cadastrado.");
    }
    closeModal(); renderAlunos();
  });
  form.querySelector("#cancel").addEventListener("click", closeModal);
  const bLink = form.querySelector('[data-a="copiarLink"]');
  if (bLink) bLink.addEventListener("click", () => copiar(linkDe(aluno), "Link copiado."));
  const bAnam = form.querySelector('[data-a="copiarAnam"]');
  if (bAnam) {
    bAnam.addEventListener("click", () => copiar(linkAnamnese(aluno), "Link da anamnese copiado."));
    const sit = form.querySelector("#anamSit"), bVer = form.querySelector('[data-a="verAnam"]');
    api(`/cadastros/anamnese/${aluno.id}`).then((r) => {
      if (!r.atual) { sit.textContent = "Ainda não respondeu. O link só vale para este aluno."; return; }
      const n = (r.atual.alertas || []).length;
      sit.innerHTML = `Respondeu em ${esc(fmtDataCurta(String(r.atual.criado_em).slice(0, 10)))}.` +
        (n ? ` <b class="txt-alerta">${n === 1 ? "Um “sim”" : n + " “sim”"} no PAR-Q.</b>` : "") +
        (Date.now() - new Date(r.atual.criado_em).getTime() > 365 * 86400000 ? ` <b class="txt-alerta">Faz mais de um ano: vale pedir de novo.</b>` : "");
      bVer.hidden = false;
      bVer.addEventListener("click", () => verAnamnese(aluno, () => formAluno(aluno), r));
    }).catch(() => { sit.textContent = "Não consegui ver agora se já respondeu."; });
  }
  if (aluno) form.querySelector("#del").addEventListener("click", async () => {
    if (!confirm(`Excluir ${aluno.nome}? Isso apaga também as aulas/pagamentos dele. (Para só arquivar, desmarque "ativo".)`)) return;
    await api(`/alunos/${aluno.id}`, { method: "DELETE" });
    toast("Aluno excluído."); closeModal(); renderAlunos();
  });
  if (aluno && aluno.ativo && aluno.cobranca === "mensal" && !aluno.isento) form.prepend(fitaHistorico(aluno.id));
  openModal(aluno ? "Editar aluno" : "Novo aluno", form);
}

// =====================================================================
// CONTA DO PERSONAL AVULSO (o que pagou x aulas dadas)
// =====================================================================
const numBR = (n, casas = 1) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: casas });
const plural = (n, um, varios) => `${numBR(n)} ${Math.abs(n) === 1 ? um : varios}`;

// Frase curta do saldo para o cartão e para a conta.
function fraseSaldo(s) {
  if (!s || !s.acertado) return { cls: "neutro", txt: "Saldo ainda não acertado" };
  const aulas = s.valor_aula ? s.saldo / s.valor_aula : 0;
  if (Math.abs(s.saldo) < 0.005) return { cls: "zero", txt: "Sem aulas pagas sobrando" };
  if (s.saldo > 0) return { cls: "ok", txt: `Tem ${plural(aulas, "aula paga", "aulas pagas")}` };
  return { cls: "deve", txt: `Deve ${plural(-aulas, "aula", "aulas")} · ${moneyCurto(-s.saldo)}` };
}

async function contaAluno(al) {
  const corpo = el(`<div></div>`);

  async function pintar() {
    const [saldos, recs] = await Promise.all([api(`/saldos`), api(`/recebimentos?aluno_id=${al.id}`)]);
    const s = saldos.find(x => x.aluno_id === al.id) || { valor_aula: 0, recebido: 0, aulas: 0, saldo: 0, acertado: false };
    const f = fraseSaldo(s);
    corpo.innerHTML = "";
    corpo.appendChild(el(`<div class="conta-topo ${f.cls}">
        <div class="label">Saldo de aulas</div>
        <div class="conta-frase">${esc(f.txt)}</div>
        ${s.acertado ? "" : `<p class="hint">O app ainda não sabe quantas aulas pagas ${esc(primeiroNome(al.nome))} tem. Toque em <b>Acertar saldo</b> e informe o número de hoje; daí em diante cada Pix soma e cada aula dada desconta.</p>`}
      </div>`));
    corpo.appendChild(el(`<div class="grid cols-3 mini">
        <div class="card stat"><div class="label">Valor da aula</div><div class="value">${s.valor_aula ? moneyCurto(s.valor_aula) : "—"}</div></div>
        <div class="card stat"><div class="label">Recebido</div><div class="value">${moneyCurto(s.recebido)}</div></div>
        <div class="card stat"><div class="label">Aulas dadas</div><div class="value">${s.aulas}</div></div>
      </div>`));
    const acoes = el(`<div class="btn-group" style="margin:14px 0 4px">
        <button class="btn" data-a="pix">${icon("plus")} Registrar pagamento</button>
        <button class="btn ghost" data-a="acerto">Acertar saldo</button>
      </div>`);
    acoes.querySelector('[data-a="pix"]').addEventListener("click", () => formRecebimento(s));
    acoes.querySelector('[data-a="acerto"]').addEventListener("click", () => formAcerto(s));
    corpo.appendChild(acoes);

    corpo.appendChild(el(`<div class="section-title"><span>Pagamentos e acertos</span></div>`));
    if (!recs.length) {
      corpo.appendChild(el(`<div class="empty">Nenhum pagamento lançado para ${esc(primeiroNome(al.nome))}.</div>`));
      return;
    }
    const lista = el(`<div class="list"></div>`);
    recs.forEach(r => {
      const ajuste = r.tipo === "ajuste";
      const row = el(`<div class="row compacta ${ajuste ? "" : "st-pago"}">
          <div class="grow"><div class="title">${ajuste ? "Acerto de saldo" : moneyCurto(r.valor)}</div>
            <div class="meta">${[fmtData(r.data), esc(r.forma || ""), esc(r.observacao || "")].filter(Boolean).join(" · ")}</div></div>
        </div>`);
      const del = el(`<button class="icon-btn danger-btn" aria-label="Excluir lançamento de ${fmtData(r.data)}">${icon("trash")}</button>`);
      del.addEventListener("click", async () => {
        if (!confirm(ajuste ? "Excluir este acerto de saldo?" : `Excluir o pagamento de ${money(r.valor)} em ${fmtData(r.data)}?`)) return;
        await api(`/recebimentos/${r.id}`, { method: "DELETE" });
        toast("Lançamento excluído."); pintar();
      });
      row.appendChild(del);
      lista.appendChild(row);
    });
    corpo.appendChild(lista);
  }

  function voltar(form) {
    const b = el(`<button type="button" class="btn ghost">Voltar</button>`);
    b.addEventListener("click", pintar);
    form.querySelector(".btn-group").prepend(b);
  }

  function formRecebimento(s) {
    const form = el(`<form>
        <div class="field-row junto">
          <div class="field"><label>Valor recebido (R$)</label><input type="number" step="0.01" min="0.01" name="valor" required inputmode="decimal"></div>
          <div class="field"><label>Dia</label><input type="date" name="data" value="${hojeISO()}" max="${hojeISO()}" required></div>
        </div>
        <div class="field"><label>Forma</label>
          <select name="forma">${["Pix", "Dinheiro", "Cartão", "Outro"].map(f => `<option>${f}</option>`).join("")}</select></div>
        <div class="field"><label>Observação</label><input name="observacao" placeholder="opcional"></div>
        <div class="btn-group" style="justify-content:flex-end"><button type="submit" class="btn">Salvar pagamento</button></div>
      </form>`);
    voltar(form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api(`/recebimentos`, { method: "POST", body: JSON.stringify({
        aluno_id: al.id, valor: fd.get("valor"), data: fd.get("data"), forma: fd.get("forma"), observacao: fd.get("observacao") }) });
      toast("Pagamento salvo."); pintar();
    });
    corpo.innerHTML = ""; corpo.appendChild(form);
    form.querySelector('[name="valor"]').focus();
  }

  function formAcerto(s) {
    const atual = s.acertado && s.valor_aula ? numBR(s.saldo / s.valor_aula) : "";
    const form = el(`<form>
        <div class="field"><label>Valor de uma aula (R$)</label>
          <input type="number" step="0.01" min="0.01" name="valor_aula" value="${s.valor_aula || ""}" required inputmode="decimal"></div>
        <div class="field"><label>Quantas aulas pagas ${esc(primeiroNome(al.nome))} tem hoje?</label>
          <input type="number" step="0.5" name="aulas" value="${atual.replace(",", ".")}" required inputmode="decimal">
          <div class="hint">Conte só as que já foram pagas e ainda não foram dadas. Se estiver devendo, use número negativo (por exemplo, -2). Zero quando está em dia.</div></div>
        <div class="btn-group" style="justify-content:flex-end"><button type="submit" class="btn">Acertar saldo</button></div>
      </form>`);
    voltar(form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await api(`/alunos/${al.id}/saldo`, { method: "POST", body: JSON.stringify({ aulas: fd.get("aulas"), valor_aula: fd.get("valor_aula") }) });
      toast("Saldo acertado."); pintar();
    });
    corpo.innerHTML = ""; corpo.appendChild(form);
  }

  openModal(`Conta · ${al.nome}`, corpo, () => renderCurrent());
  await pintar();
}

// =====================================================================
// HISTÓRICO DE MENSALIDADES DO ALUNO (12 meses)
// =====================================================================
const MES_CURTO = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ROTULO_SIT = { pago: "pago", pendente: "pendente", atrasado: "atrasado", fora: "sem cobrança" };

function fitaHistorico(alunoId) {
  const box = el(`<div class="hist"><div class="label">Últimos 12 meses</div><div class="hist-fita"><span class="muted">Carregando…</span></div><div class="hist-leg"></div></div>`);
  api(`/historico?aluno_id=${alunoId}&meses=12`).then(meses => {
    const fita = box.querySelector(".hist-fita");
    fita.innerHTML = meses.map(m => {
      const dia = m.status_calc === "pago" && m.data_pagamento && !m.herdado ? m.data_pagamento.slice(8, 10) : "";
      const dica = `${nomeMes(m.mes)}: ${ROTULO_SIT[m.status_calc]}${dia ? ", pago no dia " + dia : ""}${m.herdado ? " (pago por outra pessoa)" : ""}`;
      return `<div class="hist-mes ${m.status_calc}" title="${esc(dica)}" aria-label="${esc(dica)}">
          <span>${MES_CURTO[+m.mes.slice(5) - 1]}</span><b>${dia || (m.status_calc === "pago" ? "ok" : m.status_calc === "fora" ? "·" : "—")}</b></div>`;
    }).join("");
    const cobrados = meses.filter(m => m.status_calc !== "fora");
    const pagos = cobrados.filter(m => m.status_calc === "pago");
    const atras = cobrados.filter(m => m.status_calc === "atrasado").length;
    const dias = pagos.filter(m => m.data_pagamento && !m.herdado).map(m => +m.data_pagamento.slice(8, 10)).sort((a, b) => a - b);
    const mediana = dias.length ? dias[Math.floor(dias.length / 2)] : 0;
    box.querySelector(".hist-leg").textContent = cobrados.length
      ? `${pagos.length} de ${cobrados.length} ${cobrados.length === 1 ? "mês pago" : "meses pagos"}`
        + (atras ? ` · ${atras} em atraso` : "") + (mediana ? ` · costuma pagar perto do dia ${mediana}` : "")
        + ". O número é o dia em que pagou."
      : "Sem mensalidade cobrada neste período.";
  }).catch(() => { box.querySelector(".hist-fita").textContent = "Não deu para carregar o histórico."; });
  return box;
}

// =====================================================================
// IMPORTAR EXTRATO (PDF, CSV ou OFX do Banco do Brasil)
// =====================================================================
async function sha256hex(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function carregarScript(src) {
  return new Promise((ok, falha) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => falha(new Error("Não deu para carregar o leitor de PDF. Confira a internet e tente de novo."));
    document.head.appendChild(s);
  });
}
async function textoDoPdf(buf) {
  if (!window.pdfjsLib) {
    await carregarScript("vendor/pdf.min.js");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
  }
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  let t = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent();
    t += c.items.map(i => i.str).join(" ") + " ";
  }
  return t;
}
async function lerExtrato(arquivo) {
  const buf = await arquivo.arrayBuffer();
  let linhas;
  if (/\.pdf$/i.test(arquivo.name) || arquivo.type === "application/pdf") {
    linhas = Extrato.dePdfTexto(await textoDoPdf(buf));
  } else {
    let txt;
    try { txt = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch (e) { txt = new TextDecoder("windows-1252").decode(buf); }
    linhas = Extrato.formato(arquivo.name, txt) === "ofx" ? Extrato.deOfx(txt) : Extrato.deCsv(txt);
  }
  linhas = Extrato.comChaves(linhas).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  // o documento de quem pagou nunca sai do aparelho: só o hash
  for (const l of linhas) {
    l.doc_hash = (await sha256hex(l._pagador)).slice(0, 24);
    l.chave = (await sha256hex("linha:" + l._chave)).slice(0, 24);
    delete l.doc; delete l._pagador; delete l._chave;
  }
  return linhas;
}

// Palpite de aluno pelo nome do extrato (vem cortado: "JULIANA LEAL M", "DIOGO DE LACER").
function palpiteAluno(nomeExtrato, alunos) {
  const tok = (s) => semAcento(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(t => t.length > 1 && !["de", "da", "do", "dos", "das"].includes(t));
  const e = tok(nomeExtrato);
  if (!e.length) return null;
  const bate = (a, b) => a.startsWith(b) || b.startsWith(a);
  const pontos = alunos.map(al => {
    const a = tok(al.nome);
    if (!a.length || a[0] !== e[0]) return [0, al];
    const resto = e.slice(1).filter(t => t.length > 2 && a.slice(1).some(x => bate(x, t))).length;
    return [resto ? 2 + resto : (e.length === 1 ? 1 : 0), al];
  }).filter(p => p[0] > 1).sort((x, y) => y[0] - x[0]);
  if (!pontos.length || (pontos[1] && pontos[1][0] === pontos[0][0])) return null;
  return pontos[0][1];
}

const venc = (mes, dia) => { const [, , ult] = intervaloMes(mes); return `${mes}-${String(Math.max(1, Math.min(dia || 5, ult))).padStart(2, "0")}`; };
const diasEntre = (a, b) => Math.abs((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 86400000);

function importarExtrato() {
  const corpo = el(`<div></div>`);

  function passoArquivo(erro = "") {
    corpo.innerHTML = "";
    const bloco = el(`<div>
        <p class="lead" style="margin:0 0 14px">Escolha o extrato do Banco do Brasil em <b>PDF</b>, <b>CSV</b> ou <b>OFX</b>. O arquivo é lido aqui no aparelho; o app mostra de quem é cada Pix e você confirma antes de lançar.</p>
        ${erro ? `<p class="aviso-erro">${esc(erro)}</p>` : ""}
        <label class="btn block arquivo">${icon("plus")} Escolher arquivo
          <input type="file" accept=".pdf,.csv,.ofx,application/pdf,text/csv" hidden></label>
        <p class="hint" style="margin-top:10px">Pix que já foi lançado antes aparece marcado como já lançado e não entra de novo.</p>
      </div>`);
    bloco.querySelector("input").addEventListener("change", async (e) => {
      const arq = e.target.files[0];
      if (!arq) return;
      corpo.innerHTML = `<div class="empty">Lendo ${esc(arq.name)}…</div>`;
      try {
        const linhas = await lerExtrato(arq);
        if (!linhas.length) return passoArquivo("Não achei nenhum Pix ou transferência recebida neste arquivo.");
        await passoConferir(linhas);
      } catch (err) {
        console.error(err);
        // só mostra a mensagem se for uma das nossas; erro técnico vira aviso simples
        passoArquivo(err && /^Não /.test(err.message || "") ? err.message
          : "Não consegui ler este arquivo. Confira se é o extrato do Banco do Brasil em PDF, CSV ou OFX.");
      }
    });
    corpo.appendChild(bloco);
  }

  async function passoConferir(linhas) {
    const meses = new Set();
    linhas.forEach(l => [-1, 0, 1].forEach(d => meses.add(somaMes(l.data.slice(0, 7), d))));
    const [base, alunos, ...pagsMes] = await Promise.all([
      api(`/extrato/conferir`, { method: "POST", body: JSON.stringify({
        chaves: linhas.map(l => l.chave), docs: [...new Set(linhas.map(l => l.doc_hash))] }) }),
      api(`/alunos?inativos=1`),
      ...[...meses].map(m => api(`/pagamentos?mes=${m}`)),
    ]);
    const porId = new Map(alunos.map(a => [a.id, a]));
    const ativos = alunos.filter(a => a.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const conhecidos = new Map(base.pagadores.map(p => [p.doc_hash, p]));
    const lancadas = new Set(base.lancadas);
    const pago = new Set(); // "alunoId|mes" já pago (no app ou escolhido nesta importação)
    pagsMes.forEach(r => r.pagamentos.forEach(p => { if (p.status === "pago") pago.add(`${p.aluno_id}|${p.mes}`); }));

    // Mês da mensalidade: entre o anterior, o do Pix e o seguinte, o que ainda está em
    // aberto e tem o vencimento mais perto do dia do Pix. O mês anterior só vale se o
    // atraso for de até 45 dias. Pix pequeno num mês já pago é complemento: soma nele.
    const sugerirMes = (al, data, valor) => {
      const m = data.slice(0, 7);
      const aberto = (c) => !pago.has(`${al.id}|${c}`) && (!al.mes_inicio || c >= al.mes_inicio);
      const dist = (c) => diasEntre(data, venc(c, al.dia_vencimento));
      if (!aberto(m) && al.plano_valor && valor < 0.7 * al.plano_valor) return m;
      const livres = [somaMes(m, -1), m, somaMes(m, 1)].filter(c => aberto(c) && (c >= m || dist(c) <= 45));
      if (!livres.length) return aberto(somaMes(m, 2)) ? somaMes(m, 2) : m;
      return livres.sort((a, b) => dist(a) - dist(b) || a.localeCompare(b))[0];
    };

    const itens = linhas.map(l => {
      const c = conhecidos.get(l.doc_hash);
      const it = { l, grupo: "conferir", aluno: null, mes: "", marcado: false, palpite: false };
      if (c && c.ignorar) { it.grupo = "ignorado"; it.ignorar = true; }
      else if (lancadas.has(l.chave)) it.grupo = "feito";
      if (c && c.aluno_id && porId.has(c.aluno_id)) {
        it.aluno = porId.get(c.aluno_id);
        if (it.grupo === "conferir") it.grupo = "ok";
      } else if (it.grupo === "conferir") {
        it.aluno = palpiteAluno(l.nome, ativos);
        it.palpite = !!it.aluno;
      }
      if (it.grupo === "ok" || (it.grupo === "conferir" && it.aluno)) {
        if (it.aluno.cobranca === "mensal" && !it.aluno.isento) {
          it.mes = sugerirMes(it.aluno, l.data, l.valor);
          pago.add(`${it.aluno.id}|${it.mes}`);
          it.marcado = true;
        } else if (it.aluno.cobranca === "avulsa") it.marcado = true;
        // aluno que não paga mensalidade: fica desmarcado, o Pix não é mensalidade
      } else if (it.aluno && it.aluno.cobranca === "mensal" && !it.aluno.isento) {
        it.mes = l.data.slice(0, 7); // já lançado: só para mostrar; não ocupa o mês de ninguém
      }
      return it;
    });

    corpo.innerHTML = "";
    const cont = (g) => itens.filter(i => i.grupo === g).length;
    corpo.appendChild(el(`<p class="lead" style="margin:0 0 6px">${linhas.length} créditos de ${fmtDataCurta(linhas[0].data)} a ${fmtDataCurta(linhas[linhas.length - 1].data)}:
        ${cont("ok")} reconhecidos, ${cont("conferir")} para conferir${cont("feito") ? `, ${cont("feito")} já lançados` : ""}${cont("ignorado") ? `, ${cont("ignorado")} de quem não é aluno` : ""}.</p>`));

    const opAlunos = `<option value="">Escolher aluno…</option>`
      + ativos.map(a => `<option value="${a.id}">${esc(a.nome)}${a.cobranca === "avulsa" ? " (personal avulso)" : ""}</option>`).join("")
      + `<option value="ignorar">Não é aluno (não perguntar mais)</option>`;

    function cartao(it) {
      const l = it.l;
      const c = el(`<div class="ex-item">
          <label class="ex-top"><input type="checkbox" ${it.marcado ? "checked" : ""}>
            <span class="ex-nome">${esc(l.nome || l.tipo)}</span>
            <span class="ex-valor">${fmtDataCurta(l.data)} · <b>${moneyCurto(l.valor)}</b></span></label>
          <div class="ex-dest"></div></div>`);
      const chk = c.querySelector("input"), dest = c.querySelector(".ex-dest");
      chk.addEventListener("change", () => { it.marcado = chk.checked; atualizarBotao(); });

      const resumo = () => {
        if (it.ignorar) return "Não é aluno: o app não vai mais perguntar por este pagador.";
        if (!it.aluno) return "";
        if (it.aluno.cobranca === "avulsa") return `${esc(it.aluno.nome)} · pagamento do personal`;
        if (it.aluno.isento) return `${esc(it.aluno.nome)} não paga mensalidade; fica de fora.`;
        return `${esc(it.aluno.nome)} · mensalidade${it.mes ? " de " + soMes(it.mes) : ""}`;
      };
      const mostrarResumo = () => {
        dest.innerHTML = `<span class="ex-res">${it.palpite ? "Parece ser " : ""}${resumo()}</span> <button type="button" class="link">Alterar</button>`;
        dest.querySelector("button").addEventListener("click", mostrarSelects);
      };
      function mostrarSelects() {
        const m = l.data.slice(0, 7);
        const mesesOp = [...new Set([somaMes(m, -1), m, somaMes(m, 1), somaMes(m, 2), it.mes || m])].sort();
        dest.innerHTML = `<div class="ex-sel"><select aria-label="Aluno">${opAlunos}</select>
            <select aria-label="Mês da mensalidade">${mesesOp.map(x => `<option value="${x}">${nomeMes(x)}</option>`).join("")}</select></div>`;
        const [sa, sm] = dest.querySelectorAll("select");
        sa.value = it.ignorar ? "ignorar" : it.aluno ? String(it.aluno.id) : "";
        const ajustarMes = () => {
          const mensal = it.aluno && it.aluno.cobranca === "mensal" && !it.aluno.isento;
          sm.hidden = !mensal;
          if (mensal) { if (!it.mes) it.mes = sugerirMes(it.aluno, l.data, l.valor); sm.value = it.mes; }
        };
        ajustarMes();
        sa.addEventListener("change", () => {
          it.ignorar = sa.value === "ignorar";
          it.aluno = it.ignorar || !sa.value ? null : porId.get(+sa.value);
          it.palpite = false; it.mes = "";
          ajustarMes();
          it.marcado = it.ignorar || (!!it.aluno && !(it.aluno.cobranca === "mensal" && it.aluno.isento));
          chk.checked = it.marcado; atualizarBotao();
        });
        sm.addEventListener("change", () => { it.mes = sm.value; });
      }
      if (it.aluno || it.ignorar) mostrarResumo(); else mostrarSelects();
      return c;
    }

    const grupos = [
      ["conferir", "Para conferir", "Pagador novo para o app. Confirme de quem é; da próxima vez ele já vem reconhecido.", true],
      ["ok", "Reconhecidos", "", true],
      ["feito", "Já lançados", "Entraram numa importação anterior. Marque só se quiser lançar de novo.", false],
      ["ignorado", "De quem não é aluno", "", false],
    ];
    grupos.forEach(([g, nome, dica, aberto]) => {
      const doGrupo = itens.filter(i => i.grupo === g);
      if (!doGrupo.length) return;
      const d = el(`<details class="ex-grupo" ${aberto ? "open" : ""}><summary>${nome} (${doGrupo.length})</summary>${dica ? `<p class="hint">${dica}</p>` : ""}</details>`);
      doGrupo.forEach(it => d.appendChild(cartao(it)));
      corpo.appendChild(d);
    });

    const rodape = el(`<div class="ex-rodape"><button type="button" class="btn ghost" data-a="outro">Outro arquivo</button><button type="button" class="btn" data-a="ok"></button></div>`);
    const btn = rodape.querySelector('[data-a="ok"]');
    const validos = () => itens.filter(i => i.marcado && (i.ignorar || (i.aluno && (i.aluno.cobranca === "avulsa" || (!i.aluno.isento && i.mes)))));
    function atualizarBotao() {
      const n = validos().length;
      btn.textContent = n ? `Lançar ${n} ${n === 1 ? "pagamento" : "pagamentos"}` : "Nada marcado";
      btn.disabled = !n;
    }
    atualizarBotao();
    rodape.querySelector('[data-a="outro"]').addEventListener("click", () => passoArquivo());
    btn.addEventListener("click", async () => {
      btn.disabled = true; btn.textContent = "Lançando…";
      try {
        const r = await api(`/extrato/aplicar`, { method: "POST", body: JSON.stringify({ itens: validos().map(i => ({
          chave: i.l.chave, doc_hash: i.l.doc_hash, nome: i.l.nome, valor: i.l.valor, data: i.l.data,
          aluno_id: i.aluno ? i.aluno.id : null, mes: i.mes,
          destino: i.ignorar ? "ignorado" : i.aluno.cobranca === "avulsa" ? "avulso" : "mensalidade",
          repetir: i.grupo === "feito",
        })) }) });
        const partes = [];
        if (r.mensalidade) partes.push(plural(r.mensalidade, "mensalidade", "mensalidades"));
        if (r.avulso) partes.push(plural(r.avulso, "pagamento de personal", "pagamentos de personal"));
        toast(partes.length ? `Lançado: ${partes.join(" e ")}.` : "Preferências salvas.");
        closeModal();
      } catch (e) { atualizarBotao(); }
    });
    corpo.appendChild(rodape);
  }

  openModal("Importar extrato", corpo, () => renderCurrent());
  passoArquivo();
}

// =====================================================================
// COBRAR ATRASADOS PELO WHATSAPP
// =====================================================================
const MSG_COBRANCA = "Oi {nome}, tudo bem? Passando para lembrar da mensalidade de {mes}, {valor}, que venceu dia {vencimento}. Qualquer dúvida me chama.";
function haQuanto(isoTs) {
  if (!isoTs) return "";
  const min = Math.round((Date.now() - new Date(isoTs).getTime()) / 60000);
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  if (min < 48 * 60) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} dias`;
}

async function cobrarAtrasados() {
  const corpo = el(`<div><div class="empty">Carregando…</div></div>`);
  openModal(`Cobrar atrasados · ${soMes(state.mes)}`, corpo, () => renderCurrent());
  let modelo = MSG_COBRANCA;
  try { modelo = localStorage.getItem("msgCobranca") || MSG_COBRANCA; } catch (e) {}

  async function pintar() {
    const [pg, cb] = await Promise.all([api(`/pagamentos?mes=${state.mes}`), api(`/cobrancas?mes=${state.mes}`)]);
    const atras = pg.pagamentos.filter(p => p.status_calc === "atrasado" && !p.herdado)
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const ultima = new Map(); // última cobrança de cada aluno neste mês
    cb.cobrancas.forEach(c => { if (!ultima.has(c.aluno_id) && c.status !== "cancelado") ultima.set(c.aluno_id, c); });
    const texto = (p) => modelo.replaceAll("{nome}", primeiroNome(p.aluno_nome)).replaceAll("{mes}", soMes(p.mes))
      .replaceAll("{valor}", money(p.valor)).replaceAll("{vencimento}", fmtDataCurta(p.vencimento));

    corpo.innerHTML = "";
    if (!atras.length) { corpo.appendChild(el(`<div class="empty">Ninguém atrasado em ${soMes(state.mes)}.</div>`)); return; }

    const campo = el(`<div class="field"><label>Mensagem</label>
        <textarea rows="4">${esc(modelo)}</textarea>
        <div class="hint">O app troca {nome}, {mes}, {valor} e {vencimento} pelos dados de cada aluno.</div></div>`);
    campo.querySelector("textarea").addEventListener("input", (e) => {
      modelo = e.target.value;
      try { localStorage.setItem("msgCobranca", modelo); } catch (err) {}
      corpo.querySelectorAll(".cob-item").forEach(c => {
        const wa = c.querySelector(".wa-link");
        if (wa) wa.href = waLink(c._p.telefone, texto(c._p));
      });
    });
    corpo.appendChild(campo);

    const lista = el(`<div class="list"></div>`);
    const marcados = new Set();
    atras.forEach(p => {
      const tel = (p.telefone || "").replace(/\D/g, "");
      const u = ultima.get(p.aluno_id);
      const recente = u && (u.status === "pendente" || (u.status === "enviado" && Date.now() - new Date(u.enviado_em || u.criado_em).getTime() < 3 * 86400000));
      if (tel && !recente) marcados.add(p.aluno_id);
      const sit = !tel ? `<span class="badge neutro">sem telefone</span>`
        : !u ? "" : u.status === "pendente" ? `<span class="badge pendente">na fila</span>`
        : u.status === "enviado" ? `<span class="badge pago">lembrado ${fmtDataCurta((u.enviado_em || u.criado_em).slice(0, 10))}</span>`
        : `<span class="badge atrasado">não enviou</span>`;
      const row = el(`<div class="row compacta st-atrasado cob-item">
          <input type="checkbox" class="cob-chk" ${tel ? "" : "disabled"} ${marcados.has(p.aluno_id) ? "checked" : ""} aria-label="Cobrar ${esc(p.aluno_nome)}">
          <div class="grow"><div class="title">${esc(p.aluno_nome)}</div>
            <div class="meta">${moneyCurto(p.valor)} · venceu ${fmtDataCurta(p.vencimento)}${tel ? ` · <a class="wa-link" target="_blank" rel="noopener" href="${waLink(tel, texto(p))}">abrir conversa</a>` : ""}</div></div>
          <div class="side">${sit}</div></div>`);
      row._p = p;
      row.querySelector(".cob-chk").addEventListener("change", (e) => {
        if (e.target.checked) marcados.add(p.aluno_id); else marcados.delete(p.aluno_id);
        atualizar();
      });
      if (u && u.status === "pendente") {
        const x = el(`<button type="button" class="btn sm ghost">Tirar da fila</button>`);
        x.addEventListener("click", async () => { await api(`/cobrancas/${u.id}/cancelar`, { method: "POST", body: "{}" }); pintar(); });
        row.appendChild(x);
      }
      lista.appendChild(row);
    });
    corpo.appendChild(lista);

    const semTel = atras.filter(p => !(p.telefone || "").replace(/\D/g, "")).length;
    const visto = cb.agente_visto_em;
    const macOk = visto && Date.now() - new Date(visto).getTime() < 25 * 60000;
    corpo.appendChild(el(`<p class="hint" style="margin-top:12px">${
      macOk ? `Seu Mac está ligado (visto ${haQuanto(visto)}): as mensagens saem pelo seu WhatsApp em até 10 minutos, uma a cada poucos segundos.`
      : visto ? `Seu Mac não aparece ${haQuanto(visto)}. As mensagens ficam na fila e saem quando ele estiver ligado com o WhatsApp conectado.`
      : "O envio automático ainda não foi ligado no Mac. Enquanto isso, use <b>abrir conversa</b> em cada aluno."}
      ${semTel ? ` ${plural(semTel, "aluno está", "alunos estão")} sem telefone: abra o cadastro para preencher.` : ""}</p>`));

    const rod = el(`<div class="ex-rodape"><button type="button" class="btn ghost" data-a="fechar">Fechar</button><button type="button" class="btn" data-a="ok"></button></div>`);
    const btn = rod.querySelector('[data-a="ok"]');
    function atualizar() {
      btn.textContent = marcados.size ? `Enviar ${marcados.size} ${marcados.size === 1 ? "lembrete" : "lembretes"}` : "Ninguém marcado";
      btn.disabled = !marcados.size;
    }
    atualizar();
    rod.querySelector('[data-a="fechar"]').addEventListener("click", closeModal);
    btn.addEventListener("click", async () => {
      const escolhidos = atras.filter(p => marcados.has(p.aluno_id));
      if (!confirm(`Enviar o lembrete pelo seu WhatsApp para ${plural(escolhidos.length, "aluno", "alunos")}?`)) return;
      btn.disabled = true;
      const r = await api(`/cobrancas`, { method: "POST", body: JSON.stringify({
        itens: escolhidos.map(p => ({ aluno_id: p.aluno_id, mes: p.mes, texto: texto(p) })) }) });
      toast(`${plural(r.criadas, "lembrete", "lembretes")} na fila de envio.`);
      pintar();
    });
    corpo.appendChild(rod);
  }
  await pintar();
}

// =====================================================================
// BACKUP
// =====================================================================
async function baixarBackup() {
  const dados = await api(`/backup`);
  const blob = new Blob([JSON.stringify(dados)], { type: "application/json" });
  const a = el(`<a download="gestao-alunos-${hojeISO()}.json"></a>`);
  a.href = URL.createObjectURL(blob);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Cópia dos dados baixada.");
}

// =====================================================================
// RELATÓRIO PARA O CONTADOR (PDF e planilha)
// =====================================================================
const rel = { de: "", ate: "", mens: true, pers: true, topo: "", tabelas: null, ui: null };

function entregarArquivo(conteudo, nome, tipo) {
  const blob = new Blob([conteudo], { type: tipo });
  const a = el(`<a download="${esc(nome)}"></a>`);
  a.href = URL.createObjectURL(blob);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

async function renderRelatorio() {
  const p = comecar(), view = p.view;
  // o seletor de mês do topo escolhe o período; aqui dá para alargar com "De" e "Até"
  if (rel.topo !== state.mes) { rel.topo = state.mes; rel.de = rel.ate = state.mes; }
  rel.tabelas = (await api(`/backup`)).tabelas;
  let cab = "";
  try { cab = localStorage.getItem("relCabecalho") || ""; } catch (e) {}

  view.appendChild(titulo("Relatório"));
  view.appendChild(el(`<p class="lead">Tudo o que entrou no período, pela data do pagamento, em um PDF para mandar ao contador.</p>`));

  const ctl = el(`<div class="card rel-ctl">
      <div class="field-row junto">
        <div class="field"><label>De</label><input type="month" id="relDe" value="${rel.de}"></div>
        <div class="field"><label>Até</label><input type="month" id="relAte" value="${rel.ate}"></div>
      </div>
      <div class="pill-filter" role="group" aria-label="Períodos prontos">
        <button class="pill" data-p="mes">Este mês</button>
        <button class="pill" data-p="anterior">Mês passado</button>
        <button class="pill" data-p="ano">Este ano</button>
        <button class="pill" data-p="tudo">Tudo</button>
      </div>
      <div class="rel-marcas">
        <label><input type="checkbox" id="relMens" ${rel.mens ? "checked" : ""}> Mensalidades</label>
        <label><input type="checkbox" id="relPers" ${rel.pers ? "checked" : ""}> Personal avulso</label>
      </div>
      <div class="field" style="margin:14px 0 0"><label>Seu nome e CPF ou CNPJ (sai no topo do PDF)</label>
        <textarea id="relCab" rows="2" placeholder="Opcional. Ex.: André Santos · CNPJ 00.000.000/0001-00">${esc(cab)}</textarea></div>
    </div>`);
  const mudar = () => { rel.de = ctl.querySelector("#relDe").value || rel.de; rel.ate = ctl.querySelector("#relAte").value || rel.ate; pintarRelatorio(); };
  ctl.querySelector("#relDe").addEventListener("change", mudar);
  ctl.querySelector("#relAte").addEventListener("change", mudar);
  ctl.querySelector("#relMens").addEventListener("change", (e) => { rel.mens = e.target.checked; pintarRelatorio(); });
  ctl.querySelector("#relPers").addEventListener("change", (e) => { rel.pers = e.target.checked; pintarRelatorio(); });
  ctl.querySelector("#relCab").addEventListener("input", (e) => { try { localStorage.setItem("relCabecalho", e.target.value); } catch (err) {} });
  ctl.querySelectorAll(".pill").forEach(b => b.addEventListener("click", () => {
    const hoje = hojeISO().slice(0, 7);
    if (b.dataset.p === "mes") rel.de = rel.ate = hoje;
    if (b.dataset.p === "anterior") rel.de = rel.ate = somaMes(hoje, -1);
    if (b.dataset.p === "ano") { rel.de = hoje.slice(0, 4) + "-01"; rel.ate = hoje; }
    if (b.dataset.p === "tudo") {
      const datas = [...rel.tabelas.pagamentos.filter(x => x.status === "pago").map(x => x.data_pagamento),
        ...rel.tabelas.recebimentos.map(x => x.data)].filter(Boolean).sort();
      if (datas.length) { rel.de = datas[0].slice(0, 7); rel.ate = datas[datas.length - 1].slice(0, 7); }
    }
    ctl.querySelector("#relDe").value = rel.de; ctl.querySelector("#relAte").value = rel.ate;
    pintarRelatorio();
  }));
  view.appendChild(ctl);

  const corpo = el(`<div></div>`);
  view.appendChild(corpo);
  rel.ui = { corpo, ctl };
  pintarRelatorio();
  mostrar(p);
}

// Monta o relatório do período escolhido (sem ir ao servidor de novo).
function relatorioAtual() {
  let [de, ate] = [rel.de, rel.ate];
  if (de > ate) [de, ate] = [ate, de];
  let cab = "";
  try { cab = localStorage.getItem("relCabecalho") || ""; } catch (e) {}
  const t = rel.tabelas;
  return Relatorio.montar({
    alunos: t.alunos, pagamentos: t.pagamentos, recebimentos: t.recebimentos,
    inicio: de + "-01", fim: intervaloMes(ate)[1], mensalidades: rel.mens, personal: rel.pers,
    cabecalho: cab, emitido: fmtData(hojeISO()),
  });
}

function pintarRelatorio() {
  if (!rel.ui || !rel.tabelas) return;
  const { corpo } = rel.ui;
  const r = relatorioAtual();
  const nome = `recebimentos-${r.inicio.slice(0, 7)}${r.inicio.slice(0, 7) !== r.fim.slice(0, 7) ? "-a-" + r.fim.slice(0, 7) : ""}`;
  corpo.innerHTML = "";

  corpo.appendChild(el(`<div class="grid cols-3" style="margin:14px 0">
      <div class="card stat"><div class="label">Total recebido</div><div class="value money">${moneyCurto(r.total)}</div>
        <div class="sub2">${fmtData(r.inicio)} a ${fmtData(r.fim)}</div></div>
      <div class="card stat"><div class="label">Mensalidades</div><div class="value">${moneyCurto(r.mensalidades.total)}</div>
        <div class="sub2">${plural(r.mensalidades.n, "lançamento", "lançamentos")}</div></div>
      <div class="card stat"><div class="label">Personal avulso</div><div class="value">${moneyCurto(r.personal.total)}</div>
        <div class="sub2">${plural(r.personal.n, "lançamento", "lançamentos")}</div></div>
    </div>`));

  const acoes = el(`<div class="btn-group rel-acoes">
      <button class="btn" data-a="pdf" ${r.linhas.length ? "" : "disabled"}>Baixar PDF</button>
      <button class="btn ghost" data-a="enviar" hidden>Enviar PDF</button>
      <button class="btn ghost" data-a="csv" ${r.linhas.length ? "" : "disabled"}>Planilha (CSV)</button>
    </div>`);
  const arquivoPdf = () => new File([Relatorio.pdf(relatorioAtual())], nome + ".pdf", { type: "application/pdf" });
  acoes.querySelector('[data-a="pdf"]').addEventListener("click", () => {
    entregarArquivo(Relatorio.pdf(relatorioAtual()), nome + ".pdf", "application/pdf");
    toast("PDF gerado.");
  });
  acoes.querySelector('[data-a="csv"]').addEventListener("click", () => {
    entregarArquivo(Relatorio.csv(relatorioAtual()), nome + ".csv", "text/csv;charset=utf-8");
    toast("Planilha gerada.");
  });
  // No celular, "Enviar PDF" abre a folha de compartilhar (WhatsApp, e-mail) já com o arquivo.
  const bEnviar = acoes.querySelector('[data-a="enviar"]');
  try {
    if (r.linhas.length && navigator.canShare && navigator.canShare({ files: [arquivoPdf()] })) {
      bEnviar.hidden = false;
      bEnviar.addEventListener("click", async () => {
        try { await navigator.share({ files: [arquivoPdf()], title: "Relatório de recebimentos" }); } catch (e) { /* cancelou */ }
      });
    }
  } catch (e) { /* aparelho sem compartilhamento de arquivo */ }
  corpo.appendChild(acoes);

  // transparência: Pix de quem está marcado como "não paga" não entra como receita
  const alunos = new Map(rel.tabelas.alunos.map(a => [a.id, a]));
  const fora = rel.mens ? rel.tabelas.pagamentos.filter(x => x.status === "pago" && x.valor > 0 && x.data_pagamento >= r.inicio
    && x.data_pagamento <= r.fim && alunos.get(x.aluno_id) && alunos.get(x.aluno_id).isento) : [];
  if (fora.length) {
    corpo.appendChild(el(`<p class="hint rel-nota">Ficaram de fora ${plural(fora.length, "lançamento", "lançamentos")} de alunos marcados como "não paga" (${
      moneyCurto(fora.reduce((s, x) => s + x.valor, 0))}): ${esc([...new Set(fora.map(x => alunos.get(x.aluno_id).nome))].join(", "))}. Se for receita, desmarque "Não paga" no cadastro.</p>`));
  }

  if (!r.linhas.length) {
    corpo.appendChild(el(`<div class="empty" style="margin-top:14px">Nenhum recebimento lançado entre ${fmtData(r.inicio)} e ${fmtData(r.fim)}.</div>`));
    return;
  }
  r.porMes.forEach(g => {
    corpo.appendChild(el(`<div class="section-title"><span>${esc(Relatorio.nomeMes(g.mes))} · ${plural(g.linhas.length, "lançamento", "lançamentos")}</span><span>${moneyCurto(g.total)}</span></div>`));
    const lista = el(`<div class="list rel-lista"></div>`);
    g.linhas.forEach(l => lista.appendChild(el(`<div class="row compacta">
        <div class="grow"><div class="title">${esc(l.nome)}</div>
          <div class="meta">${fmtDataCurta(l.data)} · ${esc(l.referencia)}${l.forma ? " · " + esc(l.forma) : ""}${l.pagador ? " · paga: " + esc(l.pagador) : ""}</div></div>
        <div class="side"><div class="amount">${moneyCurto(l.valor)}</div></div></div>`)));
    corpo.appendChild(lista);
  });
}

// =====================================================================
// LINK DE CADASTRO (o aluno preenche; chega aqui para vincular)
// =====================================================================
const LINK_CADASTRO = "https://asendurancelab-cadastro.netlify.app";
// Cada aluno tem o próprio link: o código dele vai no endereço e o que ele preencher
// entra direto na ficha dele. Sem código o formulário não abre.
const linkDe = (a) => `${LINK_CADASTRO}/?c=${a.cadastro_token}`;
const MSG_CONVITE = "Oi, {nome}! Estou atualizando o cadastro dos alunos. É só preencher seus dados neste link, leva uns dois minutos: {link}\n\nNo próprio cadastro você já escolhe o dia do pagamento da mensalidade. Esse link é só seu, então não repasse para outra pessoa.";
// textos padrão antigos: se um deles ficou salvo no aparelho, troca pelo novo.
const MSGS_ANTIGAS = ["Oi, {nome}! Estou atualizando o cadastro dos alunos. É só preencher seus dados neste link, leva uns dois minutos: {link}\n\nNo próprio cadastro você escolhe o melhor dia do mês para o pagamento. Esse link é só seu, então não repasse para outra pessoa.", "Oi, {nome}! Estou atualizando o cadastro dos alunos. Preenche seus dados aqui, leva uns dois minutos, e já escolhe o melhor dia do mês para o pagamento: {link}\n\nEsse link é só seu, então não repasse para outra pessoa."];
// Anamnese: mesmo código do aluno, outra página do mesmo site.
const linkAnamnese = (a) => `${LINK_CADASTRO}/anamnese?c=${a.cadastro_token}`;
const MSG_ANAMNESE = "Oi, {nome}! Seja bem-vindo(a) ao AS Endurance Lab. Antes de montar seus treinos, preciso que você responda a anamnese: são perguntas sobre sua rotina, saúde e objetivos, leva uns dez minutos. {link}\n\nEsse link é só seu, então não repasse para outra pessoa.";
const CONVITE = {
  cadastro: { link: linkDe, msg: MSG_CONVITE, chave: "msgConvite", titulo: "Links de cadastro" },
  anamnese: { link: linkAnamnese, msg: MSG_ANAMNESE, chave: "msgAnamnese", titulo: "Links de anamnese" },
};
// Aluno que ainda não está no app: link de uso único (30 dias). O cadastro dele chega
// na caixa "Cadastros para conferir", já com "Aluno novo" escolhido.
const MSG_NOVO = "Oi{nome}! Seja bem-vindo(a) ao AS Endurance Lab. Para eu fazer o seu cadastro, preencha seus dados neste link, leva uns dois minutos: {link}\n\nNo próprio cadastro você já escolhe o dia do pagamento da mensalidade. Esse link é só seu, então não repasse para outra pessoa.";
function linkAlunoNovo() {
  const corpo = el(`<div>
      <p class="hint" style="margin-top:0">Cada link serve para uma pessoa e vale uma vez, por 30 dias. O que ela preencher aparece em "Cadastros para conferir", e você cria o aluno a partir dali.</p>
      <div class="field"><label>Nome (opcional)</label><input name="nome" placeholder="Para a mensagem sair com o nome"></div>
      <div class="field"><label>WhatsApp (opcional)</label><input name="tel" inputmode="tel" placeholder="(11) 99999-9999"></div>
      <div class="btn-group"><button class="btn" data-a="gerar">Gerar link</button></div>
      <div data-a="pronto" hidden style="margin-top:14px">
        <div class="field"><label>Mensagem</label><textarea rows="6" data-a="msg"></textarea></div>
        <div class="btn-group">
          <button class="btn" data-a="whats">Abrir conversa</button>
          <button class="btn ghost" data-a="copiarMsg">Copiar mensagem</button>
          <button class="btn ghost" data-a="copiarLink">Copiar só o link</button>
        </div></div></div>`);
  openModal("Link para aluno novo", corpo);
  const q = (a) => corpo.querySelector(`[data-a="${a}"]`);
  let link = "";
  q("gerar").addEventListener("click", async () => {
    const nome = corpo.querySelector('[name="nome"]').value.trim(), tel = corpo.querySelector('[name="tel"]').value;
    q("gerar").disabled = true;
    try {
      link = (await api(`/cadastros/convite-novo`, { method: "POST", body: JSON.stringify({ nome, telefone: tel }) })).link;
    } catch (e) { q("gerar").disabled = false; return; }
    q("msg").value = MSG_NOVO.replace("{nome}", nome ? ", " + primeiroNome(nome) : "").replace("{link}", link);
    q("pronto").hidden = false; q("gerar").textContent = "Link gerado";
    const w = waLink(tel, "");
    q("whats").textContent = w ? "Abrir conversa" : "Abrir WhatsApp";
  });
  q("whats").addEventListener("click", () => {
    const tel = corpo.querySelector('[name="tel"]').value;
    const url = waLink(tel, q("msg").value) || `https://wa.me/?text=${encodeURIComponent(q("msg").value)}`;
    window.open(url, "_blank");
  });
  q("copiarMsg").addEventListener("click", () => copiar(q("msg").value, "Mensagem copiada."));
  q("copiarLink").addEventListener("click", () => copiar(link, "Link copiado."));
}
function modeloConvite(tipo = "cadastro") {
  const c = CONVITE[tipo];
  try {
    const salvo = localStorage.getItem(c.chave);
    return salvo && !MSGS_ANTIGAS.includes(salvo) ? salvo : c.msg;
  } catch (e) { return c.msg; }
}
function textoConvite(modelo, a, tipo = "cadastro") {
  const t = modelo.replaceAll("{nome}", primeiroNome(a.nome)), l = CONVITE[tipo].link(a);
  return t.includes("{link}") ? t.replaceAll("{link}", l) : `${t}\n${l}`;
}
async function copiar(texto, aviso) {
  try { await navigator.clipboard.writeText(texto); toast(aviso); }
  catch (e) { prompt("Copie:", texto); }
}
// campos da ficha, na ordem em que aparecem (o nome fica no cadastro do aluno)
const CAMPOS_FICHA = [["cpf", "CPF"], ["nascimento", "Nascimento"], ["email", "E-mail"], ["whatsapp", "WhatsApp informado"],
  ["cep", "CEP"], ["endereco", "Endereço"], ["cidade", "Cidade e estado"],
  ["emergencia_nome", "Emergência: quem avisar"], ["emergencia_tel", "Emergência: telefone"],
  ["dia_pagamento", "Dia do pagamento"], ["pagador_nome", "Quem paga (nome)"], ["pagador_cpf", "Quem paga (CPF)"],
  ["modalidade", "Modalidade informada"], ["observacao", "Observações do aluno"]];

// No app local a ficha vem como texto JSON; na nuvem, já como objeto.
function fichaDe(a) {
  if (!a || !a.ficha) return {};
  if (typeof a.ficha !== "string") return a.ficha;
  try { return JSON.parse(a.ficha) || {}; } catch (e) { return {}; }
}
const fmtCpf = (v) => { const d = String(v || "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : (v || ""); };
const valorFicha = (k, v) => !v ? "" : k === "nascimento" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtData(v)
  : /cpf$/.test(k) ? fmtCpf(v) : k === "dia_pagamento" ? "dia " + v : v;

// Caixa de entrada. Se a função de cadastro não responder, a aba Alunos abre do mesmo jeito.
async function cadastrosRecebidos() {
  try {
    const res = await fetch("/api/cadastros/lista");
    if (!res.ok) return { novos: [], vinculados: [] };
    const r = await res.json();
    seloCadastros(r.novos.length);
    return r;
  } catch (e) { return { novos: [], vinculados: [] }; }
}
function seloCadastros(n) {
  const tab = document.querySelector('.tab[data-tab="alunos"]');
  if (!tab) return;
  let selo = tab.querySelector(".selo");
  if (!n) { if (selo) selo.remove(); return; }
  if (!selo) { selo = el(`<i class="selo"></i>`); tab.appendChild(selo); }
  selo.textContent = n;
  selo.setAttribute("aria-label", `${n} cadastro(s) para conferir`);
}

// Links pessoais: quem já respondeu, quem recebeu o link e o envio pela fila do WhatsApp.
async function linksCadastro(tipo = "cadastro") {
  const ANAM = tipo === "anamnese", cfg = CONVITE[tipo];
  const corpo = el(`<div><div class="empty">Carregando…</div></div>`);
  openModal(cfg.titulo, corpo, () => renderCurrent());
  let modelo = modeloConvite(tipo);
  let ver = "falta";

  async function pintar() {
    const [alunos, cv, an] = await Promise.all([
      api(`/alunos`),
      api(`/cadastros/convites?tipo=${tipo}`).catch(() => ({ convites: [], agente_visto_em: "" })),
      ANAM ? api(`/cadastros/anamneses`).catch(() => ({ respostas: [] })) : null,
    ]);
    const ultimo = new Map(cv.convites.map(c => [c.aluno_id, c]));
    const anam = new Map((an ? an.respostas : []).map(r => [r.aluno_id, r]));
    const respondeu = (a) => ANAM ? anam.has(a.id) : !!fichaDe(a).recebido_em;
    const quando = (a) => String(ANAM ? anam.get(a.id).criado_em : fichaDe(a).recebido_em).slice(0, 10);
    const temTel = (a) => !!(a.telefone || "").replace(/\D/g, "");
    const recente = (u) => u && (u.status === "pendente" ||
      (u.status === "enviado" && Date.now() - new Date(u.enviado_em || u.criado_em).getTime() < 7 * 86400000));
    const faltam = alunos.filter(a => !respondeu(a));
    // anamnese vai para quem está entrando: ninguém vem marcado, o André escolhe
    const marcados = new Set(ANAM ? [] : faltam.filter(a => temTel(a) && !recente(ultimo.get(a.id))).map(a => a.id));

    corpo.innerHTML = "";
    corpo.appendChild(el(`<p class="lead" style="margin:0 0 12px">${ANAM
      ? "Cada aluno tem um link só dele. As respostas aparecem no cadastro do aluno, em <b>Ver anamnese</b>. O endereço sem o código do aluno não abre o formulário."
      : "Cada aluno tem um link só dele. O que ele preencher entra direto na ficha e o vencimento passa para o dia que ele escolher. O endereço sem o código do aluno não abre o formulário."}</p>`));

    const campo = el(`<div class="field"><label>Mensagem</label>
        <textarea rows="5">${esc(modelo)}</textarea>
        <div class="hint">O app troca {nome} pelo primeiro nome e {link} pelo link de cada aluno.</div></div>`);
    campo.querySelector("textarea").addEventListener("input", (e) => {
      modelo = e.target.value;
      try { localStorage.setItem(cfg.chave, modelo); } catch (err) {}
      corpo.querySelectorAll(".cob-item").forEach(r => {
        const wa = r.querySelector(".wa-link");
        if (wa) wa.href = waLink(r._a.telefone, textoConvite(modelo, r._a, tipo));
      });
    });
    corpo.appendChild(campo);

    const seg = el(`<div class="pill-filter" role="group" aria-label="Quem mostrar">
        <button type="button" class="pill" data-v="falta">Falta responder (${faltam.length})</button>
        <button type="button" class="pill" data-v="ok">Já responderam (${alunos.length - faltam.length})</button></div>`);
    corpo.appendChild(seg);
    const lista = el(`<div class="list"></div>`);
    corpo.appendChild(lista);

    const rod = el(`<div class="ex-rodape"><button type="button" class="btn ghost" data-a="fechar">Fechar</button><button type="button" class="btn" data-a="ok"></button></div>`);
    const btn = rod.querySelector('[data-a="ok"]');
    function atualizar() {
      btn.textContent = marcados.size ? `Enviar ${marcados.size} ${marcados.size === 1 ? "link" : "links"} pelo WhatsApp` : "Ninguém marcado";
      btn.disabled = !marcados.size;
    }

    function pintarLista() {
      seg.querySelectorAll(".pill").forEach(b => b.classList.toggle("active", b.dataset.v === ver));
      lista.innerHTML = "";
      const vis = alunos.filter(a => (ver === "ok") === respondeu(a));
      if (!vis.length) { lista.appendChild(el(`<div class="empty">${ver === "ok" ? "Ninguém respondeu ainda." : "Todos os alunos ativos já responderam."}</div>`)); return; }
      vis.forEach(a => {
        const u = ultimo.get(a.id), tel = temTel(a), f = fichaDe(a);
        const alerta = ANAM && respondeu(a) && anam.get(a.id).alertas ? ` <span class="badge atrasado" title="Respondeu sim no PAR-Q">PAR-Q</span>` : "";
        const velha = ANAM && respondeu(a) && Date.now() - new Date(anam.get(a.id).criado_em).getTime() > 365 * 86400000;
        const sit = respondeu(a) ? `<span class="badge ${velha ? "atrasado" : "pago"}" ${velha ? 'title="Respondida há mais de um ano"' : ""}>respondeu ${fmtDataCurta(quando(a))}</span>${alerta}`
          : !tel ? `<span class="badge neutro">sem telefone</span>`
          : !u ? "" : u.status === "pendente" ? `<span class="badge pendente">na fila</span>`
          : u.status === "enviado" ? `<span class="badge pago">enviado ${fmtDataCurta(String(u.enviado_em || u.criado_em).slice(0, 10))}</span>`
          : `<span class="badge atrasado">não enviou</span>`;
        const row = el(`<div class="row compacta cob-item">
            <input type="checkbox" class="cob-chk" ${tel ? "" : "disabled"} ${marcados.has(a.id) ? "checked" : ""} aria-label="Enviar o link para ${esc(a.nome)}">
            <div class="grow"><div class="title">${esc(a.nome)}</div>
              <div class="meta"><button type="button" class="linkbtn" data-a="copiar">copiar link</button>${tel ? ` · <a class="wa-link" target="_blank" rel="noopener" href="${esc(waLink(a.telefone, textoConvite(modelo, a, tipo)))}">abrir conversa</a>` : ""}${ANAM && respondeu(a) ? ` · <button type="button" class="linkbtn" data-a="ver">ver respostas</button>` : ""}</div></div>
            <div class="side">${sit}</div></div>`);
        row._a = a;
        row.querySelector(".cob-chk").addEventListener("change", (e) => {
          if (e.target.checked) marcados.add(a.id); else marcados.delete(a.id);
          atualizar();
        });
        row.querySelector('[data-a="copiar"]').addEventListener("click", () => copiar(cfg.link(a), `Link de ${primeiroNome(a.nome)} copiado.`));
        const bVer = row.querySelector('[data-a="ver"]');
        if (bVer) bVer.addEventListener("click", () => verAnamnese(a, () => linksCadastro(tipo)));
        if (u && u.status === "pendente") {
          const x = el(`<button type="button" class="btn sm ghost">Tirar da fila</button>`);
          x.addEventListener("click", async () => { await api(`/cobrancas/${u.id}/cancelar`, { method: "POST", body: "{}" }); pintar(); });
          row.appendChild(x);
        }
        lista.appendChild(row);
      });
    }
    seg.querySelectorAll(".pill").forEach(b => b.addEventListener("click", () => { ver = b.dataset.v; pintarLista(); }));
    pintarLista();

    const semTel = faltam.filter(a => !temTel(a)).length;
    const naFila = cv.convites.filter(c => c.status === "pendente").length;
    const visto = cv.agente_visto_em;
    const macOk = visto && Date.now() - new Date(visto).getTime() < 25 * 60000;
    corpo.appendChild(el(`<p class="hint" style="margin-top:12px">${
      macOk ? `Seu Mac está ligado (visto ${haQuanto(visto)}): os links saem pelo seu WhatsApp, 20 a cada 10 minutos.`
      : visto ? `Seu Mac não aparece ${haQuanto(visto)}. Os links ficam na fila e saem quando ele estiver ligado com o WhatsApp conectado.`
      : "O envio automático ainda não foi ligado no Mac. O que você mandar fica na fila até ligar; enquanto isso, use <b>abrir conversa</b> em cada aluno."}
      ${naFila ? ` Na fila agora: ${naFila}.` : ""}
      ${semTel ? ` ${plural(semTel, "aluno está", "alunos estão")} sem telefone: copie o link ou preencha o telefone no cadastro.` : ""}</p>`));

    atualizar();
    rod.querySelector('[data-a="fechar"]').addEventListener("click", closeModal);
    btn.addEventListener("click", async () => {
      if (!modelo.trim()) { toast("Escreva a mensagem."); return; }
      if (!confirm(`Enviar o link ${ANAM ? "da anamnese" : "pessoal"} pelo seu WhatsApp para ${plural(marcados.size, "aluno", "alunos")}?`)) return;
      btn.disabled = true;
      try {
        const r = await api(`/cadastros/convites`, { method: "POST", body: JSON.stringify({ alunos: [...marcados], modelo, tipo }) });
        toast(`${plural(r.criadas, "link", "links")} na fila de envio.`);
      } catch (e) {}
      pintar();
    });
    corpo.appendChild(rod);
  }
  await pintar();
}

// Respostas da anamnese de um aluno, por seção. `voltar` reabre a tela de onde veio.
async function verAnamnese(aluno, voltar, pronto) {
  const corpo = el(`<div class="anam"><div class="empty">Carregando…</div></div>`);
  openModal(`Anamnese · ${aluno.nome}`, corpo, voltar);
  let r = pronto;
  try { if (!r) r = await api(`/cadastros/anamnese/${aluno.id}`); }
  catch (e) { corpo.innerHTML = `<div class="empty">Não consegui abrir a anamnese agora.</div>`; return; }
  const at = r.atual;
  if (!at) { corpo.innerHTML = `<div class="empty">${esc(primeiroNome(aluno.nome))} ainda não respondeu.</div>`; return; }
  const dt = new Date(at.criado_em);
  let h = `<p class="hint">Respondida em ${dt.toLocaleDateString("pt-BR")} às ${dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${
    r.anteriores && r.anteriores.length ? ` · ${plural(r.anteriores.length, "resposta anterior", "respostas anteriores")} guardada${r.anteriores.length > 1 ? "s" : ""}` : ""}.</p>`;
  if ((at.alertas || []).length) h += `<div class="anam-alerta"><b>PAR-Q com “sim”</b><ul>${at.alertas.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
    <span>Vale pedir liberação médica antes de começar ou de subir a carga.</span></div>`;
  const atencao = (at.respostas || []).filter(x => x.atencao);
  if (atencao.length) h += `<div class="anam-alerta"><b>Pontos de atenção</b><ul>${atencao.map(x => `<li>${esc(x.pergunta)} <i>${esc(x.resposta)}</i></li>`).join("")}</ul>
    <span>Converse com a aluna antes de montar o treino e, se for o caso, peça avaliação médica.</span></div>`;
  if (Date.now() - dt.getTime() > 365 * 86400000) h += `<p class="hint txt-alerta">Respondida há mais de um ano. Vale mandar o link de novo para atualizar.</p>`;
  const porSecao = new Map();
  (at.respostas || []).forEach(x => { if (!porSecao.has(x.secao)) porSecao.set(x.secao, []); porSecao.get(x.secao).push(x); });
  porSecao.forEach((itens, secao) => {
    h += `<section><h4>${esc(secao)}</h4><dl>${itens.map(x => {
      let v = Array.isArray(x.resposta) ? x.resposta.join(", ") : x.resposta;
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v = fmtData(v);
      const sim = x.atencao || (/^parq_/.test(x.id) && v === "Sim");
      return `<div${sim ? ' class="sim"' : ""}><dt>${esc(x.pergunta)}</dt><dd>${esc(v)}</dd></div>`;
    }).join("")}</dl></section>`;
  });
  corpo.innerHTML = h;
}

// Um cadastro recebido: mostra os dados, sugere o aluno e salva na ficha.
function cartaoCadastro(c, alunos) {
  const d = c.dados || {};
  const ativos = alunos.filter(a => a.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const dono = c.aluno_id ? ativos.find(a => a.id === c.aluno_id) : null; // de quem era o link
  const igual = ativos.find(a => semAcento(a.nome).trim() === semAcento(d.nome).trim());
  const NOVO = d.motivo === "novo"; // veio do link de aluno novo
  const palpite = dono || igual || (NOVO ? null : palpiteAluno(d.nome || "", ativos));
  const porque = NOVO ? (igual ? "Veio pelo link de aluno novo, mas já existe um aluno com este nome. Confira." : "Veio pelo link de aluno novo.")
    : !dono ? (palpite ? (igual ? "Achei um aluno com o mesmo nome." : "Parece ser este aluno; confira.") : "")
    : d.motivo === "cpf" ? `Veio pelo link de ${dono.nome}, mas a ficha já tem outro CPF. Confira antes de salvar.`
    : `Veio pelo link de ${dono.nome}, mas o nome e o WhatsApp não batem com o cadastro. Confira se foi ${primeiroNome(dono.nome)} quem preencheu.`;
  const quando = (c.criado_em || "").slice(0, 10);
  const card = el(`<div class="cad-item">
      <div class="cad-top"><b>${esc(d.nome || "Sem nome")}</b><span>${quando ? "recebido em " + fmtDataCurta(quando) : ""}</span></div>
      <div class="meta">${[esc(d.whatsapp || ""), esc(d.email || ""), esc(d.modalidade || ""), d.dia_pagamento ? "prefere pagar no dia " + esc(d.dia_pagamento) : ""].filter(Boolean).join(" · ")}</div>
      <details><summary>Ver todos os dados</summary>
        <dl class="ficha-dl">${CAMPOS_FICHA.filter(([k]) => d[k]).map(([k, r]) => `<dt>${r}</dt><dd>${esc(valorFicha(k, d[k]))}</dd>`).join("")}</dl></details>
      <div class="field" style="margin:10px 0 8px"><label>Este cadastro é de</label>
        <select>
          <option value="novo">Aluno novo (criar o cadastro)</option>
          ${ativos.map(a => `<option value="${a.id}" ${palpite && palpite.id === a.id ? "selected" : ""}>${esc(a.nome)}</option>`).join("")}
        </select>
        ${porque ? `<div class="hint">${esc(porque)}</div>` : ""}</div>
      ${d.dia_pagamento ? `<div class="field cad-venc"><label><input type="checkbox" data-a="venc"> <span></span></label></div>` : ""}
      <div class="btn-group">
        <button class="btn" data-a="salvar">Salvar na ficha</button>
        <button class="btn ghost" data-a="fora">Descartar</button>
      </div></div>`);
  const sel = card.querySelector("select"), bSalvar = card.querySelector('[data-a="salvar"]');
  // O aluno escolheu o dia do pagamento: o vencimento passa para esse dia.
  // Vem marcado; desmarque se quiser manter o vencimento atual.
  const chkVenc = card.querySelector('[data-a="venc"]');
  const ajustarVenc = () => {
    if (!chkVenc) return;
    const al = sel.value === "novo" ? null : alunos.find(a => a.id === +sel.value);
    const avulso = al && al.cobranca === "avulsa";
    chkVenc.closest(".cad-venc").hidden = !!avulso;
    const igualAoAtual = !!al && +al.dia_vencimento === +d.dia_pagamento;
    chkVenc.checked = !igualAoAtual;
    chkVenc.nextElementSibling.textContent = !al ? `Vencimento da mensalidade no dia ${d.dia_pagamento}`
      : igualAoAtual ? `O vencimento já é no dia ${d.dia_pagamento}`
      : `Trocar o vencimento para o dia ${d.dia_pagamento} (hoje é dia ${al.dia_vencimento})`;
    chkVenc.disabled = igualAoAtual;
  };
  sel.addEventListener("change", ajustarVenc); ajustarVenc();
  bSalvar.addEventListener("click", async () => {
    bSalvar.disabled = true;
    try {
      let alunoId = sel.value, criado = null;
      if (alunoId === "novo") {
        // modalidade informada pelo aluno → tipo e grupo; valores e vencimento você completa depois
        const m = semAcento(d.modalidade || "");
        const personal = m.startsWith("personal");
        criado = await api(`/alunos`, { method: "POST", body: JSON.stringify({
          nome: d.nome, tipo: personal ? "personal" : "corrida", cobranca: personal ? "avulsa" : "mensal",
          grupo: personal ? "" : m === "forca" ? "Força" : m.includes("forca") ? "Corrida e Força" : m.startsWith("corrida") ? "Corrida" : "",
          mes_inicio: personal ? "" : hojeISO().slice(0, 7),
          dia_vencimento: chkVenc && chkVenc.checked ? +d.dia_pagamento : 5,
        }) });
        alunoId = criado.id;
      }
      const antes = criado ? criado : alunos.find(a => a.id === +alunoId);
      let aluno = await api(`/cadastros/${c.id}/vincular`, { method: "POST", body: JSON.stringify({ aluno_id: +alunoId }) });
      // o vínculo já passa o vencimento para o dia escolhido; desmarcado, volta ao que era
      if (chkVenc && !chkVenc.checked && antes && +aluno.dia_vencimento !== +antes.dia_vencimento) {
        aluno = await api(`/alunos/${alunoId}`, { method: "PUT", body: JSON.stringify({ dia_vencimento: +antes.dia_vencimento }) });
      }
      toast(criado ? `${primeiroNome(aluno.nome)} cadastrado. Complete o plano e o valor.` : `Dados salvos na ficha de ${primeiroNome(aluno.nome)}.`);
      await renderAlunos();
      if (criado) formAluno(aluno);
    } catch (e) { bSalvar.disabled = false; }
  });
  card.querySelector('[data-a="fora"]').addEventListener("click", async () => {
    if (!confirm(`Descartar o cadastro enviado por ${d.nome || "este aluno"}? Os dados são apagados.`)) return;
    await api(`/cadastros/${c.id}/descartar`, { method: "POST", body: "{}" });
    toast("Cadastro descartado."); renderAlunos();
  });
  return card;
}

// Ficha dentro do cadastro do aluno (campos f_*), fechada quando está vazia.
function blocoFicha(aluno) {
  const f = fichaDe(aluno);
  const tem = CAMPOS_FICHA.some(([k]) => f[k]);
  const tipo = (k) => k === "nascimento" ? "date" : k === "email" ? "email" : "text";
  return `<details class="ficha" ${tem ? "open" : ""}>
      <summary>Ficha do aluno${f.recebido_em ? ` · enviada em ${fmtData(String(f.recebido_em).slice(0, 10))}` : tem ? "" : " (vazia)"}</summary>
      ${CAMPOS_FICHA.map(([k, r]) => `<div class="field"><label>${r}</label>
        <input type="${tipo(k)}" name="f_${k}" value="${esc(/cpf$/.test(k) ? fmtCpf(f[k]) : (f[k] || ""))}"></div>`).join("")}
    </details>`;
}

// =====================================================================
// Navegação / boot
// =====================================================================
function renderCurrent() {
  ({ painel: renderPainel, personal: renderPersonal, agenda: renderAgenda,
     mensal: renderMensalidades, alunos: renderAlunos, relatorio: renderRelatorio }[state.tab])();
}
function switchTab() {
  document.querySelectorAll(".tab").forEach(t => {
    const on = t.dataset.tab === state.tab;
    t.classList.toggle("active", on);
    if (on) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current");
  });
  try { localStorage.setItem("aba", state.tab); } catch (e) {}
  renderCurrent();
}

function atualizaMesUI() {
  $("#mesInput").value = state.mes;
  $("#mesTexto").textContent = nomeMes(state.mes);
}
function shiftMes(delta) {
  state.mes = somaMes(state.mes, delta);
  atualizaMesUI();
  renderCurrent();
}

function aplicaTema(tema) {
  document.documentElement.dataset.theme = tema;
  $("#themeToggle").innerHTML = icon(tema === "dark" ? "moon" : "sun");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = tema === "dark" ? "#081c22" : "#f0f5f6";
}
function initTheme() {
  let saved = "dark";
  try { saved = localStorage.getItem("tema") || "dark"; } catch (e) {}
  aplicaTema(saved);
}

async function initAuthUI() {
  try {
    const cfg = await api("/config");
    if (cfg.auth) $("#logoutBtn").classList.remove("hidden");
  } catch (e) { /* 401 já redireciona */ }
}

function boot() {
  initTheme();
  initAuthUI();
  cadastrosRecebidos();
  atualizaMesUI();
  document.querySelectorAll(".tab").forEach(t =>
    t.addEventListener("click", () => { state.tab = t.dataset.tab; switchTab(); }));
  const mesInput = $("#mesInput");
  mesInput.addEventListener("change", e => {
    if (!/^\d{4}-\d{2}$/.test(e.target.value)) { atualizaMesUI(); return; }
    state.mes = e.target.value; atualizaMesUI(); renderCurrent();
  });
  // No computador o seletor de mês só abre pelo ícone; aqui abre ao clicar no nome do mês.
  mesInput.addEventListener("click", () => { try { mesInput.showPicker(); } catch (e) {} });
  $("#mesPrev").addEventListener("click", () => shiftMes(-1));
  $("#mesNext").addEventListener("click", () => shiftMes(1));
  $("#modalClose").addEventListener("click", closeModal);
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !$("#modal").classList.contains("hidden")) closeModal();
  });
  $("#themeToggle").addEventListener("click", () => {
    const novo = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("tema", novo); } catch (e) {}
    aplicaTema(novo);
  });
  switchTab();
}
boot();

// Registra o service worker (só funciona em localhost ou HTTPS).
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
