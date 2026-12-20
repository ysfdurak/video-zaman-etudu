# Gerçek videolu demo: paket etiketleme

Sitedeki **Demo etüdü aç** ve **Hazır sonucu gör** bu etüdü açar (Windows'ta da **Demo etüdü aç**). Video gerçek bir çekimdir: tekstil fabrikasında bir operatör paketlenmiş ürünlere etiket yapıştırıyor (Pexels, EqualStock IN, Pexels Lisansı; 19 sn, sabit kamera). Adım sınırları videodan kare kare işaretlendi.

| Dosya | İçerik |
|---|---|
| `gercek-etiketleme.mp4` | Video (1280×720, sessiz); iki dil aynı videoyu kullanır |
| `gercek-etiketleme-etudu.vzetud` | Türkçe adımlarla etüt |
| `real-labelling-study.vzetud` | Aynı ölçümler, İngilizce adımlarla |

Adımlar ve bitiş anları: **Paketi düzelt** (SVA, etiket ele alınınca biter) · **Etiketi hazırla** (SVA, eller etiketle pakete inince biter) · **Etiketi yapıştır** (VA, paket kaldırılmaya başlanınca biter) · **Paketi yığına koy** (SVA, paket yığına bırakılınca biter).

| Kontrol | Beklenen |
|---|---:|
| Kayıt | 9 (2 tam çevrim + 3. çevrimin ilk adımı) |
| Video bitince kesilen kayıt | 1 (3. çevrim Paketi düzelt, 1,8 sn; standarda girmez) |
| Çevrimlerin geçen süresi | 8,6 / 7,5 sn (ortalama 8,05 sn, değişkenlik %9,7) |
| Adım ortalamaları | Paketi düzelt 1,20 · Etiketi hazırla 3,975 · Etiketi yapıştır 1,775 · Paketi yığına koy 1,10 sn |
| Çevrim başına standart süre | 9,258 sn (= 8,05 × 1,00 × 1,15) · saatte 389 çevrim |
| Ölçülen sürenin dağılımı | VA %22 · SVA %78 |
| Yeterlilik | 4 adım yetersiz (2 çevrim; uygulama ne kadar gözlem gerektiğini gösterir) |

Tempo %100 ve tolerans %15 örnek değerdir. İki çevrim bilerek bırakıldı: kısa bir gerçek videoda gerçek sonuç budur ve uygulamanın "ölçüm sayısı yetersiz" uyarısını gösterir. Sonuçlar `Web/tests/demo-gercek.test.mjs` ile denetlenir; site ve Windows'un gerçek demoyu açtığını uçtan uca test (`Web/tests/e2e_chrome.py`) ve Windows öz-denemesi denetler.

# Test fikstürü: sentetik depo etüdü

Aşağıdaki sentetik etüt artık sitede açılmaz; hesap denetimleri (C# `Checks`, Windows öz-denemesi, uçtan uca test) bilinen sonuçları olduğu için onu kullanır. Tarayıcıda `?demo=sentetik` ile açılır.

## Sentetik depo etüdü

35 saniyelik animasyon üç toplama çevrimini, kayıp beklemeyi, paralel taramayı ve seyrek kontrolü gösterir. Video ve etüt verisi bu demo için üretilmiştir.

En kısa yol: **1 Etütler** sekmesinde **Demo etüdü aç**. Etüt ve video birlikte açılır.

Elle denemek için:

1. **1 Etütler → Etüdü içe al…** ile `sentetik-depo-etudu.vzetud` dosyasını aç.
2. **3 Ölçüm → Videoyu yeniden seç** ile `sentetik-depo-etudu.mp4` dosyasını bağla. Örneğin 5. saniyedeki **Tarama** satırını seç ve videonun o konuma gittiğini kontrol et.
3. **4 Analiz** sekmesinde aşağıdaki sonuçları karşılaştır. **Excel’e aktar…** ile ham ölçüm ve analiz sayfalarını kontrol et.
4. Manuel ölçümü de denemek için aynı videoyla yeni bir etüt aç. Videoda 2. saniyede **Başla**, 7. saniyede **Ölç** (ya da Enter) seç. Oynatıcıdaki konumu esas alan yaklaşık 5 saniyelik bir kayıt oluşmalı.

| Kontrol | Beklenen |
|---|---:|
| Ham kayıt | 14 |
| Kayıp (standarda girmeyen) bekleme | 1 kayıt, 2 sn |
| Toplama gözlemleri | 5 / 6 / 5 sn |
| Toplama baz / normal / standart süre | 5,333 / 5,867 / 6,747 sn |
| Seyrek kontrol | Her 3 çevrimde bir, 0,843 standart sn/çevrim |
| Çevrimlerin ölçülen geçen süresi | 10 / 11 / 12 sn |
| Çevrimlerin toplam iş yükü | 12 / 13 / 14 sn |
| Eşzamanlı iş (Tarama) | 2 / 2 / 2 sn; 2,530 standart sn/çevrim, toplama eklenmez |
| Çevrim başına standart süre | 13,915 sn (= 11 sn ortalama çevrim × 1,10 × 1,15) |
| Ölçülen sürenin dağılımı | VA %71 · SVA %23 · NVA %6 (Tarama, Toplama’nın içinde bir kez sayılır) |

Etüt bilgileri (Operatör A, Toplama-paketleme masası 1, Gündüz vardiyası, 2026-11-02, Gözlemci A) ve her adımın bitiş anı doludur; adlar örnektir, gerçek kişi ya da yer değildir. Raporda bu alanların nasıl göründüğünü gösterirler.

Analiz ayarları %110 tempo ve %15 toleranstır. Paket pay yöntemini taşır: tolerans normal sürenin yüzdesidir, Standart = Normal × (1 + p) (ILO önerisi ve yeni etütlerle aynı taban; v1.13.4 / v2.5.3’e kadar demo ÷ (1 − p) ile açılıyordu ve 14,235 sn veriyordu). Özet kartı formülü yazar. Tarama adım listesinde **Eşzamanlı (iç iş)** işaretlidir: toplamanın içinde yapılır, süresi ölçülür ve ayrı gösterilir ama standart süreye, kapasiteye, hat dengelemeye ve standart iş operatör süresine eklenmez. Çevrimler tablosunda iş yükü − eşzamanlı iş = ölçülen geçen süre.

## English demo

`synthetic-warehouse-study.vzetud` and `synthetic-warehouse-study.mp4` are the same study with English step names (Preparation, Picking, Scanning, Packing, Waiting, Periodic check) and an English-labelled video. Timestamps, settings and results are identical to the Turkish demo (Picking standard time 6.747 s, periodic check 0.843 s/cycle; Scanning is marked "Concurrent (internal work)", so the standard time per cycle is 13.915 s = 11 s mean cycle × 1.10 × 1.15; the allowance is a percentage of normal time). The browser version opens it with **Open demo study** when the interface is in English; the Windows version can import it as well.

Videolar `Tools/DemoVideo/demo_video.py` ile üretilir (`tr` veya `en`). Betik başlığı videonun içine de (`title` etiketi) yazar; `Web/tests/v24.test.mjs` videodaki başlığın betikteki başlıkla aynı olduğunu denetler, betik değişip video yeniden üretilmezse test kalır. Bir demo dosyası değişirse `Web/demo/` kopyasını da güncelle; test ikisinin aynı olduğunu denetler.
