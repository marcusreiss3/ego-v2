"""Edição da TV Japão sobre as semifinais dos Jogos Regionais (27/12/2026), só pela API REST do Discord.

  python3 apps/bot/scripts/jornal-semifinal.py            # mostra o texto, não posta
  python3 apps/bot/scripts/jornal-semifinal.py --montar   # corta as artes do Codex e põe selo, falas e título (não posta)
  python3 apps/bot/scripts/jornal-semifinal.py --adm      # prévia no chat adm, sem notificar ninguém
  python3 apps/bot/scripts/jornal-semifinal.py --postar   # posta no #jornal e marca o cargo (uma vez só)

O token entra pelo proxy. Artes: docs/codex/pedido-jornal-semifinal.md. O Codex entrega em ARTES (*.png, sem texto);
--montar grava os .webp finais na mesma pasta. Precisa de Pillow.
"""
import json, os, subprocess, sys
from datetime import datetime, timedelta, timezone

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
ARTES = os.path.join(RAIZ, "art", "jornal-semifinal")
JORNAL, ADM, CARGO = "1511387438105235607", "1513669757365260500", "1511396891458277510"
EVENTOS, CHAMADA, GUILD = "1511156955094192261", "1586917189934391377", "1510360408484089987"
COMECA, FECHA = 1798480800, 1798498800  # final 28/12, 15h às 20h de Brasília
MARCA = "Ryusei fez os seis"

# arquivo: (descrição da imagem, fala na faixa de baixo ou None)
IMAGENS = {
    "00-banner": ("Plantão TV Japão, semifinais dos Jogos Regionais", None),
    "01-ryusei-gowden": ("Ryusei Arakami e Gowden, da Akudo, depois da vitória", "Karla, tem promessas que você não pode cumprir."),
    "02-raul-karla": ("Raul Lucca e Karla no vestiário da Hakuho", "Eu ainda vou ganhar. Melhor esperarem."),
    "03-portillo-romba": ("Raúl Portillo e Tia Romba, da Ikarigaoka, disputam a artilharia", "Devemos buscar a artilharia também."),
    "04-shia-noketsu": ("Shia e Noketsu, da Ikarigaoka, comemoram o jogo sem sofrer gol", "Meus passes vão te alcançar!"),
    "05-donk-snuffy": ("Donk acorda no vestiário e encontra Marc Snuffy com uma bandeja", "Temos um tucano de estimação?"),
    "06-apagao": ("O estádio da Ichigan às escuras durante a semifinal", None),
    "07-nagito-karata": ("Nagito e Karata, da Ichigan, depois da eliminação", "Eu perdi porque não fui egoísta!"),
    "08-gal-karla": ("Gal fecha contrato com Karla e um copinho de sorvete", "Dois pastéis? Fechado!"),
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
            d.text((122, 700), "SEMIFINAIS · JOGOS REGIONAIS", font=fonte("BarlowSemiCondensed-SemiBold.ttf", 66), fill="#F5C542", anchor="ls")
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
      "Aqui é **Daichi Kawamura**, da TV Japão. Uma semifinal teve onze gols. A outra teve nove, todos do mesmo lado. "
      "E a final vai repetir um jogo da 1ª rodada."),
    *materia("akudo", MARCA, "01-ryusei-gowden",
             "**6 a 5** sobre a Hakuho, com os seis gols da Akudo no pé de **Ryusei Arakami**, o melhor em campo. **Gowden** deu uma assistência. "
             "Karla tinha prometido encontrar a Ikarigaoka no último jogo. Depois do apito, Ryusei foi até a escola dela responder:\n"
             '> *"Infelizmente, Karla, tem promessas que você não pode cumprir."*'),
    *materia("hakuho", "Ela prometeu três. Ele fez quatro", "02-raul-karla",
             "**Karla** garantiu a **Raul Lucca** que ele marcaria três vezes. Ele fez **quatro**, **Marc Snuffy** fez um, e não bastou. "
             "Raul jogou a mochila na parede do vestiário. Karla, sem gols pela primeira vez no torneio, tocou no ombro dele:\n"
             '> *"Me perdoe por não te dar a vitória."*\n'
             "E já escolheu para quem torcer na final: a Ikarigaoka."),
    *materia("ikarigaoka", "Um gol separa as duas artilheiras", "03-portillo-romba",
             "**Raúl Portillo** fez cinco, **Tia Romba** fez quatro e foi a melhor em campo nos **9 a 0** sobre a Ichigan. "
             "Na artilharia, Romba tem **14**, e Raúl, **13**. As duas jogam no mesmo time. Alguém vai passar a bola na final?"),
    *materia("ikarigaoka", "A capitã pediu, a defesa entregou", "04-shia-noketsu",
             "De madrugada, **Shia** lançou o desafio:\n"
             '> *"Que tal não tomarmos um gol neste jogo?"*\n'
             "Dito e feito. Ela ainda deu **três assistências**, e **Noketsu**, que tinha levado cinco da Daruma, saiu com o gol zerado e **dois passes para gol**."),
    *materia("ikarigaoka", "O despertador da Hakuho", "05-donk-snuffy",
             "**Donk** dormia num pufe quando **Marc Snuffy** apareceu no vestiário rival. Ele abriu um olho, perguntou se o time tinha um tucano e voltou a dormir. "
             "Acordou com uma bandejada. À noite, comemorou a vaga na bandeira de escanteio."),
    *materia("ichigan", "Apagou tudo, menos a goleada", "06-apagao",
             "A semifinal começou às 19h, e o estádio ficou no escuro. O jogo foi **anulado**, com os gols da Ikarigaoka junto, e voltou do zero horas depois. "
             "O placar, não: terminou em nove."),
    *materia("ichigan", "A sorte de Nagito acabou", "07-nagito-karata",
             "**Ren** jurou que tinha comprado o juiz. Se comprou, veio com defeito. **Nagito** pôs a fé em **Karata**, tentou o passe para ela e não viu mais a bola. "
             "**Lavinho**, seu professor de ginga, não perdoou: \"Tá explicado por que perdeu.\""),
    *materia("hakuho", "Contratado por dois pastéis", "08-gal-karla",
             "**Gal** procurava um time e perguntou se havia sorvete. Karla o levou para a Hakuho e dobrou a pedida do goleiro: refrigerante e pastel de queijo. "
             "A estreia seria na final. Fica para a próxima."),
    SEP,
    t(f"## {e('trofeu-regional')} A grande final: <t:{COMECA}:D>\n"
      f"{jogo('akudo', 'ikarigaoka')}\n"
      f"Das **<t:{COMECA}:t>** às **<t:{FECHA}:t>**. Na 1ª rodada, deu Ikarigaoka: **7 a 2**.\n\n"
      "**Artilharia:** Romba 14 · Raúl Portillo 13 · Karla 11 · Lydia 9 · Ryusei 8\n"
      f'*"A campeã defende a taça ou a Ikarigaoka faz história? Eu sou Daichi Kawamura, e a gente se vê no estádio!"*\n\n<@&{CARGO}>'),
    {"type": 1, "components": [{"type": 2, "style": 5, "label": "Ver a final",
                                "url": f"https://discord.com/channels/{GUILD}/{EVENTOS}/{CHAMADA}"}]},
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
