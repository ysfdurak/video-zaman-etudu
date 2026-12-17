# Sentetik depo etüdü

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
