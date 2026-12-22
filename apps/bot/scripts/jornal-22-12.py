"""Edição de 22/12/2026 da TV Japão (cidade, matéria do Shoei Sion e Jogos Regionais), só pela API REST do Discord.

  python3 apps/bot/scripts/jornal-22-12.py            # mostra o texto, não posta
  python3 apps/bot/scripts/jornal-22-12.py --adm      # prévia no chat adm, sem notificar ninguém
  python3 apps/bot/scripts/jornal-22-12.py --postar   # posta no #jornal e marca o cargo (uma vez só)

O token entra pelo proxy. As fotos da matéria são as da própria TV Japão, baixadas das edições de junho no #jornal.
"""
import json, os, subprocess, sys, tempfile

CAPA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "art", "jornal-tv-japao.webp")
JORNAL, ADM, CARGO = "1511387438105235607", "1513669757365260500", "1511396891458277510"
EVENTOS, ANUNCIO, GUILD = "1511156955094192261", "1584610283140288723", "1510360408484089987"
FOTOS = [("artilheiro.png", "1513315813460017274", "Shoei Sion com o troféu de artilheiro do Regional"),
         ("entrevista.png", "1520549330497437801", "Shoei Sion em entrevista depois de Japão Sub-20 4 x 3 Blue Lock")]
COMECA, FECHA, SEMI, FINAL = 1797962400, 1797980400, 1798308000, 1798394400
MARCA = "O rei que nasceu no Regional"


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
SEP = {"type": 14, "divider": True, "spacing": 1}


def e(nome):
    n = nome.replace("-", "_")
    return f"<:{n}:{EMOJIS[n]}>"


def t(s):
    return {"type": 10, "content": s}


def fotos(*itens):
    return {"type": 12, "items": [{"media": {"url": f"attachment://{a}"}, "description": d} for a, d in itens]}


def esc(a, b):
    nomes = {"aomori": "Aomori", "matsukaze": "Matsukaze", "hakuho": "Hakuho", "ichigan": "Ichigan",
             "kanau": "Kanau", "daruma": "Daruma", "ikarigaoka": "Ikarigaoka", "akudo": "Akudo"}
    return f"{e('escola-' + a)} **{nomes[a]}** × **{nomes[b]}** {e('escola-' + b)}"


PARTES = [
    fotos(("jornal-tv-japao.webp", "TV Japão, edição especial dos Jogos Regionais")),
    t('*"Muito boa tarde, telespectadores!"*\n'
      "Aqui é **Daichi Kawamura**, direto dos estúdios da TV Japão. Hoje tem notícia da cidade, a história de um velho conhecido "
      "e, no fim do programa, tudo sobre os **Jogos Regionais**."),
    SEP,
    t(f"**{e('aviso')} Susto no metrô de Tóquio**\n"
      "Uma embaixadinha quase parou a linha hoje. **Nagito**, da Ichigan, treinava na plataforma quando a bola escapou na direção dos trilhos. "
      "O vento trouxe a bola de volta, e **Roxy**, da Kanau, dominou de primeira, com um café na outra mão. Ninguém se feriu.\n"
      "-# A TV Japão lembra: plataforma não é lugar de treino."),
    t(f"**{e('confronto-vs')} Rivais se encontram no parque**\n"
      "**Dybala**, novo capitão da Akudo, conheceu **Rax**, zagueiro da Matsukaze, ontem à noite. Os dois trocaram histórias de quem mudou de posição: "
      "um era ponta e virou armador, o outro saiu do ataque para a zaga. A despedida já foi em clima de campeonato:\n"
      '> *"Te vejo nos jogos."*'),
    t(f"**{e('escola-daruma')} Provocação no almoço**\n"
      "Num restaurante de Tóquio, **Vibuh**, da Daruma, falou da rivalidade com a Akudo e avisou: a escola vai mostrar do que é capaz. "
      "Quem ouviu foi **Koma Kageyama**, recém-chegada ao Japão e reforço da Aomori."),
    SEP,
    t(f"## {e('trofeu-regional')} {MARCA}\n-# Por onde passou Shoei Sion, o artilheiro do último Regional"),
    fotos(*[(a, d) for a, _, d in FOTOS]),
    t("Em junho, a Akudo levantou a taça com um nome na boca da torcida: **Shoei Sion**. Foram dois gols na semifinal contra a Daruma e o gol do título "
      "contra a Matsukaze, marcado com dois defensores em cima. Artilheiro com **3 gols**, ele resumiu tudo em uma frase:\n"
      '> *"Reis não dividem o trono."*\n'
      "Depois veio a queda. Sion entrou no **Blue Lock** e foi eliminado. Recomeçou no **Whiteford FC**, da Inglaterra, e ajudou o clube a chegar à primeira "
      "final de Copa da sua história. Perdeu a decisão, mas ganhou a convocação para o **Japão Sub-20**.\n\n"
      "O adversário? O próprio Blue Lock. Sion fez **três gols** na vitória por **4 a 3** e falou à nossa equipe:\n"
      '> *"Eu morri no Blue Lock e consegui renascer alguém melhor."*'),
    t("Na **Copa do Mundo Sub-20**, conheceu o outro lado: um passe errado dele abriu o caminho para o empate da Alemanha na semifinal, e o Japão caiu nos pênaltis. "
      "Na disputa do 3º lugar, respondeu com **dois gols** na Itália e voltou para casa com o bronze. "
      "Em setembro, pelo **Bastard München**, foi até a final da Champions League e parou no PXG, nos pênaltis.\n\n"
      "Tudo isso começou em um campeonato de escolas. O mesmo que volta hoje."),
    SEP,
    t(f"## {e('apito')} Os Jogos Regionais começam hoje\n"
      f"*\"É isso mesmo, meus amigos!\"* Oito escolas, uma taça e o trono de artilheiro vago. A 1ª rodada abre às **<t:{COMECA}:t>** e vai até as **<t:{FECHA}:t>**.\n\n"
      f"**Grupo A**\n{esc('aomori', 'matsukaze')}\n{esc('hakuho', 'ichigan')}\n"
      f"**Grupo B**\n{esc('kanau', 'daruma')}\n{esc('ikarigaoka', 'akudo')}\n\n"
      f"Aomori e Matsukaze já abrem com clássico. As rodadas seguem todos os dias no mesmo horário, com pausa no Natal (25/12), semifinais em **<t:{SEMI}:D>** e a grande final em **<t:{FINAL}:D>**.\n"
      f"-# As partidas são na Activity, aba Eventos. Grupos e cronograma completo em <#{EVENTOS}>."),
    t('*"Quem vai ser o próximo a sair daqui para o mundo? A resposta começa hoje. Eu sou Daichi Kawamura, e a gente se vê no estádio!"*\n\n'
      f"<@&{CARGO}>"),
    {"type": 1, "components": [{"type": 2, "style": 5, "label": "Ver o Regional", "url": f"https://discord.com/channels/{GUILD}/{JORNAL}/{ANUNCIO}"}]},
]

letras = sum(len(p["content"]) for p in PARTES if p["type"] == 10)
assert letras <= 4000, letras
if not {"--adm", "--postar"} & set(sys.argv):
    print("\n---\n".join(p["content"] for p in PARTES if p["type"] == 10), f"\n\n{letras} caracteres")
    sys.exit()

valendo = "--postar" in sys.argv
canal = JORNAL if valendo else ADM
if valendo and any(m["author"]["id"] == EU and MARCA in json.dumps(m.get("components"), ensure_ascii=False)
                   for m in api(f"/channels/{canal}/messages?limit=30")):
    raise SystemExit("já postado no #jornal")
with tempfile.TemporaryDirectory() as pasta:
    arquivos = [CAPA]
    for nome, msg, _ in FOTOS:
        arquivos.append(os.path.join(pasta, nome))
        subprocess.run(["curl", "-sSf", "-o", arquivos[-1], api(f"/channels/{JORNAL}/messages/{msg}")["attachments"][0]["url"]], check=True)
    corpo = {"flags": 32768, "allowed_mentions": {"parse": [], "roles": [CARGO] if valendo else []},
             "components": [{"type": 17, "accent_color": 0xE11D2E, "components": PARTES}],
             "attachments": [{"id": i, "filename": os.path.basename(a)} for i, a in enumerate(arquivos)]}
    m = api(f"/channels/{canal}/messages", ["payload_json=" + json.dumps(corpo, ensure_ascii=False)] + [f"files[{i}]=@{a}" for i, a in enumerate(arquivos)])
print("postado", m["id"], "cargos marcados:", m.get("mention_roles"))
