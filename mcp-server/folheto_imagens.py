"""Folhetos que são só imagens (Madeira e Açores do Pingo Doce): lê nome, tamanho, preço antigo, percentagem e preço novo.
Só devolve um artigo quando os números batem certo entre si; na dúvida, fica de fora. Uso: ver ler_folhetos.py."""
import re
import cv2
import numpy as np

ESCALA = 1.6
ANTIGO = re.compile(r"^\D{0,2}(\d{1,3})\s?[.,]?\s?(\d\d)\s?[E€eC]?\s?/\s?(kg|k9|emb|unid|un|pack|lt?|dose)\b", re.I)
SEM_NOME = re.compile(r"^(poupe|mais ?de|super|desconto|ate|metade|do valor|kg|emb\.?|unid\.?|ou mais|exclusivo|novo|desde:?|\d{1,2} ?[%°]?)$", re.I)


def linhas(motor, img):
    """[(x0, y0, x1, y1, texto)] da página."""
    r, _ = motor(cv2.resize(img, None, fx=ESCALA, fy=ESCALA, interpolation=cv2.INTER_CUBIC))
    return [(b[0][0] / ESCALA, b[0][1] / ESCALA, b[2][0] / ESCALA, b[2][1] / ESCALA, t.strip()) for b, t, c in (r or []) if float(c) > 0.5]


def so_ler(motor, img):
    r, _ = motor.text_recognizer([img])
    return r[0][0] if r else ""


UNIDADE = re.compile(r"^(kg|k9|emb\.?|unid\.?|un\.?|pack|lt)$", re.I)
CAMPANHA = re.compile(r"\d ?%|^\d{2}[°*]?$|poupe|mais ?de|ou mais|^at[eé]$|desconto|metade", re.I)


def circulos(img, ls):
    """Manchas do tamanho de um preço: [(x, y, w, h, claro, unidade)]. Amarelas com números escuros, ou vermelhas com números brancos."""
    b, g, r = (img[..., i].astype(int) for i in range(3))
    saida = []
    for claro, cor in ((False, (r > 230) & (g > 200) & (b < 100)), (True, (r > 195) & (g < 70) & (b < 80))):
        m = cv2.morphologyEx(cor.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        _, _, st, _ = cv2.connectedComponentsWithStats(m)
        for x, y, w, h, a in st[1:].tolist():
            if not (60 < w < 230 and 55 < h < 230 and a > 0.45 * w * h):
                continue
            dentro = [k[4] for k in ls if x < (k[0] + k[2]) / 2 < x + w and y < (k[1] + k[3]) / 2 < y + h]
            if claro and any(CAMPANHA.search(t) for t in dentro):
                continue  # é a percentagem, não um preço
            un = next((("kg" if t[:1].lower() == "k" else "un") for t in dentro if UNIDADE.match(t)), None)
            if claro and not un:
                continue
            saida.append((x, y, w, h, claro, un))
    return saida


def precos_do_circulo(motor, img, c):
    """O preço é um número grande (euros) com os cêntimos pequenos em cima: leem-se à parte, de várias maneiras."""
    x, y, w, h, claro, _ = c
    f = 4
    cor = cv2.resize(img[y:y + h, x:x + w], None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC)
    lidos = []

    def numero(tela):
        t = so_ler(motor, cv2.cvtColor(tela, cv2.COLOR_GRAY2BGR))
        for a, b in (("O", "0"), ("o", "0"), ("Q", "0"), ("l", "1"), ("I", "1"), ("S", "5"), ("g", "9"), ("q", "9"), ("b", "6"), ("B", "8")):
            t = t.replace(a, b)
        return re.sub(r"\D", "", t)
    for limite in (105, 75, 140):
        # O vermelho é o que melhor separa os números escuros do amarelo; o verde, os brancos do vermelho.
        m = (cor[..., 1] > 255 - limite if claro else cor[..., 2] < limite).astype(np.uint8)
        _, rot, st, _ = cv2.connectedComponentsWithStats(m)
        # Os cantos escuros (o fundo da página, fora do círculo) tocam na margem.
        p = [(*s, i + 1) for i, s in enumerate(st[1:].tolist()) if s[4] > 200 and s[0] > 2 and s[1] > 2 and s[0] + s[2] < w * f - 2 and s[1] + s[3] < h * f - 2 and s[2] < 0.5 * w * f]
        if not p:
            continue
        alto = max(s[3] for s in p)
        if alto < 0.24 * h * f:
            continue
        # O 1 e a vírgula podem tocar-se: aceita-se um pouco mais alto ou mais baixo.
        grandes = sorted(s for s in p if s[3] > 0.72 * alto)
        topo, fim = min(s[1] for s in grandes), max(s[0] + s[2] for s in grandes)
        pequenos = sorted(s for s in p if 0.3 * alto < s[3] < 0.68 * alto and s[1] < topo + 0.3 * alto and s[0] > fim - 0.3 * alto)

        def ler(ps, folga):
            x0, y0 = min(s[0] for s in ps), min(s[1] for s in ps)
            x1, y1 = max(s[0] + s[2] for s in ps), max(s[1] + s[3] for s in ps)
            tela = np.full((y1 - y0 + 2 * folga, x1 - x0 + 2 * folga + 20), 255, np.uint8)
            tela[folga:folga + y1 - y0, folga + 10:folga + 10 + x1 - x0][np.isin(rot[y0:y1, x0:x1], [s[5] for s in ps])] = 0
            return numero(tela)
        for folga in (30, 14):
            euros = ler(grandes, folga)
            for n in (2, 3):  # sem e com o "€", que por vezes ajuda a ler o resto
                if len(pequenos) < n or not euros or len(euros) > 2:
                    continue
                cents = ler(pequenos[:n], folga)
                if len(cents) == 2 or (n == 3 and len(cents) == 3):
                    lidos.append(float(f"{euros}.{cents[:2]}"))
    return lidos


def bate(antes, novo, pct, exato, ate=False):
    """"POUPE 25%" é o valor certo; "MAIS DE 25%" é arredondado para baixo, de 5 em 5."""
    if not novo or not antes or novo >= antes:
        return False
    d = (1 - novo / antes) * 100
    if ate:
        return pct is None or 3 <= d <= pct + 1.3
    return pct is None or (abs(d - pct) <= 1.3 if exato else pct - 0.6 <= d < pct + 6)


def ler_pagina(motor, img):
    ls = linhas(motor, img)
    cs = circulos(img, ls)
    antigos = [k for k in ls if ANTIGO.match(k[4])]
    tipo = lambda t: "kg" if t.lower() in ("kg", "k9") else "un"
    artigos, falhas = [], []
    for l in ls:
        m = ANTIGO.match(l[4])
        if not m:
            continue
        antes = float(f"{m[1]}.{m[2]}")
        # Por baixo ou por cima do preço antigo pode estar o preço por kg: há dois candidatos, e quem decide é a unidade do círculo.
        vizinho = any(k is not l and abs(k[0] - l[0]) < 60 and abs(k[1] - l[1]) < 2.2 * (l[3] - l[1]) for k in antigos)
        # O nome são as linhas por cima do preço antigo, encostadas ao mesmo lado.
        bloco, topo, alt = [], l, l[3] - l[1]
        while True:
            cima = [k for k in ls if k is not topo and k[1] < topo[1] - 4 and topo[1] - k[3] < 0.75 * alt
                    and (abs(k[0] - l[0]) < 16 or abs(k[2] - l[2]) < 12) and not SEM_NOME.match(k[4])]
            if not cima:
                break
            topo = max(cima, key=lambda k: k[1])
            if not ANTIGO.match(topo[4]):
                bloco.insert(0, topo)
        if not bloco or not cs:
            falhas.append((l[4], "sem nome" if cs else "sem preço novo"))
            continue
        x0, y0, x1, y1 = min(k[0] for k in bloco), bloco[0][1], max(k[2] for k in bloco), l[3]
        # O círculo está ao lado (ou por cima) da margem a que o texto está encostado, e não do lado do artigo vizinho.
        todas = [*bloco, l]
        esquerda = sum(abs(k[0] - l[0]) < 16 for k in todas) >= sum(abs(k[2] - l[2]) < 12 for k in todas)
        a, b = (x0, x0 + 40) if esquerda else (x1 - 40, x1)
        longe = lambda c: max(a - c[0] - c[2], c[0] - b, 0) + max(y0 - c[1] - c[3], c[1] - y1, 0)
        ordem = sorted(cs, key=longe)
        c = ordem[0]
        nome = re.sub(r"\s*[|I1l/]?\s?\d{1,3},\d{1,3}\s?[E€e]?\s?/?\s?(kg|lt?)\b.*$", "", " ".join(k[4] for k in bloco), flags=re.I)
        if longe(c) > 60:
            falhas.append((nome, "sem preço novo por perto"))
            continue
        if len(ordem) > 1 and longe(ordem[1]) < longe(c) + 8:
            falhas.append((nome, "dois preços à mesma distância"))
            continue
        if (c[5] or not vizinho) and c[5] not in (None, tipo(m[3])):
            falhas.append((nome, "o preço novo é noutra unidade"))
            continue
        if vizinho and not c[5]:
            falhas.append((nome, "não se sabe qual é o preço antigo"))
            continue
        lidos = precos_do_circulo(motor, img, c)
        # A percentagem está no vermelho, logo por cima do círculo.
        zona = [] if c[4] else [k for k in ls if c[0] - 15 < (k[0] + k[2]) / 2 < c[0] + c[2] + 15 and c[1] - 1.1 * c[3] < (k[1] + k[3]) / 2 < c[1] + 8]
        pct = next((int(g[1]) for k in zona if (g := re.match(r"^(\d{2}) ?[%°]?\D?$", k[4]))), None)
        texto = " ".join(k[4] for k in zona).lower()
        if "metade" in texto:
            pct = 50
        exato = "poupe" in texto and "metade" not in texto
        certos = [v for v in lidos if bate(antes, v, pct, exato, "ate" in texto.split() or "até" in texto.split())]
        novo = max(set(certos), key=certos.count) if certos else None
        # Sem percentagem não há como confirmar: só serve se todas as leituras derem o mesmo.
        if novo is None or (pct is None and (len(set(lidos)) > 1 or len(lidos) < 3)) or certos.count(novo) < len(certos) * 0.6:
            falhas.append((nome, f"não bate: {antes} → {lidos}, {pct}%"))
            continue
        artigos.append({"nome": nome, "antes": antes, "preco": novo, "por": tipo(m[3]), "pct": pct, "circulo": c})
    # Cada círculo é de um só artigo: se dois o quiserem, não se sabe de qual é.
    usados = [a["circulo"] for a in artigos]
    falhas += [(a["nome"], "preço disputado por dois artigos") for a in artigos if usados.count(a["circulo"]) > 1]
    return [{k: v for k, v in a.items() if k != "circulo"} for a in artigos if usados.count(a["circulo"]) == 1], falhas
