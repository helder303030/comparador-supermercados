"""Lê os folhetos da Madeira e dos Açores, que são só imagens. Cada folheto lê-se uma só vez.
Uso: python mcp-server/ler_folhetos.py pasta  (parte de folhetos.json e escreve folhetos-lidos.json)"""
import json
import re
import sys
import time
import urllib.request
from datetime import date
from pathlib import Path

import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR
from folheto_imagens import ler_pagina

VERSAO = 1  # mudar quando a leitura melhorar, para se lerem outra vez
AGENTE = "ComparadorSupermercados/1.0 (projeto pessoal)"
MAX_FOLHETOS, MAX_PAGINAS, ESPERA = 4, 60, 1.5


def pedir(url):
    time.sleep(ESPERA)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENTE, "Referer": "https://folhetos.pingodoce.pt/"}), timeout=40) as r:
        return r.read()


def paginas(h):
    """Endereços das imagens das páginas, como o próprio folheto as pede."""
    def campo(nome):
        return json.JSONDecoder().raw_decode(h[h.index(f'"{nome}":') + len(nome) + 3:])[0]
    aws = campo("aws")
    if not re.match(r"https://cdn\.ipaper\.io/", aws["url"]):
        raise ValueError("imagens noutro endereço")
    return [f'{aws["url"]}Pages/{int(n)}/Zoom.jpg?{aws["policy"]}' for n in campo("pages")[:MAX_PAGINAS]]


def main(pasta):
    ler = lambda f: json.loads((pasta / f).read_text("utf8")) if (pasta / f).exists() else {}
    folhetos = [f for f in ler("folhetos.json").get("folhetos", []) if f["loja"] == "pingo-doce" and f.get("regiao") in ("madeira", "acores")]
    hoje = date.today().isoformat()
    antes = {x["url"]: x for x in ler("folhetos-lidos.json").get("folhetos", []) if x["fim"] >= hoje}
    guardar = lambda: (pasta / "folhetos-lidos.json").write_text(json.dumps({"versao": 1, "folhetos": list(antes.values())}, ensure_ascii=False), "utf8")
    guardar()
    motor, novos = None, 0
    for f in folhetos:
        if antes.get(f["url"], {}).get("versao") == VERSAO or novos >= MAX_FOLHETOS or not f["url"].startswith("https://folhetos.pingodoce.pt/"):
            continue
        novos += 1
        try:
            motor = motor or RapidOCR()
            artigos, fora = [], 0
            for u in paginas(pedir(f["url"]).decode("utf8")):
                a, falhas = ler_pagina(motor, cv2.imdecode(np.frombuffer(pedir(u), np.uint8), cv2.IMREAD_COLOR))
                artigos += a
                fora += len(falhas)
            print(f'{f["nome"]}: {len(artigos)} artigos lidos, {fora} de fora por não baterem certo')
            antes[f["url"]] = {**{k: f[k] for k in ("url", "nome", "regiao", "inicio", "fim")}, "versao": VERSAO, "artigos": artigos}
            guardar()
        except Exception as e:  # um folheto que falhe não estraga os outros; tenta-se na próxima leitura
            print(f'::warning::{f["nome"]}: {type(e).__name__} {str(e)[:120]}')


if __name__ == "__main__":
    main(Path(sys.argv[1]))
