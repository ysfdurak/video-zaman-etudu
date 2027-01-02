# Video İş Etüdü · Proje rehberi

Yaşayan belge: kod değişince aynı commit'te güncellenir. Ortak altyapı (GitHub, Cloudflare, güvenlik temeli) ysfdurak.com deposundaki el kitabındadır. Mülakat kartı: [MULAKAT.md](MULAKAT.md).

**Nasıl okunur.** 15 dakika: 1 ve 1b. Bir saat: 1c, 3, 4 ve 5. Hesabı savunacaksan 4. bölümü kaynaklarıyla oku.

## 1. Bir bakışta

| | |
|---|---|
| **Ne** | Videodaki iş adımlarının başını ve sonunu işaretlersin; program süreyi, yeterli ölçüm sayısını ve standart süreyi hesaplar, Excel'e yazar |
| **Kimin için** | İş etüdü, yalın üretim ve süreç geliştirme yapan kişi |
| **İki sürüm** | Tarayıcı (JavaScript, sunucusuz) ve Windows (C# / WPF); aynı hesap, aynı `.vzetud` dosyası |
| **Canlı adres** | https://zaman-etudu.ysfdurak.com/ |
| **Sürüm ve durum** | [DURUM.md](../DURUM.md) |
| **Ek yöntemler** | İş örneklemesi, hat dengeleme (Yamazumi), standart iş tablosu, 7 israf ve fikirler, adım kartları, önce/sonra |

## 1b. Sorun ve kararlar

**Sorun.** Kronometreyle ölçen kişi adımı kaçırırsa geri dönemez. Kâğıttaki süreler sonra Excel'e elle geçer, "kaç ölçüm yeter?" sorusu da çoğu zaman sorulmaz. Videoda aynı an yeniden izlenir, ama elle süre çıkarmak saatler sürer.

| Karar | Neden | Bedeli |
|---|---|---|
| Süre **videonun saatinden** okunur (K02) | Duraklatmak ve yavaş oynatmak ölçümü bozmasın | Videosuz ölçüm yok |
| Video bilgisayardan **çıkmaz**, pakete girmez | Video çalışanı gösterir | Paketi alan videoyu ayrıca istemek zorunda |
| Hesap **iki dilde** yazılır, ortak örneklerle eşitlenir | Tarayıcı sürümü hafif ve sunucusuz kalsın | Her kural iki yerde değişir |
| Onaylı etüt **kilitlenmez**, sorarak onayı kaldırır (C12, kullanıcı kararı B, 14 Aralık 2026) | Küçük düzeltme akışı kesmesin, onaylı sayı da sessizce değişmesin | Onay kaldırma kaydı notta yer tutar |
| Tempo **%10–%300** dışında kabul edilmez (karar 19 Aralık 2026) | 1000 yazılmış tempo sonucu on kat şişirir | Sıra dışı durumda elle açıklama gerekir |
| Yalın araçlar **varsayılan kapalı** | Çoğu etüt yalnız standart süre ister | Yeni kullanıcı aracı kendisi açar |

## 1c. Mimari ve veri akışı

```mermaid
flowchart LR
  V[Video dosyası<br/>yerelde kalır] --> A[Ekran: Başla / Ölç]
  A --> E[(Etüt: adımlar + kayıtlar<br/>IndexedDB ya da SQLite)]
  E --> H[Hesap çekirdeği<br/>core.js / Study.cs]
  H --> X[Ekran, Excel, PDF]
  E <-->|.vzetud ya da .zip| D[Öteki sürüm / öteki bilgisayar]
  O[Shared/*.json<br/>ortak örnekler] -. her gönderimde sınar .-> H
```

**Veri modeli.** Tek kayıt etüttür, tablolar onun içindedir:

| Parça | Örnek | Neden böyle |
|---|---|---|
| `Steps` | `{Name: "Etiketi hazırla", Classification: "SVA", Note: "eller etiketle pakete inince biter"}` | Bitiş anı yazılınca iki kişi aynı yerde durur |
| `Observations` | `{StartMs, EndMs, Step, Cycle, Excluded}` | Ham kayıt hiç yuvarlanmaz; hata sayılan bile listede kalır |
| `Settings` | güven %95, hedef hata %5, tempo, tolerans, pay yöntemi | Sonuç hangi ayarla çıktıysa etütle birlikte taşınır |

**Seçilen teknoloji ve elenenler**

| Seçim | Neden | Elenen |
|---|---|---|
| Tarayıcıda saf JavaScript | Kurulum yok, dış adres yok | React (derleme adımı), C#'ı tarayıcıda çalıştırmak (5–10 MB indirme) |
| Windows'ta WPF + SQLite | Çevrimdışı, tek ZIP, kullanıcı profilinde kayıt | Electron (büyük paket), sunucu veritabanı |
| Windows'ta video için WebView2, yedekte Media Player | v2.7.2'de Media Player kurulmamış bilgisayarda video açılmadı | Yalnız `MediaElement` |
| IndexedDB | Tarayıcıda büyük kayıt alanı | localStorage (5 MB dolayı) |

**Ya şöyle olsaydı?** Beş kişi aynı etüdü birlikte düzenleyecekse sunucu, giriş ve yetki gerekir. Bugün paylaşım dosyayladır; kimin videosunun nerede durduğu sorusu hiç doğmaz.

## 1d. Kod turu: alınan her yedek neden geri açılmalı?

**Neden var.** Etütler tek tarayıcıda durur; tek güvence yedektir. 24 Aralık 2026'ya kadar yedek alırken sınır yoktu, açarken 1.000 dosyaydı. 1.001 etüdü olan kişi yedeğini alıyor, bozuk olduğunu ancak veriyi kaybedince öğreniyordu (VZE-03).

```js
// Web/js/backup.js — alırken de okurken de aynı sabit
export const MAX_ENTRIES = 10000;
…
if (files.length >= MAX_ENTRIES)
  throw new PackageError(`Bir yedeğe en çok ${MAX_ENTRIES} etüt sığar.`, "backup.tooManyOut", { max: MAX_ENTRIES });
```

`Core/StudyBackup.cs` aynı sayıyı taşır; `Web/tests/v31.test.mjs` iki sayının eşit olduğunu denetler.

**İkinci ders: "yazıldı" ne zaman yazıldı demektir?** Tarayıcıda `put` başarılı döner, deponun dolduğu ise çoğu zaman işlem kapanırken söylenir. Depoda benzetmesi: ürünü rampaya bıraktın, ama yer kalmadığı için kapı kapanırken geri çevrildi.

```js
// Yanlış: put bitti diye kayıt yazıldı saymak
await request(os.put(record));
// Doğru: işlemin kapanmasını beklemek (Web/js/store.js › write)
tx.oncomplete = () => resolve();
tx.onabort = tx.onerror = (e) => { … reject(tx.error ?? e?.target?.error); };
await request(os.put(record)); await done;
```

Yazılamazsa ekranda "Kayıt saklanamadı" ve **Şimdi yedek al** düğmesi çıkar. O yedek ekrandaki son hâli içerir; listedeki eski hâli değil.

**Kendin dene:** `cd Web && node --test tests/v31.test.mjs` → 5 test, 0 hata.

### Sorun giderme

| Belirti | Olası neden | Ne yap |
|---|---|---|
| Etütler kayboldu | Başka tarayıcı, gizli pencere ya da temizlenmiş veri | `.zip` yedeğini içe al |
| "Kayıt saklanamadı: yer dolu" | Tarayıcının siteye ayırdığı alan doldu | Şimdi yedek al, eski etütleri sil |
| Video açılmıyor | Kodek; H.264 değil | MP4 (H.264) olarak dönüştür |
| "Etüt başka sekmede değişti" | Aynı etüt iki sekmede açık | Son hâli aç; bilerek kaydedersen öteki sekmenin işi gider |
| "Etüt başka sekmede silindi" | Etüt öteki sekmede silinmiş, burada hâlâ açık | Silinmesi doğruysa kapat; yanlışsa "Bu sekmedekini kaydet" etüdü yeniden oluşturur |
| Yeni sürüm görünmüyor | Eski önbellek | Sayfayı bir kez yenile; `sw.js` sürümü `core.js` ile aynı olmalı |

## 2. Klasörler ve sorumluluklar

| Klasör / dosya | Ne yapar | Neden ayrı |
|---|---|---|
| `Core/Study.cs` | Veri modeli (`Study`, `Observation`, `Settings`) ve **tüm hesaplar** (`Analysis.Steps`, `Analysis.Cycles`) | Ekran ve Excel aynı hesabı kullansın (K09); Windows olmadan test edilebilsin (K01) |
| `Core/StudyTransfer.cs` | `.vzetud` paketini yazma/okuma, doğrulama, dosya adı önerisi | Taşıma kuralları (K04) tek yerde |
| `Desktop/MainWindow.xaml.cs` | WPF arayüzünün genel kısmı: dil, sekmeler, Etütler; video `VideoOynatici.cs`'te | Arayüz kodu; hesap içermez |
| `Desktop/StudyStore.cs` | Yerel SQLite kaydı (`%LOCALAPPDATA%\VideoZamanEtudu\studies.sqlite`) | Her çalışan kendi profilinde |
| `Desktop/StudyExport.cs` | Excel çıktısı (ClosedXML); ilk sayfa Özet, başlıklar arayüz dilinde | |
| `Core/StudyRules.cs` | v2 kuralları: adım listesi, süreç sırası, temizleme, tolerans kalemleri, çevrim değişkenliği, karşılaştırma, gereken n, devam noktası, ölçüm sırası (`MeasureFlow`) | Tarayıcıdaki `core.js` v1.5–v1.7 işlevlerinin C# karşılığı; arayüzsüz test edilir |
| `Core/StudyBackup.cs` | Toplu yedek (.zip) yazma ve geri yükleme planı | Tarayıcı yedeğiyle aynı biçim |
| `Desktop/MainWindow*.cs` | Arayüz: `MainWindow.xaml.cs` (genel, dil, Etütler), `.Measure.cs` (ölçüm), `.Analysis.cs` (analiz, grafik, karşılaştırma) | Dosya başına bir bölüm |
| `Desktop/Metinler.cs`, `Metinler.json` | TR/EN metinler, sayı/yüzde/saat biçimi; JSON tarayıcı sözlüğünden üretilir | İki sürüm aynı ifadeyi kullansın |
| `Desktop/Charts.cs`, `PrintReport.cs`, `Ui.cs` | WPF grafikleri, yazdırma belgesi, arayüz yapı taşları | |
| `Web/js/advanced.js`, `Core/Advanced.cs` | v1.8/v2.1 ileri analizler (aykırı değer, histogram, hat dengeleme, standart iş, iyileştirme, iş örneklemesi, adım karesi) | Saf işlevler, iki tarafta aynı |
| `Desktop/MainWindow.Sampling.cs`, `MainWindow.Advanced.cs` | Örnekleme paneli ve ileri analiz bölümleri (Windows) | |
| `Desktop/SelfTest.cs` | `--self-test`: CI'da pencereyi iki dilde kurup yolları dener, ekran görüntüsü alır | WPF'i elle açmadan denetlemek için |
| `Tools/Metinler/uret.mjs`, `Tools/EkAlanlar/uret.mjs` | Metin dosyasını ve v2 ortak eşdeğerlik dosyasını üretir | Tek kaynak: tarayıcı |
| `Checks/` | Otomatik kontroller (kabul kriterleri ve ek kontroller) | GitHub Actions her gönderimde çalıştırır |
| `.github/workflows/windows.yml` | Windows'ta derle → kontrol et → taşınabilir ZIP üret | Son kullanıcı SDK kurmasın |
| `demo/` | Gerçek videolu demo (Pexels, paket etiketleme) ve hesap denetimleri için sentetik test fikstürü (gerçek şirket verisi yok) | |
| `Web/js/core.js` | Tarayıcı çekirdeği: `Core/Study.cs` + `StudyTransfer.cs` karşılığı (hesaplar, t-dağılımı, paket) | Aynı kuralların JavaScript hâli |
| `Web/js/strict-json.js` | Masaüstünün JSON kurallarını izleyen okuyucu | `JSON.parse` `1000` ile `1000.0`'ı ayırt edemez |
| `Web/js/app.js`, `index.html`, `app.css` | Tarayıcı arayüzü (`MainWindow` karşılığı) | |
| `Web/js/store.js` | IndexedDB kaydı (`StudyStore` karşılığı) | |
| `Web/js/report.js`, `xlsx.js` | Excel çıktısı (`StudyExport` karşılığı), kütüphanesiz | Siteye dış bağımlılık girmesin |
| `Web/js/backup.js` | Toplu yedek: bütün etütleri tek .zip'e yazar, .zip'ten geri yükler (v1.7) | Paket kuralları core.js'te kalsın; burası yalnız zip ve karşılaştırma |
| `Web/js/charts.js` | SVG grafikler (adım katkısı, çevrim süresi) | |
| `Shared/esdeger-ornekler.json` | İki sürümün aynı sonucu verdiğini sınayan ortak örnekler | C# üretir, iki taraf da test eder |
| `Tools/EsdegerUretici` | Ortak örnek dosyasını C# çekirdeğinden yeniden üretir | |

## 3. Veri akışı
1. **Yeni etüt** → `Study` nesnesi oluşur → `StudyStore.Save` JSON olarak SQLite'a yazar.
2. **Ölçüm** → Videonun kendi zamanı (ms) okunur (tarayıcıda `<video>`, Windows'ta `VideoOynatici`). Başla = çapa; Ölç = `[çapa, şimdi]` aralığı kaydedilir, çapa = şimdi. Gerçek saat kullanılmadığı için duraklatma ve yavaş oynatma süreyi bozmaz (K02).
3. Her değişiklikte etüt yeniden kaydedilir (`Save`).
4. **Analiz** sekmesine geçince `Analysis.Steps/Cycles` yeniden hesaplanır; Excel de aynı fonksiyonları çağırır.
5. **Dışa aktarım** yalnız adı, kodu, video **adını**, ayarları, ölçümleri ve sıklıkları yazar; yerel kimlik ve klasör yolu yazmaz. İçe alımda her seferinde yeni kimlik verilir.

## 3a. Tarayıcı sürümünde dil (TR/EN)
- Tüm arayüz metinleri `Web/js/i18n.js` sözlüğünde, anahtar → metin olarak durur. HTML'de `data-i18n="anahtar"` işaretli öğeler dil değişince yeniden yazılır; JavaScript mesajları `t("anahtar", {parametre})` ile alınır.
- Hesap çekirdeği (`core.js`) Türkçe sonuç metni üretir (“Yeterli”, “Ortalama”…), çünkü masaüstüyle eşdeğerlik testleri bu metinleri karşılaştırır. Ekranda ve Excel'de `result()` ile çevrilir. Çekirdek hataları Türkçe mesajla birlikte bir çeviri anahtarı taşır.
- Dil sırası: adres parametresi (`?lang=en`) → kaydedilmiş seçim → tarayıcı dili. Sitedeki İngilizce proje sayfası “Try it” bağlantısına `?lang=en` ekler.
- Yeni metin eklerken iki dile de yaz; `npm test` iki sözlüğün anahtarları eşit değilse kırmızı olur.
- Windows sürümü (v2.0) aynı sözlüğü kullanır: `Tools/Metinler/uret.mjs`, `i18n.js`'deki `DICT` ve `RESULTS`'u alır, masaüstüne özgü birkaç metni (`DESKTOP`) üstüne yazar ve `Desktop/Metinler.json`'u üretir. Bu dosya exe'ye gömülür (`L` sınıfı okur). Sözlüğü değiştirip üretmeyi unutursan `npm test` kırmızı olur.
- Windows'ta dil değişince pencere yeni dilde baştan kurulur (arayüz kodla kurulduğu için en sade yol); açık etüt ve bölüm korunur. Çekirdek hataları `Exception.Data["key"]` ile çeviri anahtarı taşır.

## 3b. İki sürüm nasıl aynı kalıyor?
- Hesap kuralları iki yerde yazılı: `Core/Study.cs` (C#) ve `Web/js/core.js` (JavaScript). Tek kaynak yerine iki uygulama seçildi, çünkü tarayıcı sürümü sunucusuz ve hafif olmalı (C#'ı tarayıcıda çalıştırmak 5–10 MB indirme demek).
- Kopukluğu önleyen şey ortak örnek dosyası: C# üretir, her iki taraf her gönderimde ona karşı sınanır. Birinde kural değişip diğerinde değişmezse GitHub Actions kırmızı olur.
- t değeri: masaüstü MathNet kütüphanesini, tarayıcı kendi yazdığımız ters t fonksiyonunu kullanır; tarayıcının değeri daha doğru (scipy ile fark 10⁻¹² mertebesinde); MathNet uç kuyrukta (ör. %99,9 güven, sd 1) ~10⁻⁹ sapar. Test toleransı t'ye bağlı değerlerde 10⁻⁷, diğerlerinde 10⁻⁹; ekranda t 3 ondalıkla gösterilir.
- Bilinçli farklar: tarayıcıda video yolu yok (yalnız dosya adı), etütler tarayıcıya özel, sıralama Türkçe alfabe (masaüstünde Windows bölge ayarı).

## 3c. Tarayıcıda ölçüm akışı (v1.5)

- **Adım listesi** (`study.Steps`, `[{Name, Classification}]`): kayıtların adı ve sınıfı buradan gelir. Eski etütlerde liste yoksa `deriveSteps` ölçümlerden çıkarır (ilk görülme sırası, en sık sınıf).
- **Ölç:** `state.anchor` ölçümün başlangıcıdır. Ölç, başlangıçtan o anki konuma kadar kayıt ekler ve başlangıcı oraya taşır. Konum değiştirmek ölçümü kesmez; konum başlangıcın gerisindeyse kayıt eklenmez (`msg.behindStart`).
- **Sıra:** normal kayıttan sonra sıradaki adıma geçilir, son adımdan sonra çevrim artar (`advance`). Elle başka adıma geçince önceki adım `state.resume`'da tutulur; kayıp kayıttan sonra oraya dönülür (`afterRecord`).
- **Geri al:** bu oturumda eklenen kayıtlar `state.undo` yığınındadır. Geri almak kaydı siler; adım, çevrim ve ölçüm başlangıcını o kaydın öncesine getirir.
- **Süreç sırası:** `analyzeSteps` Windows ile aynı kalsın diye alfabetik döner. Ekranda ve Özet sayfasında `inProcessOrder` ile adım listesinin sırasına dizilir.
- **Windows:** v2.0'dan beri aynı akış. Sıra mantığı `Core/StudyRules.cs` içindeki `MeasureFlow` sınıfındadır ve `Checks/V2Checks.cs` ile arayüzsüz sınanır. Eski Windows v1.2 bu alanları yok sayar; o sürümde zaman çizgisinde atlamak ölçümü keserdi (K02/K10).

## 3d. Etüt bilgileri ve ekler (tarayıcı v1.6, Windows v2.0)

| Alan | Nerede | Ne işe yarar |
|---|---|---|
| `Steps[].Note` | Adım araçları → Bitiş anı / açıklama | Gözlemcinin Ölç'e ne zaman basacağını tanımlar |
| `Observations[].Note` | Seçili kayıt → Not | Kayıp ya da olağan dışı kaydın nedeni |
| `StepPace` (adım → %) | Analiz → Seçili adım | O adımın normal süresi bu tempoyla hesaplanır (`analyzeSteps` içinde) |
| `Takt` (sn) | Analiz ayarları | Özette takt doluluğu ve gereken operatör = operatör işi ÷ takt (v1.13.4 / v2.5.3: makine adımları hariç, taktı aşan makine ayrı satır) |
| `Info` | Etüt bilgileri | Operatör, istasyon, vardiya, tarih, gözlemci, not |

Hepsi pakette isteğe bağlıdır; bozuk değerler okunurken atılır (`cleanStepPace`, `cleanTakt`, `cleanSteps`, `cleanInfo`; C#'ta `StudyRules.Clean*`). Windows v2.0 hepsini okur ve yazar. Yalnız eski Windows v1.2 bu alanları yok sayar; adım temposu kullanılmış bir etüt orada genel tempoyla hesaplanır.

## 3e. Tolerans kalemleri, yedek ve devam (tarayıcı v1.7, Windows v2.0)

- **Tolerans kalemleri** (`AllowanceParts`: `Personal`, `Fatigue`, `Delay`, `Other`): Analiz ayarlarında "Toleransı kalemlere ayır" altında girilir. Kalem varsa `Settings.Allowance` = kalemlerin toplamıdır ve toplam alanı kilitlenir. Hesap yalnız toplamı kullanır. Bu yüzden eski Windows v1.2 de aynı sonucu bulur. Orada tolerans değiştirilirse toplam tutmaz; paket açılırken kalemler atılır (`matchingParts` / `StudyRules.MatchingParts`).
- **Toplu yedek:** "Tümünü yedekle (.zip)" her etüdü ayrı `.vzetud` olarak tek zip'e koyar. Geri yükleme için ayrı düğme yok: "Etüdü içe al…" dosyanın zip olduğunu ilk baytlardan anlar (`isZip`). Aynı içerikteki etüt ikinci kez eklenmez: karşılaştırma, iki etüdün paket metninin aynı olmasıdır. Hiçbir mevcut etüt değiştirilmez ya da silinmez. Windows v2.0 aynı yedeği yazar ve okur (`Core/StudyBackup.cs`, .NET'in kendi zip desteği); iki sürüm birbirinin yedeğini açar.
- **Kaldığı yerden devam:** Etüt açılınca video son kaydın bitişine gider. Sıradaki kayıt, son geçerli kaydın ardındaki adım olur; son adımdan sonra çevrim 1 artar (`resumePoint`).
- **Kayıt süzgeci:** Ölçüm tablosu adıma ve çevrime göre daraltılabilir. Yalnız görünümü etkiler.
- **Çıktılar:** Excel özeti "yetersiz" ve "hesaplanamayan" adımları ayrı sayar. Yetersiz adıma "Gereken n (yaklaşık)" yazılır; bu, ekrandaki "yaklaşık N gözlem gerekir" ile aynı hesaptır (`requiredObservations`). Yazdırma başlığında etüt bilgileri ve analizin dayandığı ayarlar var. Başlık Ctrl+P ile de dolar (`beforeprint`).

## 3f. İleri analizler (tarayıcı v1.8, Windows v2.1)

Hesaplar `Web/js/advanced.js` ve `Core/Advanced.cs` içindedir. `Shared/ek-alanlar.json` iki tarafın aynı sonucu verdiğini denetler.

| Özellik | Kural | Nerede girilir |
|---|---|---|
| Kayıt temposu (`Observation.Rating`) | Puan varsa adım temposu = Σ(süre × puan) ÷ Σ süre (ortalama yöntemi) ya da puanların ortalaması (tekrar yöntemi). Puansız kayıt adım/genel tempoyu alır. | Ölçüm: "Tempo puanı %" (sonraki kayıtlara); kayıt düzenleyici |
| Aykırı değer | IQR: Q1 − 1,5·IQR altı ya da Q3 + 1,5·IQR üstü. Yüzdelik doğrusal ara değerli (Excel/R tip 7). En az 4 geçerli kayıt. | Analiz → Dağılım: "Aykırıları hesaptan çıkar" (uzun: süresi güvenilmez, kısa: çoğunlukla yanlış basıldı; geri alınır) |
| Histogram | √n sınıf (3–10), eşit genişlik | Analiz, seçili adım |
| Hat dengeleme | Yük = operatör adımlarının katkı toplamı (v1.13.4 / v2.5.3: türü "Makine" olan adım yüke girmez, `MachineLoad`/`MachineOverTakt` ile ayrı gösterilir). Denge verimi = Σ atanmış yük ÷ (istasyon sayısı × en büyük yük). En az istasyon = ⌈operatör işi ÷ takt⌉. Otomatik dağıtım: sırayla doldur, yük + adım > takt ise yeni istasyon (makine adımı istasyonu doldurmaz). | İyileştirme → Hat dengeleme: İstasyon sütunu / otomatik dağıt |
| Standart iş | El işi, yürüme ve bekleme ardışık; makine işi başladığı andan paralel. Süre = katkı. Tür boşsa el işi. | Tanım: adım tablosu → Tür |
| İyileştirme | İsraf türü (7 israf) ya da fikri olan adımlar + NVA adımlar | Tanım: adım tablosu → İsraf, fikir |
| Adım kartı | Kare = `StepDef.FrameMs`, yoksa ilk geçerli kaydın ortası. Tarayıcı ayrı bir `<video>`'dan canvas'a, Windows `MediaPlayer` + `DrawingVisual` ile çizer. | Ölçüm → Gelişmiş: "Bu kareyi adım görseli yap" |
| İş örneklemesi | p = sayı ÷ n; aralık p ± z·√(p(1−p)/n); gereken n = ⌈z²·p(1−p) ÷ e²⌉, e = hedef mutlak hata (varsayılan 5 puan). Gösterilen hedef en az 100; 30 gözlem "kaba bakış" (ikisi de ürün kararı). z normal dağılımdan (tarayıcı kendi ters normali, Windows MathNet). | Yeni etüt → Etüt türü: İş örneklemesi |

- **Sık sorulabilecek: Neden IQR, ±2σ değil?** IQR, aykırının kendisinden etkilenmez; az kayıtta (4–10) σ'ya dayalı kural aykırıyı gizler.
- **Yamazumi neden katkı kullanıyor?** Seyrek adımlar (her N çevrimde bir) takta karşı çevrim başına yükleriyle karşılaştırılmalı.
- **İş örneklemesinde neden rastgele an?** Gözlem anı önceden bilinmezse davranış değişmez ve sonuç yanlı olmaz. Düzenli aralık (Her X sn) yalnız iş döngüsüyle çakışmıyorsa kullanılmalı.

## 3g. Sade düzen (tarayıcı v1.9, Windows v2.2)

**Neden?** v1.8/v2.1 ile ölçüm ekranında adım tanımlama araçları, analizde dokuz bölüm vardı (yaklaşık üç ekran kaydırma). Kullanıcı neyin nerede olduğunu aramak zorunda kalıyordu. Kural şu oldu: **her sekme işin bir aşaması; bir aşamada yalnız o aşamanın işi**.

| Sekme | Ne yapılır | Kod (tarayıcı / Windows) |
|---|---|---|
| 1 Etütler | Yeni etüt, aç, içe/dışa al, yedek, karşılaştır, durum sütunu | `app.js` başı / `MainWindow.xaml.cs` |
| 2 Tanım | Adım tablosu, etüdün kapsamı, etüt bilgileri, başka etütten adım | `renderStepTable` / `MainWindow.Setup.cs` |
| 3 Ölçüm | Video, adım düğmeleri, Başla/Ölç, kayıt tablosu, toplu düzenleme, Gelişmiş | `app.js` ölçüm / `MainWindow.Measure.cs` |
| 4 Analiz | Durum ve onay, Çıktı al, katlı ayarlar, alt sekmeler | `refreshAnalysis` / `MainWindow.Analysis.cs` |
| 5 İyileştirme | Seçili yalın araçlar, her biri bir alt sekme | `renderAdvanced` / `MainWindow.Advanced.cs` |

**Kapsam (modüller):**
- `Study.Modules` dört değerden oluşan bir listedir: `Balance`, `Work`, `Ideas`, `Cards`.
- Alan **yoksa** (`null`, eski etüt) bütün araçlar açık sayılır. Böylece eski kullanıcı hiçbir şey kaybetmez.
- **Boş liste** "yalın araç yok" demektir ve pakete `"Modules": []` olarak yazılır. Bu yüzden `null` ile `[]` ayrı tutulur.
- Kapalı aracın sekmesi, tablo sütunu ve Excel sayfası çıkmaz. Hesaplar değişmez; yalnız görünürlük değişir.
- Tarayıcıda gövdeye `no-mod-X` sınıfı eklenir ve `.mod-X` öğeleri gizlenir. Windows'ta `ApplyModules()` aynı işi yapar.

**Adım kopyalama:** `copySteps` / `StudyRules.CopySteps`. Adım tanımlarını alır, `FrameMs` gelmez: kare öteki videonun zamanıdır, bu videoda anlamsız olur. "Değiştir" seçilirse ölçülmüş ama kaynakta olmayan adımlar sona eklenir; böylece kayıtlar sahipsiz kalmaz.

**Durum:**
- `Status` üç değer alır: `""` (taslak), `done`, `approved`.
- `ApprovedBy` ve `ApprovedAt` yalnız onaylı etütte yazılır. Durum değişince silinir.
- **Kural değişince onay** (28 Aralık 2026): onaylı etüdün sayısı yeni hesap kuralıyla değişiyorsa etüt okunurken durum "Yeniden onay gerekir" (`reapprove`) olur; onaylayan, tarih ve onaylanan süre `PriorApproval` alanına geçer, listede, Analiz'de, yazdırmada ve Excel'de görünür, etüt sonradan değişse de kalır (`reviewApproval` / `StudyRules.ReviewApproval`). Sayısı değişmeyen onaylı etüde dokunulmaz. Onaylanan sayı bilinemiyorsa "bilinmiyor" yazar. Eski sürüm bu durumu tanımaz, etüdü taslak gösterir.
- Onaylı etüt kilitlenmez ama sessizce de değişmez (C12, kullanıcı kararı B, 14 Aralık 2026). Standart süreyi etkileyen ilk değişiklikten önce bir kez sorulur (`allowChange` / `MainWindow.AllowChange`). Evet denince `revokeApproval` / `StudyRules.RevokeApproval` durumu Taslak'a çevirir, onaylayan ve tarihi siler, etüt notuna (`Info.Note`) "Onay kaldırıldı: tarih, onaylayan, neden: tür" yazar. Not zaten Excel'e ve pakete girdiği için paket biçimi değişmedi. Türler: ölçüm, kayıt ekleme/düzeltme/silme, kapsam dışı, adım, ayar, pay (`UNAPPROVE_REASONS`). Yalnız not ya da takt gibi sonucu değiştirmeyen alanlarda sorulmaz.
- Neden kilit (seçenek A) değil: sahada onaydan sonra fark edilen küçük bir düzeltme (yanlış çevrim numarası, kayıp / hata işareti) için önce onayı kaldırmak akışı keser. Neden yalnız not (seçenek C) değil: onaylı rapordaki sayı ile ekrandaki sayı ayrışır, "Onaylandı" etiketi denetimde güvenilmez olur.
  > ⚠️ **Sınır:** Not 200 karakterle sınırlı. Sığmazsa önce en eski onay kaldırma kaydı, gerekirse kullanıcı notunun sonu kısaltılır. Ayrı bir "onay geçmişi" alanı istenirse paket biçimine isteğe bağlı alan olarak eklenmeli.

**Toplu düzenleme:** Boş alan "değişmez" demektir. Seçim yalnız görünen kayıtlarda kalır: süzgeç değişince gizlenen kayıt seçimden çıkar, yanlışlıkla değişmez.
- Tarayıcıda satır başında işaret kutusu vardır.
- Windows'ta Ctrl/Shift ile çoklu seçim yapılır; bu, platformun alışılmış yoludur.

**Kısa tur:**
- Tarayıcıda `localStorage` (`vze-tour-seen`) ile bir kez gösterilir.
- Windows'ta `%LOCALAPPDATA%\VideoZamanEtudu\tur-goruldu` dosyasıyla bir kez gösterilir.
- Öz-denemede tur açılmaz. Tarayıcı testleri turu ilk adımda kapatır.

**v1.9.1 / v2.2.2 kolaylıkları:**
- Adım düğmesindeki "3/21": geçerli ölçüm / gereken ölçüm. Gereken sayı Analiz'deki yeterlilik formülünün aynısıdır (`requiredObservations` / `StudyRules.RequiredObservations`). Yeterliyse "✓", tek ölçümde yalnız sayı görünür.
- Özet kartı: hesaplanamayan adım varken "Tüm adımlar yeterli" yerine "Henüz karar verilemiyor" yazar.
- Son açılan etüt: tarayıcıda `localStorage` (`vze-last-study`), Windows'ta `%LOCALAPPDATA%\VideoZamanEtudu\son-etut` dosyası.
- Kısayol X: "Sonraki kayıt kayıp".

- **Sık sorulabilecek: Neden araçlar varsayılan kapalı?** Çoğu etüt yalnız standart süre içindir. Yeni kullanıcı önce sade ekranı görür; ihtiyaç olunca araç tek tıkla açılır.
- **Sekmenin adı neden "Tanım", "Hazırlık" değil? (inceleme C33, C34, C36)** Sekmenin eski adı "Hazırlık"tı; depo süreçlerinde "Hazırlık" çok sık bir adım adı olduğundan (demoda da ilk adım) "1 Hazırlık" adım düğmesi ile "2 Hazırlık" sekmesi karışıyordu (inceleme C36). İngilizcedeki "Setup"ın karşılığı "Kurulum" Windows kurulumuyla karışacağı için "Tanım" seçildi. Türkçe arayüzde etüt için tek terim ("Etüt", "çalışma" değil) ve tek hitap ("siz") kullanılır; `Web/tests/v24.test.mjs` bunu denetler.
- **Neden Tanım ayrı sekme?** Adım tanımları ölçümden önce ve bir kez yapılır. Ölçüm sırasında araçlar dikkati dağıtıyor ve yanlışlıkla değiştiriliyordu. Ölçerken beklenmeyen bir adım için hızlı "Adım ekle" kutusu Ölçüm'de kaldı.

## 3h. Kullanım ölçümü (21 Aralık 2026)

**Ne ölçülür:** Yalnız resmî demo adresinde (`zaman-etudu.ysfdurak.com`) ortak ölçüm servisi yüklenir (`Web/js/olcum.js`). Giden şey üç türlü: hangi sekmenin açık olduğu (`etutler`, `tanim`, `olcum`, `analiz`, `iyilestirme`), bir işlemin adı (ör. `islem:excel`) ve aktif süre. Video, etüt verisi, ad ve IP gitmez. Kurum kurulumunda ve yerel kopyada `OLCUM_ACIK` yanlıştır, `olc()` hiçbir şey yapmaz.

**İçeride ne oluyor:** `app.js` başındaki `olc(tur, ad)` kuyruğa (`window.olcumKuyruk`) ekler; ölçüm betiği sonradan yüklenince kuyruğu boşaltır. Düğmelerin hepsi `on(id, işlem)` üzerinden bağlı olduğu için olay `on` içinde, işlem **hatasız bittikten sonra** sayılır (`OLCUM_OLAY` tablosu). Klavyeyle yapılan kayıt düğmeyi atlayabildiği için ölçüm kaydı (`measure`) ve örnekleme kaydı (`recordSample`) olayı fonksiyonun içinden gönderir. Sık tekrarlanan işlem oturumda bir kez sayılır: soru "kaç kişi denedi", "kaç tur ölçtü" değil.

**Neden böyle:** Önceden `data-ekran="otomatik"` vardı. Otomatik ekran adresi (yol ve `#`) izler; bu uygulamada sekmeler adresi değiştirmez, bu yüzden panel her şeyi "ana" diye yazdı ve 25 dakikalık bir kullanımda "Henüz işlem yok" gördük. Alternatif, sekmeleri `#olcum` gibi adreslere bağlamaktı: ölçüm kendiliğinden düzelirdi ama geri tuşu sekme değiştirmeye başlar ve kaydedilmemiş ölçüm akışı bozulabilirdi; seçilmedi.

**Panelde okuma:** Huni (ysfdurak.com › `sunucu/olcum/projeler.json`): açtı → demo ya da kendi etüdü → kendi videosu → ölçüm kaydetti → analize baktı → sonucu aldı → geri bildirim. "Kendi videosunu seçti" adımı demoyu kurcalayanla gerçekten kullananı ayırır.

**Şöyle daha iyi olur:** Yeni bir düğme eklenince `OLCUM_OLAY`'a ve `projeler.json`'daki `olaylar`'a aynı anda eklenmeli; şu an bunu zorlayan bir test yok.

## 4. Formüller (sorulursa)
- Süre (sn) = (bitiş ms − başlangıç ms) / 1000
- Bağıl hata % = t(güven, n−1, iki taraflı) × s ÷ (√n × ortalama) × 100 → hedefe eşit/küçükse “Yeterli”; n < 2 ise “Hesaplanamıyor”.
- Tekrar yöntemi (v1.13.4 / v2.5.3, `Settings.RepeatedRule`): süreleri grup hassasiyetine (varsayılan 100 ms) yuvarla, sonra
  - **En düşük tekrar eden süre** (`RepeatedRule: "lowest"`): en az 2 kaydı olan grupların **en kısası** → baz = o grubun ham ortalaması. Toyota'nın "lowest repeatable time" tanımı: "on çevrimde en az iki kez çıkan en düşük süre" (Rother & Harris 2001, *Creating Continuous Flow*, "What Is the Work?"). Örnek: 10, 10, 12, 12, 12, 13 → **10 sn**.
  - **En sık görülen süre (mod)** (alan yok): en kalabalık grup (eşitlikte ortalaması düşük olan). Aynı örnekte 12 sn. v1.13.3 / v2.5.2 ve öncesinin tek kuralıydı ve ekranda "Tekrarlanan düşük süre / en çok tekrar eden en küçük süre" diye Toyota tanımını çağrıştırıyordu (yöntem uygunluğu H5-2). Alanı olmayan etüt bu kuralla açılır, standart süresi sessizce değişmez; ad artık dürüst. Ayarda üç seçenek var: ortalama, en düşük tekrar eden, mod.
  - İki kuralda da 2 kaydı olan grup yoksa baz boş.
- Yeterlilik (H2-2): hata % ortalamanın güven aralığıdır (Niebel & Freivalds). Baz tekrar eden süreyse aynı hesap yapılır ama "Yeterli (ortalamaya göre)" yazılır; seçilen baz için güven aralığı yoktur.
- Tempo ölçeği (H2-3): hız derecelendirmesi 50–150 aralığındadır (Niebel & Freivalds 2009, İsp. 12. bs., s. 362). Dışı engellenmez; genel, adım ve kayıt temposunda uyarı çıkar (`paceWarnings` / `StudyRules.PaceWarnings`). Genel tempo 300'ü (adım ve kayıt temposunun sınırı) aşarsa "normal süre gözlenenin N katı olur, yazım hatası olabilir" de yazar.
- Normal = baz × tempo / 100; seyrek katkı = standart / N.
- Standart, etüdün **pay yöntemine** göre (v2.3, `Settings.AllowanceMethod`):
  - `normal` — pay normal sürenin yüzdesi: Standart = Normal × (1 + tolerans / 100). **Yeni etütlerin varsayılanı.**
  - `shift` — pay vardiyanın yüzdesi: Standart = Normal ÷ (1 − tolerans / 100).
  - Alan yoksa (v2.3'ten önce açılmış ya da alanı olmayan paketten içe alınmış etüt) `shift` sayılır: eski etütlerin sonucu değişmez. Alan pakete yalnız seçilmişse yazılır; bozuk değer yok sayılır (paket reddedilmez). Kullanılan formül Özet kartında, yazdırmada ve Excel'de (Özet ve Ayarlar sayfası, "Tolerans yöntemi") yazar.
- **Eşzamanlı (iç iş) adım** (v2.3, `StepDef.Concurrent`): Tanım sekmesinde işaretlenen adım başka bir adımın içinde yapılır (demoda toplarken tarama). Süresi ölçülür; adım tablosunda standardı ve katkısı görünür ama
  çevrim başına standart süreye, saatlik kapasiteye, takt/operatör hesabına, hat dengeleme yüküne, iyileştirme payına ve standart iş **operatör süresine** eklenmez. Ayrı satırda gösterilir: "Eşzamanlı iş: x sn, diğer adımların içinde, eklenmedi" (Özet kartı, Excel Özet, Çevrimler sayfasında "Eşzamanlı iş (sn)" sütunu). Kayıtları başka kayıtların içinde olabilir; üst üste kayıt uyarısı bu adım için çıkmaz.
- Standart iş tablosunda eşzamanlı adım "ev sahibi" adımın çubuğunun içinde çizilir: kayıtlarının aynı çevrimde en çok örtüştüğü adım ev sahibidir, başlangıç = ev sahibi başlangıcı + (ortalama göreli başlangıç × ev sahibi süresi). Örtüşen kayıt yoksa 0'dan başlar.
- Çevrim geçen süresi = aralıkların **birleşimi** (çakışma bir kez, boşluk hiç sayılmaz); iş yükü = sürelerin toplamı. Çevrimler tablosu eşzamanlı süreyi ayrı sütunda gösterir; iş yükü − eşzamanlı iş = geçen süre ise açıklama, değilse "üst üste binen kayıt var" uyarısı çıkar.
- Demo örneği: Toplama 5, 6, 5 sn → ortalama 5,333 → normal 5,333 × 1,10 = 5,867 → standart 5,867 × 1,15 = 6,747 (v1.13.4 / v2.5.3'ten beri demo paketi `AllowanceMethod: "normal"` taşır; önce alan yoktu ve ÷ (1 − p) ile 6,902 çıkıyordu).
- Demo uzlaşması: Tarama eşzamanlı olduğundan çevrim başına standart süre = ortalama çevrim 11 sn × 1,10 × 1,15 = **13,915 sn** (eski demo ÷ 0,85 ile 14,235 sn; Tarama eklendiği dönemde 16,824 sn).
- **Sınıf payları** (v1.13.4 / v2.5.3, H5-3): paylar zaman çizelgesinden hesaplanır. Eşzamanlı adımın kaydının başka kayıtların içine düşen kısmı ev sahibinin sınıfında zaten sayılmıştır, ikinci kez eklenmez (`ConcurrentMs` olarak kartın altında yazılır); dışarıda kalan kısmı kendi sınıfına girer. Demo: VA %71 · SVA %23 · NVA %6 (önce Tarama Toplama'nın üstüne ikinci kez eklendiği için 61 · 34 · 5 görünüyordu). Kaynak: Hines & Rich (1997), VA/NNVA/NVA bir zaman diliminin hangi kısmının değer kattığını gösterir.
- **Takt uyumu ve gereken operatör** (v1.13.4 / v2.5.3, H1-1): yalnız operatörün işi sayılır (`taktCheck`, `lineBalance`; C#: `Advanced.TaktCheck`, `LineBalance`). Makine adımı (tür "Makine") taktla ayrı karşılaştırılır: "Makine Pres: 46 sn, taktı aşıyor; operatör eklemek bunu çözmez". Kaynak: Rother & Harris (2001), "yalnız operatörün elle iş ve yürüme süresi iş içeriğidir", makine çevrimi süreç kapasitesi tablosunda ayrı denetlenir. Örnek: Yükle 10 + Pres 40 (makine) + Boşalt 10, %15, takt 30 → operatör 23 sn, **1** operatör (eski hesap 69 sn ile 3 istasyon istiyordu). Çevrim başına standart süre değişmez (69 sn).

- **Kaydın hesaptaki yeri: kayıp, süresi güvenilmez, ölçüm hatası** (v2.5 / v1.13, C19; üçüncü işaret 27 Aralık 2026): Kayıtta `Excluded` ve isteğe bağlı `Loss` ya da `Unreliable`; ikisi de yoksa (bütün eski kayıtlar) ölçüm hatasıdır.

  | İşaret | Ne zaman | Süresi | Çevrimdeki tekrarı |
  |---|---|---|---|
  | Süresi güvenilmez (`Unreliable`) | İş yapıldı, süre yanlış ölçüldü (geç basma, kadraj dışı) | ortalamaya girmez | sayılır |
  | Kayıp (`Loss`) | Araya giren bekleme (forklift) | standarda girmez, NVA payında görünür | sayılmaz |
  | Ölçüm hatası | Yanlış basıldı, iş yapılmadı | hiçbir hesaba girmez | sayılmaz |

  Neden üç: "ölçüm hatası" yayımlanmış sürümde "yanlış basıldı" demekti. Anlamı "iş yapıldı"ya çevrilseydi kayıtlı etütlerin standart süresi haber verilmeden değişirdi; ayrı işaret eklendi, eski kayıtların sonucu birebir aynı kaldı. Kolide 3 etiketin birinin süresi kaçtıysa "Süresi güvenilmez" ile adım ×3 kalır (10 sn), "Ölçüm hatası" ile eksik sayılır (8 sn). "Aykırıları hesaptan çıkar" düğmesi işareti kayda göre verir ve ne yapacağını onayda yazar ("2 uzun kayıt: süresi güvenilmez; 1 kısa kayıt: yanlış basıldı"); "Çıkarmayı geri al" hepsini döndürür. Uzun kayıtta iş yapılmıştır. Kısa kayıt yanlış basma sayılır; ancak o kayıt çıkınca çevrim düzenli tekrarın altında kalıyorsa, ya da tekrar düzensizken kayıt 1 saniyeden ve ortancanın beşte birinden uzunsa iş yapılmış sayılır (`outlierMarks`, C#: `Advanced.OutlierMarks`). Önceden çıkarılmış kayıtlara dokunmaz.

  **Çevrimdeki tekrar** (`timesPerCycle`, C#: `TimesPerCycle`): geçerli ve güvenilmez kayıtlar ÷ bu kayıtların geçtiği çevrimler. Bir çevrimde adımın bütün kayıtları güvenilmezse ve çevrim yarım kalmış olabilirse (son çevrim, ya da her çevrimde geçen bir adımı eksik) sayı öteki çevrimlerden gelir; onlar da farklıysa not hangi çevrimin yeniden ölçüleceğini söyler (adım tablosu, Özet'te toplam sürenin kartı, Excel).

  **Yarıda kesilen son çevrim** (`cutCycles`, C#: `CutCycles`): her videonun son çevriminde, öteki çevrimlerin hepsinde yapılan bir iş yoksa çekim yarıda bitmiştir. O çevrimin süreleri ortalamaya girer, yapılış sayısı tekrara girmez (üç etiketten biri yapıştırılmışken biten video tekrarı 3 yerine 2,33 yapıyordu). Adım yalnız o çevrimde ölçüldüyse sayı oradan alınır. Sürekli kontrol buldu (27 Aralık 2026).

  **Eski etüt açılınca sonuç değiştiyse** (`resultChange`, `Rule` alanı; C#: `StudyRules.ResultChange`): kayıt eski hesap kuralıyla yapılmışsa ve toplam bugün farklıysa üstte önceki ve şimdiki süre yazar. Hesap hep bugünkü kuralladır, eski kural yalnız bu satır için çalıştırılır. `Rule` pakete yalnız eski kural başka sonuç verecekse yazılır. Paket tarih taşımaz, hangi sürümün yazdığı bilinemez: eski kuralların hepsi aynı sonucu veriyorsa o sayı yazılır, biri bile ayrıysa "değişmiş olabilir" denir (`RULE_UNKNOWN`, C#: `UnknownRule`). Etüt değişince satır kalkar.

  **Eski program yeni paketi açarsa:** paket açılır, hata vermez. `Unreliable` alanını tanımaz ve kaydı "ölçüm hatası" gösterir: süre ortalaması aynıdır, tekrar eksik sayılır (eski programın o kayıt için verdiği sonuç). Orada kaydedilip yeniden dışa aktarılırsa işaret kaybolur; bu etütlerde iki taraf da yeni sürümü kullanmalı.

  **Bilinen sınır:** beklemeyle uzamış adımın kendisi "Kayıp" işaretlenirse o tekrar sayılmaz (bekleme ayrı kayıt değilse ayırt edilemez). Tekrarı yalnız işaretsiz çevrimlerden almak denendi, bırakıldı: tekrarı 2, 2, 5 olan işte 3 yerine 2 verir.
- **Saha kararları** (28 Aralık 2026; `RULE` 9, `StudyRules.CurrentRule`):
  - **Kural numaraları** (yayımlanmış numara başka anlam almaz; yeni kural hep sona eklenir): 1 süresi güvenilmez kayıt · 2 yarım son çevrim · 3 makineden uzun iç iş (v1.15.6 / v2.10.0'da yayımlandı) · 4 tek çevrimde tekrar · 5 beklemeye tempo yok · 6 makineye dinlenme payı yok · 7 seyrek adım bölünür · 8 unutulan kayıtta yarım çevrim · 9 beklemeye pay yok. 4-9 taslakta 3-8 idi; 3 yayımlanınca kaydırıldı, yoksa v2.10.0'da onaylanan etüt bildirimsiz değişirdi (30 Aralık 2026).
  - **Tek çevrim:** aynı işin üç kaydı üç kez yapılmış sayılır. Aynı iş yalnız örnek için ölçüldüyse kullanıcı "Çevrimde kaç kez" alanına yazar (`Study.StepTimes`). Sonucun üstünde satır ve kutu çıkar (`OneCycle`, `timesText` / `TimesText`): kayıttan örnek mi tekrar mı olduğu anlaşılamaz, bu yüzden program sorar.
  - **Bekleme:** türü "Bekleme" olan adıma hiçbir tempo uygulanmaz (genel, adım, kayıt puanı), dinlenme payı da eklenmez; işin payı değişmez. Ürün kararıdır, kitap kuralı olarak sunulmaz. Her çevrimde olan bekleme de aynıdır. Sonuçta ayrı yazılır: "40 sn: 30 iş, 10 bekleme" (`splitTotal` / `SplitTotal`; iş = ekrandaki toplam − bekleme, parçalar toplamı tutar).
  - **Az çevrimde görülen adım** (`seenIn` / `SeenIn`): sıklığı yazılmamış adım tam çevrimlerin en çok yarısında görüldüyse süresi görüldüğü çevrimlere bölünür (120 sn hazırlık 5 çevrimin 1'inde: 24 sn). Hangi hesabın uygulandığı ve "Kaç çevrimde bir?" kutusu sonucun üstündedir; yazılan sıklık her zaman üstündür. Sıklık yazılmazsa sonuç çekimin uzunluğuna bağlı kalır.
  - **Çoğunda görülen adım bölünmez:** yarısından fazlasında görüldüyse eksik kayıt unutulmuş sayılır, "10 çevrimin 1 tanesinde kaydı yok, her çevrimde yapılmış sayıldı" yazar. Gerçekten 4 çevrimin 3'ünde yapılan iş fazla sayılır; satırın yanındaki kutuya sıklık yazılabilir. Eşik (yarı) kullanıcı kararıdır: 3/5 denendi, 5 çevrimlik etütte kayıtların %5'i unutulunca yanlış çıkan etüt payını %1,3'ten %9'a çıkardığı için bırakıldı (bugünkü kuralda %2,3).
  - **Düzenli iki çevrimde bir yapılan iş** (`everyOther` / `EveryOther`): her videoda sırayla var, yok, var diye giden adım, yarıdan fazlasında görülse de bölünür; son çevrimde yoksa o çevrim yarım sayılmaz. Tek videoda 4-30 çevrim, iki başlangıç, işin çevrimin başında ya da sonunda olması: 108 durum testte. Sıra her videoda ayrı bakılır (2-3 operatör, operatör başına 3-12 çevrim testte). Aranan kanıt: iki ve daha çok çevrimlik videolarda toplam en az 4 çevrim ve videonun sonunda olmayan bir eksik; sondaki eksik kesilen çekim de olabilir. Yanlış basılan ya da kayıp kayıtlı çevrim sırayı bozmaz.
  - **Sınırı:** 3 çevrimlik tek videoda, her operatörün iki çevrim çekilip işi ilkinde yaptığı etütte ve düzeni bir kez kayan işte anlaşılamaz, her çevrimde yapılmış sayılır; satır ve kutu çıkar.
  - **İki çevrim:** iki çevrimden sıklık anlaşılamaz, bölünmez (her videosu ikişer çevrim olan etütte de); ikinci çevrim yarım sayılsa da satır ve sıklık kutusu çıkar. İş yalnız yarım kalan son çevrimde görüldüyse de aynı (`SeenAs` "cut").
  - **Bilinen sınır:** 2, 3 ya da 4 çevrimlik etütte hem bir kayıt unutulmuş hem çekim çevrimin ortasında kesilmişse eksik kayıt "bir kez yapılan iş"ten, yarım çevrim tam çevrimden ayırt edilemez; sonuç eksik çıkabilir. Satır ve kutu çıkar. 26 sn'lik işte: 2 çevrim 24, 3 çevrim 19,3, 4 çevrim 21 sn (4 çevrimde yalnız unutulan 2. çevrimse: sıra iki çevrimde bir gibi görünür). Kesinti yokken de kaydı çevrimlerin yarısında ya da düzenli iki çevrimde bir unutulan iş seyrek sayılır.
  - **Eski etüdün sonucu değiştiyse** her nedenin kaç saniye değiştirdiği yazılır (`resultChange().Parts`); sıra kural sırasıdır, toplamları farkı tutar.
  - **Sıklıkta 1 yazılı ama az görülen adım:** hesap değişmez, bilgi çıkar (v2.9.0 ve öncesi "Seçili adıma uygula" 1'i kendiliğinden yazardı).
  - **Yarım son çevrim:** önceki çevrimlerin yarısından fazlasında görülen adım son çevrimde yoksa ve ondan sonrası da yapılmamışsa çevrim yarımdır (`cutEnds`). Çekim tekrarlanan işin ortasında kesilmişse çoğunluk aranmaz.
  - **Pay oranını kullanıcı yazar:** boşsa hesap paysız yapılır ve sonucun üstünde, Excel'de ve yazdırmada tek satır hatırlatma çıkar (`allowanceMissing`). Bilerek yazılan 0 ayrıdır (`Settings.AllowanceEntered`). Eski etütte alan yoktur: tempo ve tolerans onaylanmışsa 0 bilerek yazılmış sayılır, çünkü o sürümlerde boş pay onaylanamıyordu; onay alanı da olmayan daha eski etütte ayırt edilemez, hatırlatma çıkar. "Oranı bilmiyorum" yardımında kişisel ihtiyaç kutusu boş gelir; %7'nin ikinci sütunu yalnız eski etüdün dökümünü okumak için durur.
  - **Hesabı göster:** her adımın ara değerleri (`Base`, `Pace`, `Normal`, `Rate`, `Standard`, `Times`, `Every`, `Contribution`) tek tabloda; ekran ve Excel'in Hesap sayfası aynı satırlardan yazılır, ayrı hesap yoktur.
- **Makine adımı** (v2.5): tür "Makine" ise tempo 100 alınır; adım temposu girilirse o geçerli. Dinlenme payı eklenmez (28 Aralık 2026 kararı); malzeme bekleme, bozulma ve hız kaybı için ayrı **makine payı** (`Settings.MachineRate`, varsayılan 0) yazılır, takt karşılaştırması bu payı da sayar. Eski `Settings.MachineAllowance` yalnız eski sonucu göstermek için saklanır. Neden: operatör %110 hızla çalışınca presin süresi değişmez; tempo uygulanırsa standart şişer ya da düşer.
- **Birden çok video** (v2.5): her video kendi zaman dilimini alır, konum = video sırası × 10⁹ ms + videodaki konum (`CLIP_MS`). Böylece sıralama, üst üste kayıt, çevrim ve adım karesi kuralları aynen çalışır, paket biçimi değişmez. Reddedilen seçenek: kayda ayrı "video no" alanı; konuma bakan her kuralın değişmesi gerekirdi ve biri unutulunca iki videonun kayıtları karışırdı.
- **Önerilen çevrim** (v2.5): General Electric tablosu, dakika → çevrim: 0,10→200 · 0,25→100 · 0,50→60 · 0,75→40 · 1→30 · 2→20 · 5→15 · 10→10 · 20→8 · 40→5 · üstü→3. Tablo yalnız süreye bakar; asıl kararı verinin değişkenliğine bakan istatistiksel yeterlilik verir. İkisi yan yana yazılır.
- **Tolerans önerisi** (v2.5; v1.14.1 / v2.6.1'de genişledi): kişisel ihtiyaç (5 ya da 7) + temel yorgunluk 4 + duruş, yük, ışık, gürültü, dikkat, tekdüzelik payları (`suggestAllowance` / `StudyRules.SuggestAllowance`). Kaynak: ILO'nun önerdiği paylar (Kanawaty 1992; Niebel ve Freivalds 2009, Tabla 11.9). Yük payı varsayılan kapalıdır; istenirse tablodan (libre, kg karşılığı, pay) satır seçilir. Tablo 11.9, s. 456 ile 12 satır karşılaştırıldı; kg karşılığı ve ara değerin üste yuvarlanması ürün kararı. Başlangıç değeridir, ergonomi değerlendirmesi değildir.
  - v1.13.4 / v2.5.3 (H3-1): ILO payları **normal sürenin yüzdesidir** (Niebel & Freivalds 2009, s. 367 ve 371; Kanawaty 1992: ST = NT × (1 + Σpay)). Etüt ÷ (1 − p) ile hesaplıyorsa kutuda uyarı çıkar ve "Bu oranı yaz" önce pay yöntemini × (1 + p) yapmayı sorar; hayır denirse hiçbir şey değişmez. Neden çevirme (p ÷ (1 + p), %11 → %9,91) seçilmedi: alana tablonun dışında bir sayı yazılır, okur tablo ile karşılaştıramaz ve kalem dökümü (kişisel 5 + yorgunluk 6) tutmaz. Neden sessizce yöntem değiştirme seçilmedi: etüdün öteki kalemleri (gecikme, diğer) vardiya tabanında girilmiş olabilir; karar kullanıcıya bırakıldı. Örnek: normal 12,1 sn, %11 → 12,1 × 1,11 = 13,431 sn (÷ 0,89 ile 13,596 çıkıyordu, +%1,2).
  - v1.14.1 / v2.6.1 (yöntem uygunluğu kararları, 17 Aralık 2026; H4-1, H5-1):
    - **Kişisel ihtiyaç payı** sorusu tablonun sütununu seçer: %5 (birinci sütun) ya da %7 (ikinci sütun). Kaynakta sütun başlıkları erkek/kadın çalışandır; uygulama cinsiyet sormaz ve saklamaz, yalnız oranı saklar (KVKK notuyla uyumlu). İkinci sütunun farklı olduğu duruş satırları da aynı seçime bağlıdır: ayakta 4 (birinci 2), eğilerek +3 (+2), çok zorlanarak +7 (+7). Kaynak: Abu Bakar vd. Tablo 2, 3 (Freivalds ve Niebel 2009 ile Kanawaty 1992'den).
    - **Doğrulanamayan iki satır uydurulmadı:** tekdüzeliğin ikinci sütunu (aynı kaynakta zihinsel yük satırıyla aynı sayıları taşıyor, 0/1 · 1/4 · 4/8; büyük olasılıkla dizgi hatası) iki sütunda 0/1/4 kalır; libre yük tablosunun ikinci sütunu erişilebilir bir kaynakta bulunamadı, yük payı birinci sütundan alınır ve ekranda "yük payı birinci sütundan alındı" notu çıkar. İkinci sütunun kg tablosu 20 kg'da bittiği için (Abu Bakar Tablo 4) ikinci sütunda 20 kg üstü "değer yok" uyarısı verir.
    - **Zihinsel yük ve usandırıcılık soru değildir (kullanıcı kararı):** v1.14.0'da soru olarak eklendiler, yayımlanmadan kaldırıldı. Kutunun en altında tek kısa not: "ILO tablosundaki zihinsel yük ve usandırıcılık payları bu öneride yok; gerekiyorsa kendi tolerans (ya da tempo) değerinize ekleyin." Neden: iki etmen sahada en çok yoruma açık satırlardır (Konz tekdüzelik, sıkılma gibi payları "tartışmalı" sayar, iş süresi yerine ücrette ele alınmasını önerir); karar kullanan kişiye bırakıldı. ILO'nun tanımı: tekdüzelik zihinsel yetinin tekrarı (akıldan hesap gibi), usandırıcılık vücut uzvunun (parmak, el, kol, bacak) tekrarıdır (Niebel ve Freivalds 2009, s. 375–376).
    - **Yerleşim:** kişisel ihtiyaç en üstte; sorular üç başlıkta: Bedensel (duruş, yük), Ortam (ışık, gürültü), Zihinsel (dikkat, tekdüzelik). Her sorunun altında depodan kısa örnek; varsayılan cevap "yok". Sonuç kalem kalem yazılır (sıfır olan yazılmaz).
    - **Saklama:** "Bu oranı yaz" cevapları etüde yazar (`AllowanceAnswers`, isteğe bağlı paket alanı); Excel Özet'te "ILO önerisi · …" satırları çıkar. Kişisel ihtiyaç ya da yorgunluk kalemi sonradan elle değişirse döküm düşer (pakete ve Excel'e yazılmaz). Alanı olmayan etüt hiç değişmez. Cevaplarında `MentalStrain` / `Tediousness` olan (v1.14.0) paket hata vermez: iki alan atılır, tolerans ve standart süre aynı kalır, döküm artık tutmadığı için gösterilmez.
    - **Örnekler:** ayakta, ikinci sütun: 7 + 4 + 4 = **%15** (önce %11; normal 12,1 sn → 13,915 sn, önce 13,431). Tekrarlı depo toplama (ayakta, 8 kg): 5 + 4 + 2 + 3 = **%14**; ikinci sütunda %18.
- **İlk video adı** (v2.3, inceleme C51): Etüde adı farklı bir video bağlanınca beklenen ad yenisi olur, ilk ad `OriginalVideoName` alanında saklanır (ikinci değişimde de ilk ad kalır, ilk ada dönülünce silinir). Pakete isteğe bağlı alan olarak yazılır; bozuksa yok sayılır, eski sürümler bilmez ve atlar. Liste "yeni.mp4 (ilk: eski.mp4)", Excel Ayarlar "İlk video dosyası" gösterir. Ölçüm yokken de farklı adlı video için sorulur (iki sürümde).

## 5. Sık sorulabilecek sorular
- **Neden video pakete girmiyor?** Boyut ve gizlilik: video şirket içi onaylı kanaldan ayrıca paylaşılır, paket sadece ölçümleri taşır.
- **Kayıp, hata ve NVA farkı?** NVA bir sınıf (standarda girer). Kayıp standarda girmez ama israf payında sayılır. Hata hiçbir hesaba girmez, yalnız ham listede durur.
- **10 çevrim ölçtüm, yeterli mi?** 10 alt sınırdır. Program hem verinin değişkenliğinden gereken sayıyı hem işin süresine göre tablo önerisini yazar. Yeterli çıksa bile sonuç yalnız ölçülen operatör ve video için geçerlidir.
- **Toyota 5/10 gözlem neden “yeterli” demiyor?** Bu pratik bir rehber; istatistiksel yeterlilik ayrı olarak t-dağılımıyla hesaplanır (K06).
- **Westinghouse neden yok?** Doğrulanmış puan tablosu yok; V1 manuel tempo kullanır (K07).
- **Ok tuşları ölçümü neden kesmiyor?** Adım sınırını bulmak için en fazla 1 sn'lik ince düzeltmedir (K10). v2.0 / v1.5'ten beri zaman çizgisinde gezinmek de ölçümü kesmez.
- **Bozuk bir kayıt olursa?** Liste o kaydı atlar ve uyarır; diğer etütler açılır.
- **Tarayıcı sürümü videoyu sunucuya yüklüyor mu?** Hayır. Sayfa yalnızca kendi dosyalarını yükler; güvenlik politikası (CSP) dış bağlantıyı engeller. Video tarayıcı belleğinde açılır.
- **İngilizce demo neden ayrı dosya?** Adım adları veridir, arayüz çevirisiyle değişmez. Bu yüzden aynı zamanlar ve ayarlarla İngilizce adlı ikinci bir paket ve İngilizce yazılı video üretildi (`Tools/DemoVideo`); testler iki demonun aynı sonucu verdiğini denetler.
- **Demo düğmesi videoyu sunucudan mı alıyor?** Sitenin kendi statik dosyasından (`Web/demo/`); dış bir sunucuya gidilmez, ziyaretçinin hiçbir verisi gönderilmez.
- **İnternet olmadan çalışır mı?** Evet (tarayıcı v1.9.2). `Web/sw.js` (service worker) sitenin kendi dosyalarını önbelleğe alır: önce ağ, ağ yoksa önbellek. Video ve etütler zaten tarayıcıda olduğundan önbelleğe girmez. Yeni bir js dosyası eklenirse `sw.js` içindeki `FILES` listesine de yazılmalı ve sürüm (`CACHE`) `core.js` `VERSION` ile aynı tutulmalı; `tests/sw.test.mjs` ikisini de denetler.
- **Tarayıcı sürümünde etütler nerede?** O tarayıcının yerel deposunda (IndexedDB). Başka bilgisayara veya tarayıcıya `.vzetud` ile taşınır. Tarayıcı verisi temizlenirse silinir.
- **Kullanım limiti / hesap neden yok?** Limit ve kullanıcı hesabı sunucu ister; uygulama bilerek sunucusuz.
- **Veriler nerede, nasıl yedeklenir?** Windows: `%LOCALAPPDATA%\VideoZamanEtudu\studies.sqlite`. İki sürümde de "Tümünü yedekle (.zip)" ve geri yüklemek için "Etüdü içe al…".
- **WPF arayüzü Linux'ta nasıl denendi?** Denenmedi; Windows'ta GitHub Actions denedi. `VideoZamanEtudu.exe --self-test` pencereyi iki dilde gerçekten kurar, düğmelerin arkasındaki yolları çalıştırır, sonuçları denetler ve ekran görüntüsü alır. Görüntüler iş günlüğüne de base64 olarak yazılır.
- **Tolerans neden toplanıyor, çarpılmıyor?** Kalemler aynı normal süreye eklenen paylardır; uygulamada yaygın olan toplamdır. Toplam tolerans, seçilen pay yöntemiyle uygulanır.
- **Bu tolerans formülü tek doğru mu? (denetim GH-006, inceleme C24)** Hayır, iki gelenek var; v2.3'ten beri ikisi de ayar: **Tolerans yöntemi**. "Normal sürenin yüzdesi" (ILO ve Niebel/Freivalds'ın sık kullandığı): Standart = Normal × (1 + a), yeni etütlerin ve v1.13.4 / v2.5.3'ten beri demonun yöntemi. "Vardiyanın yüzdesi": Standart = Normal ÷ (1 − a); ayarı olmayan eski ve içe alınan etütler bu yöntemle kalır (göç: sonuç değişmez). %15'te fark %2,3 (12,1 sn → 13,92 ile 14,24). Kullanılan formül Özet kartında ve Excel'de yazar. Önemli: hangi yöntem seçilirse seçilsin, oran o tabana göre verilmiş olmalı; ILO tablosu normal süre tabanlıdır (yöntem uygunluğu H3-1).
- **Eşzamanlı (iç iş) adım neden var? (inceleme C1–C3)** Demo videosunda tarama toplamanın içinde yapılıyor; adım ayrı ölçülünce standart süreye ikinci kez ekleniyordu (o zamanki ÷ (1 − p) demoda 16,824 sn; gerçek iş 14,235 sn, bugünkü × (1 + p) demoda 13,915 sn). Aynı çift sayım sınıf paylarında v1.13.4'e kadar sürdü (H5-3). Üst üste kayıt hâlâ varsayılan olarak hatadır (ölçerken uyarı çıkar); yalnız Tanım sekmesinde "Eşzamanlı (iç iş)" işaretli adım başka kaydın içinde olabilir ve operatör süresine eklenmez.
- **Hesaplar doğru mu, nasıl biliyoruz?** İki ayrı test: `Web/tests/parity.test.mjs` C# ile JS'nin aynı sonucu verdiğini (61 analiz, 175 t değeri, 86 paket), `Web/tests/istatistik-referans.test.mjs` ikisinin de **bağımsız kaynaklarla** aynı olduğunu sınar (basılı t ve z tabloları, Excel PERCENTILE.INC, elle hesaplanmış hata %, iş örneklemesinde n = z²p(1−p)/e² klasik örneği).
  > 🧪 **Bir test daha:** Bir endüstri mühendisine `demo/sentetik-depo-etudu.vzetud` sonuçlarını ve bu iki varsayımı (tolerans yöntemi, IQR aykırı kuralı) gösterip onay almak. Bu, kodla yapılamayan tek adım.

## 6. Değişiklik yaparken
- Hesap değişikliği → `Core/Study.cs` + `Checks/` içine kontrol ekle. Ekranda ve Excel'de otomatik yansır.
- Paket alanı eklemek → `StudyTransfer.Package` + `Validate`; eski dosyalar açılmayacaksa `Version` artır.
- Yerelde test: `dotnet run --project .\Checks\Checks.csproj -c Release -- .\demo\sentetik-depo-etudu.vzetud`
- Hesap veya paket kuralı değişikliği → **iki tarafı da** değiştir (`Core/*.cs` ve `Web/js/core.js`), `Tools/EsdegerUretici` ile örnek dosyasını yeniden üret, `Checks` ve `cd Web && npm test` çalıştır.
- Arayüz değişikliği → iki arayüzde de yap. Yeni metni `i18n.js`'ye ekle ve `node Tools/Metinler/uret.mjs` çalıştır. Yeni paket alanı ya da kural → `Tools/EkAlanlar/uret.mjs`'ye ekle, `Shared/ek-alanlar.json`'u yeniden üret ve `Checks/V2Checks.cs`'te C# karşılığını denetle. Son olarak Windows'ta ve tarayıcıda [kontrol listesi](WINDOWS_KONTROL_LISTESI.md) ile elle doğrula.

## 6b. Yayın nasıl işliyor?
- Kod: github.com/ysfdurak/video-zaman-etudu (herkese açık; demo gerçek bir Pexels videosu, test fikstürü sentetik).
- Tarayıcı sürümü: Cloudflare Workers `video-zaman-etudu` projesi depoya bağlı; `main`'e gönderim → otomatik yayın → zaman-etudu.ysfdurak.com. Sunucu kodu yok, sadece statik dosyalar (`wrangler.jsonc`).
- Windows sürümü: `vX.Y.Z` etiketi → Actions derler, kontrol eder, ZIP'i üretir ve GitHub Release oluşturur. Sitedeki indirme bağlantısı her zaman son sürüme gider.
- Yeni sürüm adımları: `RELEASE_NOTES.md` başına yeni bölüm → `Desktop.csproj` ve `Web/js/core.js` sürüm numarası → gönder → Actions yeşil → etiket.

## 7. Bilinen sınırlar
- Ölçüm hassasiyeti video oynatıcıya bağlıdır (tarayıcı ya da Windows'ta WebView2; o yoksa Media Player); kare hızını program bilmez, Ctrl+ok 0,04 sn sabit adımdır.
- Codec: H.264 MP4 önerilir. Windows “N” sürümlerinde Media Feature Pack gerekir.
- Birlikte düzenleme ve merkezi kayıt yok (K01).
- Yöntem kaynaklarla karşılaştırıldı ama iş etüdü uzmanınca incelenmedi. Aynı video iki kişiye bağımsız ölçtürülmedi (DURUM.md).
- Paket imzasız; şirket dağıtımı için kod imzalama BT sürecine bağlıdır.

## SQLite güvenlik kapısı (19 Kasım 2026)
CVE-2025-6965 (NVD: SQLite 3.50.2 öncesi, bellek bozulması) için masaüstü projesi `SQLitePCLRaw.bundle_e_sqlite3` 3.0.5 kullanır. Dağıtılan paket indirilerek doğrulandı: **v2.2.3 paketindeki `e_sqlite3.dll` SQLite 3.53.4** (kaynak kimliği 2026-07-24), SQLitePCLRaw 3.0.5, Microsoft.Data.Sqlite 8.0.28. Önceki v2.2.2 paketi SQLite 3.41.2 içerir (etkilenen sürüm). Sitedeki bütün indirme bağlantıları `releases/latest` adresine gider.

Windows iş akışı (`.github/workflows/windows.yml`) paketi sıkıştırmadan önce `e_sqlite3.dll` içindeki `sqlite3_version` metnini okur; 3.50.2'den eskiyse ya da okunamazsa paket üretilmez. Bağımlılık güncellenirken bu kapı yeni bir geri dönüşü yakalar.

## 8. Testler ve ölçülmüş sayılar

| Kontrol | Ne sınar | Nerede koşar |
|---|---|---|
| `cd Web && npm test` | 319 test: hesap, paket, yedek, iki dil, önbellek | Her gönderim |
| `Checks/` (C#) | Aynı hesap ve paketler Windows tarafında | Her gönderim (Windows) |
| `--self-test` | Pencere iki dilde kurulur, demo açılır, ekran görüntüsü alınır | Her gönderim (Windows) |
| `Web/tests/e2e_chrome.py` | Tarayıcıda uçtan uca ölçüm, Excel, yedek, iki sekme, dolu depo | Her gönderim |
| `Web/tests/ekran/` | Telefon ve masaüstü düzeni, TR/EN sayı eşitliği | Her gönderim |

`npm test` 24 Aralık 2026'da yerelde 319/319 geçti. Eşdeğerlik: 61 hesap örneği, 175 t değeri, 86 paket senaryosu. Kitaptaki çözümlü etüt (Heizer ve Render S2) 15,36 ve 18,07 dakika ile aynı çıktı (`yayimlanmis-ornek.test.mjs`).

**Burada bir test daha yapalım:** Aynı videoyu iki kişiye bağımsız ölçtürüp tarayıcıdaki iki gözlemci karşılaştırmasıyla farka bakmak. Aletin değil, ölçenin hatasını gösterir.

## 9. Zor sorular ve kendini test et

Cevaplar örnektir; söylemeden önce kendi deneyimine göre düzelt.

- **"Kodu yapay zekâ yazdıysa sen ne yaptın?"** Hangi hatanın sahada can yaktığını ve hangi yöntemin doğru olduğunu ben sordum. Onaylı etüdün kilitlenmemesi gibi kararları ben verdim.
- **"Kronometre varken neden video?"** Kaçırılan an yeniden izlenir, ikinci kişi aynı görüntüyü ölçebilir. Bedeli çekim izni ve bilgilendirmedir.
- **"Demo neden 'yetersiz' diyor?"** Demoda iki tam çevrim var; "Paketi düzelt" adımı için yaklaşık 136 ölçüm istiyor. Program az ölçümle kesin konuşmuyor.

<details><summary>Videoyu yarı hızda oynatırsam süre iki katına çıkar mı?</summary>
Hayır. Süre duvar saatinden değil, videonun kendi zamanından okunur.
</details>
<details><summary>Forklift beklemesini "hata" mı "kayıp" mı işaretlerim?</summary>
Kayıp. Standart süreye girmez ama israf payında görünür. Hata, yanlış basılan kayıttır ve hiçbir hesaba girmez.
</details>
<details><summary>İş yapıldı ama düğmeye geç bastım; "ölçüm hatası" mı?</summary>
Hayır, "Süresi güvenilmez". Süresi ortalamaya girmez ama adım o çevrimde yapılmıştır, tekrarı sayılır. Ölçüm hatası iş yapılmadan yanlış basılan kayıttır.
</details>
<details><summary>Hesap kuralını yalnız core.js'te değiştirirsem ne olur?</summary>
Ortak örnekler kırmızı olur; C# tarafı da değişmeden birleşmez.
</details>

**Bozarak öğren (yerel kopyada).** `Web/js/backup.js`'te `MAX_ENTRIES`'i 1000 yap, `npm test` koş: 1.001 etütlük yedek testi kırmızı olur. Geri al.

**5 dakikalık anlatım:** Hazır sonucu gör → Ölçüm sekmesinde videoyu ve adım düğmelerini göster → Analiz: 9,258 saniye ve "4 adım yetersiz" → Excel'i indir → "video hiçbir yere gitmiyor".

## 10. Kavram sözlüğü

| Terim | Anlamı |
|---|---|
| Çevrim | İşin baştan sona bir kez yapılması |
| Normal süre | Ölçülen süre × tempo; ortalama hızda çalışan birinin süresi |
| Standart süre | Normal süre + dinlenme ve gecikme payı; planlamada kullanılan süre |
| Takt | Müşteri talebine yetişmek için bir ürüne düşen süre |
| VA / SVA / NVA | Değer katan / gerekli ama değer katmayan / israf |
| IndexedDB | Tarayıcının içindeki dolap; o bilgisayarda kalır |
| İşlem (transaction) | Hepsi yazılır ya da hiçbiri; kapanınca kesinleşir |
| Eşdeğerlik testi | Aynı ürünü iki tartıda tartıp aynı sonucu istemek |

## 11. Değişiklik günlüğü

Ayrıntı: [RELEASE_NOTES.md](../RELEASE_NOTES.md).

| Tarih | Ne oldu |
|---|---|
| 2026-12-30 | v1.16.0 / v2.11.0: saha kuralları (tek çevrimde tekrar, beklemeye tempo ve pay yok, makineye dinlenme payı yok, seyrek iş bölünür), "Hesabı göster", sayısı değişen onaylı etütte yeniden onay |
| 2026-12-30 | v1.15.6 / v2.10.0: standart süreyi kısa gösteren üç durum düzeltildi, "Süresi güvenilmez" işareti, eski etütte sonuç değiştiyse bildirim |
| 2026-12-24 | Windows v2.9.0: yeni sürüm şeridi. Program önce izin ister, izinle haftada bir GitHub'dan yalnız sürüm numarasını okur. Neden sorarak: kurulum belgesi "dışarıya hiçbir şey gitmez, güncelleme denetimi yok" diyordu; varsayılan davranış bu söze uyar. Kural `Core/UpdateRules.cs`, arayüz `Desktop/Guncelleme.cs` |
| 2026-12-24 | Windows v2.8.0: iki gözlemci karşılaştırması, yetersiz adımın gözlemleri, aynı kodlu pakette seçim, düzeltmede çevrim sınırı. Tarayıcıda olup Windows'ta olmayan bilinen iş kalmadı; hesap `Core/Observers.cs`, ortak örnekler `Shared/ek-alanlar.json › Gozlemci` |
| 2026-12-24 | Windows v2.7.5: üst üste kayıt sorusu ve kaydın başlangıç/bitişini düzeltme (tarayıcıda vardı). Kural `Core/StudyRules.cs`'te, iki sürüm aynı örneklerle sınanır |
| 2026-12-24 | v1.15.5 / v2.7.4: yedek sınırı iki yönde aynı, dolu depo açık iletiyle söylenir. Belge `PROJE.md` oldu ve yenilendi |
| 2026-12-23 | v2.7.3: Windows'ta video WebView2 ile oynar |
| 2026-12-21 | Kullanım ölçümü sekmeleri doğru sayar |
| 2026-12-19 | Tempo sınırları, tek pencere |
| 2026-12-14 | Onaylı etüt kararı (C12) |
