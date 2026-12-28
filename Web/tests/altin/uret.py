#!/usr/bin/env python3
"""Altın soru üreteci. Aynı tohum aynı dosyayı verir. Beklenen sonuç hesap.py'den gelir; uygulama çalıştırılmaz.

  python3 -B uret.py                       depodaki altin.json'u yeniden yazar (tohum 20261227)
  python3 -B uret.py --denetle             altin.json üreteçle aynı mı (CI); değilse çıkış 1
  python3 -B uret.py --tohum 7 --cikti x   taze soru seti (sabit "defterden" ve "bozuk" kümeleri aynı kalır)
"""
import argparse
import copy
import json
import random
import sys
from fractions import Fraction
from pathlib import Path

import hesap

BURASI = Path(__file__).resolve().parent
TOHUM = 20261227
ADLAR = [("Koli al", "SVA", 4), ("Barkod okut", "SVA", 2.5), ("Rafa yürü", "NVA", 9), ("Ürünü topla", "VA", 7), ("Etiketle", "VA", 3), ("Koliyi kapat", "VA", 6),
         ("Bantla", "VA", 5), ("Kontrol et", "SVA", 4.5), ("Palete diz", "VA", 8), ("İrsaliye yaz", "SVA", 12), ("Dolgu koy", "SVA", 3.5), ("Işık bekle", "NVA", 2)]
VARSAYILAN = dict(guven=95, hedef=5, tempo=100, pay=0, yontem="normal", tekrar=None, grup=100, makinePayi=True, kararli=False, makineOrani=0, payGirildi=None)  # makinePayi: v2.9.0 ve öncesinin anahtarı, sonucu artık değiştirmez


def ayar(**k):
    return {**VARSAYILAN, **k}


def adim(ad, sinif="VA", tur="", es=False, her=1, tempo=None, ist="", sure=5.0, kez=1, faz=0, elle=None, herElle=False):
    """kez: çevrimde kaç kez yapıldığı; sayı ya da çevrim numarasını alan işlev. her=5, faz=1: 1., 6., 11. çevrimde yapılır."""
    return dict(faz=faz, ad=ad, sinif=sinif, tur=tur, es=es, her=her, tempo=tempo, ist=ist, sure=sure, kez=kez, elle=elle, herElle=herElle)


class Cekim:
    """Bir çekimi kurar: işler gerçekten yapılır (is=1), sonra ölçüm kazaları eklenir. Hesap gerçeği, uygulama yalnız kayıtları görür."""

    def __init__(self, r, adimlar, cevrim, oynama=0.12, video=1, kes=None, kesik=None):
        self.adimlar, self.kayit, self.yarim, self.video = adimlar, [], set(), video
        saat = [v * hesap.DILIM + r.randrange(0, 4000) for v in range(video)]
        for c in range(1, cevrim + 1):
            v = (c - 1) * video // cevrim
            son = c == cevrim
            sira = [a for a in adimlar if not a["es"] and c % a["her"] == a["faz"] % a["her"]]
            if son and kes:
                sira = sira[:kes]
                self.yarim.add(c)
            for a in sira:
                kez = a["kez"](c) if callable(a["kez"]) else a["kez"]
                if son and kesik and a is sira[-1]:
                    kez = kesik
                for _ in range(kez):
                    ms = max(250, round(a["sure"] * 1000 * (1 + r.uniform(-oynama, oynama))))
                    self.koy(c, a, saat[v], saat[v] + ms)
                    for e in adimlar:  # eşzamanlı iş, listede kendinden önceki işin ilk tekrarında ve onun içinde yapılır
                        if e["es"] and adimlar.index(e) == adimlar.index(a) + 1 and not any(k["cevrim"] == c and k["adim"] == e["ad"] for k in self.kayit):
                            bas = saat[v] + round(ms * r.uniform(0.1, 0.3))
                            self.koy(c, e, bas, bas + round(ms * r.uniform(0.3, 0.6)))
                    saat[v] += ms
            saat[v] += r.choice([0, 0, r.randrange(200, 1500)])

    def koy(self, c, a, bas, bit, isaret="", yapildi=1):
        self.kayit.append(dict(cevrim=c, adim=a["ad"], bas=bas, bit=bit, isaret=isaret, puan=None, **{"is": yapildi}))

    def kaydir(self, k, ms):
        """k'den sonraki işler ms kadar gecikir (aynı videoda)."""
        for x in self.kayit:
            if x is not k and x["bas"] >= k["bit"] and x["bas"] // hesap.DILIM == k["bas"] // hesap.DILIM:
                x["bas"] += ms
                x["bit"] += ms

    def uzat(self, k, ms, isaret):
        """Ölçüm sırasında araya bir şey girdi: iş yapıldı, süresi yanlış."""
        self.kaydir(k, ms)
        k["bit"] += ms
        k["isaret"] = isaret

    def araya(self, k, ms, isaret, ad=None):
        """k'den hemen sonra iş yapılmayan bir kayıt: bekleme ("k") ya da yanlış basma ("h"; işaretsizse düğme bulmalı)."""
        self.kaydir(k, ms)
        self.kayit.append(dict(cevrim=k["cevrim"], adim=ad or k["adim"], bas=k["bit"], bit=k["bit"] + ms, isaret=isaret, puan=None, **{"is": 0}))

    def isler(self, ad=None):
        es = {a["ad"] for a in self.adimlar if a["es"]}
        return [k for k in self.kayit if not k["isaret"] and k["is"] and k["adim"] not in es and (ad is None or k["adim"] == ad)]


def sade(d):
    """Boş alanları atar, sayıları 10 anlamlı basamağa indirir."""
    if isinstance(d, dict):
        return {k: sade(v) for k, v in d.items()}
    if isinstance(d, (list, tuple)):
        return [sade(v) for v in d]
    v = hesap.yuvarla(d)
    return int(v) if isinstance(v, float) and v == int(v) and abs(v) < 1e15 else v


class Set:
    def __init__(self):
        self.sorular = []

    def ekle(self, kume, konu, tur, girdi, beklenen, defter=None, bilinemez=None):
        no = 1 + sum(s["kume"] == kume for s in self.sorular)
        self.sorular.append(dict(id=f"{kume}-{no:03d}", kume=kume, konu=konu, tur=tur, **({"defter": defter} if defter else {}), **({"bilinemez": bilinemez} if bilinemez else {}), girdi=girdi, beklenen=sade(beklenen)))

    def etut(self, kume, konu, a, cekim, takt=None, dayanak="confirmed", dugme=False, liste=True, defter=None, tur="etut"):
        kayit = copy.deepcopy(cekim.kayit)
        if dugme:
            hesap.dugmeye_bas(kayit)
            if kacan := [k["bas"] for k in kayit if not k["is"] and not k["isaret"]]:  # kural bu yanlış basmayı yakalayamaz (az ölçüm): soru belirsiz olur, kaza çıkarılır
                cekim.kayit = [k for k in cekim.kayit if k["is"] or k["bas"] not in kacan]
                return self.etut(kume, konu, a, cekim, takt, dayanak, dugme, liste, defter, tur)
        b = hesap.etut(a, cekim.adimlar, kayit, takt, dayanak, cekim.yarim)
        if not liste:  # adım listesi yoksa sıra ilk görülmedir
            sira = sorted(b["adim"], key=lambda ad: min(k["bas"] for k in kayit if k["adim"] == ad))
            sinif = {x["ad"]: x["sinif"] or "-" for x in cekim.adimlar}
            b["genel"].update(sira=" | ".join(sira), siniflar=" ".join(sinif[ad] for ad in sira))
            b["genel"]["iyilestirme"].pop("adim")
            b["genel"].pop("dagitim", None)
        self.ekle(kume, konu, tur, etut_girdi(a, cekim, takt, dayanak, dugme, liste), b, defter)


def etut_girdi(a, cekim, takt=None, dayanak="confirmed", dugme=False, liste=True):
    cekim.kayit.sort(key=lambda k: (k["bas"], -k["bit"]))
    no = {x["ad"]: i for i, x in enumerate(cekim.adimlar)}
    satir = []
    for k in cekim.kayit:
        s = [k["cevrim"], no[k["adim"]], k["bas"], k["bit"], k["isaret"], k["puan"], k.get("not")]
        while s[-1] in ("", None):
            s.pop()
        satir.append(s)
    alan = dict(ad="", sinif="", tur="", es=False, her=1, tempo=None, ist="", elle=None, herElle=False)
    return dict(ayar={k: v for k, v in a.items() if v != VARSAYILAN[k] or k in ("tempo", "pay", "yontem")}, dayanak=dayanak, takt=takt, video=cekim.video,
                **({"dugme": True} if dugme else {}), **({} if liste else {"listesiz": True}),
                adim=[{k: x[k] for k in alan if x[k] != alan[k]} for x in cekim.adimlar], kayit=satir)


def rastgele_adimlar(r, n, oynak=False):
    secim = r.sample(ADLAR, n)
    return [adim(ad, s, sure=round(b * r.uniform(0.6, 1.8), 2), kez=(lambda t: lambda c: t[c % len(t)])([r.randint(1, 3) for _ in range(7)]) if oynak and i % 2 else 1)
            for i, (ad, s, b) in enumerate(secim)]


def gundelik(s, r):
    for i in range(132):
        adimlar = rastgele_adimlar(r, r.randint(3, 5))
        konu = []
        if i % 3 == 0:
            r.choice(adimlar)["kez"] = r.randint(2, 4)
            konu.append("çevrimde birden çok kez")
        if i % 7 == 2:
            a = adimlar[-1]
            if a["kez"] == 1:
                a["her"] = r.choice([2, 5])
                konu.append("her N çevrimde bir")
        if i % 6 == 1:
            a = adimlar[1]
            a.update(tur="Machine", kez=1, her=1)
            konu.append("makine adımı")
        if i % 8 == 3:
            adimlar[2].update(es=True, kez=1, her=1)
            konu.append("eşzamanlı iş")
        if i % 5 == 4:
            r.choice(adimlar)["tempo"] = r.choice([85, 90, 95, 105, 110, 115])
            konu.append("adıma özel tempo")
        if i % 4 == 1:
            for k, a in enumerate(adimlar):
                a["ist"] = "İst 1" if k < 2 else "İst 2"
            konu.append("hat dengeleme")
        a = ayar(tempo=r.choice([90, 95, 100, 105, 110, 115, 120]), pay=r.choice([0, 8, 9, 10, 11, 12, 15]), yontem="shift" if i % 5 == 0 else "normal",
                 kararli=i % 9 == 0)
        cevrim = 1 if i % 22 == 7 else r.randint(5, 10)
        seri = [x for x in adimlar if not x["es"] and x["her"] == 1]
        kes = r.randint(1, len(seri) - 1) if i % 10 == 6 and cevrim > 2 else None
        if kes:
            konu.append("yarım kalan son çevrim")
        c = Cekim(r, adimlar, cevrim, kes=kes)
        dugme = i % 6 == 5
        aday = [k for k in c.isler() if k["cevrim"] not in (1, cevrim)]
        if dugme and aday:
            k = r.choice(aday)
            c.uzat(k, (k["bit"] - k["bas"]) * r.randint(2, 4), "")
            k = r.choice([x for x in aday if x is not k])
            c.araya(k, r.randrange(150, 450), "")
            konu.append("aykırı düğmesi")
        elif i % 4 == 2 and aday:
            for _ in range(r.randint(1, 2)):
                k = r.choice([x for x in aday if not x["isaret"]])
                c.uzat(k, r.randrange(3000, 30000), "g")
            konu.append("süresi güvenilmez kayıt")
        if i % 9 == 4 and aday and not dugme:
            c.araya(r.choice(aday), r.randrange(4000, 25000), "k")
            konu.append("araya giren bekleme")
        if i % 11 == 5 and aday and not dugme:
            c.araya(r.choice(aday), r.randrange(200, 900), "h")
            konu.append("yanlış basılan kayıt")
        takt = r.choice([20, 30, 45, 60]) if i % 3 == 1 else None
        s.etut("gundelik", ", ".join(konu) or "düz etüt", a, c, takt, dayanak="" if i % 5 == 3 else "confirmed", dugme=dugme,
               liste=not (i % 13 == 0 and not any(x["es"] or x["tur"] or x["ist"] for x in adimlar)))
    for metin, dil, deger in [("12,5", "tr", 12.5), ("12.5", "tr", 12.5), ("0,75", "tr", 0.75), ("110", "tr", 110), ("12.5", "en", 12.5), ("12,5", "en", 12.5)]:
        s.ekle("gundelik", "sayı yazımı", "sayi", dict(metin=metin, dil=dil), dict(genel=dict(deger=deger)))
    for metin, ms in [("1:05", 65000), ("0:12,5", 12500), ("24,5", 24500), ("1:02:03", 3723000)]:
        s.ekle("gundelik", "konum yazımı", "konum", dict(metin=metin), dict(genel=dict(deger=ms)))


def zor(s, r):
    for i in range(78):
        tip = i % 13
        adimlar = rastgele_adimlar(r, r.randint(3, 6), oynak=tip in (0, 1, 7))
        a = ayar(tempo=r.choice([70, 87.5, 100, 112.5, 135]), pay=r.choice([0, 7.5, 12.5, 18, 33.3]), yontem=r.choice(["normal", "shift"]),
                 guven=r.choice([90, 95, 95, 99, 99.7]), hedef=r.choice([2, 5, 10]))
        konu, video, kes, kesik, dayanak, oynama, dugme = "", 1, None, None, "confirmed", 0.25, False
        cevrim = r.randint(6, 12)
        if tip == 0:
            konu = "çevrimden çevrime değişen tekrar"
        elif tip == 1:
            konu = "değişen tekrar, ortadaki çevrimin bütün kayıtları güvenilmez"
        elif tip == 2:
            konu, a["tekrar"], a["grup"], oynama = "en düşük tekrar eden süre", "lowest", r.choice([100, 200, 500]), 0.06
        elif tip == 3:
            konu, a["tekrar"], a["grup"], oynama = "en sık görülen süre", "mode", r.choice([50, 250, 1000]), 0.08
        elif tip == 4:
            konu, video = "birden çok video", r.randint(2, 4)
            cevrim = video * 4
        elif tip == 5:
            konu = "kayıt başına tempo puanı"
        elif tip == 6:
            konu, a["makinePayi"] = "makineye pay eklenmez, istasyonlar", False
            adimlar[0].update(tur="Machine", tempo=None)
            adimlar[1].update(tur="Machine", tempo=95)
            for k, x in enumerate(adimlar):
                x["ist"] = f"H{k % 3 + 1}"
        elif tip == 7:
            konu, kes = "değişen tekrar ve yarım son çevrim", 1
        elif tip == 8:
            konu, adimlar[1]["es"] = "eşzamanlı iş, seyrek adım, işaretli kayıtlar birlikte", True
            adimlar[0]["kez"], adimlar[-1]["her"] = 3, 3
            cevrim = 12
        elif tip == 9:
            konu, a["tekrar"] = "puan ve tekrar eden süre birlikte", r.choice(["lowest", "mode"])
            a["grup"], oynama = 500, 0.05
        elif tip == 10:
            konu, dugme, video = "aykırı düğmesi, birkaç kaza", True, 2
            adimlar[0]["kez"], cevrim, oynama = 3, 12, 0.1
        elif tip == 11:
            konu, dayanak, a["tempo"], a["pay"] = "onaylanmamış tempo ve pay", r.choice(["pending", ""]), 100, 0
        else:
            konu, a["pay"], cevrim = "iki çevrim, yüksek pay", 45, 2
        c = Cekim(r, adimlar, cevrim, oynama, video, kes)
        orta = [k for k in c.isler() if 1 < k["cevrim"] < cevrim]
        if tip == 1:
            hedef = r.choice([x for x in orta if x["adim"] == adimlar[1]["ad"]])
            for k in [x for x in orta if (x["cevrim"], x["adim"]) == (hedef["cevrim"], hedef["adim"])]:
                c.uzat(k, r.randrange(2000, 9000), "g")
        elif tip in (5, 9):
            for k in c.kayit:
                k["puan"] = r.choice([None, 80, 90, 100, 110, 125])
        elif tip == 8:
            c.uzat(r.choice([k for k in orta if k["adim"] == adimlar[0]["ad"]]), 7000, "g")
            c.araya(r.choice(orta), 6000, "k")
            c.araya(r.choice(orta), 400, "h")
        elif tip == 10:
            for k in r.sample([k for k in orta if k["adim"] == adimlar[0]["ad"] and 1 < k["cevrim"] < 6], 2):
                c.uzat(k, (k["bit"] - k["bas"]) * 3, "")
            c.araya(r.choice([k for k in orta if k["adim"] == adimlar[0]["ad"] and 7 < k["cevrim"] < 12]), 200, "")
        s.etut("zor", konu, a, c, r.choice([None, 25, 50]), dayanak, dugme)
    for i in range(5):  # çekim, tekrarlanan işin ortasında bitti: üç etiketten biri yapıştırılmıştı
        adimlar = rastgele_adimlar(r, 4)
        adimlar[1]["kez"] = r.choice([3, 4])
        c = Cekim(r, adimlar, r.randint(4, 9), kes=2, kesik=1)
        s.etut("zor", "çekim tekrarlanan işin ortasında bitti", ayar(tempo=105, pay=10), c)
    for i in range(3):  # son çevrimin bütün kayıtları güvenilmez ve tekrar düzensiz: sayı bilinemez, uygulama bunu söylemeli
        adimlar = rastgele_adimlar(r, 3)
        adimlar[2]["kez"] = lambda c, k=i: [1, 3, 2, 3, 1, 2, 3][(c + k) % 7]
        c = Cekim(r, adimlar, 6)
        for k in [x for x in c.isler(adimlar[2]["ad"]) if x["cevrim"] == 6]:
            c.uzat(k, 5000, "g")
        s.etut("zor", "tekrarı düzensiz, son çevrim güvenilmez", ayar(pay=10), c)
        s.sorular[-1]["bilinemez"] = "son çevrimde kaç kez yapıldığı kayıtlardan çıkmaz; uygulama yaklaşık değer verip kesin değil der"
    for metin, dil, deger in [("1e2", "tr", 100), (" 7,25 ", "tr", 7.25), ("+15", "tr", 15), (",5", "tr", 0.5), ("1.250", "tr", None), ("1,250", "en", None), ("1.250", "en", 1.25),
                              ("1,250", "tr", 1.25), ("0.125", "tr", 0.125), ("1.234,5", "tr", None), ("1,234.5", "en", None), ("12 500", "tr", None), ("%15", "tr", None), ("", "tr", None),
                              ("on beş", "tr", None), ("1e999", "tr", None)]:
        s.ekle("zor", "sayı yazımı", "sayi", dict(metin=metin, dil=dil), dict(genel=dict(deger=deger)) if deger is not None else dict(hata="red"))
    for metin, ms in [("1:75", None), ("1:60:00", None), ("-5", None), ("0:00", 0), ("2:00:00,250", 7200250), ("::5", None), ("59,9994", 59999), ("90", 90000), ("1:2:3:4", None)]:
        s.ekle("zor", "konum yazımı", "konum", dict(metin=metin), dict(genel=dict(deger=ms)) if ms is not None else dict(hata="red"))
    for i in range(6):
        kategori = [("Toplama", "VA"), ("Yürüme", "NVA"), ("Kontrol", "SVA"), ("Bekleme", "NVA")][:r.randint(2, 4)]
        ornek_sor(s, "zor", "iş örneklemesi", kategori, r.choices([k for k, _ in kategori], weights=range(len(kategori), 0, -1), k=r.choice([12, 45, 160, 400])),
                  r.choice([90, 95, 99]), r.choice([3, 5, 10]))
    for i in range(5):
        once, sonra = [Cekim(r, x, 6) for x in (rastgele_adimlar(r, 4),) for _ in range(2)]
        karsi_sor(s, "zor", "önce ve sonra", ayar(tempo=100, pay=10), once, ayar(tempo=r.choice([95, 110]), pay=12), sonra, [(a["ad"], a["ad"]) for a in once.adimlar])
    for i in range(6):
        adimlar = rastgele_adimlar(r, 3)
        adimlar[0]["kez"] = 2
        a = Cekim(r, adimlar, 5, 0.1)
        b = copy.deepcopy(a)
        for k in b.kayit:
            pay = min(300 * i, (k["bit"] - k["bas"]) // 3)  # ikinci kişi biraz erken ya da geç basar; kaydın süresi eksiye düşmez
            k["bas"], k["bit"] = max(0, k["bas"] + r.randrange(-pay, pay + 1)), k["bit"] + r.randrange(-pay, pay + 1)
        if i % 2:
            b.kayit.remove(max((k for k in b.kayit if k["adim"] == adimlar[0]["ad"] and k["cevrim"] == 3), key=lambda k: k["bas"]))
        gozlemci_sor(s, "zor", "iki gözlemci", a, b)
    for kisisel, kg, cevap in [(5, 0, {}), (7, 12, dict(Posture=2, Light=1)), (5, 18, dict(Posture=3, Noise=2, Monotony=2)), (7, 40, dict(Attention=2, Posture=0)), (5, 11.3, dict(Attention=1))]:
        s.ekle("zor", "pay önerisi", "pay", dict(kisisel=kisisel, kg=kg, cevap=cevap), hesap.pay_onerisi(kisisel, kg, cevap))


def not_yaz(r, c, notlu, puanli):
    for i, k in enumerate(c.kayit):
        if notlu and (i == 1 or r.random() < 0.4):
            k["not"] = r.choice(["Bant bitti", "Koli ezik: \"yeniden\" <kapatıldı>", "İkinci kişi yardım etti", "12,5 kg", "A & B rafı"])
        if puanli and (i == 2 or r.random() < 0.6):
            k["puan"] = r.choice([80, 87.5, 95, 110, 120])


def aileler(s, r):
    """Bağımsız kabul ölçümünde kaçan hataların girdi aileleri (27 Aralık 2026). Her aile sınırın iki yanını ve üstünü sorar."""
    for i in range(9):  # kayıt notu ve puanı: ayrı ayrı, birlikte, birden çok videoda
        c = Cekim(r, rastgele_adimlar(r, 3), 4 if i < 6 else 6, video=1 if i < 6 else 2)
        not_yaz(r, c, i % 3 != 1, i % 3 != 0)
        s.etut("zor", "kayıt notu ve tempo puanı", ayar(tempo=105, pay=10), c)
    for i in range(12):  # her N çevrimde bir yapılan iş ilk ya da ara çevrimde yapılıyor; son çevrimde olmaması çevrimi yarım yapmaz
        her, faz = [(3, 1), (5, 1), (10, 1), (4, 2)][i % 4]
        adimlar = rastgele_adimlar(r, 4)
        adimlar[-1].update(her=her, faz=faz)
        if i >= 8:
            adimlar[0]["kez"] = r.randint(2, 3)
        c = Cekim(r, adimlar, r.randint(5, 9), video=2 if i % 4 == 3 else 1, kes=2 if i in (5, 9) else None)
        s.etut("gundelik" if i < 4 else "zor", "seyrek iş ilk çevrimlerde yapılıyor", ayar(pay=12), c)
    for i in range(5):  # aynı aile, az çevrim: seyrek iş son çevrim dışında her çevrimde görünüyor, yine de her çevrimlik iş değildir
        adimlar = rastgele_adimlar(r, 3)
        adimlar[-1].update(her=[2, 5, 2, 4, 3][i], faz=1)
        s.etut("zor", "seyrek iş son çevrim dışında hep görünüyor", ayar(pay=12), Cekim(r, adimlar, 4 if i == 2 else 2, video=2 if i == 2 else 1))
    for i in range(4):  # yarım tekrar: "1 (×1,5)" ve "1 (×1.5)"
        adimlar = rastgele_adimlar(r, 3)
        adimlar[1]["kez"] = (lambda d: lambda c: d[c % len(d)])([[1, 2], [2, 3], [1, 1, 2], [2, 2, 3, 2, 2, 2]][i])
        s.etut("zor", "kesirli tekrar, her N çevrimde hücresi", ayar(pay=10), Cekim(r, adimlar, [6, 4, 6, 6][i]))
    for i, kat in enumerate([1, 1, 1, 0.999, 1.001]):  # bağıl hata hedefe tam eşitse ölçüm yeterlidir
        c = Cekim(r, rastgele_adimlar(r, 3), 6 + i)
        ad, a = c.adimlar[i % 3]["ad"], ayar(pay=10)
        sinir = hesap.etut(a, c.adimlar, c.kayit)["adim"][ad]["hata"] * kat
        s.ekle("zor", "hata hedefe tam eşit ve komşuları", "etut", {**etut_girdi(a, c), "hedefEsit": [ad, kat]}, hesap.etut({**a, "hedef": sinir}, c.adimlar, c.kayit))
    ara, bulunan = random.Random(20), 0  # yük takta tam bölünür ama ondalık kalıntı yüzünden kılpayı fazla görünür: operatör sayısı bir artmamalı
    while bulunan < 9:
        ms, tempo, pay, m = [ara.randrange(10, 90) * 100 for _ in range(3)], ara.choice([90, 105, 110, 115]), ara.choice([8, 10, 12, 15]), ara.choice([1, 2, 3])
        tam = sum(Fraction(x) for x in ms) * tempo * (100 + pay) / 10**7
        takt = float(tam / m)
        fazla = sum(x / 1000 * tempo / 100 * (1 + pay / 100) for x in ms) / takt > m
        if Fraction(repr(takt)) * m != tam or fazla == (bulunan % 3 == 2):
            continue
        c = elle([adim("Topla"), adim("Paketle", "SVA"), adim("Yürü", "NVA")], [[(n, x / 1000) for n, x in enumerate(ms)]] * 3)
        s.etut("zor", "iş yükü takta tam bölünüyor", ayar(tempo=tempo, pay=pay), c, takt=takt)
        assert s.sorular[-1]["beklenen"]["genel"]["takt"]["enAz"] == m
        bulunan += 1
    for v, say in [([1000, 1100, 1200, 1300, 1600], 0), ([1000, 1100, 1200, 1300, 1601], 1), ([1000, 1100, 1200, 1300, 1599], 0), ([700, 1000, 1100, 1200, 1300], 0), ([699, 1000, 1100, 1200, 1300], 1), ([5000, 5000, 5000, 5000], 0)]:
        s.etut("zor", "süre tam aykırı sınırında ve komşuları", ayar(), elle([adim("Topla")], [[(0, x / 1000)] for x in v]))
        assert s.sorular[-1]["beklenen"]["genel"]["aykiri"] == say
    for dk in (0.1, 0.25, 0.5, 1, 2):
        for fark in (0, 0.001):
            s.etut("zor", "çevrim süresi tablo sınırında", ayar(), elle([adim("Topla")], [[(0, dk * 60 + fark)]] * 3))
    for ms in ([1049, 1050, 1149, 1150], [1250, 1349, 1350, 1449]):
        for kural in ("lowest", "mode"):
            s.etut("zor", "süre grubunun sınırında", ayar(tekrar=kural), elle([adim("Topla")], [[(0, x / 1000)] for x in ms]))
    for metin, ms in [("1:59", 119000), ("1:59,999", 119999), ("1:60", None), ("1:60,0", None), ("1:61", None), ("0:60", None), ("60", 60000), ("61", 61000), ("1:59:59", 7199000), ("1:59:60", None), ("1:61:00", None),
                      ("60:00", 3600000), ("90:30", 5430000), ("0:59:59,999", 3599999), ("0:00:60", None)]:
        s.ekle("zor", "konum yazımı: 60 sınırı", "konum", dict(metin=metin), dict(genel=dict(deger=ms)) if ms is not None else dict(hata="red"))
    is_ = lambda: [adim("Topla", "VA"), adim("Paketle", "SVA")]
    for konu, dbas, dbit in [("başlangıç farkı", 600, 0), ("bitiş farkı", 0, 600), ("tam sınırda: 0,5 sn", 500, 500), ("sınırın 1 ms üstü", 501, 501), ("ikisi de kayık", -900, 900), ("süre farkı tam %5", 0, 500), ("süre farkı %5 üstü", -250, 251)]:
        uzun = 10 if "%5" in konu else 40
        a = elle(is_(), [[(0, uzun), (1, uzun)]] * 3, bosluk=5000)
        for k in a.kayit:
            k["bas"], k["bit"] = k["bas"] + 2000, k["bit"] + 2000
        b = copy.deepcopy(a)
        for k in b.kayit:
            if k["adim"] == "Topla":
                k["bas"], k["bit"] = k["bas"] + dbas, k["bit"] + dbit
        gozlemci_sor(s, "zor", f"iki gözlemci, neden: {konu}", a, b)
    for konu, sil, kaydir in [("bir ölçümün eşi yok", lambda k: k["adim"] == "Topla" and k["cevrim"] == 2, 0), ("bir adım ikinci kişide yok", lambda k: k["adim"] == "Topla", 0), ("bir adımın çevrimleri hiç tutmuyor", None, 7)]:
        a = elle(is_(), [[(0, 20), (1, 20)]] * 3)
        b = copy.deepcopy(a)
        if sil:
            b.kayit = [k for k in b.kayit if not sil(k)]
        for k in b.kayit if kaydir else []:
            k["cevrim"] += kaydir if k["adim"] == "Paketle" else 0
        gozlemci_sor(s, "zor", f"iki gözlemci, neden: {konu}", a, b)


def kardesler(s):
    """İkinci kabul ölçümünde kaçan dört hatanın kardeşleri: makine süresi ile takt, konumun yuvarlanması, pay kalemlerinin Excel satırı."""
    bulunan, ara = 0, random.Random(30)
    while bulunan < 9:  # makine süresi takta eşit (aşmaz), 1 ms üstünde, 1 ms altında
        ms, pay, fark = ara.randrange(100, 600) * 100, ara.choice([0, 8, 10, 12, 15]), [0, 1, -1][bulunan % 3]
        tam = Fraction(ms) * (100 + pay) / 10**5
        takt = float(tam) - fark / 1000
        kilpayi = (ms / 1000) * 1.0 * (1 + pay / 100) > takt
        if Fraction(repr(float(tam))) != tam or (fark == 0 and pay and not kilpayi):
            continue
        c = elle([adim("Yükle", "VA"), adim("Pres", "VA", tur="Machine"), adim("Boşalt", "VA")], [[(0, 3), (1, ms / 1000), (2, 2)]] * 2)
        s.etut("zor", "makine süresi takta eşit ve komşuları", ayar(pay=pay, makineOrani=pay), c, takt=round(takt, 6), tur="saha" if pay else "etut")
        assert s.sorular[-1]["beklenen"]["genel"]["takt"]["makine"] == ("Pres" if fark == 1 else "")
        bulunan += 1
    for metin, ms in [("59,9996", 60000), ("12,3454", 12345), ("12,3456", 12346), ("1:02,3456", 62346), ("0:00,0004", 0), ("0:00,0006", 1), ("1:59,9996", 120000), ("0:01:02.7509", 62751), ("7.9999", 8000)]:
        s.ekle("zor", "konum en yakın milisaniyeye yuvarlanır", "konum", dict(metin=metin), dict(genel=dict(deger=ms)))
    for kisisel, kg, cevap in [(5, 12.5, dict(Posture=1)), (7, 7.25, dict(Posture=2, Light=1)), (5, 0, dict(Noise=2, Attention=1)), (7, 18, dict(Posture=3, Monotony=2)), (5, 22.5, {})]:
        oneri = hesap.pay_onerisi(kisisel, kg, cevap)["genel"]
        a = ayar(pay=oneri["toplam"])
        c = elle([adim("Topla"), adim("Paketle", "SVA")], [[(0, 6), (1, 4)], [(0, 6.2), (1, 4.1)]])
        g, b = {**etut_girdi(a, c), "oneri": dict(kisisel=kisisel, kg=kg, cevap=cevap)}, hesap.etut(a, c.adimlar, c.kayit)
        yuk = oneri["yorgunluk"] - 4 - sum(hesap.PAY[k][kisisel == 7][i] for k, i in cevap.items())
        satirlar = dict(Personal=kisisel, Basic=4, **{k: v for k in ("Posture", "Weight", "Light", "Noise", "Attention", "Monotony") if (v := yuk if k == "Weight" else hesap.PAY[k][kisisel == 7][cevap.get(k, 0)])})
        b["genel"]["payKalemi"] = f"{kisisel} {oneri['yorgunluk']}"
        b["genel"]["oneriKalemi"] = " ".join(f"{k}:{v}" for k, v in satirlar.items())
        if "Weight" in satirlar:
            b["genel"].update(kgTR=f"{kg:g}".replace(".", ","), kgEN=f"{kg:g}")
        s.ekle("zor", "pay önerisinin kalemleri Excel'de", "etut", g, b)


def saha(s):
    """Saha kararları (28 Aralık 2026). Toplamlar elle hesaplandı ve burada ayrıca denetlenir (kaynak: BENI-OKU.md).
    "saha" türü, eski sürümde alanı olmayan girdi (elle yazılan tekrar, makine payı) taşıyan etüttür."""
    def sor(konu, a, c, toplam, takt=None, makine=None, tur="etut"):
        s.etut("zor", konu, a, c, takt=takt, tur=tur)
        g = s.sorular[-1]["beklenen"]["genel"]
        assert abs(g["toplam"] - toplam) < 1e-6, (konu, g["toplam"], toplam)
        assert makine is None or g["takt"]["makine"] == makine, konu

    koli = lambda **k: [adim("Koli al", "SVA"), adim("Etiketle", "VA", **k)]
    sor("tek çevrim: üç etiket kaydı üç kez yapılmış iştir", ayar(), elle(koli(), [[(0, 4), (1, 2), (1, 2), (1, 2)]]), 4 + 3 * 2)
    sor("tek çevrim: üç etiketten birinin süresi güvenilmez", ayar(), elle(koli(), [[(0, 4), (1, 2), (1, 9, "g"), (1, 2)]]), 4 + 3 * 2)
    sor("tek çevrim: yanlış basılan ve kayıp kayıt tekrar sayılmaz", ayar(), elle(koli(), [[(0, 4), (1, 2), (1, 0.4, "h"), (1, 2), (1, 7, "k")]]), 4 + 2 * 2)
    sor("tek çevrim, tekrar sayısı elle 1: aynı iş örnek için üç kez ölçüldü", ayar(), elle(koli(elle=1), [[(0, 4), (1, 2), (1, 2.4), (1, 1.6)]]), 4 + 2, tur="saha")
    sor("tekrar sayısı elle 4, kayıtlarda 2", ayar(tempo=110, pay=10), elle(koli(elle=4), [[(0, 4), (1, 2), (1, 2)]] * 2), (4 + 4 * 2) * 1.1 * 1.1, tur="saha")
    bekle = lambda **k: [adim("Topla", "VA"), adim("Asansör bekle", "NVA", tur="Wait", **k)]
    for yontem, carpan in (("normal", 1.1), ("shift", 1 / 0.9)):
        sor("beklemeye tempo ve pay eklenmez", ayar(tempo=110, pay=10, yontem=yontem), elle(bekle(), [[(0, 30), (1, 10)]] * 3), 30 * 1.1 * carpan + 10)
    sor("beklemeye yazılan adım temposu uygulanmaz", ayar(tempo=110, pay=10), elle(bekle(tempo=130), [[(0, 30), (1, 10)]] * 3), 30 * 1.1 * 1.1 + 10)
    c = elle(bekle(), [[(0, 30), (1, 10)]] * 3)
    for k in c.kayit:
        k["puan"] = 120
    sor("beklemeye yazılan kayıt puanı uygulanmaz", ayar(pay=10), c, 30 * 1.2 * 1.1 + 10)
    # Parçalar ayrı ayrı yuvarlanınca toplamı tutmayan sayılar: 1,45255 + 0,67867 = 2,13122 (2,131); ayrı yuvarlansa 1,453 + 0,679 = 2,132 olurdu
    sor("iş ve bekleme parçaları ekrandaki toplamı tutar", ayar(pay=15, yontem="shift"), elle(bekle(), [[(0, 1.234), (1, 0.678)], [(0, 1.235), (1, 0.679)], [(0, 1.235), (1, 0.679)]]), 3.704 / 3 / 0.85 + 2.036 / 3)
    pres = lambda: elle([adim("Yükle", "VA"), adim("Pres", "VA", tur="Machine"), adim("Boşalt", "VA")], [[(0, 10), (1, 40), (2, 10)]] * 2)
    insan = 20 * 1.1 * 1.1
    sor("makineye dinlenme payı eklenmez, takt 42", ayar(tempo=110, pay=10), pres(), insan + 40, 42, "")
    sor("makine payı %5: 40 sn 42 sn olur, takt 42 aşılmaz", ayar(tempo=110, pay=10, makineOrani=5), pres(), insan + 42, 42, "", "saha")
    sor("makine payı %6 takt 42'yi aşar", ayar(tempo=110, pay=10, makineOrani=6), pres(), insan + 42.4, 42, "Pres", "saha")
    sor("makine payı vardiya yüzdesi yönteminde", ayar(pay=10, yontem="shift", makineOrani=20), pres(), 20 / 0.9 + 40 / 0.8, tur="saha")
    ara = lambda **k: [adim("Topla", "VA"), adim("Asansör bekle", "NVA", **k)]
    bekleyen = ara(tur="Wait")
    dort = lambda *isaret: [[(0, 10)], [(0, 10), (1, 18)], [(0, 10), *isaret], [(0, 10)]]
    sor("seyrek adım: 4 çevrimin 1'inde 18 sn bekleme, sıklık yazılmamış", ayar(), elle(ara(), dort()), 10 + 18 / 4)
    sor("seyrek bekleme: 10 iş, 4,5 bekleme", ayar(), elle(bekleyen, dort()), 14.5)
    sor("seyrek adım: sıklık elle 4", ayar(), elle(ara(her=4), dort()), 10 + 18 / 4)
    sor("seyrek adım: sıklık elle 1, bölünmez", ayar(), elle(ara(herElle=True), dort()), 10 + 18, tur="saha")
    sor("seyrek adım: güvenilmez kayıtta iş yapılmıştır, 5 çevrimin 2'si", ayar(), elle(ara(), dort((1, 40, "g")) + [[(0, 10)]]), 10 + 18 * 2 / 5)
    sor("seyrek adım: yanlış basılan kayıt oranı bozmaz, 3 çevrimin 1'i", ayar(), elle(ara(), dort((1, 0.5, "h"))), 10 + 18 / 3)
    sor("bir kez görülen iş, 5 çevrim: görüldüğü çevrime göre", ayar(), elle([adim("Topla"), adim("Hazırlık", "SVA")], [[(1, 120), (0, 10)]] + [[(0, 10)]] * 4), 10 + 120 / 5)
    sor("bir kez görülen iş, 50 çevrimde bir yazılmış", ayar(), elle([adim("Topla"), adim("Hazırlık", "SVA", her=50)], [[(1, 120), (0, 10)]] + [[(0, 10)]] * 4), 10 + 120 / 50)
    for yok, kacta, toplam in ((1, 10, 25), (4, 10, 25), (5, 10, 15 + 10 * 5 / 10), (6, 10, 15 + 10 * 4 / 10), (2, 5, 25), (1, 4, 25), (1, 3, 25), (2, 3, 15 + 10 / 3), (1, 2, 25)):
        c = elle([adim("Al", "SVA"), adim("Paketle"), adim("Koy")], [[(0, 10), (2, 5)] if no < yok else [(0, 10), (1, 10), (2, 5)] for no in range(kacta)])
        sor(f"{kacta} çevrimin {yok} tanesinde kaydı yok: çoğunluk sınırı", ayar(), c, toplam)
    # İki çevrimde bir yapılan iş: çekim hangi çevrimden başlarsa başlasın ve iş çevrimin neresinde olursa olsun görüldüğü çevrime bölünür
    for kacta in (4, 5, 6, 7, 9, 12):
        for faz in (0, 1):
            for basta in (False, True):
                kac = sum(no % 2 == faz for no in range(kacta))
                c = elle([adim("Kontrol", "SVA"), adim("İş")] if basta else [adim("İş"), adim("Kontrol", "SVA")],
                         [[(0, 20), (1, 10)] if basta and no % 2 == faz else [(1, 10)] if basta else [(0, 10), (1, 20)] if no % 2 == faz else [(0, 10)] for no in range(kacta)])
                sor(f"iki çevrimde bir yapılan iş {'başta' if basta else 'sonda'}, {kacta} çevrim, {faz + 1}. çevrimden başlıyor", ayar(), c, 10 + 20 * kac / kacta)
    # Aynı iş, birden çok operatörün videosu: sıra her videoda ayrı bakılır. Her videoda iki çevrim varken anlaşılamaz, bölünmez.
    for cevrimler, toplam in (((4, 4), 20), ((3, 3), 10 + 20 * 4 / 6), ((4, 4, 4), 20), ((3, 4), 10 + 20 * 4 / 7), ((2, 4), 20), ((2, 2), 30), ((2, 2, 2), 30)):
        for basta in (False, True):
            kontrol, is_ = ((0, 20), (1, 10)) if basta else ((1, 20), (0, 10))
            c = Cekim(random.Random(0), [adim("Kontrol", "SVA"), adim("İş")] if basta else [adim("İş"), adim("Kontrol", "SVA")], 0)
            c.video, no = len(cevrimler), 0
            for v, kacta in enumerate(cevrimler):
                saat = v * hesap.DILIM
                for sira in range(kacta):
                    no += 1
                    for i, sn in (sorted([kontrol, is_]) if sira % 2 == 0 else [is_]):
                        c.koy(no, c.adimlar[i], saat, saat + sn * 1000)
                        saat += sn * 1000
            sor(f"iki çevrimde bir yapılan iş {'başta' if basta else 'sonda'}, {' + '.join(map(str, cevrimler))} çevrimlik videolar", ayar(), c, toplam)
    # Kısa etütte unutulan kayıt düzensizdir: iş bölünmez (vidalama 5 çevrimin 2'sinde unutulmuş, doğrusu 25)
    for eksik in ((1, 2), (0, 1), (2, 3)):
        c = elle([adim("Al", "SVA"), adim("Vidala"), adim("Koy")], [[(0, 10), (2, 5)] if no in eksik else [(0, 10), (1, 10), (2, 5)] for no in range(5)])
        sor(f"5 çevrimin 2 tanesinde unutulmuş, sıra düzensiz ({eksik[0] + 1}. ve {eksik[1] + 1}.)", ayar(), c, 25)
    c = elle(ara(), [[(0, 10)], [(0, 10), (1, 18)], [(0, 10)], [(0, 10)]])
    c.adimlar.append(adim("Kapat", "VA"))
    for k in list(c.kayit):  # her çevrim Kapat ile biter; son çevrim Kapat'tan önce kesildi
        if k["adim"] == "Topla" and k["cevrim"] < 4:
            c.koy(k["cevrim"], c.adimlar[2], k["bas"] + 500000, k["bas"] + 505000)
    c.yarim = {4}
    sor("seyrek adım: yarım kalan son çevrim orana girmez, 3 çevrimin 1'i", ayar(), c, 10 + 5 + 18 / 3)
    sor("seyrek adım çevrimde iki kez, 5 çevrimin 2'si, tempo ve pay", ayar(tempo=110, pay=10), elle([adim("Topla"), adim("Kontrol", "SVA")], [[(0, 10), (1, 3), (1, 3)], [(0, 10)], [(0, 10), (1, 3), (1, 3)], [(0, 10)], [(0, 10)]]),
        (10 + 3 * 2 * 2 / 5) * 1.1 * 1.1)
    for girildi, dayanak, eksik in ((None, "pending", True), (None, "", True), (None, "confirmed", False), (False, "confirmed", True), (True, "confirmed", False), (True, "pending", False)):
        c = elle(koli(), [[(0, 4), (1, 2)], [(0, 4.2), (1, 2.1)]])
        s.etut("zor", "pay oranı girilmedi mi: boş ve bilerek yazılan 0", ayar(payGirildi=girildi), c, dayanak=dayanak, tur="saha")
        s.sorular[-1]["beklenen"]["genel"]["payEksik"] = eksik
        assert abs(s.sorular[-1]["beklenen"]["genel"]["toplam"] - 6.15) < 1e-9
    # Groover, Work Systems, bölüm 2: insan 1,0 dk, makine 2,0 dk, insan payı %15 → 3,15 dk; makine payı %30 → 1,15 + 2,60 = 3,75 dk
    groover = lambda: elle([adim("İnsan işi", "VA"), adim("Makine işi", "VA", tur="Machine")], [[(0, 60), (1, 120)]] * 2)
    sor("Groover: insan ve makine, makine payı 0", ayar(pay=15), groover(), 3.15 * 60)
    sor("Groover: insan ve makine, makine payı %30", ayar(pay=15, makineOrani=30), groover(), 3.75 * 60, tur="saha")
    # Aynı bölüm: her çevrim 3,23 dk, 5 çevrimde bir 1,25 dk, pay %15 → 3,48 × 1,15 = 4,002 dk (kitapta 4,00)
    seyrek = [adim("Çevrim işi", "VA"), adim("Ara sıra iş", "SVA", her=5)]
    sor("Groover: beş çevrimde bir yapılan iş", ayar(pay=15), elle(seyrek, [[(0, 193.8)]] * 4 + [[(0, 193.8), (1, 75)]]), 4.002 * 60)


def unutma(s, r):
    """Kaydı unutulan adımlar ile yarım son çevrim birlikte (bağımsız denetim, 28 Aralık 2026): son çevrim yine yarım tanınmalı."""
    for i in range(24):
        adimlar = rastgele_adimlar(r, r.randint(3, 5))
        r.choice(adimlar[:-1])["kez"] = r.randint(2, 3)
        cevrim, video = r.randint(6, 16), 1
        c = Cekim(r, adimlar, cevrim, video=video, kes=r.randint(1, len(adimlar) - 1) if i % 4 != 3 else None)
        silinen = []
        if i % 4:  # yalnız yarım / birlikte / birlikte / yalnız unutma
            for a in r.sample(adimlar, r.randint(1, 2)):
                for no in r.sample(range(1, cevrim), max(1, (cevrim - 1) // 5) if i % 8 > 4 else 1):
                    if (no, "x") not in silinen:
                        c.kayit = [k for k in c.kayit if (k["cevrim"], k["adim"]) != (no, a["ad"])]
                        silinen.append((no, "x"))
        s.etut("zor", ["yalnız yarım son çevrim", "unutulan kayıt ve yarım son çevrim", "unutulan kayıt ve yarım son çevrim", "yalnız unutulan kayıt"][i % 4], ayar(tempo=r.choice([95, 105, 110]), pay=r.choice([0, 10, 12])), c)
    for i in range(10):  # az çevrim: çekim tekrarlanan işin ortasında kesilmiş, sondaki işin kaydı bir kez unutulmuş
        adimlar = rastgele_adimlar(r, r.randint(2, 4))
        adimlar[-2]["kez"] = r.randint(2, 4)
        cevrim = 3 + i % 4
        c = Cekim(r, adimlar, cevrim, kes=len(adimlar) - 1, kesik=1)
        no = r.randrange(1, cevrim)
        c.kayit = [k for k in c.kayit if (k["cevrim"], k["adim"]) != (no, adimlar[-1]["ad"])]
        s.etut("zor", "az çevrim, unutulan kayıt, çekim tekrarın ortasında bitti", ayar(tempo=r.choice([95, 110]), pay=10), c)
    al = lambda: [adim("Al", "SVA"), adim("Etiketle"), adim("Paketle")]
    tam, unutulan = [(0, 10), (1, 2), (1, 2), (1, 2), (2, 10)], [(0, 10), (1, 2), (1, 2), (1, 2)]
    for konu, cevrimler, yarim, toplam in [("denetim örneği, ikisi birden", [tam] * 3 + [unutulan] + [tam] * 3 + [[(0, 10), (1, 2)]], {8}, 26), ("denetim örneği, yalnız yarım", [tam] * 7 + [[(0, 10), (1, 2)]], {8}, 26),
                                            ("denetim örneği, yalnız unutma", [tam] * 3 + [unutulan] + [tam] * 4, set(), 26),
                                            ("iki çevrim, ara iş 1. çevrimde", [[(0, 10), (1, 18), (2, 5)], [(0, 10), (2, 5)]], set(), 33), ("iki çevrim, ara iş 2. çevrimde", [[(0, 10), (2, 5)], [(0, 10), (1, 18), (2, 5)]], set(), 33)]:
        c = elle(al(), cevrimler)
        c.yarim = yarim
        s.etut("zor", konu, ayar(), c)
        assert abs(s.sorular[-1]["beklenen"]["genel"]["toplam"] - toplam) < 1e-6, konu


def ornek_sor(s, kume, konu, kategori, gozlem, guven, hedef, defter=None):
    s.ekle(kume, konu, "ornekleme", dict(guven=guven, hedef=hedef, kategori=[list(k) for k in kategori], gozlem=[[k for k, _ in kategori].index(g) for g in gozlem]),
           hesap.ornekleme(kategori, gozlem, guven, hedef), defter)


def karsi_sor(s, kume, konu, a1, once, a2, sonra, esler, defter=None):
    g = dict(once=etut_girdi(a1, once), sonra=etut_girdi(a2, sonra))
    s.ekle(kume, konu, "karsilastirma", g, hesap.karsilastirma(*[hesap.etut(a, c.adimlar, c.kayit) for a, c in ((a1, once), (a2, sonra))], esler), defter)


def gozlemci_sor(s, kume, konu, a, b, defter=None):
    def anlar(c):
        cikti, sira = {}, {}
        for k in sorted(c.kayit, key=lambda k: k["bas"]):
            anahtar = (k["adim"], k["cevrim"])
            cikti[(*anahtar, sira.get(anahtar, 0))] = (k["bas"], k["bit"])
            sira[anahtar] = sira.get(anahtar, 0) + 1
        return cikti
    s.ekle(kume, konu, "gozlemci", dict(a=etut_girdi(ayar(), a), b=etut_girdi(ayar(), b)), hesap.gozlemci(anlar(a), anlar(b), [x["ad"] for x in a.adimlar]), defter)


def elle(adimlar, sureler, bosluk=0):
    """Süreleri elle yazılmış çekim: sureler = [[(adım no, sn[, işaret[, is]]), ...], ...] çevrim çevrim."""
    c = Cekim(random.Random(0), adimlar, 0)
    saat = 0
    for no, cevrim in enumerate(sureler, 1):
        for x in cevrim:
            i, sn, isaret, yapildi = (*x, "", 1)[:4] if len(x) == 2 else (*x, 0 if x[2] in ("k", "h") else 1)[:4]
            c.koy(no, adimlar[i], saat, saat + round(sn * 1000), isaret, yapildi)
            saat += round(sn * 1000) + bosluk
    return c


def defterden(s):
    r = random.Random(1)
    uc = lambda: [adim("Topla", "VA"), adim("Paketle", "SVA"), adim("Yürü", "NVA")]
    c = elle(uc(), [[(0, 6), (1, 4), (2, 2)], [(0, 6.4), (1, 4.2), (2, 2.1)], [(0, 5.8), (1, 3.9), (2, 2)], [(0, 6.1)]])
    c.yarim = {4}
    s.etut("defterden", "yarım kalan çevrim ortalamaya girmez", ayar(tempo=110, pay=15), c, defter="hata-defteri.md:1192")
    a = [adim("Topla", "VA"), adim("Tara", "SVA", es=True), adim("Yürü", "NVA")]
    c = elle([a[0], a[2]], [[(0, 10), (1, 1)]] * 4)
    c.adimlar = a
    for k in list(c.kayit):
        if k["adim"] == "Topla":
            c.koy(k["cevrim"], a[1], k["bas"] + 2000, k["bas"] + 5000)
    s.etut("defterden", "içeride yapılan adım standart süreye eklenmez, payda iki kez sayılmaz", ayar(tempo=110, pay=15), c, takt=30, defter="hata-defteri.md:1192, 2589")
    s.etut("defterden", "kayıp işaretli tek NVA adımı payda görünür", ayar(), elle([adim("Topla", "VA"), adim("Paketle", "SVA"), adim("Bekleme", "NVA")],
           [[(0, 5), (1, 3), (2, 2, "k")], [(0, 5.5), (1, 3), (2, 2, "k")]]), defter="hata-defteri.md:2028, 2512")
    s.etut("defterden", "yanlış basılan kayıt hiçbir paya girmez", ayar(pay=10), elle(uc(), [[(0, 5), (0, 0.4, "h"), (1, 3), (2, 2)], [(0, 5.5), (1, 3), (2, 2)]]), defter="hata-defteri.md:2512")
    for dayanak in ("", "pending"):
        s.etut("defterden", "tempo ve pay seçilmeden standart süre yazılmaz", ayar(), elle(uc(), [[(0, 6), (1, 4), (2, 2)]] * 3), takt=20, dayanak=dayanak, defter="hata-defteri.md:2468")
    g = etut_girdi(ayar(tempo=110, pay=15), c)
    s.ekle("defterden", "adım listesi kopyalanınca eşzamanlı işareti kalır", "kopya", g, dict(genel=dict(ad="Topla Tara Yürü", eszamanli="Tara", tur="")), "hata-defteri.md:2479")
    ornek_sor(s, "defterden", "tek gözlem yeterli sayılmaz", [("Çalışıyor", "VA"), ("Bekliyor", "NVA")], ["Çalışıyor"], 95, 5, "hata-defteri.md:2490, 2523")
    ornek_sor(s, "defterden", "hepsi aynı kategori", [("Çalışıyor", "VA"), ("Bekliyor", "NVA")], ["Çalışıyor"] * 12, 95, 5, "hata-defteri.md:2490, 2523")
    s.etut("defterden", "aynı iki çevrim: önerilen çevrim sayısı yine yazılır", ayar(pay=10), elle(uc(), [[(0, 6), (1, 4), (2, 2)]] * 2), defter="hata-defteri.md:2490")
    pres = [adim("Yükle", "VA", ist="1"), adim("Pres", "VA", tur="Machine", ist="1"), adim("Boşalt", "VA", ist="1")]
    s.etut("defterden", "makinenin süresi operatör temposuyla çarpılmaz", ayar(tempo=110), elle(pres, [[(0, 10), (1, 40), (2, 10)]] * 3), defter="hata-defteri.md:2501")
    s.etut("defterden", "takt ve gereken operatör yalnız operatör işiyle", ayar(pay=15, yontem="shift"), elle(pres, [[(0, 10), (1, 40), (2, 10)]] * 3), takt=30, defter="hata-defteri.md:2556")
    for paylar, basamak, sonuc in [([68.75, 31.25], 1, [68.8, 31.2]), ([65, 22.5, 12.5], 0, [65, 23, 12]), ([100 / 3] * 3, 0, [34, 33, 33])]:
        s.ekle("defterden", "gösterilen payların toplamı 100", "yuvarla", dict(paylar=paylar, basamak=basamak), dict(genel=dict(paylar=" ".join(f"{v:g}" for v in sonuc))), "hata-defteri.md:2545")
    for kural in ("lowest", "mode"):
        s.etut("defterden", "tekrar eden en düşük süre 10, en sık görülen 12", ayar(tekrar=kural, pay=10), elle([adim("Topla")], [[(0, x)] for x in (10, 10, 12, 12, 12, 13)]), defter="hata-defteri.md:2567")
    s.ekle("defterden", "yeni etütte pay normal sürenin yüzdesidir", "yeniEtut", dict(sure=11, tempo=110, pay=11), dict(genel=dict(toplam=11 * 1.1 * 1.11)), "hata-defteri.md:2578")
    for tempo, ok in [(1000, 0), (1e308, 0), (5, 0), (10, 1), (300, 1), (0, 0)]:
        c = elle([adim("Topla")], [[(0, 10)]] * 3)
        if ok:
            s.etut("defterden", "tempo sınırı %10 ile %300", ayar(tempo=tempo), c, defter="hata-defteri.md:2600")
        else:
            s.ekle("defterden", "tempo sınırı %10 ile %300", "etut", etut_girdi(ayar(tempo=tempo), c), dict(hata="red"), "hata-defteri.md:2600")
    for kisisel in (5, 7):
        s.ekle("defterden", "ayakta çalışma payı: 11 ya da 15", "pay", dict(kisisel=kisisel, kg=0, cevap=dict(Posture=1)), hesap.pay_onerisi(kisisel, 0, dict(Posture=1)), "hata-defteri.md:2611, 2743")
    etiket = [adim("Koli al", "SVA"), adim("Etiketle", "VA")]
    s.etut("defterden", "çevrimde üç kez yapılan adım standarda üç kez girer", ayar(), elle(etiket, [[(0, 1), (1, 2), (1, 2), (1, 2)]] * 4), defter="2026-12-23-cevrimde-uc-kez-yapilan-adim")
    s.etut("defterden", "tek çevrimde üç kayıt üç tekrar sayılır", ayar(), elle(etiket, [[(0, 1), (1, 2), (1, 2.2), (1, 2)]]), defter="2026-12-23-cevrimde-uc-kez-yapilan-adim")
    s.etut("defterden", "süresi güvenilmez kayıt tekrarı düşürmez", ayar(), elle(etiket, [[(0, 1), (1, 2), (1, 2), (1, 2)], [(0, 1), (1, 2), (1, 9, "g"), (1, 2)], [(0, 1), (1, 9, "g"), (1, 9, "g"), (1, 8, "g")],
           [(0, 1), (1, 2), (1, 2), (1, 2)]]), defter="disarida-kayit-frekans (PR 82)")
    s.etut("defterden", "yanlış basılan kayıt tekrarı artırmaz", ayar(), elle(etiket, [[(0, 1), (1, 2), (1, 0.3, "h"), (1, 2)]] + [[(0, 1), (1, 2), (1, 2)]] * 3), defter="isaretin-anlami-degisti (PR 82)")
    c = elle(etiket, [[(0, 1 + n / 50), (1, 2), (1, 2.1), (1, 1.9)] for n in range(6)])
    uzun, kisa = [k for k in c.kayit if k["adim"] == "Etiketle"][4], [k for k in c.kayit if k["adim"] == "Etiketle"][10]
    c.uzat(uzun, 12000, "")
    c.araya(kisa, 250, "")
    s.etut("defterden", "aykırı düğmesi uzun kaydın tekrarını saymaya devam eder", ayar(pay=10), c, dugme=True, defter="aykiri-dugmesi-yanlis-basma (PR 82)")
    ing = [[adim(ad) for ad in liste] for liste in (["PICKING", "KIRMA", "IZMIR RAFI", "KIL", "Eski iş"], ["Picking", "Kırma", "İzmir rafı", "KİL"])]
    once, sonra = elle(ing[0], [[(n, 4 + n) for n in range(5)]] * 3), elle(ing[1], [[(n, 3 + n) for n in range(4)]] * 3)
    karsi_sor(s, "defterden", "büyük küçük harf ve I/İ adım eşleştirmesi", ayar(), once, ayar(), sonra, [("PICKING", "Picking"), ("KIRMA", "Kırma"), ("IZMIR RAFI", "İzmir rafı"), ("KIL", None), ("Eski iş", None), (None, "KİL")],
              "2026-12-23-picking-ile-picking-iki-ayri-adim-sayildi")
    s.ekle("defterden", "1.001 etütlük yedek geri açılır", "yedek", dict(adet=1001), dict(genel=dict(alinan=1001, acilan=1001, acilamayan=0, sure=1001 * 1002 / 2)), "2026-12-24-1-000-den-cok-etudun-yedegi")
    for a, b, var in [(2000, 4000, 1), (5000, 7000, 0), (4999, 6000, 1), (0, 500, 0)]:
        s.ekle("defterden", "ölçülmüş süreye ikinci kayıt", "ortusme", dict(kayit=[[1000, 5000]], aralik=[a, b]), dict(genel=dict(var=bool(var))), "2026-12-24-windows-surumu-ayni-sureyi-iki-kez")
    adimlar = uc()
    a = elle(adimlar, [[(0, 5), (1, 3), (2, 2)]] * 3)
    b = copy.deepcopy(a)
    for k in b.kayit:
        k["cevrim"] += 5
    gozlemci_sor(s, "defterden", "iki gözlemcide eşleşen ölçüm yok", a, b, "2026-12-25-iki-gozlemci")
    s.ekle("defterden", "üç adımın ilki bitince tam çevrim sayılmaz", "tamCevrim", etut_girdi(ayar(), elle(uc(), [[(0, 5)]])), dict(genel=dict(n=0)), "RELEASE_NOTES v2.7.3")
    s.ekle("defterden", "üç adım bitince bir tam çevrim", "tamCevrim", etut_girdi(ayar(), elle(uc(), [[(0, 5), (1, 3), (2, 2)]])), dict(genel=dict(n=1)), "RELEASE_NOTES v2.7.3")
    dk = lambda x: x * 60
    kitap = [adim("Mektubu yaz", tempo=120), adim("Zarfı yaz", tempo=105), adim("Katla, pulla, ayır", tempo=110)]
    s.etut("defterden", "Heizer ve Render S2: standart 18,07 dk", ayar(pay=15, yontem="shift"), elle(kitap, [[(n, dk(v[c]), *(["h", 1] if c == dis else [])) for n, (v, dis) in enumerate(
        [([8, 10, 9, 21, 11], 3), ([2, 3, 2, 1, 3], -1), ([2, 1, 5, 2, 1], 2)])] for c in range(5)]), defter="yayimlanmis-ornek.test.mjs")


def bozuk(s):
    ornek = dict(Kind="video-zaman-etudu", Version=1, Name="Deneme", Code="D-1", VideoName="video.mp4",
                 Settings=dict(Confidence=95, TargetError=5, Pace=110, Allowance=15, RepeatedLow=False, GroupMs=100, Stable=False),
                 Observations=[dict(StartMs=i * 10000, EndMs=i * 10000 + 10000, Seconds=10, Step="Topla", Classification="VA", Excluded=False, Cycle=i + 1) for i in range(3)], Frequency={})
    dogru = dict(genel=dict(toplam=10 * 1.1 / 0.85, n=3))

    def paket(konu, degis=None, beklenen=None, metin=None):
        p = copy.deepcopy(ornek)
        if degis:
            degis(p)
        s.ekle("bozuk", konu, "paket", dict(metin=metin if metin is not None else json.dumps(p, ensure_ascii=False, separators=(",", ":"))), beklenen or dict(hata="red"))
    ilk = lambda **k: lambda p: p["Observations"][0].update(**k)
    ayarla = lambda **k: lambda p: p["Settings"].update(**k)
    paket("sağlam paket (eski biçim: pay yöntemi alanı yok)", None, dogru)
    paket("tanınmayan alan yok sayılır", lambda p: p.update(Yeni=1), dogru)
    paket("Seconds alanı yanlış: süre başlangıç ve bitişten gelir", ilk(Seconds=99), dogru)
    paket("boş dosya", metin="")
    paket("JSON değil", metin="Merhaba")
    paket("yarıda kesilmiş dosya", metin=json.dumps(ornek)[:300])
    paket("başka programın dosyası", lambda p: p.update(Kind="Baska"))
    paket("gelecekteki paket sürümü", lambda p: p.update(Version=2))
    paket("ayarlar yok", lambda p: p.pop("Settings"))
    paket("ölçümler yok", lambda p: p.pop("Observations"))
    paket("ad boş", lambda p: p.update(Name="  "))
    paket("bitiş başlangıçtan önce", ilk(StartMs=10000, EndMs=5000))
    paket("süresi sıfır", ilk(EndMs=0))
    paket("eksi konum", ilk(StartMs=-5))
    paket("konum metin", ilk(StartMs="0"))
    paket("çevrim sıfır", ilk(Cycle=0))
    paket("çevrim ondalıklı", ilk(Cycle=1.5))
    paket("tanınmayan sınıf", ilk(Classification="XX"))
    paket("adım adı boş", ilk(Step=""))
    paket("adım adı alanı hiç yok", lambda p: p["Observations"][0].pop("Step"))
    paket("pay %100", ayarla(Allowance=100))
    paket("tempo sıfır", ayarla(Pace=0))
    paket("tempo metin", ayarla(Pace="hızlı"))
    paket("güven %100", ayarla(Confidence=100))
    paket("grup sıfır", ayarla(GroupMs=0))
    paket("iş sıklığı sıfır", lambda p: p.update(Frequency={"Topla": 0}))
    bos = elle([adim("Topla"), adim("Paketle")], [[(0, 5, "h"), (1, 4)], [(0, 5, "h"), (1, 4)]])
    s.etut("bozuk", "bir adımın bütün kayıtları yanlış basılmış", ayar(pay=10), bos)
    s.etut("bozuk", "bütün kayıtlar dışarıda", ayar(pay=10), elle([adim("Topla")], [[(0, 5, "h")], [(0, 5, "k")]]))
    s.etut("bozuk", "tekrar eden süre hiç yok: sonuç boş", ayar(tekrar="lowest"), elle([adim("Topla")], [[(0, 5)], [(0, 7)], [(0, 9)]]))
    s.etut("bozuk", "tek kayıt", ayar(pay=10), elle([adim("Topla")], [[(0, 5)]]))


def soru_seti(tohum):
    s = Set()
    gundelik(s, random.Random(f"gundelik-{tohum}"))
    zor(s, random.Random(f"zor-{tohum}"))
    aileler(s, random.Random(f"aileler-{tohum}"))
    kardesler(s)
    saha(s)
    unutma(s, random.Random(f"unutma-{tohum}"))
    bozuk(s)
    defterden(s)
    return s.sorular


# Yalnız tarayıcının Excel dosyasında sorulan alanlar (Checks/GoldenChecks.cs atlar)
YALNIZ_TARAYICI = "etiket kapasite ham hamGiren hamBitis hamFark ayarFark ornekFark sira siniflar esNotu yontem videoSayisi kayipPayi katkiPayi isToplam payKalemi oneriKalemi kgTR kgEN grup iyilestirme nolar enUzun eszamanliCevrim".split()
ADLAR_OZET = dict(  # PR özetinde alan adı yerine yazılan sözcükler; boş olan yazılmaz
    genel="", adim="", hesap="Ekran", paket="Paketten açınca", toplam="çevrim başına standart süre (sn)", eszamanli="eşzamanlı iş (sn)", eksik="toplam eksik mi", etiket="sonucun adı", kapasite="saatlik kapasite",
    cevrim="çevrim", n="sayı", ort="ortalama (sn)", cv="değişkenlik (%)", yarim="yarım sayılan çevrimler", isyuku="iş yükü (sn)", gecen="geçen süre (sn)", tablo="önerilen sayı", taban="en az sayı", video="videoya göre çevrim (sn)",
    pay="süre payı (%)", kayip="kayıp süre (sn)", guvenilmez="süresi güvenilmez (sn)", yanlisBasma="yanlış basılan (sn)", ham="ham kayıt toplamı (sn)", hamGiren="hesaba giren ham süre (sn)", hamBitis="ham bitiş konumları (sn)",
    aykiri="aykırı kayıt sayısı", yetersiz="yetersiz adım sayısı", hesaplanamayan="hesaplanamayan adım sayısı", takt="takt", yuk="operatör yükü (sn)", doluluk="doluluk (%)", operator="gereken operatör", enAz="en az operatör",
    makine="taktı aşan makine", dagitim="istasyon dağıtımı", denge="hat dengesi", verim="verim (%)", darbogaz="darboğaz", enb="en yüklü istasyon (sn)", operatorSuresi="operatör süresi (sn)", isSuresi="toplam iş süresi (sn)",
    disi="dışlanan sayı", medyan="ortanca (sn)", enaz="en kısa (sn)", encok="en uzun (sn)", sapma="standart sapma", t="t değeri", hata="bağıl hata (%)", yeter="yeterli mi", gereken="gereken gözlem", baz="seçilen süre (sn)",
    normal="normal süre (sn)", std="standart süre (sn)", tekrar="çevrimde kaç kez", gorulen="görüldüğü çevrim", kaydiYok="kaydı olmayan çevrim", bekle="bekleme (sn)", bekleme="toplamın kısımları", payEksik="pay girilmedi uyarısı", katki="standarda katkı (sn)", katkiPayi="standarttaki payı (%)", herTR="Her N çevrimde hücresi", herEN="Her N çevrimde hücresi",
    notlar="kayıt notları", puanlar="kayıt puanları", deger="okunan değer", hedef="hedef gözlem", kalan="kalan gözlem", listede="listedeki ölçüm sayısı", sayi="sayı", alt="alt sınır (%)", ust="üst sınır (%)",
    once="önce (sn)", sonra="sonra (sn)", fark="fark (sn)", yuzde="fark (%)", satir="satır sayısı", ortak="ortak adım", bakilacak="bakılacak adım", ortA="1. kişi ortalaması (sn)", ortB="2. kişi ortalaması (sn)",
    bas="başlangıç farkı (sn)", bit="bitiş farkı (sn)", cift="eşleşen ölçüm", essiz="eşi olmayan ölçüm", durum="durum", neden="neden", kisisel="kişisel pay", yorgunluk="yorgunluk payı", alinan="yedeklenen", acilan="geri açılan",
    acilamayan="açılamayan", sure="süre toplamı (sn)", var="çakışma var mı", paylar="gösterilen paylar", ad="adlar", tur="adım türleri",
    tempo="tempo (%)", hamFark="ham sayfada girdiden farklı hücre", ayarFark="ayarlar sayfasında girdiden farklı satır", ornekFark="gözlemler sayfasında girdiden farklı satır", sira="adım sırası", siniflar="adım sınıfları", esNotu="eşzamanlı notu olan adımlar", yontem="yöntem",
    videoSayisi="video sayısı", kayipPayi="kayıp payı (%)", isToplam="iş süreleri toplamı (sn)", payKalemi="pay kalemleri", oneriKalemi="öneri kalemleri", kgTR="öneride ağırlık", kgEN="öneride ağırlık",
    grup="süre grupları", ozet="özet", iyilestirme="iyileştirme", nolar="çevrim numaraları", enUzun="en uzun (sn)", eszamanliCevrim="eşzamanlı iş (sn)")


def yaz(tohum, sorular):
    satir = ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in sorular)
    return f'{{"tohum":{json.dumps(tohum)},"tolerans":{{"goreli":1e-7,"mutlak":{{"gereken":1}}}},"yalnizTarayici":{json.dumps(YALNIZ_TARAYICI)},"adlar":{json.dumps(ADLAR_OZET, ensure_ascii=False, separators=(",", ":"))},"sorular":[\n{satir}\n]}}\n'


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--tohum", default=TOHUM)
    p.add_argument("--cikti", default=BURASI / "altin.json", type=Path)
    p.add_argument("--denetle", action="store_true")
    a = p.parse_args()
    metin = yaz(a.tohum, soru_seti(a.tohum))
    if a.denetle:
        ayni = a.cikti.read_text(encoding="utf-8") == metin
        print("altin.json üreteçle aynı." if ayni else "altin.json üretecin çıktısından farklı: elle değiştirilmiş ya da yeniden üretilmemiş (python3 -B uret.py).")
        sys.exit(0 if ayni else 1)
    a.cikti.write_text(metin, encoding="utf-8")
    print(f"{a.cikti}: {metin.count(chr(10)) - 2} soru, {len(metin.encode()) // 1024} KB")
