"""Altın soruların beklenen sonuçları: uygulama kodundan BAĞIMSIZ hesap (yöntem: BENI-OKU.md).

Buraya uygulamanın kodu ya da çıktısı girmez. Tekrar sayısı kayıtlardan tahmin edilmez: üreteç her yapılışı kendisi
kurduğu için adımın hangi çevrimde kaç kez yapıldığını bilir ("is" alanı) ve hesap o bilgiyle yapılır.
"""
import math
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal
from functools import lru_cache
from statistics import NormalDist, fmean, median, quantiles, stdev

DILIM = 10**9  # n. videonun konumu n x 1.000.000.000 ms ile başlar
ILK_TABLO = [(0.1, 200), (0.25, 100), (0.5, 60), (0.75, 40), (1, 30), (2, 20), (5, 15), (10, 10), (20, 8), (40, 5)]


def yuvarla(x):
    """Dosyaya 10 anlamlı basamak yazılır; yarış 1e-7 göreli farkı eşit sayar."""
    return None if x is None else x if isinstance(x, (bool, int, str)) else float(f"{x:.10g}")


def z_degeri(guven):
    return NormalDist().inv_cdf((1 + guven / 100) / 2)


@lru_cache(None)
def t_degeri(sd, guven):
    """Student t kritik değeri: tam sayı serbestlik derecesinde kapalı seri (Abramowitz ve Stegun 26.7.3-4) + ikiye bölme."""
    hedef = guven / 100
    if sd > 300:  # Cornish-Fisher açılımı (A&S 26.7.5)
        z = z_degeri(guven)
        return z + (z**3 + z) / (4 * sd) + (5 * z**5 + 16 * z**3 + 3 * z) / (96 * sd**2) + (3 * z**7 + 19 * z**5 + 17 * z**3 - 15 * z) / (384 * sd**3)

    def orta_alan(t):
        aci = math.atan(t / math.sqrt(sd))
        s, c = math.sin(aci), math.cos(aci)
        if sd % 2:
            toplam, terim = 0.0, c
            for k in range(1, (sd - 1) // 2 + 1):
                toplam += terim
                terim *= c * c * (2 * k) / (2 * k + 1)
            return 2 / math.pi * (aci + s * toplam)
        toplam, terim = 0.0, 1.0
        for k in range(1, sd // 2 + 1):
            toplam += terim
            terim *= c * c * (2 * k - 1) / (2 * k)
        return s * toplam

    alt, ust = 0.0, 1.0
    while orta_alan(ust) < hedef:
        ust *= 2
    for _ in range(80):
        orta = (alt + ust) / 2
        alt, ust = (orta, ust) if orta_alan(orta) < hedef else (alt, orta)
    return (alt + ust) / 2


def gereken_gozlem(n, ort, sapma, guven, hedef):
    """Bağıl hatayı hedefe indiren en küçük gözlem sayısı (en az n + 1)."""
    yeter = lambda m: t_degeri(m - 1, guven) * sapma / (math.sqrt(m) * ort) * 100 <= hedef
    alt, ust = n, n + 1
    while not yeter(ust):
        alt, ust = ust, ust * 2
    while ust - alt > 1:
        orta = (alt + ust) // 2
        alt, ust = (alt, orta) if yeter(orta) else (orta, ust)
    return max(ust, n + 1)


def aykirilar(sureler):
    """Tukey kuralı: Q1 - 1,5 IQR altı ve Q3 + 1,5 IQR üstü. En az dört ölçüm ister. Dönen: (alt sınır, üst sınır) ya da None."""
    if len(sureler) < 4:
        return None
    q1, _, q3 = quantiles(sureler, n=4, method="inclusive")
    return q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1)


def dugmeye_bas(kayitlar):
    """"Aykırıları hesaptan çıkar": iş yapılmışsa süresi güvenilmez ("g"), yanlış basmaysa hiç sayılmaz ("h")."""
    grup = defaultdict(list)
    for k in kayitlar:
        if not k["isaret"]:
            grup[k["adim"]].append(k)
    for liste in grup.values():
        sinir = aykirilar([k["bit"] - k["bas"] for k in liste])
        for k in liste if sinir else []:
            sure = k["bit"] - k["bas"]
            if sure < sinir[0] - 1e-9 or sure > sinir[1] + 1e-9:
                k["isaret"] = "g" if k["is"] else "h"


def tekrar_eden(ms, grup_ms, kural):
    """Süreler grup hassasiyetine yuvarlanıp sayılır; "lowest" = en az iki kez görülenlerin en kısası, "mode" = en çok görülen."""
    kova = defaultdict(list)
    for x in ms:
        kova[math.floor(x / grup_ms + 0.5)].append(x)
    aday = [(fmean(v), len(v)) for v in kova.values() if len(v) >= 2]
    if not aday:
        return None
    return min(aday)[0] if kural == "lowest" else min(aday, key=lambda a: (-a[1], a[0]))[0]


def her_hucresi(her, tekrar, ayrac):
    """Excel'deki "Her N çevrimde" hücresi: 1, 5 ya da çevrimde birden çoksa "1 (×1,5)"; seyrek adımda N kesirli olabilir. En çok iki basamak, dile göre ondalık ayracı."""
    yaz = lambda x: (format(Decimal(repr(float(x))).quantize(Decimal("0.01"), ROUND_HALF_UP), "f").rstrip("0").rstrip(".")).replace(".", ayrac)
    return yaz(her) if tekrar <= 1 else f"{yaz(her)} (×{yaz(tekrar)})"


def iki_cevrimde_bir(videolar):
    """Adım her videoda bir var bir yok mu? videolar: [["+", "-", "?"], ...] ("?": yapılıp yapılmadığı bilinmiyor). Kanıt yetmeli: iki ve daha çok
    çevrimlik videolarda toplam dört çevrim, en az bir "-" videonun son çevriminden önce. Üçte ikiden sık yapılan iş iki çevrimde bir olamaz."""
    dizi = ["".join(v) for v in videolar]
    uzun = [d for d in dizi if len(d) > 1]
    uyar = lambda d: any(all(x in ("?", y) for x, y in zip(d, desen * len(d))) for desen in ("+-", "-+"))
    hepsi = "".join(dizi)
    return len("".join(uzun)) >= 4 and any("-" in d[:-1] for d in uzun) and all(map(uyar, uzun)) and hepsi.count("+") <= 2 * hepsi.count("-")


def yarim_gorunen(gecerli, adimlar, kayitlar):
    """Kayıtlardan yarım görünen çevrimler: her videonun son çevriminde düzenli (her çevrimlik) bir işin geçerli ölçümü yok. Düzenli: ara
    çevrimlerin yarısından fazlasında var ve düzenli iki çevrimde bir (iki_cevrimde_bir) değil. Hepsinde olmayan ya da tek ara çevrime dayanan işte ayrıca çekim ondan önce bitmiş olmalı: son
    çevrimde listede ondan sonra gelen iş yok. Çekim, her çevrimde aynı sayıda yapılan işin ortasında kesildiyse çoğunluk aranmaz. Sıra kayıtlardan değil üretecin adım listesinden bilinir."""
    sira = {a["ad"]: i for i, a in enumerate(adimlar)}
    var, video = {}, {}
    for k in gecerli:
        var.setdefault(k["cevrim"], set()).add(k["adim"])
        video[k["cevrim"]] = k["bas"] // DILIM
    sonlar = {max(c for c in video if video[c] == v) for v in video.values()}
    ara = [var[c] for c in sorted(video) if c not in sonlar]
    dizi = lambda ad: [['+' if ad in var[c] else '-' for c in sorted(video) if video[c] == v] for v in sorted(set(video.values()))]
    cikti = set()
    yapilan = lambda c, ad: sum(bool(k["is"]) for k in kayitlar if k["cevrim"] == c and k["adim"] == ad)
    for c in sonlar if ara else ():
        son_is = max((k for k in kayitlar if k["cevrim"] == c and k["is"]), key=lambda k: k["bas"])["adim"]
        oncekiler = {yapilan(x, son_is) for x in video if x not in sonlar}
        ortasinda = len(ara) > 1 and len(oncekiler) == 1 and yapilan(c, son_is) < min(oncekiler)
        for a in adimlar:
            kac = sum(a["ad"] in x for x in ara)
            if a["her"] != 1 or a["ad"] in var[c] or not kac or ((2 * kac <= len(ara) or iki_cevrimde_bir(dizi(a["ad"]))) and not ortasinda):
                continue
            if (kac == len(ara) and len(ara) > 1) or max(sira[x] for x in var[c]) < sira[a["ad"]]:
                cikti.add(c)
    return cikti


def gruplar(ms, grup_ms):
    """Süre grupları: [(grup ortalaması sn, kaç kez)]."""
    kova = defaultdict(list)
    for x in ms:
        kova[math.floor(x / grup_ms + 0.5)].append(x)
    return [(fmean(v) / 1000, len(v)) for v in kova.values()]


def birlesim(araliklar):
    """Üst üste binen anlar bir kez sayılır."""
    toplam, son = 0, -math.inf
    for a, b in sorted(araliklar):
        toplam += max(0, b - max(a, son))
        son = max(son, b)
    return toplam


def etut(ayar, adimlar, kayitlar, takt=None, dayanak="confirmed", yarim=()):
    """adimlar: [{ad, sinif, tur, es, her, tempo, ist, elle, herElle}] (elle: kullanıcının yazdığı "çevrimde kaç kez"; herElle: her=1 kullanıcının sözü); kayitlar: [{cevrim, adim, bas, bit, isaret, puan, is}].
    yarim: üretecin yarıda kestiği çevrimler. isaret: "" girer, "g" süresi güvenilmez, "k" kayıp, "h" yanlış basıldı."""
    gecerli = [k for k in kayitlar if not k["isaret"]]
    cevrimler = sorted({k["cevrim"] for k in gecerli})
    p = ayar["pay"] / 100
    satir = {}
    for a in adimlar:
        hepsi = [k for k in kayitlar if k["adim"] == a["ad"]]
        if not hepsi:
            continue
        olcum = [k for k in hepsi if not k["isaret"]]
        ms = [k["bit"] - k["bas"] for k in olcum]
        n = len(ms)
        r = dict(n=n, disi=len(hepsi) - n, ort=None, medyan=None, enaz=None, encok=None, sapma=None, t=None, hata=None, yeter="na",
                 gereken=None, baz=None, normal=None, std=None, tekrar=None, katki=None)
        if n:
            r.update(ort=fmean(ms) / 1000, medyan=median(ms) / 1000, enaz=min(ms) / 1000, encok=max(ms) / 1000)
            baz = tekrar_eden(ms, ayar["grup"], ayar["tekrar"]) if ayar["tekrar"] else fmean(ms)
            r["baz"] = baz and baz / 1000
            genel = a["tempo"] or (100 if a["tur"] == "Machine" else ayar["tempo"])
            # Bekleyen kişi hızlı bekleyemez: beklemede hiçbir tempo yok
            puan = [100 if a["tur"] == "Wait" else k["puan"] or genel for k in olcum]
            r["tempo"] = fmean(puan) if ayar["tekrar"] else sum(m * q for m, q in zip(ms, puan)) / sum(ms)
            # Ortalama yönteminde her kaydın kendi normal süresi bulunur, sonra ortalanır; tekrar yönteminde puanların düz ortalaması
            if r["baz"] is not None:
                r["normal"] = r["baz"] * fmean(puan) / 100 if ayar["tekrar"] else fmean(m * q / 100 for m, q in zip(ms, puan)) / 1000
                # Dinlenme payı çalışanındır: beklemeye eklenmez; makineye yalnız kullanıcının yazdığı makine payı eklenir
                q = {"Machine": ayar["makineOrani"] / 100, "Wait": 0}.get(a["tur"], p)
                r["std"] = r["normal"] * (1 + q) if ayar["yontem"] == "normal" else r["normal"] / (1 - q)
            # Tekrar: adımın yapıldığı tam çevrimlerde kaç kez yapıldığı (üretecin bildiği gerçek)
            yapilan = defaultdict(int)
            for k in hepsi:
                if k["is"]:
                    yapilan[k["cevrim"]] += 1
            tam = [v for c, v in yapilan.items() if c not in yarim] or list(yapilan.values())
            r["tekrar"] = a.get("elle") or sum(tam) / len(tam)
            # Sıklığı yazılmamış adım tam çevrimlerin yalnız bir kısmında yapıldıysa süresi o orana bölünür. Adımın yalnız yanlış basılmış ya da
            # kayıp kaydı olan çevrim oranın dışındadır: kullanıcı orada adımı işaretlemiş, yapılıp yapılmadığını söylememiştir.
            her = a["her"]
            if her == 1 and not a.get("herElle"):
                calisilan = {k["cevrim"] for k in kayitlar if k["is"]} - set(yarim)
                yapildi, belirsiz = {k["cevrim"] for k in hepsi if k["is"]} & calisilan, {k["cevrim"] for k in hepsi if not k["is"]} & calisilan
                bakilan = calisilan - (belirsiz - yapildi)
                kac, kacta = len(yapildi), len(bakilan)
                video = {k["cevrim"]: k["bas"] // DILIM for k in kayitlar if k["cevrim"] in calisilan}
                diziler = [["+" if c in yapildi else "?" if c in belirsiz else "-" for c in sorted(video) if video[c] == v] for v in sorted(set(video.values()))]
                duzenli, kesilmis_olabilir = iki_cevrimde_bir(diziler), all(d == ["+", "-"] for d in diziler)  # ikinci çevrim yarım kalmış da olabilir
                if 2 * kac > kacta > kac and not duzenli:  # çoğunda yapılmış: eksik kayıt unutulmuş sayılır, bölünmez
                    r["kaydiYok"] = f"{kacta - kac}/{kacta}"
                elif kac and kacta > 2 and kac < kacta and not kesilmis_olabilir:  # iki çevrimden sıklık anlaşılamaz
                    her = kacta / kac
                    r["gorulen"] = f"{kac}/{kacta}"
            if r["tekrar"] != 1 or her != 1:
                r["herTR"], r["herEN"] = her_hucresi(her, r["tekrar"], ","), her_hucresi(her, r["tekrar"], ".")
            if r["std"] is not None:
                r["katki"] = r["std"] * r["tekrar"] / her
        if n > 1:
            r["sapma"] = stdev(ms) / 1000
            r["t"] = t_degeri(n - 1, ayar["guven"])
            r["hata"] = r["t"] * r["sapma"] / math.sqrt(n) / r["ort"] * 100
            r["yeter"] = "evet" if r["hata"] <= ayar["hedef"] else "hayir"
            if r["yeter"] == "hayir":
                r["gereken"] = gereken_gozlem(n, r["ort"], r["sapma"], ayar["guven"], ayar["hedef"])
        satir[a["ad"]] = r

    tanim = {a["ad"]: a for a in adimlar}
    kendi = {ad: r for ad, r in satir.items() if not tanim[ad]["es"] and r["katki"] is not None}
    ic = [r["katki"] for ad, r in satir.items() if tanim[ad]["es"] and r["katki"] is not None]
    el = [r["katki"] for ad, r in kendi.items() if tanim[ad]["tur"] != "Machine"]
    # Makine çalışırken yapılan işler makineden uzun sürerse çevrimi operatörün işi belirler (Groover 2007, soru 13.12 ve 13.16)
    icinde = defaultdict(float)
    for ad, r in satir.items():
        if tanim[ad]["es"] and tanim[ad]["tur"] != "Machine" and r["katki"] is not None:
            sayac = defaultdict(int)
            for k in (x for x in gecerli if x["adim"] == ad):
                ortak = [(min(k["bit"], x["bit"]) - max(k["bas"], x["bas"]), -x["bas"], x["adim"]) for x in gecerli if x["cevrim"] == k["cevrim"] and not tanim[x["adim"]]["es"]]
                ortak = [x for x in ortak if x[0] > 0]
                if ortak:
                    sayac[max(ortak)[2]] += 1
            if sayac:
                sira = [a["ad"] for a in adimlar]
                icinde[max(sayac, key=lambda x: (sayac[x], -sira.index(x)))] += r["katki"]
    toplam = sum(max(r["katki"], icinde[ad]) if tanim[ad]["tur"] == "Machine" else r["katki"] for ad, r in kendi.items()) if kendi else None
    g = dict(toplam=toplam, eszamanli=sum(ic) if ic else None,
             eksik=any(r["n"] > 0 and r["katki"] is None and not tanim[ad]["es"] for ad, r in satir.items()))

    bekle = [r["katki"] for ad, r in kendi.items() if tanim[ad]["tur"] == "Wait"]
    if bekle:  # "40 sn: 30 iş, 10 bekleme": iki parça ekrandaki üç basamaklı toplamı tam tutar
        uc = lambda x: Decimal(f"{x:.15g}").quantize(Decimal("0.001"), ROUND_HALF_UP)
        g["bekleme"] = {"is": float(uc(toplam) - uc(sum(bekle))), "bekle": float(uc(sum(bekle)))}

    degersiz = ayar["tempo"] == 100 and ayar["pay"] == 0 and ayar["makineOrani"] == 0 and not any(a["tempo"] for a in adimlar) and not any(k["puan"] for k in kayitlar)
    bekler = dayanak == "pending" or (dayanak == "" and degersiz)
    g["etiket"] = "standart" if not bekler else "ortalama" if degersiz and not ayar["tekrar"] else "gecici"
    g["kapasite"] = None if bekler or not toplam else 3600 / toplam

    # Çevrim süresi: çevrimin geçerli kayıtlarının kapladığı süre; yarım görünen çevrim ortalamaya girmez. Üretecin "yarim" bilgisi burada
    # kullanılmaz: çevrimdeki tek kaydı güvenilmez olan iş de çevrimi eksik gösterir ve ekrandaki ortalamanın kuralı budur (BENI-OKU.md).
    eksikler = yarim_gorunen(gecerli, adimlar, kayitlar)
    tamlar = [c for c in cevrimler if c not in eksikler]
    if tamlar:
        sure = [birlesim([(k["bas"], k["bit"]) for k in gecerli if k["cevrim"] == c]) / 1000 for c in tamlar]
        ort = fmean(sure)
        g["cevrim"] = dict(n=len(sure), ort=ort, cv=stdev(sure) / ort * 100 if len(sure) > 1 else None,
                           yarim=" ".join(str(c) for c in cevrimler if c in eksikler),
                           isyuku=sum(k["bit"] - k["bas"] for k in gecerli) / 1000, gecen=birlesim([(k["bas"], k["bit"]) for k in gecerli]) / 1000)
        tablo = next((m for sinir, m in ILK_TABLO if ort / 60 <= sinir + 1e-9), 3)
        boylar = [birlesim([(k["bas"], k["bit"]) for k in gecerli if k["cevrim"] == c]) / 1000 for c in cevrimler]
        g["cevrim"].update(nolar=" ".join(map(str, cevrimler)), enUzun=max(boylar), eszamanliCevrim=sum(k["bit"] - k["bas"] for k in gecerli if tanim[k["adim"]]["es"]) / 1000)
        g["cevrim"].update(tablo=tablo, taban=min(5 if ayar["kararli"] else 10, tablo))
        videolar = {k["bas"] // DILIM for k in kayitlar}
        if len(videolar) > 1:
            g["video"] = {f"v{v + 1}": fmean(s for c, s in zip(tamlar, sure) if any(k["cevrim"] == c and k["bas"] // DILIM == v for k in gecerli))
                          for v in sorted(videolar) if any(k["cevrim"] in tamlar and k["bas"] // DILIM == v for k in gecerli)}

    # Sürenin sınıflara dağılımı: yanlış basılan ve güvenilmez hariç, kayıp NVA; eşzamanlı işin başka işin içinde kalan kısmı bir kez
    sayilan = [k for k in kayitlar if k["isaret"] in ("", "k")]
    dis = [k for k in sayilan if not tanim[k["adim"]]["es"]]
    pay = defaultdict(float)
    for k in sayilan:
        ms = k["bit"] - k["bas"]
        if tanim[k["adim"]]["es"]:
            ms -= birlesim([(max(k["bas"], d["bas"]), min(k["bit"], d["bit"])) for d in dis if d["bas"] < k["bit"] and d["bit"] > k["bas"]])
        pay["NVA" if k["isaret"] == "k" else tanim[k["adim"]]["sinif"]] += ms
    butun = sum(pay.values())
    if butun:
        g["pay"] = {ad: pay[ad] / butun * 100 for ad in ("VA", "SVA", "NVA") if pay[ad] > 0}
    for ad, im in (("kayip", "k"), ("guvenilmez", "g"), ("yanlisBasma", "h")):
        g[ad] = sum(k["bit"] - k["bas"] for k in kayitlar if k["isaret"] == im) / 1000
    g["ham"] = sum(k["bit"] - k["bas"] for k in kayitlar) / 1000
    g["hamGiren"] = sum(k["bit"] - k["bas"] for k in gecerli) / 1000

    g["hamBitis"] = sum(k["bit"] % DILIM for k in kayitlar) / 1000  # Excel'de konum videonun kendi başından yazılır

    sirali = sorted(kayitlar, key=lambda k: (k["bas"], k["bit"]))
    if any(k.get("not") for k in kayitlar):
        g["notlar"] = " | ".join(k.get("not") or "-" for k in sirali)
    if any(k["puan"] for k in kayitlar):
        g["puanlar"] = " | ".join(f"{k['puan']:g}" if k["puan"] else "-" for k in sirali)

    # Excel'in öteki sütunları: ham sayfa ve ayarlar girdiyle hücre hücre aynı olmalı (fark sayısı 0); kalanlar tek özet sayıyla sorulur
    g["hamFark"] = g["ayarFark"] = 0
    g["sira"] = " | ".join(satir)
    g["siniflar"] = " ".join(tanim[ad]["sinif"] or "-" for ad in satir)
    g["esNotu"] = " | ".join(ad for ad in satir if tanim[ad]["es"])
    g["yontem"] = " ".join(sorted({"ortalama" if not ayar["tekrar"] else "yok" if r["baz"] is None else ayar["tekrar"] for r in satir.values()}))
    hepsi = [x for ad in satir for x in gruplar([k["bit"] - k["bas"] for k in gecerli if k["adim"] == ad], ayar["grup"])]
    g["grup"] = dict(n=len(hepsi), ozet=sum(s * n * n for s, n in hepsi))
    g["videoSayisi"] = len({k["bas"] // DILIM for k in gecerli})
    g["kayipPayi"] = g["kayip"] / g["ham"] * 100 if g["kayip"] else 0
    israf = {ad: sum(k["bit"] - k["bas"] for k in kayitlar if k["adim"] == ad and k["isaret"] == "k") / 1000 for ad in satir}
    aday = [ad for ad in satir if tanim[ad]["sinif"] == "NVA" or israf[ad]]
    g["iyilestirme"] = dict(adim=" | ".join(aday), katki=sum(satir[ad]["katki"] or 0 for ad in aday), kayip=sum(israf[ad] for ad in aday))

    def disarida(liste):
        s = aykirilar(liste)
        return sum(x < s[0] - 1e-9 or x > s[1] + 1e-9 for x in liste) if s else 0
    g["aykiri"] = sum(disarida([k["bit"] - k["bas"] for k in gecerli if k["adim"] == ad]) for ad in satir)
    g["yetersiz"] = sum(r["yeter"] == "hayir" for r in satir.values())
    g["hesaplanamayan"] = sum(r["yeter"] == "na" and r["n"] > 0 for r in satir.values())

    if takt and el:
        g["takt"] = dict(yuk=sum(el), doluluk=sum(el) / takt * 100, operator=sum(el) / takt, enAz=math.ceil(sum(el) / takt - 1e-9),
                         makine=" ".join(ad for ad, r in kendi.items() if tanim[ad]["tur"] == "Machine" and r["katki"] > takt + 1e-9))
        if not bekler:
            g["takt"]["sure"] = takt
        if max(el) <= takt + 1e-9:  # otomatik dağıtım: süreç sırası bozulmaz, sığmayan iş yeni istasyon açar; makine ve eşzamanlı iş yer tutmaz
            no, dolu, dagit = 1, 0.0, []
            for a in adimlar:
                if a["ad"] in satir:
                    is_yuku = satir[a["ad"]]["katki"] or 0 if a["ad"] in kendi and a["tur"] != "Machine" else 0
                    if dolu + is_yuku > takt + 1e-9:
                        no, dolu = no + 1, 0.0
                    dolu += is_yuku
                    dagit.append(str(no))
            g["dagitim"] = " ".join(dagit)
    for ad, r in kendi.items():
        r["katkiPayi"] = r["katki"] / toplam * 100
    istasyon = defaultdict(float)
    for ad, r in kendi.items():
        if tanim[ad]["ist"]:
            istasyon[tanim[ad]["ist"]] += 0 if tanim[ad]["tur"] == "Machine" else r["katki"]
    if istasyon and max(istasyon.values()) > 0:
        enb = max(istasyon.values())
        g["denge"] = dict(verim=sum(istasyon.values()) / (len(istasyon) * enb) * 100, darbogaz=max(istasyon, key=istasyon.get), enb=enb, yuk=sum(istasyon.values()))
    if kendi:
        an, son = 0.0, 0.0
        for a in adimlar:  # operatör işi arka arkaya, makine başladığı andan paralel
            if a["ad"] in kendi:
                bitis = an + kendi[a["ad"]]["katki"]
                an = an if a["tur"] == "Machine" else bitis
                son = max(son, bitis)
        g["operatorSuresi"] = an
        g["isToplam"] = sum(r["katki"] or 0 for r in satir.values())
        if not ic:
            g["isSuresi"] = son
    return dict(genel=g, adim=satir)


def ornekleme(kategoriler, gozlemler, guven, hedef):
    """kategoriler: [(ad, sınıf)]; gozlemler: kategori adları. Pay, güven aralığı ve gereken gözlem: n = z^2 p(1-p) / e^2; gösterilen hedef en az 100 (ürün kararı)."""
    n, z, e = len(gozlemler), z_degeri(guven), hedef / 100
    satir, sinif = {}, defaultdict(float)
    for ad, s in kategoriler:
        p = gozlemler.count(ad) / n
        yari = z * math.sqrt(p * (1 - p) / n)
        satir[ad] = dict(sayi=gozlemler.count(ad), pay=p * 100, alt=max(0, p - yari) * 100, ust=min(1, p + yari) * 100,
                         gereken=math.ceil(z * z * p * (1 - p) / e**2 - 1e-9))
        sinif[s] += p * 100
    hedef_n = max(100, max(r["gereken"] for r in satir.values()))
    return dict(genel=dict(n=n, ornekFark=0, hedef=hedef_n, kalan=max(0, hedef_n - n), listede=n, pay={k: v for k, v in sinif.items() if v > 0}), adim=satir)


def karsilastirma(once, sonra, esles):
    """once, sonra: etut() sonuçları; esles: [(öncedeki ad ya da None, sonradaki ad ya da None)] üretecin bildiği eşler."""
    a, b = once["genel"]["toplam"], sonra["genel"]["toplam"]
    satir = {}
    for x, y in esles:
        kx, ky = x and once["adim"][x]["katki"], y and sonra["adim"][y]["katki"]
        satir[x or y] = dict(once=kx, sonra=ky, fark=ky - kx if x and y else None)
    return dict(genel=dict(once=a, sonra=b, fark=b - a, yuzde=(b - a) / a * 100, satir=len(esles), ortak=sum(bool(x and y) for x, y in esles)), adim=satir)


def gozlemci(a, b, adlar, sinir_ms=500, sinir_yuzde=5):
    """a, b: {(adım, çevrim, sıra): (başlangıç, bitiş)} iki kişinin aynı işlere yazdığı anlar."""
    satir = {}
    for ad in adlar:
        ka, kb = {k: v for k, v in a.items() if k[0] == ad}, {k: v for k, v in b.items() if k[0] == ad}
        ortak = sorted(set(ka) & set(kb))
        oa, ob = [fmean(s[1] - s[0] for s in k.values()) / 1000 if k else None for k in (ka, kb)]
        bas = fmean(abs(ka[k][0] - kb[k][0]) for k in ortak) / 1000 if ortak else None
        bit = fmean(abs(ka[k][1] - kb[k][1]) for k in ortak) / 1000 if ortak else None
        yuzde = (ob - oa) / oa * 100 if oa and ob else None
        essiz = len(ka) + len(kb) - 2 * len(ortak)
        neden = [ad for ad, var in (("başlangıç", ortak and bas * 1000 > sinir_ms), ("bitiş", ortak and bit * 1000 > sinir_ms), ("süre", yuzde is not None and abs(yuzde) > sinir_yuzde),
                                    ("eşi olmayan ölçüm", essiz > 0), ("hiç eşleşme yok", not ortak)) if var]
        satir[ad] = dict(ortA=oa, ortB=ob, yuzde=yuzde, bas=bas, bit=bit, cift=len(ortak), essiz=essiz, durum="bak" if neden else "tamam", neden=", ".join(neden))
    return dict(genel=dict(satir=len(adlar), bakilacak=sum(r["durum"] == "bak" for r in satir.values())), adim=satir)


# Uluslararası Çalışma Örgütü pay tablosu (Kanawaty 1992; Freivalds ve Niebel 2009): kişisel 5 ya da 7, temel yorgunluk 4
PAY = dict(Posture=([0, 2, 4, 9], [0, 4, 7, 11]), Light=([0, 2, 5],) * 2, Noise=([0, 2, 5],) * 2, Attention=([0, 2, 5],) * 2, Monotony=([0, 1, 4],) * 2)
YUK = [(5, 0), (10, 1), (15, 2), (20, 3), (25, 4), (30, 5), (35, 7), (40, 9), (45, 11), (50, 13), (60, 17), (70, 22)]  # libre, yüzde


def pay_onerisi(kisisel, kg, cevap):
    yuk = next((y for libre, y in YUK if kg <= libre * 0.45359237 + 1e-9), 22)
    yorgunluk = 4 + yuk + sum(PAY[k][kisisel == 7][i] for k, i in cevap.items())
    return dict(genel=dict(kisisel=kisisel, yorgunluk=yorgunluk, toplam=kisisel + yorgunluk))
