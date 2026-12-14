#!/usr/bin/env python3
"""Gera assets/print.png e assets/demo.gif (820x460) do ARA 455 Turno.

Identidade: quadro de turnos de fábrica — parede de tijolos, placa
de esmalte verde industrial com relógio de ponto e sirene, esteira
de cobertura da semana, cartões de ponto pendurados e faixa de
avisos. Os números desenhados são os reais da demonstração
(5 pessoas, 15 turnos, 174h-pessoa, cobertura de 92,86%, lacuna de
12h na noite de quinta, Ana com 54h, Elisa a próxima sugerida).
Requer Pillow; não faz parte do runtime do agente.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
W, H = 820, 460
PAREDE = (207, 212, 201)
JUNTA = (168, 176, 162)
VERDE = (29, 77, 59)
VERDE_CLARO = (207, 227, 214)
CREME = (244, 239, 227)
PAPEL = (253, 248, 234)
MOSTARDA = (217, 164, 65)
VERMELHO = (192, 57, 43)
VERMELHO_ESCURO = (122, 31, 22)
MARINHO = (28, 47, 87)
TINTA = (38, 48, 42)
CINZA = (67, 82, 74)
CORTICA = (232, 220, 192)
BORDA_CARTAO = (203, 189, 147)

FONTES = "/usr/share/fonts/truetype/dejavu/"
SANS = FONTES + "DejaVuSans.ttf"
SANS_B = FONTES + "DejaVuSans-Bold.ttf"
MONO = FONTES + "DejaVuSansMono.ttf"


def fonte(tamanho, negrito=False, mono=False):
    caminho = MONO if mono else (SANS_B if negrito else SANS)
    return ImageFont.truetype(caminho, tamanho)


# nome, horas, noite, fim de semana, turnos, carimbo — saída real do demo
PESSOAS = [
    ("ANA", 54, 24, 18, 5, "SOBRECARGA"),
    ("BRUNO", 36, 8, 12, 3, None),
    ("CARLA", 36, 8, 20, 3, None),
    ("DIEGO", 24, 8, 4, 2, None),
    ("ELISA", 24, 0, 12, 2, "PRÓXIMO"),
]
# esteira: (inicio_h, fim_h, tipo) sobre o período de 168h
ESTEIRA = [
    (0, 84, "coberto"), (84, 96, "lacuna"), (96, 120, "coberto"),
    (120, 132, "duplo"), (132, 144, "coberto"), (144, 150, "duplo"),
    (150, 168, "coberto"),
]
CORES_ESTEIRA = {"coberto": (46, 125, 91), "duplo": MOSTARDA, "lacuna": VERMELHO}


def parede(d):
    d.rectangle([0, 0, W, H], fill=PAREDE)
    for y in range(0, H, 40):
        d.line([0, y, W, y], fill=JUNTA, width=2)
    for fileira, y in enumerate(range(0, H, 40)):
        desloc = 48 if fileira % 2 else 0
        for x in range(desloc, W, 96):
            d.line([x, y, x, y + 40], fill=JUNTA, width=2)


def relogio(d, cx, cy, r, segundos):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=PAPEL, outline=TINTA, width=5)
    for ang in (0, 90, 180, 270):
        rad = math.radians(ang)
        d.line([cx + (r - 9) * math.sin(rad), cy - (r - 9) * math.cos(rad),
                cx + (r - 3) * math.sin(rad), cy - (r - 3) * math.cos(rad)],
               fill=TINTA, width=3)
    # 08:00 em ponto: hora da troca de turno
    d.line([cx, cy, cx + 0.55 * r * math.sin(math.radians(240)),
            cy - 0.55 * r * math.cos(math.radians(240))], fill=TINTA, width=5)
    d.line([cx, cy, cx, cy - 0.78 * r], fill=VERDE, width=4)
    rad = math.radians(segundos * 6)
    d.line([cx, cy + 6, cx + 0.85 * r * math.sin(rad),
            cy - 0.85 * r * math.cos(rad)], fill=VERMELHO, width=2)
    d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=VERMELHO)


def sirene(d, cx, cy, acesa):
    cor = (255, 110, 90) if acesa else VERMELHO
    d.pieslice([cx - 27, cy - 30, cx + 27, cy + 24], 180, 360, fill=cor,
               outline=CREME, width=3)
    d.rectangle([cx - 27, cy - 4, cx + 27, cy + 2], fill=cor)
    d.ellipse([cx - 14, cy - 24, cx - 2, cy - 12], fill=(255, 190, 175))
    d.rectangle([cx - 33, cy + 4, cx + 33, cy + 13], fill=TINTA)
    d.text((cx, cy + 20), "1 LACUNA!", font=fonte(11, True),
           fill=(255, 233, 184), anchor="ma")



def desenhar(progresso=1.0, quadro=0):
    img = Image.new("RGB", (W, H), PAREDE)
    d = ImageDraw.Draw(img)
    parede(d)

    # Placa de esmalte.
    d.rounded_rectangle([26, 18, 794, 122], 8, fill=VERDE, outline=CREME, width=5)
    for px in (42, 778):
        d.ellipse([px - 6, 28, px + 6, 40], fill=(220, 224, 214), outline=CINZA, width=2)
    d.rounded_rectangle([50, 44, 142, 98], 5, fill=MOSTARDA, outline=CREME, width=3)
    d.text((96, 71), "455", font=fonte(34, True), fill=VERDE, anchor="mm")
    d.text((162, 40), "QUADRO DE TURNOS", font=fonte(33, True), fill=(255, 255, 255))
    d.text((164, 82), "Quem bate o ponto, quem cobre a noite.",
           font=fonte(17), fill=VERDE_CLARO)
    relogio(d, 648, 60, 36, quadro % 60)
    d.text((648, 100), "08:00", font=fonte(11, mono=True),
           fill=(255, 233, 184), anchor="ma")
    # A sirene acende quando a esteira revela a lacuna (84h de 168h).
    sirene(d, 742, 66, acesa=progresso * 168 >= 84 and quadro % 2 == 0)

    # Esteira de cobertura.
    d.text((28, 134), "ESTEIRA DE COBERTURA — SEMANA DE EXEMPLO (UTC)",
           font=fonte(13, True), fill=VERDE)
    x0, x1, y0, y1 = 28, 792, 156, 184
    d.rectangle([x0, y0, x1, y1], fill=(255, 255, 255), outline=TINTA, width=3)
    revelado = progresso * 168
    for inicio, fim, tipo in ESTEIRA:
        if inicio >= revelado:
            break
        fim_visivel = min(fim, revelado)
        xa = x0 + (x1 - x0) * inicio / 168
        xb = x0 + (x1 - x0) * fim_visivel / 168
        d.rectangle([xa, y0 + 2, xb, y1 - 2], fill=CORES_ESTEIRA[tipo])
        if tipo == "lacuna":
            for hx in range(int(xa) - 24, int(xb), 12):
                d.line([hx, y1 - 2, hx + 24, y0 + 2], fill=CREME, width=4)
    d.text((28, 190), "cobertura de 92,86%  ·  12h descobertas (noite de quinta)"
           "  ·  18h em dobro", font=fonte(14), fill=CINZA)

    # Cartões de ponto, um a um conforme o progresso.
    largura_cartao, altura_cartao, topo = 144, 158, 222
    for i, (nome, horas, noite, fds, turnos, selo) in enumerate(PESSOAS):
        if progresso < 0.25 + i * 0.14:
            continue
        x = 28 + i * (largura_cartao + 10)
        d.rounded_rectangle([x, topo + 4, x + largura_cartao, topo + altura_cartao + 4],
                            4, fill=(150, 158, 146))
        d.rectangle([x, topo, x + largura_cartao, topo + altura_cartao],
                    fill=PAPEL, outline=BORDA_CARTAO, width=2)
        cx = x + largura_cartao // 2
        d.ellipse([cx - 8, topo + 8, cx + 8, topo + 24], fill=PAREDE,
                  outline=BORDA_CARTAO, width=2)
        d.text((x + 12, topo + 34), nome, font=fonte(19, True), fill=TINTA)
        d.text((x + 12, topo + 60), f"plataforma · {turnos} turnos",
               font=fonte(11), fill=(122, 106, 63))
        # barra dia/noite proporcional às horas (máx. 54h)
        barra_largura = (largura_cartao - 24) * horas / 54
        noite_largura = barra_largura * noite / horas if horas else 0
        cor_dia = VERMELHO if horas > 48 else (46, 125, 91)
        d.rectangle([x + 12, topo + 84, x + 12 + barra_largura, topo + 100],
                    fill=cor_dia, outline=TINTA, width=2)
        if noite_largura > 0:
            d.rectangle([x + 12 + barra_largura - noite_largura, topo + 84,
                         x + 12 + barra_largura, topo + 100], fill=MARINHO)
        d.text((x + 12, topo + 108), f"{horas}h no período",
               font=fonte(14, True, mono=True), fill=TINTA)
        d.text((x + 12, topo + 130), f"noite {noite}h · fds {fds}h",
               font=fonte(12, mono=True), fill=CINZA)
        if selo:
            cor = VERMELHO if selo == "SOBRECARGA" else (46, 125, 91)
            d.rounded_rectangle(
                [x + largura_cartao - 94, topo + 7, x + largura_cartao - 7, topo + 27],
                9, fill=cor)
            d.text((x + largura_cartao - 50, topo + 17), selo,
                   font=fonte(10, True), fill=(255, 255, 255), anchor="mm")

    # Faixa de avisos em cortiça.
    d.rounded_rectangle([26, 396, 794, 444], 5, fill=CORTICA,
                        outline=(138, 109, 59), width=5)
    d.text((44, 406), "AVISOS:  noite de quinta sem ninguém (12h)  ·  "
           "Ana: 54h na semana, descanso zero",
           font=fonte(14, True), fill=(90, 66, 20))
    d.text((44, 426), "Rodízio justo: Elisa é a próxima sugerida  ·  "
           "Gini 0,1655  ·  média 34,8h",
           font=fonte(14), fill=(90, 66, 20))
    return img


def main():
    assets = RAIZ / "assets"
    assets.mkdir(exist_ok=True)
    print_png = desenhar(1.0, quadro=0)
    print_png.save(assets / "print.png")
    quadros = []
    total = 30
    for i in range(total):
        progresso = min(1.0, (i + 1) / 22)
        quadros.append(desenhar(progresso, quadro=i))
    quadros[0].save(
        assets / "demo.gif", save_all=True, append_images=quadros[1:],
        duration=130, loop=0, optimize=True,
    )
    print(f"print.png e demo.gif ({total} quadros) em {assets}")


if __name__ == "__main__":
    main()
