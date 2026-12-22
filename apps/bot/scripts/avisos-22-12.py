"""Avisos de 22/12/2026 (Regional no #avisos e loja no #loja-paga), só pela API REST do Discord.

  python3 apps/bot/scripts/avisos-22-12.py            # mostra os textos, não posta
  python3 apps/bot/scripts/avisos-22-12.py --postar   # posta (uma vez: recusa se o aviso já estiver no canal)

  --bonus: inclui o bônus de primeira compra de 50%. Só use com a versão da primeira compra no ar
           (lançamento primeira-compra-50: +50%, Moedas e baú).

O token entra pelo proxy (Authorization). As vagas são lidas do anúncio do Regional na hora.
"""
import json, os, re, subprocess, sys, time

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "art")
AVISOS, LOJA, JORNAL, FICHA = "1511156846352928779", "1511778096666382448", "1511387438105235607", "1576076741531934807"
AMISTOSO = "1511384621869170688"
ANUNCIO = "1584610283140288723"
REGISTRADO, SEM_REGISTRO = "1511395750553325769", "1511395863191093248"
GUILD = "1510360408484089987"
FECHA, COMECA, FIM_PASSE = 1797951600, 1797962400, 1802660400
BONUS = "--bonus" in sys.argv
LOJA_LINK = f"<#{LOJA}>"
SITE = "https://ego-project.squareweb.app/site/"


def api(rota, form=None):
    cmd = ["curl", "-sS", "-w", "\n%{http_code}", "https://discord.com/api/v10" + rota]
    for f in form or []:
        cmd += ["-F" if f.startswith("files[") else "--form-string", f]
    corpo, _, status = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout.rpartition("\n")
    if not status.startswith("2"):
        raise SystemExit(f"{rota}: {status} {corpo[:800]}")
    return json.loads(corpo)


EU = api("/users/@me")["id"]
EMOJIS = {x["name"]: x["id"] for x in api(f"/applications/{EU}/emojis")["items"]}


def e(nome):
    n = nome.replace("-", "_")
    return f"<:{n}:{EMOJIS[n]}>"  # emoji que não existe: para aqui, antes de postar


def ou(nome, reserva):
    """Ícone novo pedido ao Codex; enquanto não subir como emoji do bot, usa o de reserva."""
    return e(nome) if nome.replace("-", "_") in EMOJIS else (e(reserva) if reserva else "")


def vagas():
    """(escolas com vaga na linha, escolas com o gol livre), ou None se as inscrições não estiverem mais abertas."""
    if time.time() >= FECHA:
        return None
    linha, gol = [], []

    def anda(o):
        if isinstance(o, list):
            for x in o:
                anda(x)
        elif isinstance(o, dict):
            for op in o.get("options") or []:
                nome, resto = op["label"].split(" · ", 1)
                m = re.search(r"linha (\d)/(\d)", resto)
                if m and int(m[1]) < int(m[2]):
                    linha.append(nome)
                if "gol livre" in resto:
                    gol.append(nome)
            anda(o.get("components"))

    anda(api(f"/channels/{JORNAL}/messages/{ANUNCIO}")["components"])
    return linha, gol


def texto_vagas():
    v = vagas()
    if v is None or not (v[0] or v[1]):
        return f"**{e('area-trancada')} Inscrições encerradas**\nAs escolas já estão formadas. Dá para acompanhar os jogos e chegar pronto no próximo evento."
    linhas = [f"**{e('check-in')} Últimas vagas** · fecham às <t:{FECHA}:t> (<t:{FECHA}:R>)"]
    if v[0]:
        linhas.append(f"{e('bola')} **Linha:** {', '.join(v[0])}")
    if v[1]:
        linhas.append(f"{e('luvas-goleiro')} **Goleiro:** {', '.join(v[1])}")
    linhas.append(f"-# Precisa de ficha aprovada. Escolha a escola no anúncio do <#{JORNAL}>.")
    return "\n".join(linhas)


def t(s):
    return {"type": 10, "content": s}


SEP = {"type": 14, "divider": True, "spacing": 1}


def capa(arquivo, desc):
    return {"type": 12, "items": [{"media": {"url": f"attachment://{arquivo}"}, "description": desc}]}


def link(rotulo, url):
    return {"type": 2, "style": 5, "label": rotulo, "url": url}


def aviso():
    return "banner-regional.webp", 0xF5C542, [
        capa("banner-regional.webp", "Jogos Regionais"),
        t(f"## {e('trofeu-regional')} Os Jogos Regionais começam hoje\n"
          f"Oito escolas, uma taça. A 1ª rodada abre às **<t:{COMECA}:t>** e as partidas vão até as **20h**, na Activity, aba **Eventos**."),
        SEP, t(texto_vagas()), SEP,
        t(f"**{e('ficha-nome')} Ainda não tem ficha?**\n"
          f"1. Vá em <#{FICHA}> e use `/ficha`: o bot guia cada etapa.\n"
          f"2. Com a ficha aprovada, faça o `/tutorial` e pegue a recompensa inicial.\n"
          f"3. Use `/codigo` com **`700MEMBROS`**: **3** giros de linhagem e **1** giro de traço."),
        *([SEP, t(f"**{e('presente')} Primeira compra com +50% de Ego Shards**\nE mais **Moedas** e um **baú de materiais**, em qualquer pacote. Vale uma vez por conta. Veja em {LOJA_LINK}.")] if BONUS else []),
        SEP,
        t(f"**{e('apito')} Ficou sem vaga?**\nChame gente em <#{AMISTOSO}> e jogue com `/jogar`.\n\n<@&{REGISTRADO}> <@&{SEM_REGISTRO}>"),
        {"type": 1, "components": [link("Ver o Regional", f"https://discord.com/channels/{GUILD}/{JORNAL}/{ANUNCIO}"),
                                   link("Criar ficha", f"https://discord.com/channels/{GUILD}/{FICHA}")]},
    ], [REGISTRADO, SEM_REGISTRO]


# Shards, preço e prêmio da primeira compra: os mesmos de packages/content/src/premium.ts (FIRST_PURCHASE_TIERS)
PACOTES = [
    ("moeda-premium", 100, "4,90", 500, "Baú Comum", "3 travas, 3 couros, 3 tecidos"),
    ("pacote-punhado", 250, "9,90", 1000, "Baú Raro", "4 travas, 4 couros, 4 tecidos, 1 essência rara"),
    ("pacote-bolsa", 550, "19,90", 2000, "Baú Épico", "6 travas, 6 couros, 6 tecidos, 1 essência épica"),
    ("pacote-bau", 1200, "39,90", 3500, "Baú Lendário", "9 travas, 9 couros, 9 tecidos, 1 essência lendária, 1 cristal de ascensão"),
    ("pacote-cofre", 2600, "79,90", 6000, "Baú Supremo", "15 travas, 15 couros, 15 tecidos, 2 essências lendárias, 3 cristais de ascensão"),
]


def loja():
    return "anuncio-temporada-1.webp", 0x3B6CFF, [
        capa("anuncio-temporada-1.webp", "Temporada 1 do Passe de Batalha"),
        t(f"## {e('loja')} Loja de Ego Shards\n-# {e('moeda-premium')} Os Shards ficam na sua conta: não expiram e continuam seus se a ficha for refeita."),
        SEP,
        t(f"**{e('passe-temporada')} Passe Premium · Temporada 1** · **550** Shards\n"
          f"{e('cosmetico-moldura-desafiante')} Moldura Desafiante no nível **1**\n"
          f"{e('cosmetico-aura-desafiante')} Aura do Desafiante no nível **50**\n"
          f"{e('relogio')} Vai até <t:{FIM_PASSE}:D>"),
        SEP,
        t(f"**{e('carta-virada')} Vitrine Secreta** · de **150** a **1.500** Shards\n"
          f"{e('visual-aura')} Auras · {e('visual-moldura')} Molduras · {e('visual-trilha')} Trilhas · {e('visual-entrada')} Entradas · {e('visual-comemoracao')} Comemorações\n"
          f"-# Até 5 visuais por semana, sorteados só para você. Só aparência, não mudam nada em campo."),
        SEP,
        t(f"**{e('fluxo')} Traços e Flow**\n"
          f"{e('giro')} Giro de Flow · **100**\n"
          f"{e('ficha-traco')} Regirar traço · **150**\n"
          f"{ou('espaco-traco', 'area-trancada')} Espaço de traço · **250** (2º) e **500** (3º)"),
        SEP,
        t(f"**{e('bau')} Pacotes**\n"
          + "\n".join(f"{e(i)} **{q:,}**".replace(",", ".") + f" · R$ {v}" for i, q, v, *_ in PACOTES)),
        *([SEP, t(f"**{e('presente')} Na primeira compra você ganha a mais** · uma vez por conta\n"
                  + "\n".join(f"{e(i)} **+{q // 2:,}** Shards · {e('moeda-jogo')} **{m:,}** · {e('bau')} **{bau}**".replace(",", ".") + f"\n-# {dentro}"
                              for i, q, _, m, bau, dentro in PACOTES)
                  + "\n-# O conteúdo do baú é fixo, sem sorteio. Moedas e baú caem na ficha; sem ficha, ficam guardados até ela ser aprovada.")] if BONUS else []),
        SEP,
        t(f"**{e('portal')} Como comprar**\n"
          "1. Use `/site` no Discord para entrar com a sua conta.\n"
          "2. Abra a aba **Shards** e escolha o pacote.\n"
          f"3. Pague por {(ou('pagamento-pix', None) + ' **PIX**').strip()} ou {(ou('pagamento-cartao', None) + ' **cartão**').strip()} (Mercado Pago).\n"
          f"{e('concluido')} O saldo entra depois da confirmação, e o bot avisa na sua DM.\n"
          "-# Para ver saldo, passe e vitrine sem sair do Discord: `/loja-premium`."),
        {"type": 1, "components": [link("Abrir o portal", SITE)]},
    ], []


def ja_postado(canal, marca):
    return any(m["author"]["id"] == EU and marca in json.dumps(m.get("components"), ensure_ascii=False)
               for m in api(f"/channels/{canal}/messages?limit=30"))


prontos = [(AVISOS, "Os Jogos Regionais começam hoje", *aviso()), (LOJA, "Loja de Ego Shards", *loja())]
for canal, marca, arte, cor, partes, cargos in prontos:
    assert os.path.exists(os.path.join(ART, arte)), arte
    if "--postar" not in sys.argv:
        print(f"\n===== {canal} · {arte} =====")
        print("\n---\n".join(p["content"] for p in partes if p["type"] == 10))
        continue
    if ja_postado(canal, marca):
        print(canal, "já postado, pulei")
        continue
    corpo = {"flags": 32768, "allowed_mentions": {"parse": [], "roles": cargos},
             "components": [{"type": 17, "accent_color": cor, "components": partes}],
             "attachments": [{"id": 0, "filename": arte}]}
    m = api(f"/channels/{canal}/messages", ["payload_json=" + json.dumps(corpo, ensure_ascii=False),
                                            f"files[0]=@{os.path.join(ART, arte)};type=image/webp"])
    print(canal, "postado", m["id"], "cargos marcados:", m.get("mention_roles"))
