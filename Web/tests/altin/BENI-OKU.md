# Sürekli kontrol: altın sorular

Her PR'da aynı sorular iki koda sorulur: PR'ın kodu ve yayındaki kod (`main`). Doğru cevap uygulamadan **bağımsız** hesaplanır (`hesap.py`). Doğru yapılan bir soru yanlışa dönerse iş akışı kırmızı olur (`.github/workflows/surekli-kontrol.yml`).

| Dosya | İş |
|---|---|
| `uret.py` | Soruları kurar (sabit tohum), `altin.json`'u yazar. `--tohum N --cikti dosya`: taze sorular |
| `hesap.py` | Beklenen sonuçlar. Uygulama kodunu çalıştırmaz, çıktısını okumaz |
| `uyarlayici.mjs` | Bir soruyu tarayıcı koduna sorar. C# karşılığı `Checks/GoldenChecks.cs` |
| `yaris.mjs` | Karşılaştırma, karar, özet. Ortak şablondan kopyalanır, burada değiştirilmez (`ysfdurak.com/sablonlar/surekli-kontrol`); alan adlarının Türkçesi `altin.json` → `adlar` |
| `bilinen.json` | `acik`: iki sürümün de yanlış yaptığı sorular. `kabul`: gerekçeli gerileme (gündelikte geçmez). `eskiKayit`: gerekçeli eski kayıt farkı |
| `fark-aciklama.json` | Bilerek yapılan davranış değişiklikleri: tür, kaç soru, örnek, neden (yarış okumaz; özet değişen soruları zaten yazar) |
| `eski-kayit/` | v2.7.2, v2.7.5, v2.8.0, v2.9.0 kodunun yazdığı paketler, tarayıcı kayıtları ve o gün gösterdiği sayılar (`eski-kayit-uret.mjs`) |

Yerelde (yayındaki kod `../yayinda` klasöründeyse):

```bash
a=Web/tests/altin
node $a/yaris.mjs --uyarlayici $a/uyarlayici.mjs --sorular $a/altin.json --bilinen $a/bilinen.json --eski-kayit $a/eski-kayit --yeni . --eski ../yayinda --ayrintili 1
```

## Hesap yöntemi

- **Seçilen zaman:** geçerli kayıtların ortalaması. Tekrar eden süre yönteminde süreler grup hassasiyetine yuvarlanır (yarım yukarı); en az iki kez görülen grupların en kısası (`lowest`) ya da en çok görüleni (`mode`, eşitlikte kısası), grubun kendi ortalamasıyla.
- **Tempo:** kayıt puanı, yoksa adım temposu, yoksa etüt temposu. Makine adımında etüt temposu yerine %100. Türü "Bekleme" olan adımda hiçbir tempo uygulanmaz. Ortalamada her kaydın normal süresi bulunup ortalanır; tekrar yönteminde puanların düz ortalaması alınır.
- **Pay:** `normal` × (1 + p), `shift` ÷ (1 − p). Pay insanındır: makine adımına yalnız kullanıcının yazdığı makine payı aynı yöntemle eklenir (varsayılan 0).
- **Çevrimde kaç kez:** üreteç işi kendisi yaptırdığı için adımın her çevrimde kaç kez yapıldığını bilir; kayıtlardan tahmin edilmez. Yapıldığı tam çevrimlerin ortalaması alınır, N çevrimde bir yapılan adım N'ye bölünür. Tek çevrimde de kayıt sayısı kadardır; kullanıcı sayıyı elle yazdıysa o geçerlidir. Yarıda kesilen çevrim sayılmaz.
- **İşaret:** süresi güvenilmez kayıt ortalamaya girmez, tekrarı sayılır; kayıp yalnız NVA payına girer; yanlış basılan hiçbir yere girmez.
- **Eşzamanlı iş** toplama girmez; payda başka işin içinde kalan kısmı bir kez sayılır.
- **Birden çok video:** n. videonun konumu (n − 1) × 10⁹ ms ile başlar.
- **Güven:** Student t (tam sayı serbestlik derecesinde kapalı seri), örneklem sapması. Gereken gözlem: bağıl hatayı hedefe indiren en küçük n (±1 kabul, ekranda "yaklaşık").
- **Yarım çevrim (çevrim süresi için):** ekrandaki kural kayıtlardan karar verir: her videonun son çevriminde düzenli bir iş eksikse o çevrim ortalamaya girmez. Düzenli: ara çevrimlerin yarısından fazlasında geçerli ölçümü olan (düzenli iki çevrimde bir görülmeyen) çevrimlik iş; hepsinde yoksa ya da tek ara çevrim varsa ayrıca son çevrimde ondan sonra gelen iş olmamalı (çekim ondan önce bitmiş). Ara çevrimde bir işin ölçümü dışarıdaysa çevrim o süre kadar kısa görünür. Bu bir karardır; soru uygulamanın kararı uyguladığını gösterir, kararın iyi olduğunu göstermez.
- **Tek çevrimde 3 kayıt 3 kez yapılmış sayılır** (28 Aralık 2026 saha kararı; öncesinde 1). Aynı iş yalnız örnek olsun diye 3 kez ölçülmüş de olabilir, kayıttan ayırt edilemez.
- **Seyrek adım:** sıklığı yazılmamış adım tam çevrimlerin en çok yarısında yapıldıysa ya da her videoda düzenli bir var bir yoksa (`iki_cevrimde_bir`) süresi o orana bölünür; değilse bölünmez (eksik kayıt unutulmuş sayılır); videolarda en çok iki çevrim varken ve iş yalnız ilk çevrimdeyse hiç bölünmez. Güvenilmez kayıtta iş yapılmıştır; adımın yalnız yanlış basılmış ya da kayıp kaydı olan çevrim orana girmez.
- **Pay girilmedi:** `payGirildi` boş bırakmayı (false) ve bilerek yazılan 0'ı (true) ayırır; yoksa onay belirler.
- **Beklemeye pay yok** (ürün kararı, 28 Aralık 2026): türü "Bekleme" olan adımın standardı ölçülen süresidir; işin payı aynı kalır. Vardiya yüzdesi yönteminde de böyledir.
- **Bekleme kısmı:** bekleme ve toplam üç basamağa yuvarlanır, iş kısmı aradaki farktır; iki parça ekrandaki toplamı tam tutar.
- **`saha` türü:** eski sürümde alanı olmayan girdi (elle yazılan tekrar ya da sıklık 1, makine payı) taşıyan etüt; eski sürüm bu soruyu koşamaz.
- **Kitaptan iki örnek** (Groover, *Work Systems*, bölüm 2; yayıncı önizlemesinden arama sonucuyla görüldü): insan 1,0 dk, makine 2,0 dk, insan payı %15 → 3,15 dk, makine payı %30 ile 3,75 dk; her çevrim 3,23 dk, 5 çevrimde bir 1,25 dk, pay %15 → 4,00 dk.
- **Aykırı:** Tukey 1,5 × IQR (Niebel ve Freivalds 2009, s. 424-427 de 1,5 × çeyrekler arası kullanır; kitaptaki örnek bunu ortalamaya ekler, burada çeyreğe eklenir), çeyrekler R tip 7, en az 4 kayıt.
- **Sayı yazımı:** "12,5" ve "12.5" aynı; Türkçede "1.250", İngilizcede "1,250" iki türlü okunduğu için reddedilir.
- Karşılaştırma payı: 10⁻⁷ göreli.

Her etüt beş yerde karşılaştırılır: hesap, paketten açınca, tarayıcı kaydından açınca, Türkçe ve İngilizce Excel dosyası.
Excel'in bütün sayfaları okunur. Ham ölçümler, Ayarlar ve Gözlemler girdiyle hücre hücre karşılaştırılır (fark sayısı 0 olmalı); öteki sütunlar kendi alanıyla ya da toplamıyla sorulur. Sorulmayanlar: künye satırları, durum ve onay, dışa aktarma tarihi, program sürümü, adım notu.

`bilinemez` yazan soruda doğru sayı kayıtlardan çıkmaz (tekrarı düzensiz, son çevrimi güvenilmez etüt). Uygulama uyardığı sürece özete yalnız sayısı yazılır; uyarı kaybolursa kırmızı.

## Tablo ve sınırların kaynağı

Bağımsız hesap bu sayıları uygulamayla ortak kullanır: tablo yanlışsa iki taraf da aynı yanlışı yapar.

| Sayı | Uygulamanın gösterdiği kaynak | Durum |
|---|---|---|
| Pay tablosu (temel 5 + 4, ayakta 2, duruş, ışık, gürültü, dikkat, tekdüzelik) | Niebel ve Freivalds (2009), Tablo 11.9, s. 456 | 5 + 4, ayakta 2, duruş 0/2/7 ve ışık 0/2/5 aynı (28 Aralık 2026). Dikkat 0/2/5, gürültü 0/2/5 ve tekdüzelik 0/1/4 de aynı sayfada görüldü, aynı. İkinci sütun (%7) bu kitapta yok: **doğrulanmadı** |
| Ağırlık payı (libre) | Aynı tablo | 12 satır aynı (28 Aralık 2026). Kg karşılığı ve üst satıra yuvarlama ürün kararı |
| Çevrim sayısı tablosu (200 … 3) | General Electric (Erie Works); Niebel ve Freivalds (2009), Tablo 10.2, s. 423 | 11 satır aynı (28 Aralık 2026) |
| İş örneklemesinde 30 gözlem "kaba bakış", ilk hedef 100 | Kaynak yok | Ürün kararı |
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
