# Sürekli kontrol: altın sorular

Her PR'da aynı sorular iki koda sorulur: PR'ın kodu ve yayındaki kod (`main`). Doğru cevap uygulamadan **bağımsız** hesaplanır (`hesap.py`). Doğru yapılan bir soru yanlışa dönerse iş akışı kırmızı olur (`.github/workflows/surekli-kontrol.yml`).

| Dosya | İş |
|---|---|
| `uret.py` | Soruları kurar (sabit tohum), `altin.json`'u yazar. `--tohum N --cikti dosya`: taze sorular |
| `hesap.py` | Beklenen sonuçlar. Uygulama kodunu çalıştırmaz, çıktısını okumaz |
| `uyarlayici.mjs` | Bir soruyu tarayıcı koduna sorar. C# karşılığı `Checks/GoldenChecks.cs` |
| `yaris.mjs` | Karşılaştırma, karar, özet. Projeye özgü bir şey içermez |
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
- **Aykırı:** Tukey 1,5 × IQR, çeyrekler R tip 7, en az 4 kayıt.
- **Sayı yazımı:** "12,5" ve "12.5" aynı; Türkçede "1.250", İngilizcede "1,250" iki türlü okunduğu için reddedilir.
- Karşılaştırma payı: 10⁻⁷ göreli. Çevrim süresi, bir işin geçerli ölçümü eksik kalan çevrim varsa sorulmaz.

Her etüt beş yerde karşılaştırılır: hesap, paketten açınca, tarayıcı kaydından açınca, Türkçe ve İngilizce Excel dosyası.

## Kırmızı olunca

1. Hata sizdeyse düzeltin.
2. Yöntem bilerek değiştiyse `hesap.py`'yi değiştirip `python3 -B uret.py` koşun. PR özeti beklenen değerin değiştiğini büyük yazar.
3. Gündelik dışı bir soruda gerileme kabul edildiyse `bilinen.json` → `kabul`: `{"soru": "zor-012", "neden": "..."}`.
4. Yeni hata düzeltildiyse sorusunu `uret.py` → `defterden`'e kimliğiyle ekleyin.

`altin.json` elle düzenlenmez; iş akışı üreteçle aynı olduğunu denetler. Soru eklemek öteki kümelerin sorularını değiştirmesin diye her kümenin kendi rastgele dizisi vardır; yeni soru kümesinin sonuna eklenir (kimlik sıra numarasıdır).

## Bakılmayan

Ekranın kendisi (`app.js`: düğme, form, yazdırma), PDF, C# Excel dosyası, Windows'un yazdığı eski kayıtlar. Ekranı uçtan uca testler dener.
