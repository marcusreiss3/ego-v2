"""Edição da TV Japão sobre a final dos Jogos Regionais (28/12/2026), só pela API REST do Discord.

  python3 apps/bot/scripts/jornal-final.py            # mostra o texto, não posta
  python3 apps/bot/scripts/jornal-final.py --montar   # corta as artes do Codex e põe selo, falas e título (não posta)
  python3 apps/bot/scripts/jornal-final.py --adm      # prévia no chat adm, sem notificar ninguém
  python3 apps/bot/scripts/jornal-final.py --postar   # posta no #jornal e marca o cargo (uma vez só)

O token entra pelo proxy. Artes: docs/codex/pedido-jornal-final.md. O Codex entrega em ARTES (*.png, sem texto);
--montar grava os .webp finais na mesma pasta. Precisa de Pillow.
"""
import json, os, subprocess, sys
from datetime import datetime, timedelta, timezone

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
ARTES = os.path.join(RAIZ, "art", "jornal-final")
JORNAL, ADM, CARGO = "1511387438105235607", "1513669757365260500", "1511396891458277510"
EVENTOS, RESULTADO, GUILD = "1511156955094192261", "1587249336339931186", "1510360408484089987"
MARCA = "A colina não recua"

# arquivo: (descrição da imagem, fala na faixa de baixo ou None)
IMAGENS = {
    "00-banner": ("Plantão TV Japão, a final dos Jogos Regionais", None),
    "01-cinco-gols": ("A camisa de cabelo rosa da Ikarigaoka comemora os cinco gols", "Acho que ficou claro quem brilhou!"),
    "02-muralha": ("O goleiro da Ikarigaoka encontra a torcedora na grade", "Defendi tudo, Karla!"),
    "03-taca": ("A Ikarigaoka ergue a taça dos Jogos Regionais", None),
    "04-balde": ("Balde de gelo no goleiro dentro do vestiário campeão", "Campeões pegam peste negra!"),
    "05-promessa": ("Duas campeãs no banco do vestiário, de medalha no peito", "Obrigada por jogar comigo."),
    "06-ryusei": ("Ryusei Arakami sozinho no banco depois da derrota", "Pela primeira vez, quero vencer."),
    "07-carta": ("Uma carta do Blue Lock chega ao vestiário", "Vocês também receberam isso?"),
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
            d.text((122, 700), "A GRANDE FINAL · JOGOS REGIONAIS", font=fonte("BarlowSemiCondensed-SemiBold.ttf", 66), fill="#F5C542", anchor="ls")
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
      "Aqui é **Daichi Kawamura**, da TV Japão. A final de segunda repetiu um jogo da 1ª rodada, e a resposta foi ainda mais dura: "
      "**Akudo 0 × 7 Ikarigaoka**. A campeã caiu, e a colina tem sua primeira taça."),
    *materia("ikarigaoka", "Cinco na final, dezenove na conta", "01-cinco-gols",
             "**Tia Romba** fez **cinco**, levou o destaque da final, o MVP e a artilharia com **19 gols**. **Raúl Portillo** fez os outros dois "
             "e fechou com 15. Romba avisou quem brilhou. A resposta de Raúl:\n"
             '> *"Mas você é muita exibida!"*'),
    *materia("ikarigaoka", "O goleiro que mais deu passe para gol", "02-muralha",
             "De manhã, **Noketsu** prometeu: o gol da Ikarigaoka não ia estar aberto. Não esteve, pelo segundo mata-mata seguido. "
             "Ele ainda deu uma assistência e terminou como **Muralha** e **Garçom** do torneio, com **7 passes para gol**. "
             "Depois correu até **Karla**, da Hakuho, que respondeu:\n"
             '> *"Nunca estive mais orgulhosa. Não levou um."*'),
    *materia("ikarigaoka", MARCA, "03-taca",
             "Cinco jogos, **cinco vitórias**, 34 gols feitos e 7 sofridos. No mata-mata, **16 a 0**. "
             "**Shia**, **Noketsu**, **Tia Romba**, **Raúl Portillo**, **Nicolas D'alessandro Penaltric** e **Donk** são os campeões. "
             "Até **Nagito**, eliminado por eles, viu a foto e admitiu:\n"
             '> *"Eles realmente eram de outro mundo."*'),
    *materia("ikarigaoka", "Banho de campeão", "04-balde",
             "**Raúl** entrou no vestiário trocando a medalha de prata pela de ouro. **Donk** veio atrás com um balde de água e gelo "
             "e despejou tudo em Noketsu, que perguntou e se pegasse um resfriado. Segundo Donk, resfriado é coisa de segundo lugar."),
    *materia("ikarigaoka", "Sem assistência, com promessa", "05-promessa",
             "**Raúl**, com quatro desarmes na final, pediu desculpa a **Shia** por não ter dado um passe para gol a ela. Shia respondeu que "
             "o time terminou invicto e isso bastava. Raúl chama a parceria de *casamento do futebol*."),
    *materia("akudo", "A derrota que acordou o imperador", "06-ryusei",
             "**Ryusei Arakami**, autor dos seis gols na semifinal, passou em branco. Ele lembrou que dois contra cinco é complicado "
             "e voltou para a Akudo pensativo:\n"
             '> *"Que sentimento estranho. Pela primeira vez eu estou com vontade de vencer."*'),
    *materia("ikarigaoka", "E agora? Chegou uma carta", "07-carta",
             "No dia seguinte, **Donk** apareceu no vestiário com um convite do **Blue Lock**. Raúl quer saber o que acontece se a dupla "
             "cair em times diferentes. Shia acha que tudo se dá um jeito. **Karla** já pede a revanche que não houve: "
             "amistoso entre Ikarigaoka e Hakuho, com data sugerida de **11 de janeiro**."),
    SEP,
    t(f"## {e('trofeu-regional')} Os donos do Regional\n"
      "**Artilheira:** Tia Romba, 19 gols\n**Garçom:** Noketsu, 7 assistências\n**MVP:** Tia Romba\n**Muralha:** Noketsu\n\n"
      f'*"Em junho, o título foi da Akudo. Hoje ele mora na colina. Eu sou Daichi Kawamura, e a gente se vê no estádio!"*\n\n<@&{CARGO}>'),
    {"type": 1, "components": [{"type": 2, "style": 5, "label": "Ver o placar da final",
                                "url": f"https://discord.com/channels/{GUILD}/{EVENTOS}/{RESULTADO}"}]},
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
