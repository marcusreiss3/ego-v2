"""Edição da TV Japão sobre a 2ª rodada dos Jogos Regionais, só pela API REST do Discord.

  python3 apps/bot/scripts/jornal-rodada-2.py            # mostra o texto, não posta
  python3 apps/bot/scripts/jornal-rodada-2.py --montar   # corta as artes do Codex e põe selo, falas e título (não posta)
  python3 apps/bot/scripts/jornal-rodada-2.py --adm      # prévia no chat adm, sem notificar ninguém
  python3 apps/bot/scripts/jornal-rodada-2.py --postar   # posta no #jornal e marca o cargo (uma vez só)

O token entra pelo proxy. Artes: docs/codex/pedido-jornal-rodada-2.md. O Codex entrega em ARTES (*.png, sem texto);
--montar grava os .webp finais na mesma pasta. Precisa de Pillow.
"""
import json, os, subprocess, sys
from datetime import datetime, timedelta, timezone

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
ARTES = os.path.join(RAIZ, "art", "jornal-rodada-2")
JORNAL, ADM, CARGO = "1511387438105235607", "1513669757365260500", "1511396891458277510"
EVENTOS, TABELA, GUILD = "1511156955094192261", "1585437417987514418", "1510360408484089987"
COMECA, FECHA = 1798308000, 1798326000  # 26/12, 15h e 20h de Brasília
MARCA = "Romba prometeu seis. Karla fez"

# arquivo: (descrição da imagem, fala na faixa de baixo ou None)
IMAGENS = {
    "00-banner": ("Plantão TV Japão, 2ª rodada dos Jogos Regionais", None),
    "01-karla-seven": ("Karla e Seven, da Hakuho, depois da goleada", "Digam ao Ikarigaoka que nós vamos buscá-lo."),
    "02-noketsu-romba": ("Noketsu lança a bola e Tia Romba dispara, pela Ikarigaoka", "Pode deixar comigo, nenhuma vai passar!"),
    "03-ryusei-brayan": ("Ryusei Arakami e Brayan comemoram pela Akudo", None),
    "04-leonardo": ("Leonardo Lorenzi Jr diante dos colegas da Daruma", "Eu sou o rei deste tabuleiro."),
    "05-lydia-dante": ("Lydia e Dante, da Matsukaze, com a bola do jogo", None),
    "06-nagito-ren": ("Nagito comemora o seu gol com Ren, pela Ichigan", None),
    "07-jv-karla": ("Jv, da Aomori, encara Karla no túnel", None),
    "08-gabzera": ("GABZERA no vestiário da Kanau", None),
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
            d.text((122, 700), "2ª RODADA · JOGOS REGIONAIS", font=fonte("BarlowSemiCondensed-SemiBold.ttf", 66), fill="#F5C542", anchor="ls")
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
      "Aqui é **Daichi Kawamura**, da TV Japão. A 2ª rodada teve **21 gols em quatro jogos**, promessa cumprida pela pessoa errada "
      "e um rei sem coroa. Vamos a **quem jogou**."),
    *materia("hakuho", MARCA, "01-karla-seven",
             "Lembram dos seis gols que Tia Romba prometeu? **Karla** fez os seis, nos **7 a 2** sobre a Aomori. **Seven** marcou o outro "
             "e foi o melhor em campo. São duas vitórias em dois jogos, e Karla já escolheu o próximo alvo:\n"
             '> *"Digam ao Ikarigaoka que nós vamos buscá-lo."*'),
    *materia("ikarigaoka", "O goleiro que dá assistência", "02-noketsu-romba",
             "Antes do jogo, **Noketsu** treinou com **Nicolas**, levou um gol logo no primeiro chute e ouviu:\n"
             '> *"Tem certeza que você é goleiro? Essa passou voando!"*\n'
             "A resposta veio nos **4 a 0** sobre a Kanau: nenhum gol sofrido, **duas assistências** e o prêmio de melhor em campo. "
             "**Tia Romba** fez três, e **Raúl Portillo** completou. Romba e Karla dividem a artilharia, com **7 gols** cada."),
    *materia("akudo", "Uma canela, um passe, dois gols", "03-ryusei-brayan",
             "**Ryusei Arakami** pediu para não jogar recuado e, no corredor da escola, ainda chutou a canela de **Brayan**. O recado era sério:\n"
             '> *"Agora iremos jogar com a nossa vida, ouviu?"*\n'
             "Brayan ouviu e deu até assistência. Ryusei fez os dois gols do **2 a 1** sobre a Daruma, e a atual campeã está viva."),
    *materia("daruma", "O rei jogou bem. O reino caiu", "04-leonardo",
             "**Leonardo Lorenzi Jr** chegou ao vestiário mandando nos colegas:\n"
             '> *"Me sirvam, meus peões. Eu sou o rei deste tabuleiro."*\n'
             "**Lavinho** se apresentou como o imperador que acabaria com aquele reinado. Leonardo fez o gol da Daruma e foi o melhor em campo, "
             "mas a vitória ficou com a Akudo."),
    *materia("matsukaze", "De um gol para três", "05-lydia-dante",
             "Na última edição, dissemos que a Matsukaze apostava em **Lydia** para reagir. Ela fez **os três gols** do **3 a 2** sobre a Ichigan. "
             "**Dante** foi eleito o melhor em campo, e a escola entrou na zona de classificação."),
    *materia("ichigan", "A bola chegou em Nagito", "06-nagito-ren",
             "Ele queria a bola, recebeu e marcou. **Ren** fez o outro, mas a Ichigan perdeu de novo por um gol. **Nagito** ficou dividido:\n"
             '> *"Meu jogo foi um desastre, mas pelo menos marquei um gol. Foi meu primeiro em uma partida desse nível."*'),
    *materia("aomori", "Jv já escolheu a sua caça", "07-jv-karla",
             "**Jv** gostou da própria foto no nosso jornal e fez os dois gols da Aomori. Depois da goleada, foi falar com Karla:\n"
             '> *"Você virou minha caça. Ninguém rouba o meu pódio."*\n'
             "No vestiário, **Sayuri** não se conformava com a distância entre os times: *\"Eu preciso melhorar.\"*"),
    *materia("kanau", "GABZERA pede um milagre", "08-gabzera",
             "Duas derrotas, nenhum gol marcado. **GABZERA** sentou no chão do vestiário e chorou. A conta é cruel, mas ainda existe: "
             "vencer a Akudo, torcer contra a Daruma e tirar a diferença no saldo de gols."),
    SEP,
    t(f"## {e('calendario-evento')} Pausa no Natal, decisão no dia 26\n"
      "**Não há jogos nos dias 24 e 25/12.** A 3ª rodada, última da fase de grupos, é em "
      f"**<t:{COMECA}:D>**, das **<t:{COMECA}:t>** às **<t:{FECHA}:t>**:\n"
      f"{jogo('ichigan', 'aomori')}\n{jogo('matsukaze', 'hakuho')}\n{jogo('akudo', 'kanau')}\n{jogo('daruma', 'ikarigaoka')}\n\n"
      "Os dois primeiros de cada grupo vão às semifinais, e **ninguém está garantido nem eliminado**.\n"
      f'*"Romba ou Karla? Eu sou Daichi Kawamura. Feliz Natal, e a gente se vê no estádio!"*\n\n<@&{CARGO}>'),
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
