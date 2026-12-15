# -*- coding: utf-8 -*-
"""AW Endurance LAB · Cloud — visualizador na nuvem (lê o Supabase).

Deploy: Streamlit Community Cloud. Secrets necessários (Settings → Secrets):
  DB_URL = "postgresql://postgres:...@db.xxxx.supabase.co:5432/postgres"
  APP_PASSWORD = "escolha-uma-senha-forte"
"""
import os, json, string, datetime as dt
import pandas as pd
import altair as alt
import streamlit as st


# ---------- tema: painel esportivo (preto de prova, cor por domínio) ----------
# laranja = carga/km · verde = recuperação · azul = sono/base · vermelho = falta
COR=dict(carga="#ee6c4d", recup="#37b87f", sono="#3f8ea0", alerta="#cf4a5a", ouro="#f2a541")
DARK=dict(
  bg=("radial-gradient(1000px 620px at 88% -12%, rgba(238,108,77,.10), transparent 62%),"
      "radial-gradient(900px 560px at -6% 108%, rgba(63,142,160,.13), transparent 60%),"
      "linear-gradient(180deg,#0a2026,#07171d)"),
  text="#eaf3f4", mut="#8fa6ad", line="#163a44",
  hero="#0c262e",
  metric="#0d2931",
  card="#0c262e",
  gbrd="#1c4450", hovbg="rgba(255,255,255,.05)",
  inbg="#0e2c34", th="#0b242c", talt="rgba(255,255,255,.025)",
  chiptx="#f2a541", ax="#8fa6ad", grid="#11333c", val="#c9d6d9", shc="4,19,26")
P=DARK
_CSS=string.Template("""
@import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;1,700&family=Inter:wght@400;600;800&display=swap');
#MainMenu,[data-testid="stToolbarActions"],[data-testid="stAppDeployButton"],[data-testid="stDecoration"],footer{display:none!important}
header[data-testid="stHeader"]{display:none!important}
[data-testid="stSidebar"]{display:none!important}
.stApp{background:$bg}
.stApp,.stMarkdown,.stMarkdown *,p,label,[data-testid="stMetricLabel"] *{
  color:$text;font-family:Inter,"Avenir Next",system-ui,sans-serif}
h1,h2,h3{color:$text;font-family:"Barlow Condensed",Inter,sans-serif}
.block-container{padding-top:.9rem;max-width:1280px}
[data-testid="stWidgetLabel"] p{color:$mut!important;font-size:.72rem!important;
  text-transform:uppercase;letter-spacing:.08em;font-weight:600}
[data-baseweb="select"]>div{background:$inbg!important;border-color:$gbrd!important;border-radius:10px!important}
[data-baseweb="select"] div,[data-baseweb="select"] span{color:$text!important}
[data-baseweb="popover"] [role="listbox"]{background:$inbg!important}
[data-baseweb="popover"] li,[data-baseweb="popover"] li *{background:transparent!important;color:$text!important}
.stTextInput input{background:$inbg!important;color:$text!important;border-color:$gbrd!important;border-radius:10px!important}
.hero{background:$hero;border:1px solid $gbrd;border-radius:16px;padding:14px 20px 12px;margin:0 0 14px}
.hero .kick{display:inline-block;color:#ee6c4d;font-weight:800;letter-spacing:.18em;font-size:.62rem;
  text-transform:uppercase;margin-bottom:2px}
.hero h1{margin:0;font-size:2.3rem;line-height:1;letter-spacing:.02em;text-transform:uppercase;
  font-family:"Barlow Condensed",sans-serif;font-weight:700;font-style:italic}
.hero .sub{color:$mut;font-size:.84rem;margin-top:3px}
[data-testid="stMetric"]{background:$metric;border:1px solid $gbrd;border-radius:14px;
  padding:12px 15px 9px;position:relative;overflow:hidden}
[data-testid="stMetric"]:before{content:"";position:absolute;left:0;bottom:0;height:3px;width:100%;
  background:linear-gradient(90deg,#ee6c4d,#f2a541)}
[data-testid="stMetricLabel"] p{color:$mut!important;font-size:.6rem;font-weight:700;
  text-transform:uppercase;letter-spacing:.1em}
[data-testid="stMetricValue"]{font-family:"Barlow Condensed",sans-serif;font-weight:700;
  font-size:2.1rem;line-height:1.05;font-variant-numeric:tabular-nums;color:$text}
[role="radiogroup"]{gap:4px}
[role="radiogroup"] label{padding:7px 13px;border-radius:999px;border:1px solid $gbrd;background:$card}
[role="radiogroup"] label>div:first-child{display:none}
[role="radiogroup"] label p{font-weight:600;font-size:.86rem}
[role="radiogroup"] label:has(input:checked){background:#ee6c4d;border-color:#ee6c4d}
[role="radiogroup"] label:has(input:checked) p{color:#ffffff!important;font-weight:800}
.sect{font-weight:800;font-size:.82rem;margin:.6rem 0 .5rem;display:flex;align-items:center;gap:8px;
  text-transform:uppercase;letter-spacing:.12em;color:$mut}
.sect:before{content:"";width:14px;height:3px;background:linear-gradient(90deg,#ee6c4d,#f2a541)}
.tblwrap{max-height:460px;overflow:auto;border:1px solid $gbrd;border-radius:12px;background:$card}
table.tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:.84rem}
table.tbl th{position:sticky;top:0;background:$th;color:$mut;text-align:left;padding:9px 11px;font-weight:700;
  font-size:.62rem;text-transform:uppercase;letter-spacing:.08em;border-bottom:1px solid $gbrd;z-index:1}
table.tbl td{padding:7px 11px;border-bottom:1px solid $line;white-space:nowrap;font-variant-numeric:tabular-nums}
table.tbl tr:nth-child(even) td{background:$talt}
table.tbl td.num,table.tbl th.num{text-align:right}
.tick{font-family:ui-monospace,Menlo,monospace;font-size:.66rem;letter-spacing:.06em;color:$mut;
  text-transform:uppercase;display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:7px 14px;
  border:1px solid $gbrd;border-radius:10px;background:$card;margin:2px 0 12px;font-variant-numeric:tabular-nums}
.tick b{color:$chiptx;font-weight:600}
.ringrow{display:flex;gap:14px;align-items:center;background:$card;border:1px solid $gbrd;
  border-radius:14px;padding:10px 14px}
.ringlab{font-size:.6rem;color:$mut;text-transform:uppercase;letter-spacing:.1em;font-weight:700}
.ringval{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:1.5rem;line-height:1.1}
.logo svg{display:block}
.hrvg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin:4px 0 8px}
.hrvc{background:$card;border:1px solid $gbrd;border-radius:14px;padding:14px 16px 12px;display:flex;flex-direction:column;gap:8px}
.hrvc.alerta{border-color:rgba(207,74,90,.55)}
.hrvc .top{display:flex;align-items:center;gap:10px}
.hrvc .top img,.hrvc .top .mono{width:34px;height:34px;border-radius:50%;object-fit:cover;flex:none;border:2px solid #f2a541}
.hrvc .top .mono{display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#f2a541,#ee8c3d);color:#0e2a33;font-size:.85rem;font-weight:800}
.hrvc .nm{font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:1.35rem;line-height:1;letter-spacing:.02em;color:$text}
.hrvc .upd{font-size:11px;color:$mut;margin-top:3px}
.hrvc .tag{margin-left:auto;font-size:11px;font-weight:600;padding:3px 8px;border-radius:999px;border:1px solid $gbrd;color:$mut;white-space:nowrap}
.hrvc .tag.alerta{color:#cf4a5a;border-color:rgba(207,74,90,.5)}
.hrvc .tag.ok{color:#37b87f;border-color:rgba(55,184,127,.45)}
.hrvc .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.hrvc .kp b{display:block;font-family:"Barlow Condensed",sans-serif;font-weight:700;font-size:1.45rem;line-height:1;color:$text;font-variant-numeric:tabular-nums}
.hrvc .kp small{display:block;font-size:10px;color:$mut;margin-top:3px;text-transform:uppercase;letter-spacing:.08em}
.hrvc .lg{font-size:10.5px;color:$mut;margin-top:2px}
.hrvc svg.ch{width:100%;height:auto;display:block;overflow:visible}
.hrvc svg .tip{display:none;pointer-events:none}.hrvc svg .pt:hover .tip{display:block}
.hrvc svg .pt:hover circle:first-child{r:4}
.hrvc svg .tip rect{fill:$text;opacity:.96}.hrvc svg .tip text{font:500 8.5px ui-monospace,Menlo,monospace;fill:$card}
.hrvc svg text.ax{font:500 8px ui-monospace,Menlo,monospace}
.hrvc .pr{display:flex;gap:3px}
.hrvc .pr i{flex:1;height:12px;border-radius:3px;display:block}
.hrvc .msg{font-size:.8rem;color:$text;line-height:1.35;margin-top:2px}
.hrvc .aux{font-size:11px;color:$mut}
/* caixinha da prévia na altura do título do treino, mesmo com o treino aberto */
[class*="st-key-mt_linha_s"] [data-testid="stColumn"]:first-child{padding-top:11px}
/* celular: grades de 2 colunas no gerador e a caixinha da prévia na mesma linha do treino */
@media (max-width:640px){
  .block-container{padding-left:.8rem;padding-right:.8rem}
  .hero{padding:12px 14px 10px}
  .hero h1{font-size:1.75rem}
  [class*="st-key-mt_grade"] [data-testid="stHorizontalBlock"]{flex-wrap:wrap!important;gap:.6rem!important}
  [class*="st-key-mt_grade"] [data-testid="stColumn"]{min-width:calc(50% - .3rem)!important;flex:1 1 calc(50% - .3rem)!important;width:auto!important}
  [class*="st-key-mt_linha"] [data-testid="stHorizontalBlock"]{flex-wrap:nowrap!important;gap:.5rem!important}
  [class*="st-key-mt_linha"] [data-testid="stColumn"]{min-width:0!important}
  [class*="st-key-mt_linha"] [data-testid="stColumn"]:first-child{flex:0 0 auto!important;width:auto!important}
}
""")
st.markdown("<style>"+_CSS.substitute(P)+"</style>", unsafe_allow_html=True)

def _icone_aba(pasta_png):
    """Logo do Lab na aba do navegador. O page_icon do Streamlit vira arquivo de mídia da
    sessão e some (erro 500) quando a sessão é renovada com a aba aberta; aqui o ícone vai
    embutido na página (data URI) e um vigia recoloca se alguém trocar."""
    import base64, json as _json
    import streamlit.components.v1 as _c
    try:
        ico=base64.b64encode(open(os.path.join(pasta_png,"favicon.png"),"rb").read()).decode()
        app=base64.b64encode(open(os.path.join(pasta_png,"icon.png"),"rb").read()).decode()
    except Exception:
        return
    js=("(function(){var I='data:image/png;base64,%s',A='data:image/png;base64,%s',d=document;"
        "function f(){var ls=d.querySelectorAll('link[rel~=\"icon\"]');"
        "if(!ls.length){var l=d.createElement('link');l.rel='icon';d.head.appendChild(l);ls=[l];}"
        "ls.forEach(function(l){if(l.href!==I){l.type='image/png';l.href=I;}});"
        "d.querySelectorAll('link[rel=\"apple-touch-icon\"]').forEach(function(l){if(l.href!==A)l.href=A;});}"
        "f();new MutationObserver(f).observe(d.head,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});})();"
        % (ico, app))
    # o script entra no documento do app (e no de fora, na nuvem) para seguir vivo entre reruns
    _c.html("<script>(function(){var c=%s;[window.parent,window.top].forEach(function(W){try{"
            "var d=W.document;if(d.getElementById('lab-icone'))return;var s=d.createElement('script');"
            "s.id='lab-icone';s.textContent=c;d.head.appendChild(s);}catch(e){}});})();</script>"
            % _json.dumps(js), height=0)
_icone_aba(os.path.join(os.path.dirname(os.path.abspath(__file__)),"painel","assets","png"))
def hero(t, sub="", kick=""):
    k=f'<div class="kick">{kick}</div>' if kick else ""
    s=f'<div class="sub">{sub}</div>' if sub else ""
    st.markdown(f'<div class="hero">{k}<h1>{t}</h1>{s}</div>', unsafe_allow_html=True)

def sect(t): st.markdown(f'<div class="sect">{t}</div>', unsafe_allow_html=True)

def ring(pct, cor, valor, rotulo, sub=""):
    """Anel de progresso estilo relógio esportivo. pct em 0..1."""
    pct=max(0.0, min(1.0, pct or 0)); r=30; c=2*3.14159*r
    svg=(f'<svg width="76" height="76" viewBox="0 0 76 76">'
         f'<circle cx="38" cy="38" r="{r}" fill="none" stroke="{P["grid"]}" stroke-width="7"/>'
         f'<circle cx="38" cy="38" r="{r}" fill="none" stroke="{cor}" stroke-width="7" '
         f'stroke-linecap="round" stroke-dasharray="{c*pct:.1f} {c:.1f}" '
         f'transform="rotate(-90 38 38)"/>'
         f'<text x="38" y="44" text-anchor="middle" fill="{P["text"]}" font-size="17" '
         f'font-weight="700" font-family="Barlow Condensed,sans-serif">{pct*100:.0f}%</text></svg>')
    sub=f'<div class="ringlab" style="color:{P["mut"]};text-transform:none;letter-spacing:0">{sub}</div>' if sub else ""
    st.markdown(f'<div class="ringrow">{svg}<div><div class="ringlab">{rotulo}</div>'
                f'<div class="ringval" style="color:{cor}">{valor}</div>{sub}</div></div>',
                unsafe_allow_html=True)

def html_table(df, num=()):
    import html as _h
    num=set(num)
    head="".join(f'<th class="{"num" if c in num else ""}">{_h.escape(str(c))}</th>' for c in df.columns)
    rows=""
    for _,r in df.iterrows():
        tds="".join(f'<td class="{"num" if c in num else ""}">'
                    f'{"" if pd.isna(r[c]) else _h.escape(str(r[c]))}</td>' for c in df.columns)
        rows+=f"<tr>{tds}</tr>"
    st.markdown(f'<div class="tblwrap"><table class="tbl"><thead><tr>{head}</tr></thead>'
                f'<tbody>{rows}</tbody></table></div>', unsafe_allow_html=True)

LOGO=('<svg viewBox="-19.41 0 269.41 60" width="180" xmlns="http://www.w3.org/2000/svg" '
      'font-family="Avenir Next,Helvetica,Arial,sans-serif">'
      '<path d="M-7.527000000000006 17.388H2.3399999999999928L13.103999999999996 45.0H3.002999999999993L1.5599999999999952 40.944H-7.215000000000005L-8.580000000000005 45.0H-18.408000000000005ZM-2.7300000000000058 27.021 -4.992000000000006 33.846000000000004H-0.507000000000005Z M26.898999999999994 45.0H17.538999999999994L10.011999999999993 17.388H19.839999999999993L22.803999999999995 32.91H22.959999999999994L26.157999999999994 17.388H35.86899999999999L39.33999999999999 32.91H39.495999999999995L42.498999999999995 17.388H52.01499999999999L44.331999999999994 45.0H34.971999999999994L31.071999999999992 29.4H30.915999999999993Z" fill="#eaf3f4"/>'
      '<rect x="64" y="12" width="3.4" height="39" rx="1.7" fill="#ee6c4d"/>'
      '<text x="80" y="31" font-size="12.5" font-weight="700" fill="#eaf3f4" letter-spacing="4">ENDURANCE</text>'
      '<text x="80" y="49" font-size="12.5" font-weight="800" fill="#d98a1f" letter-spacing="4">LAB</text></svg>')

# ---------- PWA: instalável na tela inicial (ícone, tela cheia, splash) ----------
def _instala_pwa():
    try:
        from pwa_assets import ICON_180, MANIFEST_B64
    except Exception:
        return
    import streamlit.components.v1 as _c
    _c.html(f"""<script>
(function() {{
  try {{
    var W = window.top || window.parent;
    var d = W.document;
    if (d.getElementById('aslab-pwa')) return;
    var mark = d.createElement('meta'); mark.id='aslab-pwa'; d.head.appendChild(mark);
    function meta(n, c, prop) {{
      var m = d.createElement('meta');
      m.setAttribute(prop ? 'property' : 'name', n); m.setAttribute('content', c);
      d.head.appendChild(m);
    }}
    function link(rel, href, extra) {{
      var l = d.createElement('link'); l.rel = rel; l.href = href;
      if (extra) Object.keys(extra).forEach(function(k) {{ l.setAttribute(k, extra[k]); }});
      d.head.appendChild(l);
    }}
    // remove as tags padrão do Streamlit (o navegador usa a PRIMEIRA de cada tipo)
    ['link[rel="manifest"]','meta[name="theme-color"]','link[rel="apple-touch-icon"]']
      .forEach(function(sel) {{ d.querySelectorAll(sel).forEach(function(el) {{ el.remove(); }}); }});
    link('manifest', 'data:application/json;base64,{MANIFEST_B64}');
    link('apple-touch-icon', 'data:image/png;base64,{ICON_180}', {{sizes: '180x180'}});
    meta('apple-mobile-web-app-capable', 'yes');
    meta('mobile-web-app-capable', 'yes');
    meta('apple-mobile-web-app-status-bar-style', 'black-translucent');
    meta('apple-mobile-web-app-title', 'AW Endurance LAB');
    meta('theme-color', '#0a2026');
    d.title = 'AW Endurance LAB';
    // guarda o evento de instalação (Android/desktop) p/ o botão "Instalar"
    W.addEventListener('beforeinstallprompt', function(e) {{
      e.preventDefault(); W.__aslabInstall = e;
    }});
  }} catch (e) {{}}
}})();
</script>""", height=0)

_instala_pwa()

# ---------- senha ----------
def _sec(k):
    try: return st.secrets.get(k)
    except Exception: return None

def _tok(pw):
    import hashlib
    return hashlib.sha256(("aslab|"+pw).encode()).hexdigest()[:20]

def _lembrar(tok):
    """Grava a chave num cookie de 1 ano — o próximo acesso entra sozinho."""
    import streamlit.components.v1 as _c
    _c.html(f"""<script>
      try {{
        var W=window.top||window.parent;
        var sec=(W.location.protocol==='https:')?'; Secure':'';
        W.document.cookie='aslab_k={tok}; max-age=31536000; path=/; SameSite=Lax'+sec;
      }} catch(e) {{}}
    </script>""", height=0)

def _gate():
    pw=_sec("APP_PASSWORD") or os.environ.get("APP_PASSWORD")
    if not pw: return True
    tok=_tok(pw)
    try: cookie_ok = st.context.cookies.get("aslab_k")==tok
    except Exception: cookie_ok = False
    if cookie_ok or st.query_params.get("k")==tok or st.session_state.get("auth_ok"):
        st.session_state["auth_ok"]=True
        _lembrar(tok)          # renova o cookie a cada visita
        return True
    st.markdown(f'<div class="logo" style="margin:8vh auto 20px;width:180px">{LOGO}</div>', unsafe_allow_html=True)
    c=st.columns([1,1.2,1])[1]
    with c:
        p=st.text_input("Senha", type="password", label_visibility="collapsed", placeholder="Senha do painel")
        if st.button("Entrar", type="primary", use_container_width=True):
            if p==pw:
                st.session_state["auth_ok"]=True
                st.rerun()
            else: st.error("Senha incorreta.")
    return False
if not _gate(): st.stop()

# ---------- dados ----------
@st.cache_resource
def _conn():
    import psycopg2
    url=_sec("DB_URL") or os.environ.get("DB_URL")
    if not url:
        st.error("⚙️ Falta configurar os Secrets do app (DB_URL e APP_PASSWORD) em share.streamlit.io → Settings → Secrets.")
        st.stop()
    return psycopg2.connect(url)

@st.cache_data(ttl=300, show_spinner=False)
def q(sql, params=()):
    import psycopg2
    for tentativa in (1, 2):
        con=_conn()
        try:
            return pd.read_sql(sql, con, params=params)
        except (psycopg2.InterfaceError, psycopg2.OperationalError):
            # conexão cacheada caiu (ocioso demais, pooler reciclou): abre outra
            _conn.clear()
            if tentativa == 2: raise
        except Exception:
            try: con.rollback()
            except Exception: _conn.clear()
            raise

# ---------- fila de comandos (a nuvem pede, o Mac executa) ----------
def _conn_rw():
    """Conexão própria da fila — a de leitura é cacheada e não pode ser fechada."""
    import psycopg2
    url=_sec("DB_URL") or os.environ.get("DB_URL")
    if not url:
        st.error("⚙️ Falta configurar DB_URL nos Secrets."); st.stop()
    return psycopg2.connect(url, connect_timeout=15)

def enfileirar(tipo, params):
    con=_conn_rw()
    try:
        with con.cursor() as c:
            c.execute("INSERT INTO comandos(tipo, params) VALUES(%s, %s::jsonb) RETURNING id",
                      (tipo, json.dumps(params or {})))
            cid=c.fetchone()[0]
        con.commit(); return cid
    finally:
        con.close()

def cmd(cid):
    """Situação de um comando: (status, resultado)."""
    con=_conn_rw()
    try:
        with con.cursor() as c:
            c.execute("SELECT status, resultado FROM comandos WHERE id=%s", (cid,))
            r=c.fetchone()
        return (r[0], r[1]) if r else ("sumiu", None)
    finally:
        con.close()

def _resultado(cid):
    """Situação de um pedido guardado no link (texto vindo da URL)."""
    try: return cmd(int(cid))
    except Exception: return ("sumiu", None)

def esperar(cid, segundos=240, msg="Mandando para o Mac…"):
    """Aguarda o Mac executar. Uma conexão só, consultando de 2 em 2 segundos."""
    import time
    barra=st.progress(0.0, text=msg)
    con=_conn_rw()
    try:
        for i in range(0, segundos, 2):
            con.rollback()                      # enxerga o que o worker acabou de gravar
            with con.cursor() as c:
                c.execute("SELECT status, resultado FROM comandos WHERE id=%s", (cid,))
                r=c.fetchone()
            stt, res = (r[0], r[1]) if r else ("sumiu", None)
            if stt in ("ok","erro","sumiu"):
                barra.empty(); return stt, res
            barra.progress(min(0.97, i/segundos),
                           text=f'{msg} ({i}s)' if stt=="executando"
                                else f'Na fila do Mac… ({i}s)')
            time.sleep(2)
    finally:
        con.close()
    barra.empty()
    return "esperando", None

MESES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto",
       "setembro","outubro","novembro","dezembro"]
MA=["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"]
WD=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"]
SPORT_PT={"Run":"Corrida","Walk":"Caminhada","Bike":"Bike","MtnBike":"MTB","Swim":"Natação","Strength":"Força"}

def _ax():
    return alt.Axis(labelColor=P["ax"], domainColor=P["line"], tickColor=P["line"], labelAngle=0, title=None)
def _ay():
    return alt.Axis(labelColor=P["ax"], gridColor=P["grid"], domainOpacity=0, tickOpacity=0)

# ---------- header ----------
hd=st.columns([1.5,4.5], vertical_alignment="center")
hd[0].markdown(f'<div class="logo">{LOGO}</div>', unsafe_allow_html=True)
# o painel completo agora é a página principal; aqui fica só o Gerador de Treinos
hd[1].markdown('<a href="./" target="_self" style="color:#ee6c4d;font-weight:700;text-decoration:none">'
               '← Voltar ao painel</a>', unsafe_allow_html=True)
page="🏋️ Montar treino"

try:
    _ls=q("SELECT v FROM sync_meta WHERE k='last_sync'")
    _last=_ls.iloc[0,0] if len(_ls) else "—"
except Exception:
    _last="—"
hoje=dt.date.today()
_sb=q("""SELECT COUNT(DISTINCT t.atleta_id) n, COALESCE(SUM(CASE WHEN t.kind='run' THEN t.dist_km END),0) km
         FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
         WHERE t.date=%s AND t.type='completed'""",(hoje.isoformat(),))
_n,_km=int(_sb.iloc[0,0] or 0), float(_sb.iloc[0,1] or 0)
_ref="hoje"
if _n==0:
    _sb=q("""SELECT COUNT(DISTINCT t.atleta_id) n, COALESCE(SUM(CASE WHEN t.kind='run' THEN t.dist_km END),0) km
             FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
             WHERE t.date=%s AND t.type='completed'""",((hoje-dt.timedelta(days=1)).isoformat(),))
    _n,_km,_ref=int(_sb.iloc[0,0] or 0), float(_sb.iloc[0,1] or 0), "ontem"
st.markdown(f'<div class="tick"><span>●</span><span>{_ref}: <b>{_n}</b> treinaram · <b>{_km:.0f} km</b></span>'
            f'<span>/</span><span>sincronizado: <b>{_last}</b></span></div>', unsafe_allow_html=True)

meses=q("SELECT DISTINCT mes FROM treinos ORDER BY mes DESC")["mes"].tolist()
if not meses: st.info("Sem dados ainda — rode a sincronização no Mac."); st.stop()
mlabel=lambda m: f'{MESES[int(m[5:7])-1].capitalize()} {m[:4]}'
mes=meses[0]          # aqui só fica o Gerador; o seletor de mês era das páginas antigas

# ---------- páginas ----------

# ---------- Liga AS (mesma fórmula do painel local, sobre Postgres) ----------
PESOS={"disciplina":.35,"constancia":.25,"evolucao":.25,"ritmo":.15}
PESOS_CORRIDA={"disciplina":.30,"constancia":.25,"evolucao":.20,"volume":.25}
PESOS_FORCA={"disciplina":.50,"constancia":.50}

def _clamp(v, lo=0.0, hi=100.0): return max(lo, min(hi, v))

@st.cache_data(ttl=600, show_spinner=False)
def liga_cloud(ini_iso, fim_iso, modo, mensal, prev_ini, prev_fim):
    """Ranking do período. mensal=True usa semanas como referência; False = semana única."""
    tr=q("""SELECT t.atleta_id, a.nome, t.date, t.type, t.kind, t.dist_km, t.dur_h, t.was_planned
            FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
            WHERE t.date>=%s AND t.date<=%s""",(ini_iso, fim_iso))
    if not len(tr): return []
    pv=q("""SELECT atleta_id, SUM(dist_km) km, SUM(dur_h) h FROM treinos
            WHERE date>=%s AND date<%s AND type='completed' AND kind='run'
              AND dist_km>=3 AND dur_h>0 GROUP BY atleta_id""",(prev_ini, prev_fim))
    prev={r["atleta_id"]:(r["km"], r["h"]) for _,r in pv.iterrows()} if len(pv) else {}
    ini=dt.date.fromisoformat(ini_iso); fim=dt.date.fromisoformat(fim_iso)
    n_sem=len({(ini+dt.timedelta(days=i)-dt.timedelta(days=(ini+dt.timedelta(days=i)).weekday())).isoformat()
               for i in range((fim-ini).days+1)}) if mensal else None
    alvo={"corrida":"run","forca":"strength"}.get(modo)
    min_sess=(6 if modo=="geral" else 4) if mensal else (3 if modo=="geral" else 2)
    min_plan=4 if (mensal and modo=="geral") else 2
    rows=[]
    for aid, g in tr.groupby("atleta_id"):
        nome=g["nome"].iloc[0]
        comp=g[(g["type"]=="completed") & ((g["kind"]==alvo) if alvo else True)]
        if not len(comp): continue
        plan=g[(g["type"]=="planned") & ((g["kind"]==alvo) if alvo else True)]
        done_pl=int(comp["was_planned"].fillna(0).sum())
        tot_plan=len(plan)+done_pl
        disciplina=(done_pl/tot_plan*100) if tot_plan>=min_plan else None
        dts=[dt.date.fromisoformat(str(x)[:10]) for x in comp["date"]]
        if mensal:
            por={}
            for d0 in dts:
                k=(d0-dt.timedelta(days=d0.weekday())).isoformat(); por[k]=por.get(k,0)+1
            mn=2 if modo=="forca" else 3
            constancia=sum(1 for v in por.values() if v>=mn)/n_sem*100
            grupos=len(por)
        else:
            dias=len(set(dts)); alvo_d=3 if modo=="forca" else 5
            constancia=_clamp(dias/alvo_d*100); grupos=dias
        runs=comp[comp["kind"]=="run"]
        km_run=float(runs["dist_km"].fillna(0).sum())
        val=runs[(runs["dist_km"]>=3) & (runs["dur_h"]>0)]
        pace=(float(val["dur_h"].sum())*60/float(val["dist_km"].sum())) if len(val) and val["dist_km"].sum()>0 else None
        evol=None
        if pace and aid in prev:
            pk, ph = prev[aid]
            if pk and pk>(20 if mensal else 10) and ph:
                pp=float(ph)*60/float(pk)
                evol=_clamp(50+(pp-pace)/pp*100*25)
        rows.append({"id":aid,"name":nome,"sess":len(comp),"km":round(km_run),
                     "km_sem":round(km_run/n_sem,1) if mensal else round(km_run,1),
                     "pace":pace,"disciplina":disciplina,"constancia":constancia,
                     "evolucao":evol,"ritmo":None,"volume":None,
                     "qualificado":len(comp)>=min_sess and (grupos>=2 if mensal else True)})
    pesos={"forca":PESOS_FORCA,"corrida":PESOS_CORRIDA}.get(modo, PESOS)
    if modo=="corrida":
        cv=sorted([r for r in rows if (r["km_sem"] or 0)>0], key=lambda r:-r["km_sem"])
        for i,r in enumerate(cv): r["volume"]=_clamp((1-i/max(len(cv)-1,1))*100)
    elif modo!="forca":
        cp=sorted([r for r in rows if r["pace"]], key=lambda r:r["pace"])
        for i,r in enumerate(cp): r["ritmo"]=_clamp((1-i/max(len(cp)-1,1))*100)
    for r in rows:
        num=den=0.0
        for k,w in pesos.items():
            if r.get(k) is not None: num+=r[k]*w; den+=w
        r["total"]=round(num/den,1) if den else 0.0
    rows.sort(key=lambda r:(-int(r["qualificado"]), -r["total"], -r["sess"], r["name"].lower()))
    return rows

def page_liga_cloud(mes):
    hero("Liga AS", "Competição de comprometimento — disciplina vale mais que velocidade", "🏆 Ranking")
    c0=st.columns([1.6,2.2,2.2])
    per=c0[0].radio("Período",["🗓️ Semanal","📆 Mensal"],horizontal=True,label_visibility="collapsed",key="lg_per")
    mod=c0[2].radio("Modalidade",["🏅 Geral","🏃 Corrida","🏋️ Força"],horizontal=True,
                    label_visibility="collapsed",key="lg_mod")
    modo={"🏅 Geral":"geral","🏃 Corrida":"corrida","🏋️ Força":"forca"}[mod]
    mon=hoje-dt.timedelta(days=hoje.weekday())
    if per.startswith("🗓️"):
        wops=[mon-dt.timedelta(days=7*i) for i in range(8)]
        wl=lambda w:f'{w.strftime("%d/%m")} – {(w+dt.timedelta(days=6)).strftime("%d/%m")}'+(" · atual" if w==mon else "")
        wk=c0[1].selectbox("Semana",wops,format_func=wl,key="lg_wk",label_visibility="collapsed")
        ini=wk; fim=min(wk+dt.timedelta(days=6),hoje); mensal=False
        prev=((ini-dt.timedelta(days=28)).isoformat(), ini.isoformat())
        rot=f"Semana {wl(wk)}"; cnome="📅 Presença"
    else:
        y,m=map(int,mes.split("-"))
        import calendar as _cal
        ini=dt.date(y,m,1); fim=min(dt.date(y,m,_cal.monthrange(y,m)[1]),hoje); mensal=True
        p0=(ini-dt.timedelta(days=62)).replace(day=1)
        prev=(p0.isoformat(), ini.isoformat())
        rot=mlabel(mes); cnome="📅 Constância"
    if fim<ini: st.info("Período ainda não começou."); return
    rows=liga_cloud(ini.isoformat(), fim.isoformat(), modo, mensal, prev[0], prev[1])
    if not rows: st.info("Sem treinos neste período ainda."); return
    qf=[r for r in rows if r["qualificado"]]; nq=[r for r in rows if not r["qualificado"]]
    if len(qf)>=3:
        med=["🥇","🥈","🥉"]; pc=st.columns(3)
        for pos,col in zip([0,1,2],[pc[1],pc[0],pc[2]]):
            r=qf[pos]
            extra=(f'{r["km_sem"]} km/sem' if modo=="corrida" else f'{r["km"]} km')
            col.markdown(f'''<div style="text-align:center;padding:{"24px" if pos==0 else "16px"} 10px;
              background:{P["metric"]};border:1px solid {"rgba(242,165,65,.5)" if pos==0 else P["gbrd"]};
              border-radius:18px;{"box-shadow:0 0 22px rgba(242,165,65,.15);" if pos==0 else ""}">
              <div style="font-size:{"2.2rem" if pos==0 else "1.6rem"}">{med[pos]}</div>
              <div style="font-weight:800;font-size:{"1.05rem" if pos==0 else ".95rem"}">{r["name"]}</div>
              <div style="font-size:{"1.9rem" if pos==0 else "1.4rem"};font-weight:800;color:#f2a541">{r["total"]:.1f}</div>
              <div style="font-size:.66rem;color:{P["mut"]};text-transform:uppercase">{r["sess"]} treinos · {extra}</div>
              </div>''', unsafe_allow_html=True)
    def _lead(k,emoji,nome_p):
        cand=[r for r in qf if r.get(k) is not None]
        if not cand: return f"{emoji} {nome_p}: –"
        b=max(cand,key=lambda r:r[k])
        return f'{emoji} **{nome_p}**: {b["name"].split()[0]} ({b[k]:.0f})'
    leads=[_lead("disciplina","🎯","Disciplina"), _lead("constancia","",cnome)]
    if modo=="corrida": leads+=[_lead("evolucao","📈","Evolução"), _lead("volume","📏","Volume")]
    elif modo!="forca": leads+=[_lead("evolucao","📈","Evolução"), _lead("ritmo","⚡","Ritmo")]
    st.markdown(" &nbsp;·&nbsp; ".join(leads))
    st.divider()
    sect(f"Classificação · {rot} · {len(qf)} qualificados")
    _f=lambda v: f"{v:.0f}" if v is not None else "–"
    def _pace(v):
        if not v: return "–"
        mi=int(v); se=int(round((v-mi)*60))
        if se==60: mi+=1; se=0
        return f"{mi}:{se:02d}"
    if modo=="forca":
        df=pd.DataFrame([{"#":i+1,"Atleta":r["name"],"Total":f'{r["total"]:.1f}',
            "🎯 Disc.":_f(r["disciplina"]),cnome:_f(r["constancia"]),"Sessões":r["sess"]} for i,r in enumerate(qf)])
        html_table(df, num={"#","Total","🎯 Disc.",cnome,"Sessões"})
    elif modo=="corrida":
        kl="Km/sem" if mensal else "Km"
        df=pd.DataFrame([{"#":i+1,"Atleta":r["name"],"Total":f'{r["total"]:.1f}',
            "🎯 Disc.":_f(r["disciplina"]),cnome:_f(r["constancia"]),"📈 Evol.":_f(r["evolucao"]),
            "📏 Volume":_f(r["volume"]),kl:f'{r["km_sem"]:.1f}',"Treinos":r["sess"],
            "Pace":_pace(r["pace"])} for i,r in enumerate(qf)])
        html_table(df, num={"#","Total","🎯 Disc.",cnome,"📈 Evol.","📏 Volume",kl,"Treinos","Pace"})
    else:
        df=pd.DataFrame([{"#":i+1,"Atleta":r["name"],"Total":f'{r["total"]:.1f}',
            "🎯 Disc.":_f(r["disciplina"]),cnome:_f(r["constancia"]),"📈 Evol.":_f(r["evolucao"]),
            "⚡ Ritmo":_f(r["ritmo"]),"Treinos":r["sess"],"Km":r["km"],
            "Pace":_pace(r["pace"])} for i,r in enumerate(qf)])
        html_table(df, num={"#","Total","🎯 Disc.",cnome,"📈 Evol.","⚡ Ritmo","Treinos","Km","Pace"})
    if nq:
        with st.expander(f"Ainda não qualificados ({len(nq)})"):
            html_table(pd.DataFrame([{"Atleta":r["name"],"Treinos":r["sess"],"Km":r["km"],
                                      "Total parcial":f'{r["total"]:.1f}'} for r in nq]),
                       num={"Treinos","Km","Total parcial"})
    if modo=="corrida":
        st.caption("**Corrida:** Disciplina 30% · "+cnome.replace("📅 ","")+" 25% · Evolução 20% · **Volume 25% "
                   "(percentil de km por semana)**.")
    elif modo=="forca":
        st.caption("**Força:** Disciplina 50% · "+cnome.replace("📅 ","")+" 50%.")
    else:
        st.caption("**Geral:** Disciplina 35% · "+cnome.replace("📅 ","")+" 25% · Evolução 25% · Ritmo 15%.")


# ---------- HRV da equipe ----------
HRV_VERM="#cf4a5a"; HRV_AMAR="#f2a541"; HRV_VERD="#37b87f"

def hrv_resumo(g, hoje):
    """Baseline/limiar/CV de um atleta a partir da série dos últimos 60 dias."""
    h=g.dropna(subset=["hrv"]).copy()
    if len(h)<5: return None
    h["d"]=pd.to_datetime(h["date"]).dt.date
    jan=h[h["d"]>=hoje-dt.timedelta(days=30)]
    base_src=jan if len(jan)>=7 else h
    base=float(base_src["hrv"].mean()); sd=float(base_src["hrv"].std(ddof=0)) if len(base_src)>2 else 0.0
    limiar=max(0.0, base-sd); cv=(sd/base*100) if base else 0.0
    ult=h.iloc[-1]
    def status(v):
        if v is None or pd.isna(v): return None
        return "verm" if v<limiar else ("amar" if v<base else "verd")
    por_dia={r.d:float(r.hrv) for r in h.itertuples()}
    dias30=[hoje-dt.timedelta(days=i) for i in range(29,-1,-1)]
    s30=[status(por_dia.get(d)) for d in dias30]
    abaixo30=sum(1 for x in s30 if x=="verm"); abaixo7=sum(1 for x in s30[-7:] if x=="verm")
    v7=[por_dia[d] for d in dias30[-7:] if d in por_dia]
    m7=sum(v7)/len(v7) if v7 else None
    alerta=(abaixo7>=2) or (m7 is not None and m7<limiar)
    fc7=g.dropna(subset=["fc_rep"]).tail(7)["fc_rep"].mean() if g["fc_rep"].notna().any() else None
    so7=g.dropna(subset=["sono_h"]).tail(7)["sono_h"].mean() if g["sono_h"].notna().any() else None
    return dict(dia=float(ult["hrv"]), data=ult["d"], base=base, sd=sd, limiar=limiar, cv=cv, m7=m7,
                s30=s30, v30=[por_dia.get(d) for d in dias30], s14=s30[-14:],
                abaixo30=abaixo30, abaixo7=abaixo7, alerta=alerta, fc7=fc7, so7=so7, n=len(h))

def hrv_fmt(v):
    """Valor como o TP mostra: inteiro sem decimal, senão 1 casa."""
    return f"{v:.0f}" if abs(v-round(v))<1e-9 else f"{v:.1f}"

def hrv_chart_svg(r, hoje):
    """Linha dos últimos 30 dias: cada ponto é o valor medido no TP (tooltip com data e valor),
    baseline e limiar tracejados com o valor na ponta."""
    W,H=320,84; padl,padr,padt,padb=6,34,10,10
    vals=[v for v in r["v30"] if v is not None]
    lo=min(vals+[r["limiar"]]); hi=max(vals+[r["base"]])
    if hi-lo<4: hi+=2; lo-=2
    span=hi-lo or 1
    def X(i): return padl+i*(W-padl-padr)/29
    def Y(v): return padt+(hi-v)*(H-padt-padb)/span
    cor={"verm":HRV_VERM,"amar":HRV_AMAR,"verd":HRV_VERD}
    dias=[hoje-dt.timedelta(days=i) for i in range(29,-1,-1)]
    path=""; prev=None; pts=""
    for i,(v,s_) in enumerate(zip(r["v30"],r["s30"])):
        if v is None: prev=None; continue
        x,y=X(i),Y(v)
        path+=("L" if prev is not None else " M")+f"{x:.1f},{y:.1f}"; prev=v
        lab=f'{dias[i].strftime("%d/%m")} · {hrv_fmt(v)} ms'
        tw=len(lab)*5.4+8; tx=min(max(x, tw/2+1), W-tw/2-1)
        rect_y=y-21 if y>24 else y+8
        pts+=(f'<g class="pt"><circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="{cor[s_]}"/>'
              f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="transparent"/>'
              f'<g class="tip"><rect x="{tx-tw/2:.1f}" y="{rect_y:.1f}" width="{tw:.1f}" height="12" rx="3"/>'
              f'<text x="{tx:.1f}" y="{(rect_y+9):.1f}" text-anchor="middle">{lab}</text></g></g>')
    yb,yl=Y(r["base"]),Y(r["limiar"])
    return (f'<svg class="ch" viewBox="0 0 {W} {H}" aria-hidden="true">'
            f'<line x1="{padl}" x2="{W-padr}" y1="{yb:.1f}" y2="{yb:.1f}" stroke="{HRV_VERD}" stroke-width="1" stroke-dasharray="4 3" opacity=".7"/>'
            f'<text class="ax" x="{W-padr+3}" y="{yb+3:.1f}" fill="{HRV_VERD}">{r["base"]:.1f}</text>'
            f'<line x1="{padl}" x2="{W-padr}" y1="{yl:.1f}" y2="{yl:.1f}" stroke="{HRV_VERM}" stroke-width="1" stroke-dasharray="4 3" opacity=".7"/>'
            f'<text class="ax" x="{W-padr+3}" y="{yl+3:.1f}" fill="{HRV_VERM}">{r["limiar"]:.1f}</text>'
            f'<path d="{path}" fill="none" stroke="{P["mut"]}" stroke-width="1.4" opacity=".8"/>{pts}</svg>')

def hrv_card(nome, foto, r):
    import html as _h
    ini="".join(w[0] for w in nome.split()[:2]).upper() or "?"
    avh=(f'<img src="{_h.escape(foto)}" alt="" loading="lazy" '
         f'onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">'
         f'<div class="mono" style="display:none">{ini}</div>' if foto else f'<div class="mono">{ini}</div>')
    cor={"verm":HRV_VERM,"amar":HRV_AMAR,"verd":HRV_VERD,None:P["grid"]}
    _d14=[dt.date.today()-dt.timedelta(days=i) for i in range(13,-1,-1)]
    pr="".join(f'<i style="background:{cor[x]}" title="{d.strftime("%d/%m")} · {hrv_fmt(v)+" ms" if v is not None else "sem medição"}"></i>'
               for d,x,v in zip(_d14, r["s14"], r["v30"][-14:]))
    dias_sem=(dt.date.today()-r["data"]).days
    upd=f'Última atualização: {r["data"].strftime("%d/%m/%Y")}'+(f' · há {dias_sem}d' if dias_sem>1 else '')
    if r["alerta"]: tag='<span class="tag alerta">Alerta</span>'
    elif r["abaixo30"]==0: tag='<span class="tag ok">Estável</span>'
    else: tag='<span class="tag">Monitorar</span>'
    n=r["abaixo30"]
    if n==0: msg="<b>Nenhum dia</b> abaixo do limiar nos últimos 30 dias — HRV estável."
    elif r["alerta"]: msg=f"<b>{n} de 30</b> dias abaixo do limiar, <b>{r['abaixo7']}</b> na última semana — conferir carga, sono e sinais de fadiga."
    elif n<=2: msg=f"<b>{n} de 30</b> dias abaixo do limiar nos últimos 30 dias — monitorar evolução."
    elif n<=5: msg=f"<b>{n} de 30</b> dias abaixo do limiar nos últimos 30 dias — padrão intermitente, acompanhar de perto."
    else: msg=f"<b>{n} de 30</b> dias abaixo do limiar nos últimos 30 dias — padrão recorrente, revisar o bloco."
    aux=[]
    if r["fc7"] is not None: aux.append(f'FC repouso {r["fc7"]:.0f} bpm')
    if r["so7"] is not None: aux.append(f'sono {r["so7"]:.1f} h')
    auxh=f'<div class="aux">Média 7d · {" · ".join(aux)}</div>' if aux else ""
    st_=r["s30"][-1]
    cd={"verd":HRV_VERD,"amar":HRV_AMAR,"verm":HRV_VERM}.get(st_, P["mut"])
    return (f'<div class="hrvc{" alerta" if r["alerta"] else ""}">'
            f'<div class="top">{avh}<div><div class="nm">{_h.escape(nome)}</div><div class="upd">{upd}</div></div>{tag}</div>'
            f'<div class="kp"><div><b style="color:{cd}">{hrv_fmt(r["dia"])}<span style="font-size:.8rem"> ms</span></b><small>Dia · {r["data"].strftime("%d/%m")}</small></div>'
            f'<div><b>{r["limiar"]:.1f}<span style="font-size:.8rem"> ms</span></b><small>Limiar</small></div>'
            f'<div><b>{r["base"]:.1f}<span style="font-size:.8rem"> ms</span></b><small>Baseline</small></div>'
            f'<div><b style="color:{HRV_AMAR if r["cv"]>=15 else P["text"]}">{r["cv"]:.1f}%</b><small>CV do HRV</small></div></div>'
            f'<div class="lg">HRV · últimos 30 dias · vermelho abaixo do limiar · amarelo até o baseline · verde dentro do baseline</div>'
            f'{hrv_chart_svg(r, dt.date.today())}'
            f'<div class="lg">Prontidão · últimos 14 dias</div><div class="pr">{pr}</div>'
            f'<div class="msg">{msg}</div>{auxh}</div>')

def page_hrv():
    hero("HRV da Equipe", "Variabilidade da frequência cardíaca de todos os atletas com métricas no TrainingPeaks", "Recuperação")
    b=st.columns([1.6,4.4], vertical_alignment="center")
    if b[0].button("🔄 Atualizar HRV de hoje", key="hrv_refresh"):
        cid=enfileirar("hrv_refresh", {"days": 10})
        stt,res=esperar(cid, 300, "Puxando as métricas de hoje no TrainingPeaks…")
        if stt=="ok": st.success(str(res).strip().splitlines()[-2] if res else "Atualizado."); q.clear(); st.rerun()
        elif stt=="erro": st.error(res)
        else: st.info("Segue rodando no Mac — recarregue em instantes.")
    b[1].caption("HRV, FC de repouso e sono dos últimos 10 dias, incluindo hoje (o Mac precisa estar ligado).")
    df=q("""SELECT m.atleta_id aid, a.nome, a.foto, m.date, m.hrv, m.fc_rep, m.sono_h
            FROM metricas_diarias m LEFT JOIN atletas a ON a.id=m.atleta_id
            WHERE m.date>=%s AND m.date<=%s ORDER BY m.date""",
         ((hoje-dt.timedelta(days=60)).isoformat(), hoje.isoformat()))
    if df.empty or df["hrv"].notna().sum()==0:
        st.info("Nenhuma métrica de HRV sincronizada ainda — rode **Atualizar do TrainingPeaks** em Ações."); return
    res=[]; antigos=[]
    for aid,g in df.groupby("aid", sort=False):
        nome=(g["nome"].dropna().iloc[0] if g["nome"].notna().any() else str(aid))
        foto=(g["foto"].dropna().iloc[0] if g["foto"].notna().any() else "")
        r=hrv_resumo(g, hoje)
        if r is None:
            if g["hrv"].notna().any(): antigos.append((nome, int(g["hrv"].notna().sum())))
            continue
        if (hoje-r["data"]).days>14: antigos.append((nome, r["n"])); continue
        res.append((nome, foto, r))
    n_alerta=sum(1 for _,_,r in res if r["alerta"]); n_hoje=sum(1 for _,_,r in res if (hoje-r["data"]).days<=1)
    cv_med=(sum(r["cv"] for _,_,r in res)/len(res)) if res else 0
    c=st.columns(4)
    c[0].metric("Atletas monitorados", len(res)); c[1].metric("Atualizados 24h", n_hoje)
    c[2].metric("Em alerta", n_alerta); c[3].metric("CV médio do HRV", f"{cv_med:.1f}%")
    f=st.columns([2.2,1.6,1.2], vertical_alignment="bottom")
    busca=f[0].text_input("Buscar atleta", "", key="hrv_busca").strip().lower()
    ordem=f[1].selectbox("Ordenar por", ["Alerta primeiro","Dias abaixo do limiar","Nome","Última atualização"], key="hrv_ordem")
    so_alerta=f[2].checkbox("Só em alerta", key="hrv_so_alerta")
    itens=[x for x in res if (not busca or busca in x[0].lower()) and (not so_alerta or x[2]["alerta"])]
    if ordem=="Nome": itens.sort(key=lambda x: x[0].lower())
    elif ordem=="Dias abaixo do limiar": itens.sort(key=lambda x: (-x[2]["abaixo30"], -x[2]["abaixo7"], x[0].lower()))
    elif ordem=="Última atualização": itens.sort(key=lambda x: (-x[2]["data"].toordinal(), x[0].lower()))
    else: itens.sort(key=lambda x: (not x[2]["alerta"], -x[2]["abaixo7"], -x[2]["abaixo30"], x[0].lower()))
    if not itens: st.caption("Nenhum atleta bate com esse filtro."); return
    st.markdown('<div class="hrvg">'+"".join(hrv_card(n,f_,r) for n,f_,r in itens)+'</div>', unsafe_allow_html=True)
    st.caption("Baseline = média dos últimos 30 dias · limiar = baseline − 1 desvio-padrão · CV = desvio/baseline. "
               "Alerta = 2+ dias abaixo do limiar na última semana ou média 7d abaixo do limiar. "
               "Dados das métricas diárias do TrainingPeaks, sincronizados pelo Mac.")
    if antigos:
        with st.expander(f"Sem HRV recente · {len(antigos)} atleta(s)"):
            html_table(pd.DataFrame([{"Atleta":n,"Dias com HRV (60d)":k} for n,k in sorted(antigos, key=lambda x:(-x[1],x[0].lower()))]), num={"Dias com HRV (60d)"})

if page.startswith("👥"):
    hero("Visão da Equipe", f"{mlabel(mes)} · dados da última sincronização", "Equipe")
    df=q("""SELECT a.nome "Atleta",
              ROUND(SUM(CASE WHEN t.kind='run' AND t.type='completed' THEN t.dist_km ELSE 0 END)) "Km",
              ROUND(SUM(CASE WHEN t.kind='bike' AND t.type='completed' THEN t.dist_km ELSE 0 END)) "Bike km",
              SUM(CASE WHEN t.kind='strength' AND t.type='completed' THEN 1 ELSE 0 END) "Força",
              SUM(CASE WHEN t.type='completed' THEN 1 ELSE 0 END) "Sessões",
              ROUND(AVG(CASE WHEN t.kind='run' AND t.type='completed' THEN t.hr END)) "FC média"
            FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
            WHERE t.mes=%s GROUP BY a.nome HAVING SUM(CASE WHEN t.type='completed' THEN 1 ELSE 0 END)>0
            ORDER BY 2 DESC""",(mes,))
    ont=hoje-dt.timedelta(days=1)
    at=q("""SELECT (SELECT COUNT(*) FROM atletas WHERE ativo=1) total,
                   COUNT(DISTINCT t.atleta_id) trein
            FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
            WHERE t.date=%s AND t.type='completed'""",(ont.isoformat(),)).iloc[0]
    c=st.columns([1.5,1,1,1,1], vertical_alignment="center")
    with c[0]:
        ring((at["trein"] or 0)/max(int(at["total"]) or 1,1), COR["carga"],
             f'{int(at["trein"] or 0)}/{int(at["total"])}', "Treinaram ontem")
    c[1].metric("Atletas", len(df))
    c[2].metric("Km totais", f'{df["Km"].sum():,.0f}'.replace(",","."))
    c[3].metric("Sessões", int(df["Sessões"].sum()))
    c[4].metric("Km bike", f'{df["Bike km"].sum():,.0f}'.replace(",","."))
    busca=st.text_input("Buscar atleta","")
    if busca: df=df[df["Atleta"].str.contains(busca, case=False, na=False)]
    html_table(df, num={"Km","Bike km","Força","Sessões","FC média"})

elif page.startswith("🧑"):
    ath=q("""SELECT DISTINCT a.id, a.nome FROM atletas a
             JOIN treinos t ON t.atleta_id=a.id AND t.mes=%s
             WHERE a.ativo=1 ORDER BY a.nome""",(mes,))
    sel=st.selectbox("Atleta", ath["nome"].tolist())
    aid=ath[ath["nome"]==sel]["id"].iloc[0]
    hero(sel, mlabel(mes), "Atleta")
    with st.expander("Relatório mensal deste atleta"):
        secao_mensal(mes, aid_fixo=aid, nome_fixo=sel, chave=f"atl_mes_{aid}")
    with st.expander("Relatório semanal deste atleta"):
        secao_semanal(aid_fixo=aid, nome_fixo=sel, chave=f"atl_sem_{aid}")
    r=q("""SELECT ROUND(SUM(CASE WHEN kind='run' AND type='completed' THEN dist_km ELSE 0 END)) km,
                  SUM(CASE WHEN type='completed' THEN 1 ELSE 0 END) sess,
                  ROUND(SUM(CASE WHEN type='completed' THEN dur_h ELSE 0 END)::numeric,1) hrs,
                  ROUND(AVG(CASE WHEN kind='run' AND type='completed' THEN hr END)) fc,
                  ROUND(AVG(CASE WHEN kind='run' AND type='completed' THEN cad END)) cad
           FROM treinos WHERE atleta_id=%s AND mes=%s""",(aid,mes)).iloc[0]
    pl=q("""SELECT COUNT(*) FILTER (WHERE type='planned' AND date<=%s) plan,
                   COUNT(*) FILTER (WHERE type='completed') feitos
            FROM treinos WHERE atleta_id=%s AND mes=%s""",
         (hoje.isoformat(), aid, mes)).iloc[0]
    c=st.columns([1.5,1,1,1,1], vertical_alignment="center")
    with c[0]:
        if int(pl["plan"] or 0)>0:
            ade=min(int(pl["feitos"] or 0)/int(pl["plan"]),1.0)
            ring(ade, COR["recup"] if ade>=.8 else (COR["ouro"] if ade>=.5 else COR["alerta"]),
                 f'{int(pl["feitos"] or 0)}/{int(pl["plan"])}', "Aderência no mês")
        else:
            ring(1.0 if int(pl["feitos"] or 0) else 0.0, COR["recup"],
                 f'{int(pl["feitos"] or 0)}', "Treinos no mês", "sem planejados")
    c[1].metric("Corrida", f'{r["km"] or 0:.0f} km')
    c[2].metric("Sessões", int(r["sess"] or 0))
    c[3].metric("Horas", f'{r["hrs"] or 0}')
    c[4].metric("FC média", f'{r["fc"] or 0:.0f}')
    # PMC
    fit=q("""SELECT date, ctl, atl, tsb FROM fitness_diario WHERE atleta_id=%s
             AND date>=%s ORDER BY date""",(aid,(hoje-dt.timedelta(days=90)).isoformat()))
    if len(fit):
        sect("Condição física · 90 dias")
        fit["date"]=pd.to_datetime(fit["date"])
        base=alt.Chart(fit).encode(x=alt.X("date:T", axis=alt.Axis(format="%d/%m", labelColor=P["ax"], grid=False, title=None)))
        a1=base.mark_area(color="rgba(108,158,255,.20)", line={"color":COR["sono"],"strokeWidth":2}).encode(
            y=alt.Y("ctl:Q", axis=_ay(), title=None))
        a2=base.mark_line(color=COR["carga"], strokeWidth=1.5).encode(y="atl:Q")
        a3=base.mark_line(color=COR["recup"], strokeWidth=1.4, strokeDash=[4,3]).encode(
            y=alt.Y("tsb:Q", axis=alt.Axis(labelColor=COR["recup"], grid=False, title=None)))
        st.altair_chart(alt.layer(a1+a2, a3).resolve_scale(y="independent")
                        .properties(height=240, background="rgba(0,0,0,0)").configure_view(strokeWidth=0),
                        use_container_width=True)
    # evolução
    evo=q("""SELECT substr(date,1,7) mo,
               SUM(CASE WHEN kind='run' AND type='completed' THEN dist_km ELSE 0 END) km
             FROM treinos WHERE atleta_id=%s AND date>=%s GROUP BY 1 ORDER BY 1""",
          (aid,(hoje-dt.timedelta(days=365)).isoformat()))
    if len(evo):
        sect("Evolução · km por mês")
        evo["Mês"]=evo["mo"].map(lambda m: f'{MA[int(m[5:7])-1]}/{m[2:4]}')
        ch=(alt.Chart(evo).mark_bar(cornerRadiusTopLeft=4, cornerRadiusTopRight=4, size=26, color=COR["carga"])
            .encode(x=alt.X("Mês:N", sort=None, axis=_ax()), y=alt.Y("km:Q", axis=_ay(), title=None),
                    tooltip=["Mês", alt.Tooltip("km:Q", format=".0f")])
            .properties(height=200, background="rgba(0,0,0,0)").configure_view(strokeWidth=0))
        st.altair_chart(ch, use_container_width=True)
    # recuperação · tendências (VFC / sono / FC repouso)
    _win=st.radio("Janela", [30,60,90], index=1, horizontal=True, format_func=lambda x:f"{x} dias",
                  key="rec_win", label_visibility="collapsed")
    ms=q("""SELECT date, hrv, sono_h, fc_rep FROM metricas_diarias
            WHERE atleta_id=%s AND date>=%s ORDER BY date""",
         (aid,(hoje-dt.timedelta(days=_win)).isoformat()))
    if len(ms) and (ms["hrv"].notna().sum() or ms["sono_h"].notna().sum()):
        sect("🫀 Recuperação · tendências")
        ms["date"]=pd.to_datetime(ms["date"])
        for c in ("hrv","sono_h","fc_rep"):
            ms[c+"_m7"]=ms[c].rolling(7, min_periods=3).mean()
        def _trend(df, col, cor, ref=None, banda=None, fmt=".0f", h=210):
            d=df.dropna(subset=[col])
            if d.empty: return None
            xax=alt.X("date:T", title=None, axis=alt.Axis(format="%d/%m", labelColor=P["ax"], grid=False,
                      tickColor=P["line"], domainColor=P["line"], labelAngle=0, labelFontSize=10))
            yax=alt.Y(f"{col}:Q", title=None, scale=alt.Scale(zero=False), axis=_ay())
            base=alt.Chart(d).encode(x=xax); layers=[]
            if banda:
                layers.append(alt.Chart(pd.DataFrame({"lo":[banda[0]],"hi":[banda[1]]}))
                              .mark_rect(color=cor, opacity=0.08).encode(y="lo:Q", y2="hi:Q"))
            layers.append(base.mark_circle(size=32, color=cor, opacity=0.45).encode(
                y=yax, tooltip=[alt.Tooltip("date:T",title="Dia",format="%d/%m"),
                                alt.Tooltip(f"{col}:Q",format=fmt)]))
            layers.append(base.mark_line(color=cor, strokeWidth=2.6).encode(
                y=alt.Y(f"{col}_m7:Q", scale=alt.Scale(zero=False))))
            if ref is not None:
                layers.append(alt.Chart(pd.DataFrame({"y":[ref]})).mark_rule(
                    color=P["mut"], strokeDash=[4,4], strokeWidth=1.2).encode(y="y:Q"))
            return alt.layer(*layers).properties(height=h, background="rgba(0,0,0,0)").configure_view(strokeWidth=0)
        _hrv=ms["hrv"].dropna(); _sono=ms["sono_h"].dropna()
        _hrv7=ms["hrv_m7"].dropna(); _sono7=ms["sono_h_m7"].dropna()
        kk=st.columns(4)
        if len(_hrv):
            _hb=_hrv.mean(); _hn=_hrv7.iloc[-1] if len(_hrv7) else _hrv.iloc[-1]
            kk[0].metric("VFC · média 7d", f"{_hn:.0f} ms", f"{(_hn-_hb):+.0f} vs sua média ({_hb:.0f})")
            kk[1].metric("VFC · dias", f"{len(_hrv)}")
        if len(_sono):
            _sb=_sono.mean(); _sn=_sono7.iloc[-1] if len(_sono7) else _sono.iloc[-1]
            kk[2].metric("Sono · média 7d", f"{_sn:.1f} h", f"{(_sn-_sb):+.1f} vs sua média ({_sb:.1f})")
            kk[3].metric("Noites < 7h", f"{int((_sono<7).sum())} de {len(_sono)}")
        g=st.columns(2)
        with g[0]:
            st.caption("**VFC (HRV)** — pontos = dia · linha = média 7d · tracejado = sua média · faixa = zona normal")
            if len(_hrv):
                _sd=_hrv.std() if len(_hrv)>3 else 0
                ch=_trend(ms,"hrv",COR["recup"], ref=_hrv.mean(), banda=(_hrv.mean()-_sd,_hrv.mean()+_sd))
                if ch is not None: st.altair_chart(ch, use_container_width=True)
        with g[1]:
            st.caption("**Sono** — pontos = noite · linha = média 7d · tracejado = 7h")
            if len(_sono):
                ch=_trend(ms,"sono_h",COR["sono"], ref=7.0, fmt=".1f")
                if ch is not None: st.altair_chart(ch, use_container_width=True)
        if ms["fc_rep"].notna().sum()>=3:
            st.caption("**FC de repouso** — subir junto com VFC caindo = sinal de fadiga/estresse")
            ch=_trend(ms,"fc_rep",COR["carga"], ref=ms["fc_rep"].mean(), h=160)
            if ch is not None: st.altair_chart(ch, use_container_width=True)
    # treinos do mês
    tt=q("""SELECT date "Data", title "Treino", kind, dist_km, dur_h, hr, cad, tss
            FROM treinos WHERE atleta_id=%s AND mes=%s AND type='completed'
            ORDER BY date DESC""",(aid,mes))
    if len(tt):
        sect("Treinos do mês")
        tt["Tipo"]=tt["kind"].map({"run":"Corrida","bike":"Bike","strength":"Força","walk":"Caminhada","swim":"Natação"}).fillna("Outro")
        tt["Dist."]=tt["dist_km"].map(lambda v: f"{v:.1f}" if v and v>0 else "–")
        tt["Pace"]=[(f"{int(d*60/k)}:{int((d*60/k-int(d*60/k))*60):02d}" if k and k>0 and d else "–")
                    for d,k in zip(tt["dur_h"], tt["dist_km"])]
        tt["Cad."]=tt["cad"].map(lambda v: f"{v:.0f}" if pd.notna(v) else "–")
        tt["FC"]=tt["hr"].map(lambda v: f"{v:.0f}" if pd.notna(v) else "–")
        tt["TSS"]=tt["tss"].map(lambda v: f"{v:.0f}" if v else "–")
        html_table(tt[["Data","Treino","Tipo","Dist.","Pace","Cad.","FC","TSS"]],
                   num={"Dist.","Pace","Cad.","FC","TSS"})

elif page.startswith("🏆"):
    page_liga_cloud(mes)

elif page.startswith("🧭"):
    hero("Periodização", "Planejado × realizado — o ciclo se cria no painel do Mac", "ATP do Lab")
    pl=q("""SELECT p.id, a.nome||' · '||p.nome||' · prova '||p.prova_data lab, p.atleta_id, p.inicio, p.prova_data
            FROM periodizacao p JOIN atletas a ON a.id=p.atleta_id ORDER BY p.prova_data DESC""")
    if not len(pl): st.info("Nenhum ciclo criado ainda."); st.stop()
    sel=st.selectbox("Ciclo", pl["lab"].tolist())
    row=pl[pl["lab"]==sel].iloc[0]
    sem=q("SELECT idx, inicio, fase, km, horas FROM periodizacao_semanas WHERE plano_id=%s ORDER BY idx",(int(row["id"]),))
    real=q("""SELECT date, dist_km FROM treinos WHERE atleta_id=%s AND type='completed'
              AND kind='run' AND date>=%s AND date<=%s""",(row["atleta_id"], row["inicio"], row["prova_data"]))
    rk={}
    for _,x in real.iterrows():
        d0=dt.date.fromisoformat(x["date"]); wk=(d0-dt.timedelta(days=d0.weekday())).isoformat()
        rk[wk]=rk.get(wk,0)+(x["dist_km"] or 0)
    sem["Semana"]=sem["inicio"].map(lambda s: dt.date.fromisoformat(s).strftime("%d/%m"))
    sem["Realizado"]=sem["inicio"].map(lambda s: rk.get(s))
    CORES={"Base":COR["sono"],"Específico":COR["ouro"],"Polimento":COR["recup"],"Prova":COR["carga"],"Recuperação":"#78848F"}
    bars=(alt.Chart(sem).mark_bar(size=20, opacity=.85, cornerRadiusTopLeft=4, cornerRadiusTopRight=4)
          .encode(x=alt.X("Semana:N", sort=None, axis=_ax()), y=alt.Y("km:Q", axis=_ay(), title=None),
                  color=alt.Color("fase:N", scale=alt.Scale(domain=list(CORES), range=list(CORES.values())),
                                  legend=alt.Legend(title=None, orient="top", labelColor=P["text"])),
                  tooltip=["Semana","fase","km","Realizado"]))
    line=(alt.Chart(sem.dropna(subset=["Realizado"])).mark_line(point=True, color="#eaf3f4", strokeWidth=2)
          .encode(x=alt.X("Semana:N", sort=None), y="Realizado:Q"))
    st.altair_chart((bars+line).properties(height=260, background="rgba(0,0,0,0)").configure_view(strokeWidth=0),
                    use_container_width=True)
    sem2=sem[["idx","Semana","fase","km","horas","Realizado"]].rename(
        columns={"idx":"Sem","fase":"Fase","km":"Km","horas":"Horas"})
    html_table(sem2, num={"Sem","Km","Horas","Realizado"})

elif page.startswith("🎯"):
    hero("Provas dos Alunos", "Próxima prova de cada atleta (do banco)", "Competições")
    pv=q("""SELECT a.nome "Atleta", p.nome "Prova", p.date d FROM provas p
            JOIN atletas a ON a.id=p.atleta_id AND a.ativo=1
            WHERE p.date>=%s ORDER BY p.date""",(hoje.isoformat(),))
    if len(pv):
        pv["Data"]=pv["d"].map(lambda s: dt.date.fromisoformat(s).strftime("%d/%m/%y"))
        pv["Faltam"]=pv["d"].map(lambda s: f"{(dt.date.fromisoformat(s)-hoje).days}d")
        html_table(pv[["Atleta","Prova","Data","Faltam"]], num={"Faltam"})
    else:
        st.info("Nenhuma prova futura registrada.")

elif page.startswith("🚨"):
    hero("Treinos Perdidos", "Planejado e não realizado", "Acompanhamento")
    dias=[hoje-dt.timedelta(days=i) for i in range(1,15)]
    dsel=st.selectbox("Dia", dias, format_func=lambda x: f'{WD[x.weekday()]} {x.strftime("%d/%m")}')
    d=dsel.isoformat()
    f=q("""SELECT a.nome "Atleta", string_agg(t.title, ', ') "Treino planejado"
           FROM treinos t JOIN atletas a ON a.id=t.atleta_id AND a.ativo=1
           WHERE t.date=%s AND t.type='planned'
             AND t.atleta_id NOT IN (SELECT atleta_id FROM treinos WHERE date=%s AND type='completed')
           GROUP BY a.nome ORDER BY a.nome""",(d,d))
    st.metric("Faltas no dia", len(f))
    if len(f): html_table(f)
    else: st.success("Ninguém faltou nesse dia. ✅")


# ---------- montar treino (a nuvem enfileira, o Mac publica no TP) ----------
TIPOS=[("","— folga —"),("limiar","Limiar (sem pré-fadiga)"),("limiar_prefadiga","Limiar c/ pré-fadiga"),
       ("escada_limiar","Escada de limiar"),("segundo_limiar","Segundo limiar"),
       ("limiar_vo2","Limiar + VO2"),("vo2max","VO2max"),("ritmo_prova","Ritmo de prova"),
       ("over_under","Over/Under"),("piramide","Pirâmide"),("fartlek","Fartlek"),
       ("longo","Longo"),("longo_continuo","Longo contínuo"),("longo_trocas","Longo com trocas"),
       ("longo_bloco","Longo em bloco"),("progressivo","Progressivo"),
       ("rodagem","Rodagem (varia strides)"),("rodagem_strides","Rodagem c/ strides"),
       ("rodagem_leve","Rodagem sem strides"),
       ("bike_rodagem","🚴 Bike giro Z2"),("bike_intervalado","🚴 Bike intervalado"),
       ("bike_longa","🚴 Bike longa"),
       ("corre_anda","Corre e anda"),("teste_limiar","Teste de limiar 30'"),("forca","Força (academia)"),
       ("forca_inferior","Força · membros inferiores"),("forca_superior","Força · membros superiores"),
       ("forca_empurrar","Força · empurrar"),("forca_puxar","Força · puxar"),("forca_core","Força · core"),
       ("forca_pliometria","Força · pliometria"),("forca_estab_core","Força · estabilidade de core"),
       ("forca_ativ_gluteo","Força · ativação de glúteo"),("forca_ativ_superiores","Força · ativação de membros superiores")]
TIPO_LABEL={v:t for v,t in TIPOS}
DIAS_PT=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"]

def desenho_html(passos, altura=60):
    """Silhueta do treino — mesmas barras que o gerador desenha no Mac."""
    if not passos: return ""
    barras="".join(
        f'<div style="position:absolute;left:{b["x"]*100:.2f}%;'
        f'width:{max(b["w"]*100-0.35,0.4):.2f}%;bottom:0;'
        f'height:{max(b["h"],0.05)*100:.1f}%;border-radius:2px 2px 0 0;'
        f'background:linear-gradient(180deg,#f07a5a,#d9541f);opacity:{.55+.45*b["h"]:.2f}"></div>'
        for b in passos)
    return (f'<div style="position:relative;height:{altura}px;margin:2px 0 10px;'
            f'border-bottom:1px solid rgba(255,255,255,.18)">{barras}</div>')

def _sem_teclado():
    """No celular, seletor de lista fixa abre só a lista, sem subir o teclado.
    A busca por nome continua no atleta e no treino da biblioteca."""
    import streamlit.components.v1 as _c
    _c.html("""<script>
(function(){ try {
  var W=window.parent, d=W.document;
  if (W.__aslabSemTeclado) return; W.__aslabSemTeclado=1;
  function fix(){
    d.querySelectorAll('[data-baseweb="select"] input, [data-testid="stDateInput"] input').forEach(function(i){
      if (i.closest('.st-key-mt_atleta_id, .st-key-fb_treino')) return;
      if (i.getAttribute('inputmode')!=='none') i.setAttribute('inputmode','none');
    });
  }
  fix(); new W.MutationObserver(fix).observe(d.body, {childList:true, subtree:true});
} catch(e) {} })();
</script>""", height=0)

def page_montar():
    _sem_teclado()
    hero("Montar treino", "Bloco estruturado publicado no TrainingPeaks — oculto do atleta",
         "🏋️ Gerador")
    # mesma lista do Gerador do Mac: atletas dos grupos do TP (vem no pacote de dados do painel)
    try:
        _lst=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                         "painel","data","gerador_atletas.json")))["atletas"]
    except Exception:
        _a=q("SELECT id, nome FROM atletas WHERE ativo=1 ORDER BY nome")
        _lst=[{"id":str(r["id"]),"nome":r["nome"],"grupo":""} for _,r in _a.iterrows()]
    if not _lst:
        st.info("Sem atletas sincronizados."); return
    _por_id={x["id"]:x for x in _lst}
    qp=st.query_params
    # o link guarda o atleta e os pedidos feitos ao Mac: se o celular bloquear a tela ou
    # recarregar a página no meio da espera, a tela volta de onde parou
    if "mt_atleta_id" not in st.session_state and qp.get("a") in _por_id:
        st.session_state["mt_atleta_id"]=qp["a"]
    c=st.columns([3,1.4], vertical_alignment="bottom")
    aid=c[0].selectbox("Atleta", [x["id"] for x in _lst], key="mt_atleta_id",
                       format_func=lambda i:(f'{_por_id[i]["nome"]} · {_por_id[i]["grupo"]}'
                                             if _por_id[i].get("grupo") else _por_id[i]["nome"]))
    nome=_por_id[aid]["nome"]
    if qp.get("a")!=aid:                  # trocou de atleta: os pedidos do link eram do anterior
        for k in ("p","v","pub"): qp.pop(k, None)
        qp["a"]=aid
    if qp.get("pub"):
        stt,res=_resultado(qp["pub"])
        if stt=="ok":
            st.success(res); st.session_state.pop("mt_previa", None)
            for k in ("v","pub"): qp.pop(k, None)
        elif stt in ("pendente","executando"):
            st.info("O Mac ainda está publicando os treinos deste atleta.")
            st.button("Ver se terminou", key="mt_ver_pub")
        else:
            if stt=="erro": st.error(res)
            qp.pop("pub", None)
    if c[1].button("Carregar atleta", use_container_width=True):
        cid=enfileirar("perfil", {"athlete_id": aid})
        qp["p"]=str(cid)
        stt,res=esperar(cid, 180, "Lendo o atleta no TrainingPeaks…")
        if stt=="ok":
            st.session_state["mt_perfil"]={"aid":aid, **json.loads(res)}
            st.rerun()
        elif stt!="esperando":
            qp.pop("p", None); st.error(res or "O Mac não respondeu — ele precisa estar ligado.")

    perfil=st.session_state.get("mt_perfil") or {}
    if perfil.get("aid")!=aid:
        perfil={}
        if st.session_state.get("mt_previa"):           # prévia do atleta anterior sai da tela
            st.session_state.pop("mt_previa", None)
        for k in [k for k in st.session_state if k.startswith(("mt_fase_","mt_forca_","mt_s_"))]:
            st.session_state.pop(k, None)
        if qp.get("p"):
            stt,res=_resultado(qp["p"])
            if stt=="ok":
                perfil={"aid":aid, **json.loads(res)}
                st.session_state["mt_perfil"]=perfil
            elif stt in ("pendente","executando"):
                st.info("O Mac ainda está lendo este atleta no TrainingPeaks. Pode sair do app e voltar depois.")
                st.button("Ver se terminou", key="mt_ver_perfil")
                return
            else:
                qp.pop("p", None)
    base_sug=perfil.get("base_sugerida") or {}
    threshold_ms=None
    if not perfil:
        st.info("Carregue o atleta primeiro — é dele que vêm as zonas e a base do bloco.")
        secao_forca_biblioteca(aid, nome)   # força não depende das zonas
        return
    if perfil.get("ancora_pace"):
        st.caption(f'Zonas do TrainingPeaks · limiar {perfil["ancora_pace"]}/km')
    else:
        # sem zonas no TP o gerador precisa de um ritmo de referência
        est=(perfil.get("threshold_estimado") or {}); cad=(perfil.get("threshold_cadastrado") or {})
        ops=[]
        if est.get("ms"): ops.append((f'Estimado pelo histórico · {est.get("pace")}/km', est["ms"]))
        if cad.get("ms"): ops.append((f'Cadastrado no TP · {cad.get("pace")}/km', cad["ms"]))
        ops.append(("Digitar o ritmo", None))
        st.warning("Sem zonas no TrainingPeaks. Escolha o ritmo de limiar do atleta:")
        rot=st.radio("Ritmo de limiar", [o[0] for o in ops], horizontal=True,
                     label_visibility="collapsed")
        threshold_ms=dict(ops)[rot]
        if threshold_ms is None:
            cp=st.columns([1,1,4])
            mm=cp[0].number_input("min/km", 2, 9, 5); ss=cp[1].number_input("seg", 0, 59, 0)
            threshold_ms=1000.0/(mm*60+ss) if (mm*60+ss) else None
            cp[2].markdown(f'<div style="padding-top:28px;color:#8fa6ad">limiar de '
                           f'<b style="color:#eaf3f4">{mm}:{ss:02d}</b>/km</div>',
                           unsafe_allow_html=True)

    seg=dt.date.today()+dt.timedelta(days=(7-dt.date.today().weekday()) % 7 or 7)
    c=st.container(key="mt_grade_ini").columns(3)
    inicio=c[0].date_input("Começa na segunda", seg, format="DD/MM/YYYY")
    nsem=c[1].number_input("Semanas", 1, 12, 4)
    fim=inicio+dt.timedelta(days=int(nsem)*7-1)
    c[2].markdown(f'<div style="padding-top:28px;color:#8fa6ad">até '
                  f'<b style="color:#eaf3f4">{fim:%d/%m}</b></div>', unsafe_allow_html=True)

    sect("Semana padrão")
    st.caption("Vale para todas as semanas do bloco; o volume progride sozinho.")
    dias={}
    grade=st.container(key="mt_grade_dias")
    for lin in (range(0,4),range(4,7)):
        cs=grade.columns(len(list(lin)))
        for j,di in enumerate(lin):
            dias[di]=cs[j].selectbox(DIAS_PT[di], [v for v,_ in TIPOS],
                                     format_func=lambda v: TIPO_LABEL[v],
                                     key=f"mt_d{di}", label_visibility="visible")
    marcados={str(k):v for k,v in dias.items() if v}
    # força no mesmo dia da corrida: segunda sessão do dia, além do que a grade marca
    forca_obj=st.radio("Objetivo da força", ["performance","hipertrofia"], horizontal=True, key="mt_fobj",
                       format_func=lambda v: "Performance esportiva" if v=="performance" else "Hipertrofia",
                       help="Performance mantém as séries pesadas e curtas do corredor. Hipertrofia passa os exercícios "
                            "principais para 4 séries de 10 a 12 repetições. Core, descarga e a sessão da semana de prova não mudam.")
    FORCA_OPC=[v for v,_ in TIPOS if str(v).startswith("forca")]
    forca_dia={}
    with st.expander("Força no mesmo dia da corrida (opcional)"):
        st.caption("Entra como segunda sessão do dia, em todas as semanas do bloco. "
                   "Na véspera de treino-chave a força pesada vira core, e perto da prova ela sai.")
        grade=st.container(key="mt_grade_forca")
        for lin in (range(0,4),range(4,7)):
            cs=grade.columns(len(list(lin)))
            for j,di in enumerate(lin):
                v=cs[j].selectbox(DIAS_PT[di], [""]+FORCA_OPC,
                                  format_func=lambda v: TIPO_LABEL.get(v, v) if v else "sem força extra",
                                  key=f"mt_f{di}")
                if v: forca_dia[str(di)]=v

    # provas do calendário do TP dentro do bloco: A manda no ciclo, B vira ritmo de prova, C vira rodagem
    _pa=st.session_state.get("mt_prova_data")
    _pa_iso=_pa.isoformat() if _pa else None
    _outras=[p for p in (perfil.get("provas") or [])
             if p.get("date") and inicio.isoformat()<=p["date"]<=fim.isoformat() and p["date"]!=_pa_iso]
    provas_bloco=[]
    if _outras:
        sect("Provas no período")
        st.caption("A = prova principal (vai para o campo \"Dia da prova\"). B vira ritmo de prova com ativação na véspera e dois dias leves antes. C vira rodagem no dia.")
        for p in _outras:
            cp=st.columns([1.2,3,1.4], vertical_alignment="center")
            cp[0].markdown(f'<div style="padding-top:8px;font-weight:700">{p["date"][8:10]}/{p["date"][5:7]}</div>', unsafe_allow_html=True)
            km=p.get("km"); kmt=(f' · {"42 km" if km>=40 else "21 km" if km>=19 else f"{km:.0f} km"}' if km else "")
            cp[1].markdown(f'<div style="padding-top:8px">{p["name"]}<span style="color:#8fa6ad">{kmt}{" · TP: "+p["prio"] if p.get("prio") else ""}</span></div>', unsafe_allow_html=True)
            _def="C" if (p.get("prio") or "").upper()=="C" else "B"
            esc=cp[2].selectbox("Prioridade", ["A","B","C","ignorar"], index=["A","B","C","ignorar"].index(_def),
                                key=f'mt_prio_{p["date"]}', label_visibility="collapsed",
                                format_func=lambda v: "ignorar" if v=="ignorar" else f"Prova {v}")
            if esc=="A":
                st.session_state["mt_prova_data"]=dt.date.fromisoformat(p["date"])
                st.session_state["mt_prova_nome"]=p["name"]
                st.session_state.pop(f'mt_prio_{p["date"]}', None)
                st.rerun()
            elif esc!="ignorar":
                provas_bloco.append({"date": p["date"], "name": p["name"], "prio": esc, "km": km})

    with st.expander("Ajustes finos"), st.container(key="mt_grade_ajustes"):
        c=st.columns(4)
        b_longo=c[0].number_input("Longo inicial (km)", 4.0, 45.0,
                                  float(base_sug.get("longo_km") or 12), step=1.0)
        b_limiar=c[1].number_input("Limiar inicial (min)", 4.0, 80.0,
                                   float(base_sug.get("limiar_min") or 20), step=1.0)
        b_vo2=c[2].number_input("VO2 inicial (seg)", 60.0, 1800.0,
                                float(base_sug.get("vo2_seg") or 480), step=30.0)
        b_rod=c[3].number_input("Rodagem inicial (min)", 15.0, 120.0,
                                float(base_sug.get("rodagem_min") or 45), step=5.0)
        c=st.columns(4)
        prog=c[0].number_input("Progressão (%/sem)", 0.0, 25.0, 10.0, step=1.0)
        rec_cada=c[1].number_input("Recuperar a cada", 2, 8, 4)
        rec_corte=c[2].number_input("Corte na recuperação (%)", 10.0, 60.0, 25.0, step=1.0,
                                    help="Semana leve: km de corrida = média das até 3 semanas anteriores menos este corte.")
        sem_rec=st.checkbox("Sem semana de recuperação", key="mt_semrec",
                            help="Nenhuma semana leve no bloco: o volume segue a progressão e a semana leve do plano do Lab repete o volume da anterior.")
        longo_max=c[3].number_input("Teto do longo (km, 0 = sem teto)", 0.0, 60.0, 0.0, step=1.0)
        seguir=st.checkbox("Seguir a periodização do Lab (se o atleta tiver ciclo)",
                           value=bool(perfil.get("periodizacao")))
        c=st.columns(4)
        prova=c[0].selectbox("Objetivo", ["","5k","10k","21k","42k"],
                             format_func=lambda v: v or "—")
        prova_data=c[1].date_input("Dia da prova (opcional)", None, format="DD/MM/YYYY", key="mt_prova_data")
        prova_nome=c[2].text_input("Nome da prova", "", key="mt_prova_nome")
        min_km=c[3].number_input("Piso de km por treino (0 = sem)", 0.0, 30.0, 0.0, step=0.5)
        semana_max=st.number_input("Maior semana do bloco (km, 0 = automático)", 0.0, 200.0, 0.0, step=5.0)
        teste_limiar=st.selectbox("Reteste de limiar", ["auto","nenhum"], format_func=lambda v: "automático (a cada 6 a 8 semanas)" if v=="auto" else "nenhum")

    FASES_PLANO=["Base","Específico","Polimento","Prova"]
    FASES_FORCA=["Adaptação","Base","Força máxima","Acumulação","Pré-competitivo","Competitivo"]
    fases={}
    with st.expander("Fase de cada semana (opcional)"):
        st.caption("Automática = pela posição no bloco e pela periodização do atleta. "
                   "Polimento e Prova cortam o volume e mantêm as sessões de velocidade, mais curtas; "
                   "só a antevéspera (rodagem leve) e a véspera (ativação) da prova mudam. "
                   "A semana leve mira o corte abaixo da média das semanas anteriores.")
        for w in range(1, int(nsem)+1):
            cf=st.container(key=f"mt_linha_fase_{w}").columns([1,2,2], vertical_alignment="center")
            cf[0].markdown(f'<div style="padding-top:26px;font-weight:700">Sem {w}</div>', unsafe_allow_html=True)
            fc_=cf[1].selectbox("Fase", [""]+FASES_PLANO, key=f"mt_fase_{w}",
                                format_func=lambda v: v or "automática")
            ff_=cf[2].selectbox("Força", [""]+FASES_FORCA, key=f"mt_forca_{w}",
                                format_func=lambda v: v or "automática")
            e={}
            if fc_: e["corrida"]=fc_
            if ff_: e["forca"]=ff_
            if e: fases[str(w)]=e

    if st.button("Gerar prévia", type="primary", disabled=not marcados,
                 use_container_width=True):
        payload={"athlete_id": aid, "inicio": inicio.isoformat(), "fim": fim.isoformat(),
                 "semanas_tipos": {str(w): marcados for w in range(1, int(nsem)+1)},
                 "semanas_forca": ({str(w): forca_dia for w in range(1, int(nsem)+1)} if forca_dia else {}),
                 "forca_objetivo": forca_obj,
                 "base": {"longo_km": b_longo, "limiar_min": b_limiar,
                          "vo2_seg": b_vo2, "rodagem_min": b_rod},
                 "progressao_pct": prog, "recup_cada": 0 if sem_rec else int(rec_cada),
                 "sem_recuperacao": bool(sem_rec),
                 "recup_corte_pct": rec_corte,
                 "longo_max_km": longo_max or None,
                 "seguir_periodizacao": bool(seguir),
                 "prova": prova or None,
                 "prova_data": prova_data.isoformat() if prova_data else None,
                 "prova_nome": prova_nome or None,
                 "min_km_treino": min_km or None,
                 "semana_max_km": semana_max or None,
                 "fases": fases or None,
                 "teste_limiar": teste_limiar,
                 "provas": (([{"date": prova_data.isoformat(), "name": prova_nome or "Prova", "prio": "A"}] if prova_data else []) + provas_bloco) or None,
                 "checar_conflitos": True}
        if threshold_ms: payload["threshold_ms"]=threshold_ms
        cid=enfileirar("bloco_previa", {"payload": payload})
        qp["v"]=str(cid)
        stt,res=esperar(cid, 300, "Montando o bloco no Mac…")
        if stt=="ok":
            st.session_state["mt_previa"]={"cid":cid, "aid":aid, "nome":nome,
                                           "d":json.loads(res)}
            st.rerun()
        elif stt=="erro": qp.pop("v", None); st.error(res)
        else: st.warning("Ainda rodando. Abra de novo daqui a pouco — o pedido não se perde.")

    pv=st.session_state.get("mt_previa")
    if (not pv or pv["aid"]!=aid) and qp.get("v"):
        stt,res=_resultado(qp["v"])
        if stt=="ok":
            pv={"cid":int(qp["v"]), "aid":aid, "nome":nome, "d":json.loads(res)}
            st.session_state["mt_previa"]=pv
        elif stt in ("pendente","executando"):
            st.info("O Mac ainda está montando a prévia.")
            st.button("Ver se terminou", key="mt_ver_previa")
        else:
            qp.pop("v", None)
    if not pv or pv["aid"]!=aid:
        secao_forca_biblioteca(aid, nome)
        return
    d=pv["d"]; sess=d.get("sessoes") or []
    sect(f'Prévia · {len(sess)} sessões · {d.get("total_km")} km')
    if d.get("plano_aplicado"): st.caption("Volume ditado pela periodização do Lab. ✅")
    if d.get("pmc") and d["pmc"].get("resumo"): st.caption("🏁 "+d["pmc"]["resumo"])
    if d.get("avisos"):
        with st.expander(f'{len(d["avisos"])} ajuste(s) na sequência dos dias (regras de montagem)'):
            for a_ in d["avisos"]: st.markdown(f"- {a_}")
    st.caption(d.get("origem_zonas") or "")
    escolhidas=[]
    ini0=dt.date.fromisoformat(sess[0]["data"]) if sess else inicio
    ini0-=dt.timedelta(days=ini0.weekday())
    atual=None
    for i_,s0 in enumerate(sess):
        dd=dt.date.fromisoformat(s0["data"])
        wk=(dd-ini0).days//7+1
        if wk!=atual:
            atual=wk
            km_s=sum(x.get("km") or 0 for x in sess
                     if (dt.date.fromisoformat(x["data"])-ini0).days//7+1==wk)
            fase_w=next((x.get("fase") for x in sess if x.get("fase") and not x.get("forca")
                         and (dt.date.fromisoformat(x["data"])-ini0).days//7+1==wk), None)
            st.markdown(f'<div style="margin:16px 0 6px;color:#d98a1f;font-weight:700;'
                        f'font-size:.78rem;letter-spacing:.09em;text-transform:uppercase">'
                        f'Semana {wk} · {km_s:.0f} km{" · "+fase_w if fase_w else ""}</div>', unsafe_allow_html=True)
        cc=st.container(key=f"mt_linha_s{i_}").columns([1,14], vertical_alignment="top")
        # força extra cai no mesmo dia da corrida: a chave leva o índice para não repetir
        if cc[0].checkbox(f'incluir {dd:%d/%m}', True, key=f'mt_s_{s0["data"]}_{i_}',
                          label_visibility="collapsed") and s0["data"] not in escolhidas:
            escolhidas.append(s0["data"])
        with cc[1].expander(f'{WD[dd.weekday()]} {dd:%d/%m} · {s0.get("titulo","")}'
                            f'  ·  {s0.get("km","?")} km'):
            st.markdown(desenho_html(s0.get("desenho")), unsafe_allow_html=True)
            st.caption(f'{s0.get("minutos","?")} min · {s0.get("km","?")} km')
            if s0.get("descricao"):
                st.markdown(f'<div style="white-space:pre-wrap;color:#b9cace;'
                            f'font-size:.83rem;line-height:1.5">{s0["descricao"]}</div>',
                            unsafe_allow_html=True)
    conf=d.get("conflitos") or []
    apagar=[]
    if conf:
        st.warning(f'{len(conf)} treino(s) já existem nessas datas.')
        if st.checkbox("Apagar os treinos que já estão lá antes de publicar"):
            apagar=[c0["id"] for c0 in conf]
    st.caption("Todo treino vai **oculto** do atleta — você libera no TrainingPeaks.")
    if st.button(f'Publicar {len(escolhidas)} treino(s) no TrainingPeaks',
                 type="primary", disabled=not escolhidas, use_container_width=True):
        cid=enfileirar("bloco_publicar", {"athlete_id": aid, "atleta_nome": pv["nome"],
                                          "previa_id": pv["cid"], "dias": escolhidas,
                                          "apagar_ids": apagar})
        qp["pub"]=str(cid)
        stt,res=esperar(cid, 600, "Publicando no TrainingPeaks…")
        if stt=="ok":
            st.success(res); st.session_state.pop("mt_previa", None); q.clear()
            for k in ("v","pub"): qp.pop(k, None)
        elif stt=="erro": qp.pop("pub", None); st.error(res)
        else: st.info("Continua rodando no Mac. Pode fechar o app: ao voltar, o resultado aparece aqui.")
    secao_forca_biblioteca(aid, nome)

def secao_forca_biblioteca(aid, nome):
    """Publica um treino de força das bibliotecas do treinador em qualquer data."""
    sect("Força da biblioteca")
    st.caption("Seus treinos prontos das bibliotecas do TP — publica direto no dia escolhido.")
    bib=st.session_state.get("forca_bib")
    if not bib:
        if st.button("Carregar bibliotecas de força", use_container_width=True):
            cid=enfileirar("forca_bib", {})
            stt,res=esperar(cid, 240, "Buscando suas bibliotecas no Mac…")
            if stt=="ok":
                st.session_state["forca_bib"]=json.loads(res); st.rerun()
            else: st.error(res or "O Mac não respondeu — precisa estar ligado.")
        return
    rotulos={f'[{i["biblioteca"]}] {i["titulo"]}': i for i in bib}
    c=st.columns([3,1.4,1.6], vertical_alignment="bottom")
    esc=c[0].selectbox("Treino", list(rotulos), key="fb_treino")
    data=c[1].date_input("Dia", dt.date.today()+dt.timedelta(days=1),
                         format="DD/MM/YYYY", key="fb_data")
    if c[2].button("Publicar (oculto)", type="primary", use_container_width=True):
        it=rotulos[esc]
        cid=enfileirar("forca_publicar", {"athlete_id": aid, "atleta_nome": nome,
            "chave": it["chave"], "titulo": it["titulo"], "data": data.isoformat()})
        stt,res=esperar(cid, 240, "Publicando no TrainingPeaks…")
        if stt=="ok": st.success(res)
        elif stt=="erro": st.error(res)
        else: st.info("Segue rodando no Mac — confira em ⚙️ Ações.")

# ---------- relatório semanal (gera no Mac, entrega aqui) ----------
def secao_mensal(mes, aid_fixo=None, nome_fixo=None, chave="mensal"):
    """Relatório mensal (PDF) de 1 ou vários atletas dos grupos, gerado no Mac pela fila."""
    import base64
    sect("Relatório mensal")
    meses_op=q("SELECT DISTINCT mes FROM treinos ORDER BY mes DESC")["mes"].tolist() or [mes]
    c=st.columns([1.6,2.6,1.2], vertical_alignment="bottom")
    m_sel=c[0].selectbox("Mês", meses_op, index=meses_op.index(mes) if mes in meses_op else 0,
                         format_func=mlabel, key=f"{chave}_mes")
    if aid_fixo:
        ids=[str(aid_fixo)]; todos=False
        c[1].markdown(f'<div style="padding-bottom:10px;color:#8fa6ad">{nome_fixo}</div>', unsafe_allow_html=True)
    else:
        ath=q("SELECT id, nome FROM atletas WHERE ativo=1 ORDER BY nome")
        nomes=ath["nome"].tolist()
        sel=c[1].multiselect("Atletas", nomes, key=f"{chave}_ath", placeholder="Escolha um ou mais…")
        todos=c[2].checkbox("Todos", key=f"{chave}_todos")
        ids=[str(ath[ath["nome"]==n].iloc[0]["id"]) for n in sel]
    atualizar=st.checkbox("Puxar o mês do TrainingPeaks antes de gerar (demora alguns minutos)", key=f"{chave}_upd")
    n=len(ids) if not todos else "todos os"
    if st.button(f"Gerar mensal · {n} atleta(s)", key=f"{chave}_go", type="primary",
                 disabled=not (todos or ids), use_container_width=True):
        cid=enfileirar("pdfs_mes", {"mes": m_sel, "ids": ids, "todos": bool(todos), "atualizar": bool(atualizar)})
        stt,res=esperar(cid, 1800 if atualizar else 900, "Gerando no Mac…")
        if stt=="ok":
            try: st.session_state[f"{chave}_res"]=json.loads(res)
            except Exception: st.session_state[f"{chave}_res"]={"ok":[], "falhas":[str(res)]}
        elif stt=="erro": st.error(res)
        else: st.info("Continua rodando no Mac. Volte daqui a pouco.")
    r=st.session_state.get(f"{chave}_res")
    if not r: return
    if r.get("ok"): st.success(f'{len(r["ok"])} relatório(s) de {mlabel(r.get("mes", m_sel))} gerado(s).')
    if r.get("pulados"): st.caption("Sem treino no mês (sem PDF): "+", ".join(str(x) for x in r["pulados"][:15]))
    if r.get("falhas"): st.warning("Falhou: "+", ".join(r["falhas"][:10]))
    if r.get("pdf_b64"):
        st.download_button("Baixar o PDF", base64.b64decode(r["pdf_b64"]), file_name=r.get("pdf_nome","mensal.pdf"),
                           mime="application/pdf", key=f"{chave}_dl", use_container_width=True)
    elif r.get("zip"):
        st.caption("Os PDFs e o ZIP ficam na pasta do Mac (saida/<mês>). Para baixar aqui, gere um atleta por vez.")


def secao_semanal(aid_fixo=None, nome_fixo=None, chave="sem"):
    """Gera o PDF semanal de 1 ou vários atletas pela fila; 1 atleta = botão de download."""
    import base64
    sect("Relatório semanal")
    hoje=dt.date.today(); seg=hoje-dt.timedelta(days=hoje.weekday())
    semanas=[seg-dt.timedelta(days=7*i) for i in range(8)]
    def _wl(w): return f'{w:%d/%m} – {w+dt.timedelta(days=6):%d/%m/%Y}'+(" · atual" if w==seg else "")
    c=st.columns([1.6,2.6,1.2], vertical_alignment="bottom")
    wk=c[0].selectbox("Semana", semanas, format_func=_wl, key=f"{chave}_wk")
    if aid_fixo:
        ids=[str(aid_fixo)]; todos=False
        c[1].markdown(f'<div style="padding-bottom:10px;color:#8fa6ad">{nome_fixo}</div>', unsafe_allow_html=True)
    else:
        ath=q("SELECT id, nome FROM atletas WHERE ativo=1 ORDER BY nome")
        nomes=ath["nome"].tolist()
        sel=c[1].multiselect("Atletas", nomes, key=f"{chave}_ath", placeholder="Escolha um ou mais…")
        todos=c[2].checkbox("Todos", key=f"{chave}_todos")
        ids=[str(ath[ath["nome"]==n].iloc[0]["id"]) for n in sel]
    enviar=st.checkbox("Enviar por WhatsApp depois de gerar (só quem tem contato mapeado)", key=f"{chave}_zap")
    n=len(ids) if not todos else "todos os"
    if st.button(f"Gerar semanal · {n} atleta(s)", key=f"{chave}_go", type="primary",
                 disabled=not (todos or ids), use_container_width=True):
        cid=enfileirar("semanais", {"semana": wk.isoformat(), "ids": ids, "todos": bool(todos), "enviar": bool(enviar)})
        stt,res=esperar(cid, 1200, "Gerando no Mac (puxa a semana do TrainingPeaks)…")
        if stt=="ok":
            try: st.session_state[f"{chave}_res"]=json.loads(res)
            except Exception: st.session_state[f"{chave}_res"]={"ok":[], "falhas":[str(res)]}
        elif stt=="erro": st.error(res)
        else: st.info("Continua rodando no Mac. Volte daqui a pouco.")
    r=st.session_state.get(f"{chave}_res")
    if not r: return
    if r.get("ok"): st.success(f'{len(r["ok"])} relatório(s) gerado(s) para a semana de {r.get("semana","")[8:10]}/{r.get("semana","")[5:7]}.')
    if r.get("falhas"): st.warning("Falhou: "+", ".join(r["falhas"][:10]))
    if r.get("pdf_b64"):
        st.download_button("Baixar o PDF", base64.b64decode(r["pdf_b64"]), file_name=r.get("pdf_nome","semanal.pdf"),
                           mime="application/pdf", key=f"{chave}_dl", use_container_width=True)
    elif r.get("zip"):
        st.caption("Os PDFs e o ZIP ficam na pasta do Mac. Para receber aqui, gere um atleta por vez.")
    env=r.get("envio")
    if env:
        st.caption(("WhatsApp: enviado." if env.get("rc")==0 else
                    "WhatsApp: OpenWA fora do ar, nada enviado." if env.get("rc")==2 else
                    "WhatsApp: houve falhas em alguns envios.") + " Quem já recebeu esta semana não recebe de novo.")

# ---------- ações remotas ----------
def page_acoes(mes):
    hero("Ações", "A nuvem pede, o Mac executa e devolve o resultado", "⚙️ Controle")
    c=st.columns(3)
    if c[0].button("🔄 Atualizar do TrainingPeaks", use_container_width=True):
        cid=enfileirar("coletar", {"mes": mes})
        stt,res=esperar(cid, 900, "Coletando no TrainingPeaks…")
        if stt=="ok": st.success(res); q.clear()
        elif stt=="erro": st.error(res)
        else: st.info("Coleta longa — segue rodando no Mac.")
    if c[1].button("📄 Gerar PDFs do mês (todos)", use_container_width=True):
        cid=enfileirar("pdfs_mes", {"mes": mes})
        stt,res=esperar(cid, 900, "Gerando os relatórios…")
        if stt=="ok": st.success(f"{res} · os PDFs ficam na pasta do Mac. Para escolher atletas e baixar, use a seção Relatórios.")
        elif stt=="erro": st.error(res)
        else: st.info("Segue rodando no Mac.")
    if c[2].button("☁️ Sincronizar de novo", use_container_width=True):
        cid=enfileirar("sync", {})
        stt,res=esperar(cid, 300, "Sincronizando…")
        if stt=="ok": st.success(res); q.clear()
        elif stt=="erro": st.error(res)
    st.divider()
    secao_semanal(chave="acoes_sem")

    sect("Últimos pedidos")
    h=q("""SELECT id, tipo, status, resultado,
                  to_char(criado AT TIME ZONE 'America/Sao_Paulo','DD/MM HH24:MI') quando
           FROM comandos ORDER BY id DESC LIMIT 12""")
    if not len(h):
        st.caption("Nada pedido ainda."); return
    ICO={"ok":"✅","erro":"❌","executando":"⏳","pendente":"🕐"}
    NOME={"coletar":"atualizar do TrainingPeaks","pdfs_mes":"relatório mensal",
          "sync":"sincronizar","perfil":"ler atleta","bloco_previa":"prévia de bloco",
          "forca_bib":"bibliotecas de força","forca_publicar":"publicar força",
          "bloco_publicar":"publicar treinos","email":"enviar e-mails","hrv_refresh":"atualizar HRV","semanais":"relatórios semanais"}
    for _,r in h.iterrows():
        txt="" if pd.isna(r["resultado"]) else str(r["resultado"])
        if r["status"]=="ok":      # respostas em JSON não interessam em texto cru
            if r["tipo"]=="bloco_previa": txt="prévia gerada"
            elif r["tipo"]=="forca_bib": txt="bibliotecas carregadas"
            elif r["tipo"]=="perfil": txt="atleta lido no TrainingPeaks"
        st.markdown(f'<div style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,.07)">'
                    f'{ICO.get(r["status"],"·")} <b>{NOME.get(r["tipo"], r["tipo"])}</b> '
                    f'<span style="color:#8fa6ad">· {r["quando"]}</span><br>'
                    f'<span style="color:#8fa6ad;font-size:.82rem">{txt[:220]}</span></div>',
                    unsafe_allow_html=True)

def page_relatorios(mes):
    hero("Relatórios", "Mensal e semanal, em PDF, gerados no Mac e baixados aqui", "📄 Documentos")
    secao_mensal(mes, chave="rel_mensal")
    st.divider()
    secao_semanal(chave="rel_sem")

if page.startswith("🫀"): page_hrv()
elif page.startswith("📄"): page_relatorios(mes)
elif page.startswith("🏋️"): page_montar()
elif page.startswith("⚙️"): page_acoes(mes)

import streamlit.components.v1 as _cc
_cc.html('''<div style="text-align:right;font-family:Avenir Next,system-ui;padding:6px 0">
  <button id="ib" style="display:none;background:linear-gradient(135deg,#f07a5a,#e5613f);color:#fff;
    border:0;border-radius:12px;padding:8px 14px;font-weight:700;font-size:13px;cursor:pointer">
    📲 Instalar app</button></div>
<script>
 var b=document.getElementById('ib');
 var ev=(window.top||window.parent).__aslabInstall;
 if (ev) {{ b.style.display='inline-block'; b.onclick=function(){{ ev.prompt(); }}; }}
</script>''', height=44)

st.markdown('<div style="margin-top:2.5rem;padding-top:14px;border-top:1px solid #232A33;'
            'color:#78848F;font-size:.76rem;display:flex;justify-content:space-between">'
            '<span><b style="color:#F2F5F7">AW</b> ENDURANCE <span style="color:#d98a1f">LAB</span> · Cloud</span>'
            '<span>montar treino e coleta rodam no Mac · a nuvem comanda</span></div>', unsafe_allow_html=True)
