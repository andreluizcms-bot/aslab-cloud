# -*- coding: utf-8 -*-
"""Login e senha do painel na nuvem, com dois tipos de acesso.

- admin  (o André): vê tudo, inclusive "Alunos e pagamentos" (histórico de pagamento) e "Acessos".
- equipe (outras pessoas): o painel inteiro, menos "Alunos e pagamentos" e "Acessos".

Usuários em `painel_usuarios`, sessões em `painel_sessoes` (Supabase aslab, RLS ligado e sem
políticas: só o DB_URL do servidor alcança). A senha é guardada como PBKDF2; a sessão vai no
cookie `aslab_s` e no banco só fica o sha256 dela. No Mac (127.0.0.1) não há login: quem usa o
painel local é o André, então lá ele é admin e é por lá que cria o próprio login.
"""
import datetime as dt, hashlib, hmac, html as _html, secrets
import streamlit as st
import nuvem

COOKIE = "aslab_s"
DIAS_SESSAO = 180
FALHAS_MAX, BLOQUEIO_MIN = 8, 10
PAPEIS = {"admin": "Administrador (vê pagamentos)", "equipe": "Equipe (sem pagamentos)"}


# ---------------- senha ----------------
def _hash(senha):
    sal = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", senha.encode(), bytes.fromhex(sal), 240_000).hex()
    return f"pbkdf2$240000${sal}${h}"


def _confere(senha, guardado):
    try:
        _, it, sal, h = guardado.split("$")
        novo = hashlib.pbkdf2_hmac("sha256", senha.encode(), bytes.fromhex(sal), int(it)).hex()
        return hmac.compare_digest(novo, h)
    except Exception:
        return False


def _sha(t):
    return hashlib.sha256(t.encode()).hexdigest()


def _login(s):
    return (s or "").strip().lower()


def _sql(q, args=(), um=False, todos=False):
    con = nuvem._pg()
    try:
        with con, con.cursor() as c:
            c.execute(q, args)
            if um: return c.fetchone()
            if todos: return c.fetchall()
    finally:
        con.close()


# ---------------- entrar / sessão ----------------
def entrar(login, senha):
    """Devolve (usuario, None) ou (None, mensagem)."""
    r = _sql("SELECT id, nome, papel, senha_hash, ativo, falhas, bloqueado_ate > now() "
             "FROM painel_usuarios WHERE login=%s", (_login(login),), um=True)
    if not r or not r[4]:
        _confere(senha, _hash("x"))          # mesmo tempo de resposta com ou sem usuário
        return None, "Login ou senha incorretos."
    uid, nome, papel, h, _, falhas, bloqueado = r
    if bloqueado:
        return None, f"Muitas tentativas erradas. Tente de novo em {BLOQUEIO_MIN} minutos."
    if not _confere(senha, h):
        falhas += 1
        if falhas >= FALHAS_MAX:
            _sql("UPDATE painel_usuarios SET falhas=0, bloqueado_ate=now()+%s*interval '1 minute' WHERE id=%s",
                 (BLOQUEIO_MIN, uid))
        else:
            _sql("UPDATE painel_usuarios SET falhas=%s WHERE id=%s", (falhas, uid))
        return None, "Login ou senha incorretos."
    _sql("UPDATE painel_usuarios SET falhas=0, bloqueado_ate=NULL, ultimo_acesso=now() WHERE id=%s", (uid,))
    return {"id": uid, "nome": nome, "papel": papel}, None


def criar_sessao(uid):
    token = secrets.token_urlsafe(32)
    _sql("INSERT INTO painel_sessoes(token_hash, usuario_id, expira_em) VALUES(%s,%s,now()+%s*interval '1 day')",
         (_sha(token), uid, DIAS_SESSAO))
    _sql("DELETE FROM painel_sessoes WHERE expira_em < now()")
    return token


def validar_sessao(token):
    if not token: return None
    r = _sql("SELECT u.id, u.nome, u.papel FROM painel_sessoes s JOIN painel_usuarios u ON u.id=s.usuario_id "
             "WHERE s.token_hash=%s AND s.expira_em>now() AND u.ativo", (_sha(token),), um=True)
    return {"id": r[0], "nome": r[1], "papel": r[2]} if r else None


def apagar_sessao(token):
    if token: _sql("DELETE FROM painel_sessoes WHERE token_hash=%s", (_sha(token),))


# ---------------- quem está usando ----------------
def usuario():
    return st.session_state.get("usuario")


def e_admin():
    """No Mac não há login e quem usa é o André; na nuvem depende do login."""
    if not nuvem.NUVEM: return True
    u = usuario()
    return bool(u and u.get("papel") == "admin")


def reconferir():
    """Sessão aberta há mais de 10 min: confere se o login continua ativo (e se o papel mudou)."""
    ss = st.session_state
    agora = dt.datetime.now().timestamp()
    if ss.get("usuario") and agora - ss.get("conferido", 0) > 600:
        try:
            u = validar_sessao(ss.get("token"))
        except Exception:
            return                              # sem banco agora: confere na próxima
        ss["conferido"] = agora
        if u: ss["usuario"] = u
        else:
            for k in ("usuario", "token", "gravar_cookie"): ss.pop(k, None)
            st.rerun()


def cookie_js(valor=None):
    """Script que grava (ou apaga, com valor=None) o cookie da sessão no documento de fora."""
    dur = DIAS_SESSAO * 86400 if valor else 0
    return ("<script>try{var W=window.top||window.parent;"
            "var sec=(W.location.protocol==='https:')?'; Secure':'';"
            f"W.document.cookie='{COOKIE}={valor or ''}; max-age={dur}; path=/; SameSite=Lax'+sec;"
            "}catch(e){}</script>")


def barra_lateral():
    """Nome de quem entrou e o botão Sair (só na nuvem)."""
    u = usuario()
    if not nuvem.NUVEM or not u: return
    st.markdown(f'<div class="sb-h">Conectado</div><div style="font-size:.85rem;opacity:.85;margin:-4px 0 6px">'
                f'{_html.escape(u["nome"])}</div>', unsafe_allow_html=True)
    if st.button("Sair", key="acesso_sair", use_container_width=True):
        ss = st.session_state
        try: apagar_sessao(ss.get("token"))
        except Exception: pass
        for k in ("usuario", "token", "gravar_cookie", "conferido"): ss.pop(k, None)
        ss["limpar_cookie"] = ss["saiu"] = True
        st.rerun()


# ---------------- cadastro de acessos (tela do admin) ----------------
def listar():
    return _sql("SELECT id, nome, login, papel, ativo, ultimo_acesso FROM painel_usuarios ORDER BY ativo DESC, lower(nome)",
                todos=True) or []


def _admins_ativos(exceto=None):
    return _sql("SELECT count(*) FROM painel_usuarios WHERE papel='admin' AND ativo AND id<>%s",
                (exceto or 0,), um=True)[0]


def criar(nome, login, senha, papel):
    login = _login(login)
    if not nome.strip() or not login: return "Preencha nome e login."
    if " " in login: return "O login não pode ter espaço."
    if len(senha) < 8: return "A senha precisa de pelo menos 8 caracteres."
    if _sql("SELECT 1 FROM painel_usuarios WHERE login=%s", (login,), um=True): return "Esse login já existe."
    _sql("INSERT INTO painel_usuarios(nome, login, senha_hash, papel) VALUES(%s,%s,%s,%s)",
         (nome.strip(), login, _hash(senha), papel))


def trocar_senha(uid, senha):
    if len(senha) < 8: return "A senha precisa de pelo menos 8 caracteres."
    _sql("UPDATE painel_usuarios SET senha_hash=%s, falhas=0, bloqueado_ate=NULL WHERE id=%s", (_hash(senha), uid))
    _sql("DELETE FROM painel_sessoes WHERE usuario_id=%s", (uid,))     # quem estava dentro entra de novo


def alterar(uid, papel, ativo):
    if (papel != "admin" or not ativo) and _admins_ativos(exceto=uid) == 0:
        r = _sql("SELECT papel, ativo FROM painel_usuarios WHERE id=%s", (uid,), um=True)
        if r and r[0] == "admin" and r[1]:
            return "Precisa ficar pelo menos um administrador ativo."
    _sql("UPDATE painel_usuarios SET papel=%s, ativo=%s WHERE id=%s", (papel, ativo, uid))
    if not ativo: _sql("DELETE FROM painel_sessoes WHERE usuario_id=%s", (uid,))


def pagina_acessos(hero, sect, html_table):
    import pandas as pd
    if not e_admin():
        st.error("Só o administrador abre esta seção."); return
    hero("Acessos", "Quem entra no painel da nuvem e o que cada um vê", "Login e senha")
    st.markdown("**Administrador** vê tudo, inclusive *Alunos e pagamentos*. "
                "**Equipe** vê o painel inteiro, menos *Alunos e pagamentos* e esta tela.")
    try:
        us = listar()
    except Exception as e:
        st.error(f"Não consegui ler os acessos no Supabase: {e}"); return

    if not any(u[3] == "admin" and u[4] for u in us):
        st.warning("Ainda não há administrador. Crie o seu login primeiro, como Administrador: "
                   "sem ele ninguém entra no painel da nuvem.")

    sect("Logins")
    if us:
        from zoneinfo import ZoneInfo
        fmt = lambda d: d.astimezone(ZoneInfo("America/Sao_Paulo")).strftime("%d/%m/%Y %H:%M") if d else "nunca"
        html_table(pd.DataFrame([{"Nome": u[1], "Login": u[2], "Acesso": "Administrador" if u[3] == "admin" else "Equipe",
                                  "Situação": "ativo" if u[4] else "desligado", "Último acesso": fmt(u[5])} for u in us]))
    else:
        st.caption("Nenhum login criado ainda.")

    sect("Novo login")
    with st.form("acesso_novo", clear_on_submit=True):
        c1, c2 = st.columns(2)
        nome = c1.text_input("Nome")
        login = c2.text_input("Login", help="Sem espaço. Ex.: andre, joao.silva")
        c3, c4 = st.columns(2)
        senha = c3.text_input("Senha", type="password", help="Pelo menos 8 caracteres")
        papel = c4.selectbox("Acesso", list(PAPEIS), index=1 if us else 0, format_func=PAPEIS.get)
        if st.form_submit_button("Criar login", type="primary"):
            erro = criar(nome, login, senha, papel)
            if erro: st.error(erro)
            else: st.success(f"Login “{_login(login)}” criado."); st.rerun()

    if not us: return
    sect("Alterar um login")
    por_id = {u[0]: u for u in us}
    uid = st.selectbox("Login", list(por_id), format_func=lambda i: f"{por_id[i][1]} ({por_id[i][2]})", key="acesso_sel")
    u = por_id[uid]
    with st.form(f"acesso_edit_{uid}"):
        c1, c2 = st.columns(2)
        papel = c1.selectbox("Acesso", list(PAPEIS), index=list(PAPEIS).index(u[3]), format_func=PAPEIS.get)
        ativo = c2.toggle("Ativo", value=u[4], help="Desligado não entra mais; quem estava dentro sai.")
        nova = st.text_input("Nova senha (deixe em branco para manter)", type="password")
        if st.form_submit_button("Salvar"):
            erro = alterar(uid, papel, ativo)
            if not erro and nova: erro = trocar_senha(uid, nova)
            if erro: st.error(erro)
            else: st.success("Salvo."); st.rerun()
