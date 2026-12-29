"""Edição da TV Japão sobre a 3ª rodada dos Jogos Regionais, só pela API REST do Discord.

  python3 apps/bot/scripts/jornal-rodada-3.py            # mostra o texto, não posta
  python3 apps/bot/scripts/jornal-rodada-3.py --montar   # corta as artes do Codex e põe selo, falas e título (não posta)
  python3 apps/bot/scripts/jornal-rodada-3.py --adm      # prévia no chat adm, sem notificar ninguém
  python3 apps/bot/scripts/jornal-rodada-3.py --postar   # posta no #jornal e marca o cargo (uma vez só)

O token entra pelo proxy. Artes: docs/codex/pedido-jornal-rodada-3.md. O Codex entrega em ARTES (*.png, sem texto);
--montar grava os .webp finais na mesma pasta. Precisa de Pillow.
"""
import json, os, subprocess, sys
from datetime import datetime, timedelta, timezone

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
ARTES = os.path.join(RAIZ, "art", "jornal-rodada-3")
JORNAL, ADM, CARGO = "1511387438105235607", "1513669757365260500", "1511396891458277510"
EVENTOS, TABELA, GUILD = "1511156955094192261", "1585437417987514418", "1510360408484089987"
COMECA, FECHA, FINAL = 1798394400, 1798412400, 1798480800  # semifinais 27/12, 15h às 20h de Brasília; final 28/12, 15h
MARCA = "Karla limpou o muro e a área"

# arquivo: (descrição da imagem, fala na faixa de baixo ou None)
IMAGENS = {
    "00-banner": ("Plantão TV Japão, 3ª rodada dos Jogos Regionais", None),
    "01-karla-snuffy": ("Karla e Marc Snuffy, da Hakuho, comemoram a vitória", "Quero encontrar vocês no último jogo!"),
    "02-raul-noketsu": ("Raúl Portillo reclama e Noketsu ri, no túnel da Ikarigaoka", "Era pra ser seis, não quatro!"),
    "03-nagito-abe": ("Nagito dribla o goleiro e Abe chega na jogada, pela Ichigan", "É agora ou nunca..."),
    "04-atsushi-ryusei": ("Atsushi defende pela Akudo, e Ryusei Arakami observa com um envelope na mão", None),
    "05-lavinho-kuro": ("Lavinho e Kuro Kyō, da Daruma, com três gols e uma derrota", "Um imperador não pode ficar sem passe!"),
    "06-lydia-rax": ("Lydia e Rax, da Matsukaze, depois do apito final", None),
    "07-jv": ("Jv deixa o campo e a camisa da Aomori para trás", None),
    "08-gabzera-roxy": ("GABZERA e Roxy, da Kanau, comemoram o primeiro ponto", None),
}


def api(rota, form=None):
    cmd = ["curl", "-sS", "-w", "\n%{http_code}", "https://discord.com/api/v10" + rota]
    for f in form or []:
        cmd += ["-F" if f.startswith("files[") else "--form-string", f]
    corpo, _, status = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout.rpartition("\n")
    if not status.startswith("2"):
        raise SystemExit(f"{rota}: {status} {corpo[:800]}")
    return json.loads(corpo)


def montar():
    """Corta cada arte no tamanho do jornal e escreve por cima, para os acentos saírem sempre certos."""
    from PIL import Image, ImageDraw, ImageFont, ImageOps

    def fonte(nome, tam):
        return ImageFont.truetype(os.path.join(RAIZ, "fonts", nome), tam)

    faltam = [n for n in IMAGENS if not os.path.exists(os.path.join(ARTES, n + ".png"))]
    for nome, (_, fala) in IMAGENS.items():
        if nome in faltam:
            continue
        tam = (2400, 840) if nome == "00-banner" else (1400, 1120)
        img = ImageOps.fit(Image.open(os.path.join(ARTES, nome + ".png")).convert("RGB"), tam, Image.LANCZOS)
        d = ImageDraw.Draw(img)
        if nome == "00-banner":
            d.rectangle((120, 155, 385, 238), fill="#E11D2E")
            d.text((252, 196), "PLANTÃO", font=fonte("BarlowSemiCondensed-SemiBold.ttf", 56), fill="white", anchor="mm")
            d.text((118, 540), "TV JAPÃO", font=fonte("Anton-Regular.ttf", 230), fill="white", anchor="ls")
            d.text((122, 700), "3ª RODADA · JOGOS REGIONAIS", font=fonte("BarlowSemiCondensed-SemiBold.ttf", 66), fill="#F5C542", anchor="ls")
            d.rectangle((0, 818, 2400, 840), fill="#E11D2E")
        else:
            d.polygon([(22, 22), (190, 22), (182, 76), (14, 76)], fill="#D3202E", outline="white", width=3)
            d.text((102, 48), "TV JAPÃO", font=fonte("Anton-Regular.ttf", 34), fill="white", anchor="mm")
        if fala:
            texto, corpo = f"“{fala.upper()}”", 64
            while d.textlength(texto, font=fonte("Anton-Regular.ttf", corpo)) > 1180:
                corpo -= 2
            d.polygon([(50, 1000), (1380, 1000), (1350, 1096), (20, 1096)], fill="#F4F4F4")
            d.polygon([(50, 1000), (104, 1000), (74, 1096), (20, 1096)], fill="#D3202E")
            d.text((722, 1048), texto, font=fonte("Anton-Regular.ttf", corpo), fill="#14161C", anchor="mm")
        img.save(os.path.join(ARTES, nome + ".webp"), quality=90)
        print("ok", nome)
    if faltam:
        print("faltam:", ", ".join(faltam))


if "--montar" in sys.argv:
    montar()
    sys.exit()

EMOJIS = {x["name"]: x["id"] for x in api(f"/applications/{api('/users/@me')['id']}/emojis")["items"]}
SEP = {"type": 14, "divider": True, "spacing": 2}
NOMES = {"aomori": "Aomori", "matsukaze": "Matsukaze", "hakuho": "Hakuho", "ichigan": "Ichigan",
         "kanau": "Kanau", "daruma": "Daruma", "ikarigaoka": "Ikarigaoka", "akudo": "Akudo"}


def e(nome):
    n = nome.replace("-", "_")
    return f"<:{n}:{EMOJIS[n]}>"


def t(s):
    return {"type": 10, "content": s}


def foto(nome):
    return {"type": 12, "items": [{"media": {"url": f"attachment://{nome}.webp"}, "description": IMAGENS[nome][0]}]}


def materia(escola, titulo, imagem, texto):
    return [SEP, t(f"## {e('escola-' + escola)} {titulo}"), foto(imagem), t(texto)]


def jogo(a, b):
    return f"{e('escola-' + a)} **{NOMES[a]}** × **{NOMES[b]}** {e('escola-' + b)}"


hora = datetime.now(timezone(timedelta(hours=-3))).hour
SAUDACAO = "Muito bom dia" if 5 <= hora < 12 else "Muito boa tarde" if 12 <= hora < 18 else "Muito boa noite"

PARTES = [
    foto("00-banner"),
    t(f'*"{SAUDACAO}, telespectadores!"*\n'
      "Aqui é **Daichi Kawamura**, da TV Japão. A fase de grupos acabou com 27 gols em três jogos e nenhum no quarto. "
      "Quatro escolas seguem, quatro param aqui. Vamos a **quem jogou**."),
    *materia("hakuho", MARCA, "01-karla-snuffy",
             "**Tia Romba** pichou \"Série B\" no muro da Hakuho. **Karla** limpou tudo e, minutos depois, fez quatro gols nos **6 a 5** "
             "sobre a Matsukaze, incluindo o do desempate. **Marc Snuffy** marcou os outros dois e foi o melhor em campo. "
             "À noite, ela abraçou **Shia**, da Ikarigaoka:\n"
             '> *"Quero encontrar vocês no último jogo!"*'),
    *materia("ikarigaoka", "Quatro gols e uma lixeira chutada", "02-raul-noketsu",
             "**Raúl Portillo** fez quatro nos **7 a 5** sobre a Daruma e saiu reclamando:\n"
             '> *"Era pra ser seis, não quatro!"*\n'
             "**Romba** fez três, **Shia** deu duas assistências, e **Noketsu** foi o melhor em campo. O goleiro já escolheu a próxima presa: "
             "a Hakuho. Só esqueceu que a Ichigan vem antes."),
    *materia("ichigan", "De zero ponto à semifinal", "03-nagito-abe",
             "**Nagito** usou a ginga que aprendeu com **Lavinho**, da Daruma, driblou o goleiro duas vezes e foi o melhor em campo. "
             "**Abe** fechou os **3 a 1** sobre a Aomori. A vaga veio por **um gol de saldo**:\n"
             '> *"Eu sou realmente um cara de sorte."*'),
    *materia("akudo", "A campeã passou. E o envelope?", "04-atsushi-ryusei",
             "O **0 a 0** com a Kanau teve o goleiro **Atsushi** como melhor em campo, mas a vaga dependia da derrota da Daruma. "
             "Depois daquele jogo, **Ryusei Arakami** entregou um envelope a Tia Romba:\n"
             '> *"Você fez o combinado."*\n'
             "O que havia dentro? Ninguém explicou."),
    *materia("daruma", "Pronto, Lavinho: você está no jornal", "05-lavinho-kuro",
             "Ele passou a semana pedindo para aparecer aqui. Fez **três gols**, e **Vibuh** fez dois, mas a Daruma está fora. "
             "**Kuro Kyō** deu uma assistência e desabafou:\n"
             '> *"Dificilmente reconhecem um zagueiro."*\n'
             "Reconhecido, Kuro. Ninguém marcou tantos gols na Ikarigaoka."),
    *materia("matsukaze", "Cinco gols não bastaram", "06-lydia-rax",
             "Na véspera, **Lydia** disse que só tinha o chute. Fez os **cinco gols** do time, um deles com passe de **Rax**. "
             "São nove no torneio, todos os da Matsukaze. Um empate classificava a escola."),
    *materia("aomori", "Jv deixou a camisa no chão", "07-jv",
             "**Jv** fez o único gol da Aomori, jogou a camisa no gramado e foi embora:\n"
             '> *"Tinha tantas expectativas nesse time."*\n'
             "**Sayuri** também saiu irritada. A capitã terá trabalho para juntar o grupo."),
    *materia("kanau", "GABZERA não desistiu", "08-gabzera-roxy",
             "Na véspera de Natal, à beira do rio, **GABZERA** se perguntou se deveria parar. Dois dias depois, a Kanau segurou a campeã, "
             "não levou gol e somou **seu primeiro ponto**. **Roxy** e os colegas se despedem de cabeça erguida."),
    SEP,
    t(f"## {e('trofeu-regional')} Semifinais: <t:{COMECA}:D>\n"
      f"Das **<t:{COMECA}:t>** às **<t:{FECHA}:t>**. Empate vai aos pênaltis.\n"
      f"{jogo('hakuho', 'akudo')}\n{jogo('ikarigaoka', 'ichigan')}\n"
      f"**Final:** <t:{FINAL}:D>\n\n"
      "**Artilharia:** Karla 11 · Romba 10 · Lydia 9 · Raúl 8\n"
      f'*"Karla e Romba se encontram na final? Eu sou Daichi Kawamura, e a gente se vê no estádio!"*\n\n<@&{CARGO}>'),
    {"type": 1, "components": [{"type": 2, "style": 5, "label": "Ver a classificação",
                                "url": f"https://discord.com/channels/{GUILD}/{EVENTOS}/{TABELA}"}]},
]

letras = sum(len(p["content"]) for p in PARTES if p["type"] == 10)
if not {"--adm", "--postar"} & set(sys.argv):
    print("\n---\n".join(p["content"] for p in PARTES if p["type"] == 10), f"\n\n{letras} caracteres")
assert letras <= 4000, letras
if not {"--adm", "--postar"} & set(sys.argv):
    sys.exit()

arquivos = [os.path.join(ARTES, n + ".webp") for n in IMAGENS]
if faltam := [os.path.basename(a) for a in arquivos if not os.path.exists(a)]:
    raise SystemExit("faltam imagens (rode --montar): " + ", ".join(faltam))
valendo = "--postar" in sys.argv
canal = JORNAL if valendo else ADM
if valendo and any(MARCA in json.dumps(m.get("components"), ensure_ascii=False) for m in api(f"/channels/{canal}/messages?limit=30")):
    raise SystemExit("já postado no #jornal")
corpo = {"flags": 32768, "allowed_mentions": {"parse": [], "roles": [CARGO] if valendo else []},
         "components": [{"type": 17, "accent_color": 0xE11D2E, "components": PARTES}],
         "attachments": [{"id": i, "filename": os.path.basename(a)} for i, a in enumerate(arquivos)]}
m = api(f"/channels/{canal}/messages", ["payload_json=" + json.dumps(corpo, ensure_ascii=False)] + [f"files[{i}]=@{a}" for i, a in enumerate(arquivos)])
print("postado", m["id"], "cargos marcados:", m.get("mention_roles"))
