# Sürekli kontrol: altın sorular

Her PR'da aynı sorular iki koda sorulur: PR'ın kodu ve yayındaki kod (`main`). Doğru cevap uygulamadan **bağımsız** hesaplanır (`hesap.py`). Doğru yapılan bir soru yanlışa dönerse iş akışı kırmızı olur (`.github/workflows/surekli-kontrol.yml`).

| Dosya | İş |
|---|---|
| `uret.py` | Soruları kurar (sabit tohum), `altin.json`'u yazar. `--tohum N --cikti dosya`: taze sorular |
| `hesap.py` | Beklenen sonuçlar. Uygulama kodunu çalıştırmaz, çıktısını okumaz |
| `uyarlayici.mjs` | Bir soruyu tarayıcı koduna sorar. C# karşılığı `Checks/GoldenChecks.cs` |
| `yaris.mjs` | Karşılaştırma, karar, özet. Ortak şablondan kopyalanır, burada değiştirilmez (`ysfdurak.com/sablonlar/surekli-kontrol`); alan adlarının Türkçesi `altin.json` → `adlar` |
| `bilinen.json` | `acik`: iki sürümün de yanlış yaptığı sorular. `kabul`: gerekçeli gerileme (gündelikte geçmez). `eskiKayit`: gerekçeli eski kayıt farkı |
| `eski-kayit/` | v2.7.2, v2.7.5, v2.8.0, v2.9.0 kodunun yazdığı paketler, tarayıcı kayıtları ve o gün gösterdiği sayılar (`eski-kayit-uret.mjs`) |

Yerelde (yayındaki kod `../yayinda` klasöründeyse):

```bash
a=Web/tests/altin
node $a/yaris.mjs --uyarlayici $a/uyarlayici.mjs --sorular $a/altin.json --bilinen $a/bilinen.json --eski-kayit $a/eski-kayit --yeni . --eski ../yayinda --ayrintili 1
```

## Hesap yöntemi

- **Seçilen zaman:** geçerli kayıtların ortalaması. Tekrar eden süre yönteminde süreler grup hassasiyetine yuvarlanır (yarım yukarı); en az iki kez görülen grupların en kısası (`lowest`) ya da en çok görüleni (`mode`, eşitlikte kısası), grubun kendi ortalamasıyla.
- **Tempo:** kayıt puanı, yoksa adım temposu, yoksa etüt temposu. Makine adımında etüt temposu yerine %100. Ortalamada her kaydın normal süresi bulunup ortalanır; tekrar yönteminde puanların düz ortalaması alınır.
- **Pay:** `normal` × (1 + p), `shift` ÷ (1 − p). İstenirse makineye pay eklenmez.
- **Çevrimde kaç kez:** üreteç işi kendisi yaptırdığı için adımın her çevrimde kaç kez yapıldığını bilir; kayıtlardan tahmin edilmez. Yapıldığı tam çevrimlerin ortalaması alınır, N çevrimde bir yapılan adım N'ye bölünür. Tek çevrimde 1. Yarıda kesilen çevrim sayılmaz.
- **İşaret:** süresi güvenilmez kayıt ortalamaya girmez, tekrarı sayılır; kayıp yalnız NVA payına girer; yanlış basılan hiçbir yere girmez.
- **Eşzamanlı iş** toplama girmez; payda başka işin içinde kalan kısmı bir kez sayılır.
- **Birden çok video:** n. videonun konumu (n − 1) × 10⁹ ms ile başlar.
- **Güven:** Student t (tam sayı serbestlik derecesinde kapalı seri), örneklem sapması. Gereken gözlem: bağıl hatayı hedefe indiren en küçük n (±1 kabul, ekranda "yaklaşık").
- **Yarım çevrim (çevrim süresi için):** ekrandaki kural kayıtlardan karar verir: her videonun son çevriminde, öteki çevrimlerin hepsinde geçerli ölçümü olan çevrimlik bir iş eksikse o çevrim ortalamaya girmez. Ara çevrimde bir işin ölçümü dışarıdaysa çevrim o süre kadar kısa görünür. Bu bir karardır; soru uygulamanın kararı uyguladığını gösterir, kararın iyi olduğunu göstermez.
- **Tek çevrimde 3 ölçüm 1 sayılır:** iş gerçekten 3 kez yapılmış da olabilir, kayıttan ayırt edilemez. Bu da karardır.
- **Aykırı:** Tukey 1,5 × IQR, çeyrekler R tip 7, en az 4 kayıt.
- **Sayı yazımı:** "12,5" ve "12.5" aynı; Türkçede "1.250", İngilizcede "1,250" iki türlü okunduğu için reddedilir.
- Karşılaştırma payı: 10⁻⁷ göreli.

Her etüt beş yerde karşılaştırılır: hesap, paketten açınca, tarayıcı kaydından açınca, Türkçe ve İngilizce Excel dosyası.
Excel'in bütün sayfaları okunur. Ham ölçümler, Ayarlar ve Gözlemler girdiyle hücre hücre karşılaştırılır (fark sayısı 0 olmalı); öteki sütunlar kendi alanıyla ya da toplamıyla sorulur. Sorulmayanlar: künye satırları, durum ve onay, dışa aktarma tarihi, program sürümü, adım notu.

`bilinemez` yazan soruda doğru sayı kayıtlardan çıkmaz (tekrarı düzensiz, son çevrimi güvenilmez etüt). Uygulama uyardığı sürece özete yalnız sayısı yazılır; uyarı kaybolursa kırmızı.

## Tablo ve sınırların kaynağı

Bağımsız hesap bu sayıları uygulamayla ortak kullanır: tablo yanlışsa iki taraf da aynı yanlışı yapar.

| Sayı | Uygulamanın gösterdiği kaynak | Durum |
|---|---|---|
| Pay tablosu (kişisel 5/7, temel 4, duruş, ışık, gürültü, dikkat, tekdüzelik) | Kanawaty (1992), ILO; Freivalds ve Niebel (2009); ikinci sütun Abu Bakar vd. üzerinden | Kaynağın aslına bu işte bakılmadı: **doğrulanmadı**. Uygulama ikinci sütunun yük ve tekdüzelik satırlarını kendisi de doğrulanmamış sayıyor |
| Ağırlık payı (libre) | Aynı tablo | **Doğrulanmadı** |
| Çevrim sayısı tablosu (200 … 3) | General Electric (Erie Works) Time Study Manual | Aslına bakılmadı: **doğrulanmadı** |
| İş örneklemesinde en az 30 gözlem | "Yaygın alt sınır", kaynak adı yok | **Doğrulanmadı** |
| İki gözlemci sınırları (0,5 sn, %5) | Kaynak yok | Ürün kararı |
| Aykırı için en az 4 kayıt | Kaynak yok | Ürün kararı |
| t ve normal dağılım, Tukey 1,5 × IQR | Formülden hesaplanır | Bağımsız hesap |

## Kontrolün kendisi değişirse

PR özeti ana daldaki düzenekle karşılaştırır ve şunları büyük yazar: silinen, girdisi, beklenen değeri ya da kümesi değişen soru; `bilinen.json`'a eklenen satır; karşılaştırma payı; eski kayıt sayısı; görünüm başına karşılaştırılan alan sayısı; içeriği değişen uyarlayıcı, eski kayıt ya da yarış dosyası. Eski kayıt ya da alan sayısı azalırsa kırmızı. Bir görünüm bilerek kaldırıldıysa `bilinen.json` → `gorunum`: `{"ad": "Excel EN", "neden": "..."}`. Ana dalda gündelik olan soru başka kümeye taşınsa da gerileme gerekçesi kabul edilmez. Bu klasördeki her kod dosyasının değişmesi, eklenmesi ve silinmesi adıyla yazılır (`hesap.py`, `uret.py`, uyarlayıcı, yarış).

Uyarlayıcı değişince ana daldaki uyarlayıcı da yeni kodu yargılar: onun yanlış dediğine PR'daki demiyorsa kırmızı. Hata uyarlayıcının kendisindeyse `bilinen.json` → `hakem`: `{"ad": "alan", "neden": "..."}`. Sorulardan alan kaldırılırsa da kırmızı; bilerekse `alan` listesine aynı biçimde yazılır. Beklenen değeri boş soru her zaman kırmızıdır.

Haftada bir (pazar 03:47) aynı üreteç yeni sorular kurar ve ana daldaki kod son sürüm etiketiyle yarışır. Listede olmayan sessiz yanlış da kırmızıdır; soru dosyası çıktı olarak kalır. Hata düzeltilince soru `uret.py`'ye eklenir.

## Kırmızı olunca

1. Hata sizdeyse düzeltin.
2. Yöntem bilerek değiştiyse `hesap.py`'yi değiştirip `python3 -B uret.py` koşun. PR özeti beklenen değerin değiştiğini büyük yazar.
3. Gündelik dışı bir soruda gerileme kabul edildiyse `bilinen.json` → `kabul`: `{"soru": "zor-012", "neden": "..."}`.
4. Yeni hata düzeltildiyse sorusunu `uret.py` → `defterden`'e kimliğiyle ekleyin.

`altin.json` elle düzenlenmez; iş akışı üreteçle aynı olduğunu denetler. Soru eklemek öteki kümelerin sorularını değiştirmesin diye her kümenin kendi rastgele dizisi vardır; yeni soru kümesinin sonuna eklenir (kimlik sıra numarasıdır).

## Bakılmayan

Ekranın kendisi (`app.js`: düğme, form, yazdırma), PDF, C# Excel dosyası, Windows'un yazdığı eski kayıtlar. Ekranı uçtan uca testler dener.
