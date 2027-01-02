# Kontrol listesi (v1.2.0) — Windows ve tarayıcı

Otomatik kontroller hesaplama ve paket tarafını doğrular. Aşağıdakiler yalnızca Windows'ta, elle doğrulanabilir. Her satırı işaretle; geçmeyen satırı not al.

## 0. Hazırlık
- [ ] GitHub Actions çalışması yeşil: “WPF uygulamasını derle”, “Hesaplama, etüt aktarımı ve eşdeğerlik kontrollerini çalıştır” (çıktıda `Ek kontroller: 58 geçti, 0 kaldı.` ve `Eşdeğerlik kontrolleri: 322/322 geçti.`), “Tarayıcı sürümü” işi yeşil, “Windows x64 taşınabilir paketi oluştur”.
- [ ] Artifacts'tan `VideoZamanEtudu_Windows_x64` indirildi; içteki ZIP temiz bir klasöre çıkarıldı. Klasörde `VideoZamanEtudu.exe`, `_BASLAT_START.txt` ve `demo/` var.
- [ ] (A11) .NET SDK kurulu olmayan, standart (yönetici olmayan) bir Windows hesabında `VideoZamanEtudu.exe` açılıyor. SmartScreen uyarısı çıkarsa not al (imzasız paket; şirket BT süreci).

## 1. Demo etüt (A10, A04)
- [ ] Etütler → **Etüdü içe al…** → `demo/sentetik-depo-etudu.vzetud`. Başlıkta `DEMO-01 · Sentetik depo etüdü` görünüyor.
- [ ] Video bağlı değil mesajı ve beklenen dosya adı görünüyor; Analiz sekmesi açılabiliyor.
- [ ] **Videoyu yeniden seç** → `demo/sentetik-depo-etudu.mp4`. 5. saniyedeki **Tarama** satırına tıklayınca video 00:05.000'e gidiyor.
- [ ] Analiz: Toplama baz/normal/standart 5,333 / 5,867 / 6,902; Seyrek kontrol katkısı 0,863; çevrim geçen süreleri 10/11/12; iş yükleri 12/13/14; Bekleme n=0, dışarıda=1.
- [ ] **Excel'e aktar…** önerilen ad `DEMO-01_analiz.xlsx`. Excel'de 5 sayfa var; ham ölçümlerde 14 satır, Bekleme “Hesaptaki yeri: kayıp”. Sayılar ekranla aynı. Sütunlar başlıkları kesmeden okunuyor. Ayarlar sayfasında video adı, kayıt sayıları ve “Program sürümü 1.2.0” var.

## 2. Ölçüm (A01, A02)
- [ ] Aynı videoyla yeni etüt aç. 2. saniyede **Başla**, oynat, arada 10 sn kadar duraklat, tekrar oynat, 7. saniyede **Ölç** → yaklaşık 5 sn'lik kayıt.
- [ ] Ölçüm açıkken zaman çizgisinde ileri atla → “Konum değişti” mesajı, düğme yeniden **Başla**. **Durdur** yeni satır eklemiyor.
- [ ] Kısayollar: tablo satırına tıkla, sonra Boşluk (oynat/duraklat), Enter (Başla/Ölç), Esc (Durdur). İmleç “İş adımı” kutusundayken Enter ölçüm yapmıyor.
- [ ] Ölçüm açıkken → ve Ctrl+→ ile ince ilerle, sonra Enter: ölçüm kesilmeden kayıt ekleniyor. Başlangıcın gerisine ← ile gidince uyarı çıkıyor.
- [ ] Hız 0,5× ile oynat; 2 sn → 7 sn ölçümü yine ~5 sn.

## 3. Kayıt düzenleme (A03)
- [ ] Ardışık üç adım kaydet, ortadakini sil; diğer iki satırın zamanları aynı. **Aralık başlangıcı al** / **Aralığı ekle** ile yeniden ekle → doğru sıraya geliyor.
- [ ] Aynı adlı iki satıra toplu sınıf uygula; analiz sayıları değişmiyor. Birini "Ölçüm hatası" yap → ham listede ve Excel'de duruyor, analizde “Dışarıda” sütununa geçiyor.
- [ ] (v2.7.5) Ölçülmüş bir kaydın ortasına gidip **Başla** → üç seçenekli soru; “Son kaydın sonuna git” video konumunu taşır, ölçüm başlamaz. Bir kaydı seç, Başlangıç'a “Videodaki konumu al” de, **Kaydı güncelle** → tablo ve analiz yeni süreyi gösterir.

- [ ] (v2.8.0) Etütler → **İki gözlemci karşılaştır…** → "Demo için ikinci gözlemci ölçümü ekle": ilk adımda bitiş farkı 0,7 sn ve "tanım farklı" yazar. Analiz özetinde yetersiz adıma tıkla → gözlemler açılır, **Videoda aç** o ana gider. Bir kaydın çevrimini 99 yap → kabul edilmez.

- [ ] (v2.9.0) İlk açılıştan 8 sn sonra başlığın altında "Haftada bir yeni sürüm var mı diye bakılsın mı?" şeridi; ölçüm bölünmüyor. **Evet, bak** → güncelse şerit kapanır. Üstteki **Güncellemeler** → "En güncel sürümü kullanıyorsunuz (2.9.0)". İnterneti kesip yeniden bas → "denetlenemedi" iletisi, program çalışmaya devam eder.

## 4. Yerel kayıt ve taşıma (A04, A05)
- [ ] Ayarları değiştir (ör. tempo 105), uygulamayı kapat-aç: ölçümler ve ayarlar geri geliyor.
- [ ] Videoyu başka klasöre taşı, etüdü aç: analiz çalışıyor, video yeniden bağlanabiliyor.
- [ ] **Seçili etüdü dışa aktar…** önerilen ad etüt kodu. Dosyayı Not Defteri'nde aç: Türkçe harfler okunur, bilgisayar klasör yolu yok.
- [ ] Aynı paketi iki kez içe al → ikinci seferde üç seçenekli soru; "İkisini de tut" koda "(2)" ekler, "değiştir" satır sayısını artırmaz. İçeriği bozulmuş bir dosya (ör. ilk satırı silinmiş) → hata mesajı, yeni satır yok.

## 5. Silme ve dayanıklılık
- [ ] Açık olan etüdü sil → onay sorusu; sonrasında Etütler ekranına dönülüyor, diğer sekmeler pasif, video dosyası yerinde.
- [ ] (İsteğe bağlı, uygulama kapalıyken) `%LOCALAPPDATA%\VideoZamanEtudu\studies.sqlite` dosyasını yedekle; bir DB aracıyla bir satırın `data` değerini bozuk metne çevir → uygulama açılıyor, “1 etüt kaydı okunamadı” uyarısı çıkıyor. Sonra yedeği geri koy.

## 6. Tarayıcı sürümü (Chrome veya Edge; isteğe bağlı Firefox/Safari)
Otomatik uçtan uca test Chrome'da 48 adımı kapsadı. Kendi bilgisayarında şunları doğrula:
- [ ] Siteden (veya `Web` klasöründe `python -m http.server`) açılıyor; başlıkta “Tarayıcı sürümü”.
- [ ] Sağ üstteki **English** ile arayüz, analiz tablosu (6.902, Insufficient) ve Excel (“Step analysis”) İngilizceye geçiyor; sayfa yenilenince seçim korunuyor; `?lang=tr` Türkçe açıyor.
- [ ] **Demo etüdü aç** tek tıkla DEMO-01'i ve videoyu açıyor; ikinci tıklama yeni kayıt oluşturmuyor.
- [ ] Demo `.vzetud` içe al → video bağlı değil mesajı → **Videoyu yeniden seç** ile mp4 → 5. saniyedeki Tarama satırı videoyu 00:00:05.000'e götürüyor.
- [ ] Bölüm 2'deki ölçüm adımları (Başla/Ölç, duraklatma, atlama, kısayollar, ince konumlama, 0,5×) aynı sonucu veriyor.
- [ ] Excel indirildi, Excel'de açıldı; ekranla aynı sayılar. Ayarlar sayfasında “1.2.0 (tarayıcı)”.
- [ ] Tarayıcıdan dışa aktarılan `.vzetud` masaüstü sürümünde açılıyor; masaüstünden aktarılan da tarayıcıda.
- [ ] Sayfayı kapatıp aç: etütler ve ayarlar duruyor. Chrome/Edge'de video için yalnız izin soruluyor; Firefox/Safari'de video yeniden seçiliyor.
- [ ] Gizli pencerede açınca kapatıldığında etütlerin silineceği bilinmeli (tarayıcı davranışı).

## v2.3: eşzamanlı (iç iş) adım ve pay yöntemi
- [ ] Demo etüdü aç → Tanım: Tarama satırında "Eşzamanlı (iç iş)" işaretli.
- [ ] Analiz → Özet: "Çevrim başına standart süre 14,235 sn", altında "Standart = Normal ÷ (1 − %15,0)" ve "Eşzamanlı iş: 2,588 sn, diğer adımların içinde, eklenmedi".
- [ ] Analiz → Çevrimler: "Eşzamanlı iş (sn)" sütunu 2,000; altında "İş yükü − eşzamanlı iş = ölçülen geçen süre" açıklaması.
- [ ] Analiz ayarları → Tolerans yöntemi "Normal sürenin yüzdesi" seçilince özet 13,915 sn ve formül "× (1 + %15,0)" olur. Yeni açılan etütte bu yöntem seçili gelir.
- [ ] Excel: Özet sayfasında "Eşzamanlı iş" ve "Tolerans yöntemi" satırları, Çevrimler sayfasında "Eşzamanlı iş (sn)" sütunu.

## v2.3: inceleme kalanları (kapsam dışı süre, ilk video adı, demo bilgileri, Türkçe metinler)
- [ ] Sekmeler "1 Etütler · 2 Tanım · 3 Ölçüm · 4 Analiz · 5 İyileştirme"; düğmeler "Yeni etüt başlat", "Seçili etüdü aç". Kaldığınız etüde dönün bağlantısı "siz" diliyle.
- [ ] Demo etüdü aç → Tanım: altı adımın "Bitiş anı / açıklama" alanı dolu (ör. Hazırlık "sipariş etiketi kutuya yapıştırılınca biter"); Etüt bilgileri: Operatör A, Toplama-paketleme masası 1, Gündüz (08:00–16:00), 02.11.2026, Gözlemci A. Etütler listesinde "Toplama-paketleme masası 1 · Operatör A".
- [ ] Analiz → Özet, "Ölçülen sürenin dağılımı" kartı: "VA %61 · SVA %34 · NVA %5", altında "Kayıp (NVA’ya katıldı, standart süreye girmedi): 2,000 sn · Bekleme".
- [ ] İyileştirme → fikirler: Bekleme (NVA) satırında Katkı sütunu "kayıp · 2,000 sn ölçüldü".
- [ ] Excel: Özet sayfasında "Kayıp süre (sn; …)" 2 ve "Kayıp / ölçülen toplam süre (%)"; İyileştirme sayfasında "Kayıp olarak ölçülen (sn)" sütunu.
- [ ] Ölçümsüz yeni etütte **Videoyu yeniden seç** ile adı farklı bir video seç → "beklenenden farklı" sorusu çıkıyor. Evet deyince Etütler listesinde "yeni.mp4 (ilk: eski.mp4)". Etüdü dışa aktarıp içe alınca ilk ad korunuyor; Excel Ayarlar sayfasında "İlk video dosyası".
- [ ] Demo videosunun başlığı "VİDEO İŞ ETÜDÜ / SENTETİK DEPO DEMOSU" (İngilizcede "VIDEO WORK STUDY / SYNTHETIC WAREHOUSE DEMO").

## v2.3.1: onaylı etüt değişince Taslak'a döner (C12)
- [ ] Demo etüdü aç → Analiz: durum "Onaylandı", Onaylayan "M. Yıldız". Ölçüm sekmesindeki not: "Standart süreyi değiştiren ilk değişiklikten önce sorulur…".
- [ ] Ölçüm: bir kaydı seç, yalnız Notunu değiştir → Güncelle: soru **çıkmıyor**, durum Onaylandı kalıyor.
- [ ] Aynı kaydın "Hesaptaki yeri" seçimini değiştir → Güncelle: "Onay kaldırılsın mı?" sorusu, metinde "(kayıp / hata işareti değişti)". **Hayır** → kayıt ve durum değişmedi.
- [ ] Yeniden Güncelle → **Evet**: durum Taslak, Onaylayan ve tarih boş, Ölçüm sekmesindeki onay notu kayboldu. Analiz → Etüt bilgileri → Not alanının sonunda "Onay kaldırıldı: <bugün>, M. Yıldız, neden: kayıp / hata işareti değişti".
- [ ] İkinci bir değişiklikte (ör. kaydı sil) soru yeniden çıkmıyor.
- [ ] Yeniden onayla, Ayarlar → Tolerans % değiştir: "(tolerans değişti)" sorusu; Hayır deyince alan eski değere dönüyor.
- [ ] Excel: Özet sayfasında Not satırında kayıt var, "Onaylayan" satırı yok. Dışa aktar → içe al: not korunuyor, durum Taslak.

## v2.4: sade akış
- [ ] Etütler: yöntem kartlarından "Zaman etüdü" seçili. Dosya seç… ile kendi videonu seç → ad dosya adından geldi; kod boş → **Yeni etüt başlat** → kod E-01 (doluysa sıradaki).
- [ ] Tanım: adım yazmadan **Ölçüme geç** → kırmızı uyarı. İki adım yaz → Ölçüme geç.
- [ ] Ölçüm: yalnız **Oynat** → "ölçüm başlamadı" uyarısı. **Başla** → video oynuyor, düğmede `"…" bitti`. Enter ile iki çevrim ölç; **Ölçümü bitir** yalnız ölçerken görünüyor.
- [ ] Video sesli/uzun dosyada (gerçek telefon videosu) Başla'dan sonra gecikme yok; çizgiyi sürükleyince video duruyor.
- [ ] Analiz: kart "Çevrim başına ortalama süre", kapasite yok. Tolerans boşken **Onayla…** → uyarı. 12 yaz, onayla → "standart süre", "Ön sonuç" satırı ve kapasite.
- [ ] İş örneklemesi: üç hazır kategori; kategoriye basınca başka ana geçiyor; **Son gözlemi geri al** o ana dönüyor. Analiz: 30 gözlemden önce "Henüz az gözlem var", 30'dan sonra "Kaba bakış", hedef en az 100.
- [ ] Demo etüdü aç → standart süre **14,235 sn** (16,824 ise eşzamanlı işareti düşmüştür). Programı kapat, etüdü listeden yeniden aç: sayı aynı, Tanım'da Tarama adımı işaretli.

## v2.5: uzman incelemesi
- [ ] Tanım: "Sınıf, tür… sütunlarını göster" → bir adımın türünü Makine yap. Tempo 110, tolerans 10 ile onayla: o adımın Tempo % sütunu 100, kartta "Makine adımı (…): tempo uygulanmadı".
- [ ] "Hesabı göster" altında "Makine adımına tolerans eklenmedi". Makine payı % kutusuna 5 yaz: yalnız makine adımının standardı artıyor, "Hesabı göster" tablosunda "%5 makine payı".
- [ ] Bir adımın türünü Bekleme yap: Tempo % sütunu 100, kartta "… sn: … iş, … bekleme" ve iki parça toplamı tutuyor.
- [ ] v2.9.0 ile onaylanmış, makine adımlı bir etüdü aç: listede ve Analiz'de "Yeniden onay gerekir · Önceki onay: …"; tempoyu değiştir, Excel al: önceki onay satırları duruyor.
- [ ] Bir çevrimde adımı atla: sonucun üstünde "… tanesinde kaydı yok" satırı ve "Kaç çevrimde bir?" kutusu. Beş çevrimin birinde yapılan iş: "bölünerek hesaplandı" ve "Kaç çevrimde bir?" kutusu; 50 yaz: "sizin yazdığınız: 50 çevrimde bir".
- [ ] Tolerans alanını boşalt: sonucun üstünde "Pay oranı girilmedi", Excel'de Not satırı. 0 yaz: satır kalkıyor.
- [ ] Ölçüm → **+ Başka video ekle** → başka bir operatörün videosu: çevrim numarası kaldığı yerden artıyor, operatör adı isteniyor. İki çevrim ölç.
- [ ] Kayıtlar'da ilk videonun kaydına tıkla: oynatıcı ilk videoya geçip o ana gidiyor. Programı kapat, etüdü yeniden aç: iki video da sorulmadan açılıyor.
- [ ] Analiz: "2 video, 2 operatör" ve "Videolara göre çevrim" kartı. Excel ham ölçümlerde Video sütunu.
- [ ] "Oranı bilmiyorum…": kişisel ihtiyaca 5 yaz, ayakta; "Yük payı ekle" listesini aç, 20 libre (9,07 kg) seç → %14. **Bu oranı yaz** → alanlar doluyor, sonuç hâlâ onay bekliyor.
- [ ] Bir kaydı "Ölçüm hatası", birini "Kayıp", birini "Süresi güvenilmez" yap: kayıp NVA payında, öteki ikisi ayrı satırda; güvenilmez kayıtlı adımın (×n) değeri düşmüyor, hatalınınki düşüyor.


## v2.5.3: yöntem uygunluğu
- [ ] Demo etüdü: Özet 13,915 sn ve "Standart = Normal × (1 + %15"; dağılım kartı "VA %71 · SVA %23 · NVA %6" ve altında "Eşzamanlı iş 6,000 sn".
- [ ] Gelişmiş › Tolerans yöntemi "Vardiyanın yüzdesi" seç, sonra "Oranı bilmiyorum…" › **Bu oranı yaz**: soru çıkıyor; **Hayır** → hiçbir şey değişmiyor; **Evet** → yöntem "Normal sürenin yüzdesi", oran yazılıyor.
- [ ] Tempo 1000 yaz: kabul ediliyor, altında 50–150 ve 300 uyarısı; 110'a dönünce uyarı kayboluyor.
- [ ] Baz süre yöntemi üç seçenekli: ortalama · en düşük tekrar eden (Toyota) · en sık görülen (mod). Tekrar yönteminde Yeterlilik "(ortalamaya göre)".
- [ ] Makine adımlı etütte takt ver: takt kartı "Operatör işi … (makine adımları hariç)" ve makine satırı; Hat dengelemede makine adımı çubukta yok, özet satırında yazıyor.

## v2.6.1: ILO pay önerisi

- [ ] Analiz › Tempo ve tolerans › **Oranı bilmiyorum**: en üstte "Kişisel ihtiyaç payı" (%5 / %7), altında Bedensel, Ortam, Zihinsel (dikkat, tekdüzelik) başlıkları; her sorunun altında depodan örnek. Etiketlerde cinsiyet geçmiyor. Zihinsel yük ve usandırıcılık sorusu yok; en altta "kendi tolerans (ya da tempo) değerinize ekleyin" notu.
- [ ] %7 + Ayakta → "Öneri: %15 = kişisel ihtiyaç 7 + yorgunluk 8"; kalem listesinde "İş yapılırken duruş: Ayakta: %4".
- [ ] %5, Ayakta, 8 kg → %14; %7 seçilince %18 ve "Yük payı tablonun birinci sütunundan alındı" notu.
- [ ] %7 ve 25 kg → "yük satırları 20 kg’da biter" uyarısı.
- [ ] **Bu oranı yaz** → Excel Özet'te "ILO önerisi · …" satırları (kalemlerin toplamı tolerans). Yorgunluk kalemini elle değiştirince satırlar Excel'den kalkar.
- [ ] v2.5.3 ile kaydedilmiş bir etüdü aç: tolerans, kalemler ve standart süre aynı.

## Sonuç
| Kriter | Durum (Geçti / Kaldı / Doğrulanmadı) | Not |
|---|---|---|
| A01 | | |
| A02 | | |
| A03 | | |
| A04 | | |
| A05 | | |
| A10 (Excel) | | |
| A11 | | |
| Kısayol / hız / silme | | |
| Tarayıcı sürümü | | |
