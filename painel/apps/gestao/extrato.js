/* Leitura do extrato do Banco do Brasil (PDF, CSV ou OFX).
   Tudo roda no aparelho: o arquivo não é enviado a lugar nenhum. Daqui saem só
   os créditos recebidos (Pix, transferência, TED), cada um com data, valor,
   nome e documento de quem pagou. O documento vira um hash antes de ir ao servidor.
   O mesmo arquivo é usado pelo navegador e pelo teste em Node (nuvem/teste_extrato.js). */
(function (root) {
  "use strict";

  // Só entram créditos de terceiros; resgate de aplicação, rendimento etc. ficam de fora.
  const TIPO = /^(Pix\s*-\s*Recebido|Pix-Recebido(?: QR Code)?|Transfer[êe]ncia recebida|TED[- ][^\d]*|DOC[- ][^\d]*|Dep[óo]sito[^\d]*)/i;
  const LIXO_PAGINA = /\s+(Extrato de Conta Corrente|Cliente:|Lançamentos|Dia Documento|Agência:|Saldo do dia|S A L D O|Página|Transação efetuada).*$/i;

  const soDigitos = (s) => String(s || "").replace(/\D/g, "").replace(/^0+/, "");
  const valorBR = (s) => Number(String(s).replace(/\./g, "").replace(",", "."));
  const iso = (dmy) => { const [d, m, y] = dmy.split("/"); return `${y}-${m}-${d}`; };

  // "… 01/10 02:55 00017197617871 JOSIANE VIL" → dia, hora, documento e nome de quem pagou.
  function detalhe(hist) {
    const h = hist.replace(/\s+/g, " ").trim();
    // só documento, sem nome: no extrato do internet banking um nome comprido quebra de linha
    // e vai parar depois do valor; quem lê o PDF completa o nome com o que sobrou
    let m = /(\d{2}\/\d{2})\s+(\d{2}:\d{2})\s+(\d{11,14})$/.exec(h);
    if (m) return { dia: m[1], hora: m[2], doc: soDigitos(m[3]), nome: "" };
    m = /(\d{2}\/\d{2})\s+(\d{2}:\d{2})\s+(?:(\d{11,14})\s+)?(\S.*)$/.exec(h);
    if (m) return { dia: m[1], hora: m[2], doc: soDigitos(m[3]), nome: m[4] };
    m = /(\d{11,14})\s+(\S.*)$/.exec(h);
    if (m) return { dia: "", hora: "", doc: soDigitos(m[1]), nome: m[2] };
    return { dia: "", hora: "", doc: "", nome: h.replace(TIPO, "").replace(/^[\s-]+/, "") };
  }

  // Monta a linha final. `lanc` é a data do lançamento (AAAA-MM-DD); o Pix pode ser de
  // um ou dois dias antes (fim de semana), e é esse dia que vale como data do pagamento.
  function linha(lanc, valor, hist) {
    const h = hist.replace(/\s+/g, " ").trim();
    const tipo = TIPO.exec(h);
    if (!tipo || !(valor > 0)) return null;
    if (/rejeitado|devolvido|estorno/i.test(h)) return null;
    const d = detalhe(h);
    let data = lanc;
    if (d.dia) {
      const [dd, mm] = d.dia.split("/");
      let ano = Number(lanc.slice(0, 4));
      if (Number(mm) > Number(lanc.slice(5, 7)) + 6) ano -= 1; // Pix de dezembro lançado em janeiro
      data = `${ano}-${mm}-${dd}`;
    }
    const nome = d.nome.replace(LIXO_PAGINA, "").replace(/\s+/g, " ").trim();
    return {
      lanc, data, hora: d.hora, valor: Math.round(valor * 100) / 100,
      doc: d.doc, nome, tipo: tipo[1].replace(/\s+/g, " ").replace(/[\s-]+$/, ""),
    };
  }

  // ---- PDF: recebe o texto já extraído (pdf.js). O BB tem dois desenhos de extrato:
  //   A) "Extrato de Conta Corrente" (app/PDF novo):  03/11/2026 300,00 (+)14397 1073… Pix - Recebido 01/11 07:37 <doc> NOME
  //   B) internet banking (colunas Data Movim. / Histórico / Documento / Valor / Saldo):
  //                                                   03/11/2026 Pix - Recebido 01/11 07:37 <doc> NOME 10.737.426.701.881 300,00 C
  function pdfA(t) {
    const re = /(\d{2}\/\d{2}\/\d{4}) ([\d.]+,\d{2}) \(([+-])\)/g;
    const marcas = [];
    for (let m; (m = re.exec(t));) marcas.push({ ini: m.index, fim: re.lastIndex, data: m[1], valor: m[2], sinal: m[3] });
    const out = [];
    marcas.forEach((m, i) => {
      if (m.sinal !== "+") return;
      // depois do valor vêm "lote documento histórico…"
      const resto = t.slice(m.fim, i + 1 < marcas.length ? marcas[i + 1].ini : t.length).trim();
      const hist = resto.replace(/^\d+ \d+ /, "").replace(/^\d+ /, "");
      const l = linha(iso(m.data), valorBR(m.valor), hist);
      if (l) out.push(l);
    });
    return out;
  }
  function pdfB(t) {
    // cada lançamento começa na data com ano; o Pix dentro do histórico vem só como dia/mês
    const re = /(?:^| )(\d{2}\/\d{2}\/\d{4}) /g;
    const marcas = [];
    for (let m; (m = re.exec(t));) marcas.push({ data: m[1], fim: re.lastIndex, ini: m.index });
    const out = [];
    marcas.forEach((m, i) => {
      const trecho = t.slice(m.fim, i + 1 < marcas.length ? marcas[i + 1].ini : t.length);
      // primeiro "valor C|D" do trecho é o do lançamento (o segundo, quando existe, é o saldo do dia)
      const v = /(?:^| )([\d.]+,\d{2}) ([CD])(?= |$)/.exec(trecho);
      if (!v || v[2] !== "C") return;
      const hist = trecho.slice(0, v.index)
        .replace(/^\d{4}-[\dXx] /, "")        // agência de origem, quando vem
        .replace(/ [\d.]*\d$/, "");            // número do documento, sempre a última coluna antes do valor
      const l = linha(iso(m.data), valorBR(v[1]), hist);
      if (!l) return;
      if (!l.nome) {
        // nome que quebrou de linha: é o texto que sobra depois do valor (e do saldo, se houver)
        const sobra = trecho.slice(v.index + v[0].length).replace(/^ [\d.]+,\d{2} [CD](?= |$)/, "")
          .replace(LIXO_PAGINA, "").trim();
        l.nome = sobra.length <= 40 ? sobra : "";
      }
      out.push(l);
    });
    return out;
  }
  function dePdfTexto(texto) {
    const t = texto.replace(/\s+/g, " ").trim();
    const nA = (t.match(/,\d{2} \([+-]\)/g) || []).length;
    const nB = (t.match(/,\d{2} [CD](?= |$)/g) || []).length;
    return nA >= nB ? pdfA(t) : pdfB(t);
  }

  // ---- CSV do internet banking: "Data","Dependencia Origem","Histórico","Data do Balancete","Número do documento","Valor",
  function campos(l) {
    const out = []; let cur = "", aspas = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') { if (aspas && l[i + 1] === '"') { cur += '"'; i++; } else aspas = !aspas; }
      else if ((c === "," || c === ";") && !aspas) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  function deCsv(texto) {
    const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
    if (!linhas.length) return [];
    const cab = campos(linhas[0]).map((c) => c.trim().toLowerCase());
    const col = (re) => cab.findIndex((c) => re.test(c));
    const iData = col(/^data$/), iHist = col(/hist/), iValor = col(/^valor/);
    if (iData < 0 || iHist < 0 || iValor < 0) throw new Error("Não reconheci as colunas deste CSV.");
    const out = [];
    linhas.slice(1).forEach((l) => {
      const c = campos(l);
      if (!/^\d{2}\/\d{2}\/\d{4}$/.test((c[iData] || "").trim())) return;
      const bruto = (c[iValor] || "").trim();
      const valor = /,\d{2}$/.test(bruto) ? valorBR(bruto) : Number(bruto);
      const x = linha(iso(c[iData].trim()), valor, (c[iHist] || "").replace(/\s+-\s+(?=\d{2}\/\d{2} )/, " "));
      if (x) out.push(x);
    });
    return out;
  }

  // ---- OFX
  function deOfx(texto) {
    const out = [];
    const blocos = texto.split(/<STMTTRN>/i).slice(1);
    const tag = (b, n) => { const m = new RegExp(`<${n}>([^<\\r\\n]*)`, "i").exec(b); return m ? m[1].trim() : ""; };
    blocos.forEach((b) => {
      const dt = tag(b, "DTPOSTED");
      if (!/^\d{8}/.test(dt)) return;
      const x = linha(`${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`, Number(tag(b, "TRNAMT").replace(",", ".")),
        tag(b, "MEMO").replace(/\s+-\s+(?=\d{2}\/\d{2} )/, " "));
      if (x) out.push(x);
    });
    return out;
  }

  // Identidade de quem pagou (para lembrar de quem é) e chave da linha (para não lançar
  // duas vezes). Iguais em PDF, CSV e OFX: usam dia, hora, valor e documento; sem
  // documento (transferência), as 5 primeiras letras do nome, que não mudam entre formatos.
  const nomeCurto = (n) => String(n || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 5);
  const idPagador = (l) => (l.doc ? `gestao:${l.doc}` : `gestao:nome:${nomeCurto(l.nome)}`);
  function comChaves(linhas) {
    const vistos = {};
    return linhas.map((l) => {
      const base = `${l.data}|${l.hora}|${l.valor.toFixed(2)}|${l.doc || nomeCurto(l.nome)}`;
      vistos[base] = (vistos[base] || 0) + 1;
      return { ...l, _pagador: idPagador(l), _chave: `${base}|${vistos[base]}` };
    });
  }

  const formato = (nome, texto) => /\.ofx$/i.test(nome) || /<OFX>|<STMTTRN>/i.test(texto) ? "ofx"
    : /\.csv$/i.test(nome) || /^"?Data"?[,;]/i.test(texto) ? "csv" : "pdf";

  root.Extrato = { dePdfTexto, deCsv, deOfx, comChaves, formato, nomeCurto };
})(typeof window !== "undefined" ? window : globalThis);
