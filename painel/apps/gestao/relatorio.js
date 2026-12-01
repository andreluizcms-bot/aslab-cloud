/* Relatório de recebimentos em PDF (para o contador), montado no próprio aparelho.
   Sem biblioteca: escreve um PDF simples (A4, Helvetica padrão, texto e retângulos).
   O mesmo arquivo roda no navegador e no teste em Node (nuvem/teste_relatorio.js).

   Relatorio.montar(dados)  → linhas do período, já ordenadas, com totais
   Relatorio.pdf(rel)       → Uint8Array com o PDF
   Relatorio.csv(rel)       → texto CSV (ponto e vírgula, vírgula decimal: abre direto no Excel) */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ PDF mínimo
  // Larguras da Helvetica (AFM, 1/1000 do corpo) para os caracteres 32–126.
  const LARG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const semAcento = (c) => c.normalize("NFD")[0];
  function largura(txt, tam, negrito) {
    let w = 0;
    for (const c of String(txt)) {
      const k = semAcento(c).charCodeAt(0);
      w += k >= 32 && k <= 126 ? LARG[k - 32] : 556;
    }
    // o negrito tem os mesmos números; as letras são um pouco mais largas
    const soNumero = /^[\d\s.,R$%/-]*$/.test(txt);
    return (w * tam / 1000) * (negrito && !soNumero ? 1.06 : 1);
  }
  // Texto → bytes WinAnsi (Latin-1 cobre os acentos do português), com escape de PDF.
  function lit(txt) {
    let s = "";
    for (const c of String(txt)) {
      let k = c.charCodeAt(0);
      if (c === "–" || c === "—") k = 45;
      else if (c === "’" || c === "‘") k = 39;
      else if (c === "“" || c === "”") k = 34;
      else if (c === "…") { s += "..."; continue; }
      if (k > 255) k = 63; // "?"
      const ch = String.fromCharCode(k);
      s += ch === "(" || ch === ")" || ch === "\\" ? "\\" + ch : ch;
    }
    return "(" + s + ")";
  }
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");

  function Pdf() {
    const W = 595.28, H = 841.89;
    const paginas = [];
    let ops = null;
    const api = {
      W, H,
      get n() { return paginas.length; },
      nova() { ops = []; paginas.push(ops); return api; },
      ir(i) { ops = paginas[i]; return api; },
      ret(x, y, w, h, cor) { ops.push(`${rgb(cor)} rg ${x.toFixed(2)} ${(H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); return api; },
      linha(x1, y1, x2, y2, cor, esp = 0.6) {
        ops.push(`${rgb(cor)} RG ${esp} w ${x1.toFixed(2)} ${(H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(H - y2).toFixed(2)} l S`); return api;
      },
      // y é a linha de base; alinh: "esq" (padrão), "dir" (x é a borda direita) ou "centro"
      texto(x, y, txt, o = {}) {
        const tam = o.tam || 9, neg = !!o.negrito, esp = o.espaco || 0;
        let t = String(txt);
        if (o.max) { // corta com reticências para caber na coluna
          while (t.length > 1 && largura(t, tam, neg) > o.max) t = t.slice(0, -2).trimEnd() + "…";
        }
        const w = largura(t, tam, neg) + esp * Math.max(0, t.length - 1);
        const x0 = o.alinh === "dir" ? x - w : o.alinh === "centro" ? x - w / 2 : x;
        ops.push(`BT /${neg ? "F2" : "F1"} ${tam} Tf ${rgb(o.cor || "#123039")} rg ${esp} Tc ${x0.toFixed(2)} ${(H - y).toFixed(2)} Td ${lit(t)} Tj ET`);
        return api;
      },
      larg: largura,
      salvar() {
        const objs = [];
        const add = (s) => { objs.push(s); return objs.length; };
        const idCat = add(""), idPages = add("");
        const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
        const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        const kids = [];
        paginas.forEach((p) => {
          const c = p.join("\n");
          const idC = add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
          kids.push(add(`<< /Type /Page /Parent ${idPages} 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${idC} 0 R /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> >>`));
        });
        objs[idCat - 1] = `<< /Type /Catalog /Pages ${idPages} 0 R >>`;
        objs[idPages - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
        let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        const offs = [];
        objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
        const xref = out.length;
        out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")
          + `trailer\n<< /Size ${objs.length + 1} /Root ${idCat} 0 R >>\nstartxref\n${xref}\n%%EOF`;
        const bytes = new Uint8Array(out.length);
        for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
        return bytes;
      },
    };
    return api;
  }

  // ------------------------------------------------------------------ dados
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const MES3 = MESES.map((m) => m.slice(0, 3));
  const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
  const reais = (v) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nomeMes = (aaaamm) => `${MESES[+aaaamm.slice(5, 7) - 1]} de ${aaaamm.slice(0, 4)}`;

  /* dados = { alunos, pagamentos, recebimentos, inicio, fim, mensalidades, personal, cabecalho }
     Regime de caixa: entra o que foi pago entre `inicio` e `fim` (datas AAAA-MM-DD), pela
     data do pagamento. Aluno marcado como "não paga" fica de fora: Pix dele não é mensalidade. */
  function montar(d) {
    const alunos = new Map((d.alunos || []).map((a) => [a.id, a]));
    // CPF de quem paga (ou do aluno), tirado da ficha, que pode vir como objeto ou como texto JSON
    const cpfDe = (a) => {
      let f = a.ficha || {};
      if (typeof f === "string") { try { f = JSON.parse(f) || {}; } catch (e) { f = {}; } }
      const c = String(f.pagador_cpf || f.cpf || "").replace(/\D/g, "");
      return c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : "";
    };
    const linhas = [];
    const dentro = (dt) => dt && dt >= d.inicio && dt <= d.fim;
    if (d.mensalidades !== false) {
      (d.pagamentos || []).forEach((p) => {
        const a = alunos.get(p.aluno_id);
        if (!a || a.isento || p.status !== "pago" || !dentro(p.data_pagamento) || !(p.valor > 0)) return;
        linhas.push({
          data: p.data_pagamento, nome: a.nome, pagador: a.pagador || "", cpf: cpfDe(a), categoria: "Mensalidade",
          referencia: `Mensalidade ${MES3[+p.mes.slice(5, 7) - 1]}/${p.mes.slice(0, 4)}`,
          forma: a.forma_pagamento || "", valor: p.valor, observacao: p.observacao || "",
        });
      });
    }
    if (d.personal !== false) {
      (d.recebimentos || []).forEach((r) => {
        const a = alunos.get(r.aluno_id);
        if (!a || r.tipo !== "pix" || !dentro(r.data) || !(r.valor > 0)) return;
        linhas.push({
          data: r.data, nome: a.nome, pagador: "", cpf: cpfDe(a), categoria: "Personal avulso", referencia: "Aulas de personal",
          forma: r.forma || "", valor: r.valor, observacao: r.observacao || "",
        });
      });
    }
    linhas.sort((x, y) => x.data.localeCompare(y.data) || x.nome.localeCompare(y.nome, "pt-BR"));
    const soma = (l) => Math.round(l.reduce((s, x) => s + x.valor, 0) * 100) / 100;
    const porMes = [];
    linhas.forEach((l) => {
      const m = l.data.slice(0, 7);
      let g = porMes[porMes.length - 1];
      if (!g || g.mes !== m) porMes.push(g = { mes: m, linhas: [] });
      g.linhas.push(l);
    });
    porMes.forEach((g) => { g.total = soma(g.linhas); });
    const de = (c) => linhas.filter((l) => l.categoria === c);
    return {
      inicio: d.inicio, fim: d.fim, cabecalho: (d.cabecalho || "").trim(), emitido: d.emitido || "",
      linhas, porMes, total: soma(linhas),
      mensalidades: { n: de("Mensalidade").length, total: soma(de("Mensalidade")) },
      personal: { n: de("Personal avulso").length, total: soma(de("Personal avulso")) },
    };
  }

  // ------------------------------------------------------------------ PDF do relatório
  const COR = { petroleo: "#123c46", coral: "#ee6c4d", ambar: "#d98a1f", texto: "#123039", sec: "#33505a", mut: "#5c6f77",
    linha: "#d3dfe2", th: "#eef4f5", zebra: "#f6fafa", branco: "#ffffff", claro: "#c9d6d9" };

  function pdf(rel) {
    const p = Pdf(), M = 40, D = p.W - M;        // margens esquerda e direita
    const col = { data: M + 6, nome: M + 62, ref: M + 262, forma: M + 388, valor: D - 6 };
    const BASE = p.H - 46;                        // até onde a tabela pode ir
    let y = 0;

    function cabecalhoTabela() {
      p.ret(M, y, D - M, 20, COR.th);
      const o = { tam: 7.5, negrito: true, cor: COR.sec, espaco: 0.5 };
      p.texto(col.data, y + 13.5, "DATA", o).texto(col.nome, y + 13.5, "ALUNO", o).texto(col.ref, y + 13.5, "REFERÊNCIA", o)
        .texto(col.forma, y + 13.5, "FORMA", o).texto(col.valor, y + 13.5, "VALOR (R$)", { ...o, alinh: "dir" });
      y += 20;
    }
    function novaPagina(primeira) {
      p.nova();
      if (primeira) {
        p.ret(0, 0, p.W, 96, COR.petroleo);
        p.texto(M, 58, "AS", { tam: 30, negrito: true, cor: COR.branco });
        p.ret(M + 46, 30, 2.6, 34, COR.coral);
        p.texto(M + 58, 46, "ENDURANCE", { tam: 9.5, negrito: true, cor: COR.branco, espaco: 2.6 });
        p.texto(M + 58, 60, "LAB", { tam: 9.5, negrito: true, cor: COR.ambar, espaco: 2.6 });
        p.texto(D, 46, "RELATÓRIO DE RECEBIMENTOS", { tam: 13, negrito: true, cor: COR.branco, alinh: "dir", espaco: 0.6 });
        p.texto(D, 62, `${dmy(rel.inicio)} a ${dmy(rel.fim)}`, { tam: 10, cor: COR.claro, alinh: "dir" });
        y = 118;
        if (rel.cabecalho) {
          rel.cabecalho.split(/\n/).slice(0, 3).forEach((l, i) => { p.texto(M, y, l.trim(), { tam: i ? 9.5 : 11, negrito: !i, cor: i ? COR.sec : COR.texto, max: D - M }); y += 14; });
          y += 2;
        }
        p.texto(M, y, `Emitido em ${rel.emitido}. Valores pela data em que o pagamento entrou (regime de caixa).`, { tam: 8.5, cor: COR.mut });
        y += 16;
        // três quadros de resumo
        const w = (D - M - 20) / 3;
        [["TOTAL RECEBIDO", rel.total, `${rel.linhas.length} lançamento(s)`, COR.coral],
         ["MENSALIDADES", rel.mensalidades.total, `${rel.mensalidades.n} lançamento(s)`, COR.petroleo],
         ["PERSONAL AVULSO", rel.personal.total, `${rel.personal.n} lançamento(s)`, COR.petroleo]].forEach(([rot, val, sub, cor], i) => {
          const x = M + i * (w + 10);
          p.ret(x, y, w, 54, COR.zebra).ret(x, y, w, 2.4, cor);
          p.texto(x + 10, y + 17, rot, { tam: 7, negrito: true, cor: COR.mut, espaco: 0.6 });
          p.texto(x + 10, y + 36, "R$ " + reais(val), { tam: 15, negrito: true, cor: COR.texto });
          p.texto(x + 10, y + 47.5, sub, { tam: 7.5, cor: COR.mut });
        });
        y += 72;
      } else {
        p.ret(0, 0, p.W, 34, COR.petroleo);
        p.texto(M, 22, "AS ENDURANCE LAB", { tam: 9, negrito: true, cor: COR.branco, espaco: 1.4 });
        p.texto(D, 22, `Recebimentos de ${dmy(rel.inicio)} a ${dmy(rel.fim)}`, { tam: 9, cor: COR.claro, alinh: "dir" });
        y = 52;
      }
      cabecalhoTabela();
    }

    novaPagina(true);
    if (!rel.linhas.length) {
      p.texto(M + 6, y + 22, "Nenhum recebimento lançado neste período.", { tam: 10, cor: COR.mut });
    }
    rel.porMes.forEach((g) => {
      if (y + 20 + 16 > BASE) novaPagina(false);
      // faixa do mês
      p.texto(col.data, y + 15, nomeMes(g.mes).toUpperCase(), { tam: 8.5, negrito: true, cor: COR.coral, espaco: 0.6 });
      p.linha(M, y + 21, D, y + 21, COR.linha);
      y += 22;
      g.linhas.forEach((l, i) => {
        if (y + 16 > BASE) { novaPagina(false); }
        if (i % 2) p.ret(M, y, D - M, 16, COR.zebra);
        const nome = l.pagador && l.pagador !== l.nome ? `${l.nome} (paga: ${l.pagador})` : l.nome;
        p.texto(col.data, y + 11, dmy(l.data), { tam: 8.5, cor: COR.sec });
        p.texto(col.nome, y + 11, nome, { tam: 8.8, max: col.ref - col.nome - 8 });
        p.texto(col.ref, y + 11, l.referencia, { tam: 8.5, cor: COR.sec, max: col.forma - col.ref - 8 });
        p.texto(col.forma, y + 11, l.forma || "—", { tam: 8.5, cor: COR.sec, max: 62 });
        p.texto(col.valor, y + 11, reais(l.valor), { tam: 9, alinh: "dir" });
        y += 16;
      });
      if (y + 22 > BASE) novaPagina(false);
      p.linha(M, y + 1, D, y + 1, COR.linha);
      p.texto(col.ref, y + 14, `Subtotal de ${MESES[+g.mes.slice(5, 7) - 1]}`, { tam: 8.8, negrito: true, cor: COR.sec });
      p.texto(col.valor, y + 14, reais(g.total), { tam: 9.5, negrito: true, alinh: "dir" });
      y += 26;
    });
    if (rel.linhas.length) {
      if (y + 34 > BASE) novaPagina(false);
      p.ret(M, y, D - M, 28, COR.petroleo);
      p.texto(col.data, y + 18, "TOTAL DO PERÍODO", { tam: 9.5, negrito: true, cor: COR.branco, espaco: 0.8 });
      p.texto(col.valor, y + 18.5, "R$ " + reais(rel.total), { tam: 12, negrito: true, cor: COR.branco, alinh: "dir" });
    }
    // rodapé com numeração, só agora que se sabe o total de páginas
    for (let i = 0; i < p.n; i++) {
      p.ir(i).linha(M, p.H - 34, D, p.H - 34, COR.linha);
      p.texto(M, p.H - 22, "AS Endurance Lab · Gestão de Alunos", { tam: 7.5, cor: COR.mut });
      p.texto(D, p.H - 22, `Página ${i + 1} de ${p.n}`, { tam: 7.5, cor: COR.mut, alinh: "dir" });
    }
    return p.salvar();
  }

  function csv(rel) {
    const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const linhas = [["Data", "Aluno", "CPF", "Quem paga", "Categoria", "Referência", "Forma", "Valor", "Observação"].map(q).join(";")];
    rel.linhas.forEach((l) => linhas.push([dmy(l.data), l.nome, l.cpf || "", l.pagador, l.categoria, l.referencia, l.forma, reais(l.valor).replace(/\./g, ""), l.observacao].map(q).join(";")));
    linhas.push(["", "", "", "", "", "", "Total", reais(rel.total).replace(/\./g, ""), ""].map(q).join(";"));
    return "﻿" + linhas.join("\r\n");
  }

  root.Relatorio = { montar, pdf, csv, reais, dmy, nomeMes };
})(typeof window !== "undefined" ? window : globalThis);
