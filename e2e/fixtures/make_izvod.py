"""Pravi izmišljene AIK dinarske izvode (isti raspored kao pravi) za E2E testove. Bez ličnih podataka.

python3 e2e/fixtures/make_izvod.py  →  izvod-sinteticki.pdf, izvod-sinteticki-reprint.pdf, izvod-pogresan-zbir.pdf
"""
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

pdfmetrics.registerFont(TTFont("DV", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
OUT = Path(__file__).parent

ENTRIES = [
    # (datum, oznaka, iznos, stanje, linije, reklamacija, kraj)  kraj: ("Datum obrade:" | "Datum prijema ...")
    ("03.01.27", "Kartica : 989124******1682", "2,500.00", "47,500.00", ["TEST MARKET VRANJE, VRANJE, RS"], "900000000001-4", "Datum obrade:"),
    ("05.01.27", "Ček: 77770001", "5,000.00", "42,500.00", ["Zaduženje partije po ceku: 77770001."], "1900000000000001-80", "Datum obrade:"),
    ("06.01.27", "Nalog: 5900000000000002", "100,000.00", "142,500.00", ["ZA PRIMER DOO, BANKA AD", "PRIMER DOO UPLATE"], "1267000000000002-6", "Datum prijema \\ Datum izvr¨enja:"),
    ("13.01.27", "Nalog: 5900000000000001", "3,538.26", "138,961.74", ["EPS AD Beograd", "Promet robe i usluga – finalna potrošnja. Referenca 1000000000000000001"], "1290000000000001-3", "Datum prijema \\ Datum izvr¨enja:"),
    ("20.01.27", "Kartica : 548100******6429", "1,200.00", "137,761.74", ["NEPOZNATI DUCAN XYZ\\Grad\\11000 SRB"], "900000000002-3", "Datum obrade:"),
    ("21.01.27", "Kartica : 548100******6429", "800.00", "136,961.74", ["LIDL 999 VRANJE, VRANJE, RS"], "900000000003-3", "Datum obrade:"),
]


def make(name: str, printed: str, closing: str) -> None:
    c = canvas.Canvas(str(OUT / name), pagesize=A4)
    c.setFont("DV", 8)
    t = lambda x, y, s: c.drawString(x, y, s)  # noqa: E731
    t(20, 820, "Asseco SEE;ks2staizvaik2t,; Rel 1.2.2"); t(362, 820, "Strana:"); t(391, 820, "1"); t(399, 820, "od:"); t(413, 820, "1")
    t(429, 820, "Štampano:"); t(474, 820, printed)
    t(158, 788, "AikBank ad Beograd"); t(158, 772, "Bulevar Arsenija Čarnojevića 59a,Beograd")
    t(20, 740, "IZVOD BROJ 1"); t(20, 726, "Od: 01.01.2027 - 31.01.2027"); t(20, 712, "Formiran dana: 07.02.2027")
    t(320, 726, "TEST KORISNIK"); t(320, 712, "TEST ULICA 1")
    t(30, 660, "Račun: 000-0000000000001-11"); t(400, 660, "Potražuje"); t(460, 660, "Duguje"); t(520, 660, "Stanje:")
    y = 640
    prev = 5000000
    for i, (d, label, amt, bal, lines, rekl, end) in enumerate(ENTRIES, 1):
        bal_p = int(bal.replace(",", "").replace(".", ""))
        credit = bal_p > prev
        prev = bal_p
        t(20, y, f"{i}."); t(52, y, d); t(115, y, label)
        c.drawRightString(370 if credit else 460, y, amt); c.drawRightString(560, y, bal)
        yy = y - 12
        for j, ln in enumerate(lines):
            t(30 if (label.startswith("Nalog") and j == 0) else 53, yy, ln); yy -= 12
        t(48, yy, "Poziv za reklamaciju:"); t(120, yy, rekl); yy -= 10
        t(41 if end.startswith("Datum prijema") else 71, yy, end); t(153, yy, f"{d[:6]}20{d[6:]}"); yy -= 12
        if label.startswith("Kartica"):
            t(22, yy, f"Iznos transakcije: {amt} u valuti RSD Iznos u obračunskoj valuti: {amt} u valuti RSD"); yy -= 12
        y = yy - 8
    t(21, y, "UKUPNO ZA IZVOD"); t(398, y, "Ukupno potr."); t(502, y, "Ukupno dugu."); y -= 14
    t(141, y, "Prethodno stanje:"); c.drawRightString(320, y, "50,000.00"); y -= 12
    t(157, y, "Novo stanje:"); c.drawRightString(320, y, closing); y -= 16
    t(20, y, "NEREALIZOVANI ČEKOVI"); t(536, y, "2"); y -= 14
    t(18, y, "15.12.26"); t(63, y, "77770002"); t(197, y, "15.12.26"); t(242, y, "77770003")
    t(26, 30, "AikBank ad Beograd"); t(354, 30, "Web: aikbank.rs")
    c.save()


make("izvod-sinteticki.pdf", "07.02.27 02:00:00", "136,961.74")
make("izvod-sinteticki-reprint.pdf", "08.02.27 09:30:00", "136,961.74")
make("izvod-pogresan-zbir.pdf", "07.02.27 02:00:00", "136,000.00")
print("ok")
