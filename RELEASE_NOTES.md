# Yayınlanmadı (tarayıcı)

- **Yedek ve dışa aktarma güncel:** başka sekmede yapılan ölçümler "Tümünü yedekle" ve "Seçili etüdü dışa aktar" dosyasına girer. Önceden açılıştaki liste yedekleniyor, yine de "yedeklendi" deniyordu. Aynı etüt iki sekmede de değiştiyse yedekte iki hâli de bulunur (bu sekmedeki kodunun sonuna (2) alır).
- **Başka sekmede silinen etüt sessizce geri gelmez:** ölçüm yapılınca silindiği söylenir; etüdü kapatmak ya da bu sekmedeki hâliyle yeniden kaydetmek size kalır.
- **Çift tık tek etüt açar:** "Yeni etüt başlat" düğmesine hızlı çift tıklanınca aynı kodla iki etüt oluşuyordu.
- **Excel'de "Pay (%)" tek anlama gelir (Windows da):** Özet sayfasında adımın toplamdaki payı, Hesap sayfasında toleranstı. Hesap sayfası, hesap tablosu ve ayar artık "Tolerans" yazar; sayılar değişmez.

# v1.16.0 (tarayıcı) · v2.11.0 (Windows) · Video İş Etüdü — sahaya uyan hesap kuralları

30 Aralık 2026.

**Saha kararları: bazı kayıtlı etütlerin sonucu değişir (iki sürüm).** Değişen etüt açılınca üstte tek satır: önceki süre, şimdiki süre ve her nedenin kaç saniye değiştirdiği. Dosyalar olduğu gibi açılır, hiçbir kayıt silinmez.

- **Tek çevrimlik etüt:** üç etiket kaydı üç kez yapılmış sayılır (4 sn alma + 3 × 2 sn: 6 yerine 10 sn). Sonucun üstünde "Etiketle: tek çevrimde 3 kez ölçüldü, 3 kez yapılmış sayıldı" yazar; aynı işi yalnız örnek için ölçtüyseniz yanındaki "Çevrimde kaç kez?" kutusuna 1 yazın, sonuç 6 sn olur.
- **Beklemeye tempo ve dinlenme payı uygulanmaz**, işin payı aynı kalır; bekleme sonuçta ayrı yazılır: "40 sn: 30 iş, 10 bekleme". Tempo %110, pay %10 ile 10 sn bekleme 12,1 yerine 10 sn.
- **Makineye dinlenme payı eklenmez.** Yükleme 10 + pres 40 + boşaltma 10, tempo %110, pay %10: 68,2 yerine 64,2 sn; 42 sn taktta yanlış alarm kalktı. Gerekirse ayrı "Makine payı %" yazılır, varsayılan 0.
- **Az çevrimde görülen iş** görüldüğü çevrimlere bölünür: 10 sn iş + 5 çevrimin 1'inde 120 sn hazırlık: 130 yerine 34 sn. Sonucun üstünde hangi hesabın uygulandığı ve "Kaç çevrimde bir?" kutusu var; yazdığınız sayı her zaman üstündür. Çevrimlerin yarısından fazlasında görülen adım bölünmez; eksik kayıt sayısı yazılır, yanında aynı kutu çıkar. **Düzenli iki çevrimde bir yapılan iş** (var, yok, var, yok) ayrıca bölünür: 6 çevrim, 10 sn iş + iki çevrimde bir 20 sn kontrol: 30 yerine 20 sn. Tek videoda en az 4 çevrim, birden çok videoda her birinde sıra tutmalı ve videolardan en az biri 3 çevrim olmalı. Daha kısa çekimde ya da sırası bozulan işte sıklığı kutuya siz yazın.
- **Pay oranını siz yazarsınız.** Boşsa süre paysız hesaplanır ve sonucun üstünde, Excel'de ve yazdırmada hatırlatılır; iş engellenmez. Payınız yoksa 0 yazın. "Oranı bilmiyorum" yardımında %5 / %7 seçimi kalktı, kişisel ihtiyaç oranını siz yazarsınız; eski etütlerin sonucu değişmez.
- **"Hesabı göster":** her adımın ölçülen süresi, temposu, payı, tekrarı ve katkısı tek tabloda; Excel'de "Hesap" sayfası.
- **Yük payı isteğe bağlı:** kg kutusu yerine kaynağı yazılı tablo; varsayılan kapalı. Eski etütteki cevap ve oran korunur.
- Tempo kutusunun altında sabit açıklama. İş örneklemesinde 30 gözlem "kaba bakış", ilk hedef 100; ± payı oranın yanında.
- **Onaylı etüdün sayısı değiştiyse "Onaylandı" kalmaz:** durum "Yeniden onay gerekir" olur. Önceki onaylayan, tarih ve onaylı süre ekranda ve Excel'de durur, etüt değişse de silinmez. Sayısı değişmeyen onaylı etüt aynen kalır.
- **Kısa ekran ve kâğıt:** "Yetersiz" kartı ilk üç adımı yazar, gerisi düğmeyle açılır. Kâğıtta boş sıklık kutusu çıkmaz. Excel'de "Her N çevrimde" 3,5 artık sayıdır.
- **Bir kaydı unutulmuş etütte yarım son çevrim yine tanınıyor.**
- **Sınırı: kısa etütte unutulan kayıt.** Bölme kuralı, unutulan kaydı seyrek iş sanabilir ve süre eksik çıkar. Denemede kayıtların %1 / %5 / %20'si unutulunca yanlış çıkan etüt: 4 çevrimde %1,4 / %6,2 / %19; sonuncusu yarım 5 çevrimde %1,1 / %6,8 / %24. 10 çevrimde %5 unutmada %0,1. Sonucun üstündeki satıra bakın; iş her çevrimde yapılıyorsa "Kaç çevrimde bir?" kutusuna 1 yazın.
- Paket: isteğe bağlı `StepTimes`, `Settings.MachineRate`, `Settings.AllowanceEntered` ve `PriorApproval`.
- **Paylaşan herkes yeni sürümü kullansın.** Eski sürüm yeni paketi açar ama eski kuralla başka sayı gösterir; orada kaydedilen dosyada elle yazılan "Çevrimde kaç kez", makine payı ve önceki onay kaydı **kaybolur**, eski sürüm bunu söyleyemez. Aynı kodlu etüdünüz kayıtlıysa yeni sürüm içe alırken uyarır; kayıtlı değilse anlayamaz.

- Hesap adımları tablosunda, makineden uzun süren iç işin toplama eklenen kısmı artık kendi satırında; satırlar toplamı tutar.

Testler: `Web/tests/v33.test.mjs`, `Web/tests/v34.test.mjs`, `Checks/ExtraChecks.cs` ("saha:").

# v1.15.6 (tarayıcı) · v2.10.0 (Windows) · Video İş Etüdü — standart süre düzeltmeleri

30 Aralık 2026. Üç durumda standart süre kısa çıkıyordu; düzeldi. Eski etüdünüzü açınca sonuç değişirse program söyler.

- **Yeni işaret: "Süresi güvenilmez" (iki sürüm).** İş yapıldı ama süre yanlış ölçüldüyse kaydın süresi ortalamadan çıkar, adımın çevrimdeki tekrarı sayılmaya devam eder. Kolide üç etiketin birini "ölçüm hatası" işaretlemek tekrarı da düşürüyor, standart süre eksik çıkıyordu (10 sn yerine 8 sn). "Aykırıları hesaptan çıkar" düğmesi uzun kayda bu işareti, yanlış basılmış görünen kısa kayda "Ölçüm hatası" verir, ne yapacağını önceden yazar ve geri alınabilir.
- "Ölçüm hatası" eski anlamını korur ve etiketi bunu açıkça yazar: "yanlış basıldı, hiç sayılmaz". "Kayıp" değişmedi. **Kayıtlı etütlerin sonucu değişmez.**
- Adımın bir çevrimdeki bütün kayıtları güvenilmezse ve o çevrim yarım kalmış olabilirse sayı öteki çevrimlerden gelir; onlar da farklıysa "çevrimdeki tekrar sayısı kesin değil" notu çevrim numarasıyla yazılır: Özet'te toplam sürenin kartında, adım tablosunun altında ve Excel'de.
- Paket: kayıtta isteğe bağlı `Unreliable` alanı. Eski sürüm yeni paketi açar, bu kaydı "ölçüm hatası" gösterir.
- **Video tekrarlanan işin ortasında bitince standart süre kısalmıyor (iki sürüm).** Üç etiketten biri yapıştırılmışken biten çekimde o yarım çevrim tekrar sayısını düşürüyordu; denenen etütlerde sonuç %3-9 kısaydı.
- **"Gereken gözlem" az ölçümde eksik yazılıyordu (iki sürüm).** Örnek: 4 yazıyordu, hedef hata için 6 gerekiyor.
- **Eski etüdü açınca sonuç değiştiyse söylenir.** Üstte tek satır: önceki süre, şimdiki süre ve nedeni. Fark yoksa görünmez. Paket tarih taşımadığı için paketten açılan eski etütte sayı yazılmaz, yalnız "değişmiş olabilir" denir.
- Adım adı yazılmamış ölçüm içeren paket artık reddedilir; ölçüm "Adım" adıyla hesaba giriyordu.
- **Makine çalışırken yapılan iş makineden uzun sürerse çevrime giriyor (iki sürüm).** Eşzamanlı iş hiç eklenmiyordu; operatörün işi makineden uzunsa standart süre kısa çıkıyordu (iki kitap sorusunda %4,7 ve %6,6). Artık makine adımının payı ile içindeki işlerin toplam payından büyük olanı sayılır, aşan süre Özet'te ve Excel'de ayrı satırda yazar. İçteki iş makineden kısaysa sonuç aynıdır. Eski etütte sonuç değiştiyse açılışta söylenir.
- Sürekli kontrol: her PR'da 458 altın soru yayındaki sürümle yarışır, beklenen sonuç bağımsız hesaptan gelir (`Web/tests/altin/BENI-OKU.md`). Programı değiştirmez.

Testler: `Web/tests/v30.test.mjs`, `Web/tests/v32.test.mjs`, `Web/tests/v33.test.mjs`, `Checks/ExtraChecks.cs`; ortak örnekler (`Shared/esdeger-ornekler.json`) değişmeden geçer.

# v1.15.5 (tarayıcı) · v2.9.0 (Windows) · Video İş Etüdü — yeni sürüm haberi

24 Aralık 2026. Tarayıcı sürümü değişmedi.

- **Yeni sürüm çıkınca haberiniz olur.** Program açılınca başlığın altındaki şerit "Haftada bir yeni sürüm var mı diye bakılsın mı?" diye sorar. "Evet" derseniz haftada bir bakar; yeni sürüm varsa aynı şeritte yazar: indirme sayfasını aç, daha sonra ya da bu sürümü atla. Pencere açılmaz, ölçüm bölünmez.
- **İzin vermeden internete bağlanmaz.** İzinle GitHub'dan yalnız son sürümün numarası okunur; etüt, video ve kullanım bilgisi gönderilmez. Program kendini değiştirmez.
- **Üstteki "Güncellemeler" düğmesi** istediğiniz an bakar, haftalık denetimi açar ya da kapatır. Kurum `guncelleme.json` ile tümünü kaldırabilir (KURULUM.md bölüm 4).

Testler: kurallar `Checks/Program.cs`, şerit iki dilde `Desktop/SelfTest.cs › UpdateBar`.

# v1.15.5 (tarayıcı) · v2.8.0 (Windows) · Video İş Etüdü — Windows sürümü tarayıcıyla eşit

24 Aralık 2026. Tarayıcı sürümü değişmedi.

- **İki gözlemci karşılaştırması Windows'ta da var.** Aynı videoyu iki kişi ölçer; program adım adım başlangıç, bitiş ve süre farkını yazar, farkın tanımdan mı ölçümden mi geldiğini gösterir. Etütler sekmesinde "İki gözlemci karşılaştır…"; denemek için hazır ikinci ölçüm eklenebilir.
- **"Neden bu kadar gözlem gerekir?"** Analiz özetinde yetersiz adıma basınca o adımın bütün gözlemleri açılır; seçilen gözleme videoda gidilir.
- **Aynı kodlu etüt içe alınırken soruluyor.** Windows sessizce ikinci bir etüt ekliyordu. Şimdi: ikisini de tut (koda sıra no eklenir), kayıtlı etüdü değiştir ya da vazgeç.
- **Kayıt düzeltirken uzak çevrim numarası alınmıyor.** Yanlışlıkla yazılan 99, tek kayıtlık ayrı bir çevrim açıyordu; tek tek ve toplu düzeltmede en büyük çevrimin bir fazlası sınırdır.

Testler: ortak örnekler `Shared/ek-alanlar.json › Gozlemci` (tarayıcı üretir, `Checks/V2Checks.cs` aynı sonucu bulur), arayüz öz-denemesi `Desktop/SelfTest.cs › Parity`.

# v1.15.5 (tarayıcı) · v2.7.5 (Windows) · Video İş Etüdü — üst üste kayıt uyarısı Windows'ta da var

24 Aralık 2026. Tarayıcı sürümü değişmedi.

- **Ölçülmüş bir kaydın içinden başlayınca Windows da soruyor.** Tarayıcı "aynı süre iki kez sayılır" diye uyarıyordu, Windows sessizce ikinci kaydı ekliyordu. Üç seçenek var: yine de buradan başla, son kaydın sonuna git, vazgeç. Ölçüm sonraki kaydın içine uzarsa ve "Aralığı ekle" kullanılırken de sorulur. Eşzamanlı (iç iş) adımlar bu denetime girmez.
- **Kaydın başlangıcı ve bitişi Windows'ta düzeltiliyor.** Yanlış basılan kayıt silinip baştan ölçülmüyor: seçili kayıtta Başlangıç ve Bitiş yazılır ya da "Videodaki konumu al" ile doldurulur. Onaylı etütte değişiklik önce sorulur. Alçak pencerede düzenleyicinin alanları kendi içinde kayar, kayıt tablosu görünür kalır.
- README'deki sürüm farkları listesi iki sürümün metinleri karşılaştırılarak yenilendi.

Testler: ortak örnekler `Shared/ek-alanlar.json › Kayit` (`Checks/V2Checks.cs`, `Web/tests/v2-ortak.test.mjs`), arayüz öz-denemesi `Desktop/SelfTest.cs › Overlap`.

# v1.15.5 (tarayıcı) · v2.7.4 (Windows) · Video İş Etüdü — alınan her yedek geri açılır

24 Aralık 2026.

- **Binden çok etüdün yedeği geri açılıyor (iki sürüm).** Yedek alırken sınır yoktu, açarken 1.000'di: 1.001 etütlük yedek alınıyor ama "çok fazla dosya var" diye reddediliyordu. Sınır iki yönde de 10.000; aşılırsa yedek alınırken söylenir.
- **Depo dolunca ne olduğu ve ne yapılacağı yazıyor (tarayıcı).** Eskiden tarayıcının teknik cümlesi çıkıyordu. Şimdi "Kayıt saklanamadı" penceresinde **Şimdi yedek al** düğmesi var; yedek, ekrandaki son hâli içerir.
- **Bazı yazma hataları hiç görünmüyordu, düzeldi (tarayıcı).** Tarayıcı deponun dolduğunu çoğu zaman yazma bittikten sonra bildirir; program bunu beklemiyor, kaydı yazılmış sayıyordu.
- README'deki elle yazılmış sürüm karşılaştırması kalktı; numaralar DURUM.md'de.

Testler: `Web/tests/v31.test.mjs`, `Web/tests/e2e_chrome.py`, `Checks/V2Checks.cs`.

# v1.15.4 (tarayıcı) · v2.7.3 (Windows) · Video İş Etüdü — video her bilgisayarda açılır

23 Aralık 2026.

- **Video açılmıyordu, düzeldi.** Windows Media Player'ın hiç kurulmadığı ya da ilk açılışının tamamlanmadığı bilgisayarda video açılmıyor, program "Video açılıyor…" yazısında kalıyordu. Video artık Windows 10/11 ile gelen tarayıcı bileşeniyle (WebView2) oynatılır; bileşen yoksa ya da dosyayı tanımıyorsa eski yol denenir.
- **Açılamayan video söylenir.** 12 saniyede sonuç gelmezse öteki yol denenir, o da olmazsa nedeniyle birlikte "Video açılamadı" yazar.
- v2.7.2'deki "yazılımsal çizim" denemesi kaldırıldı: neden ekran kartı değildi.
- **İlk çevrim bitmeden "1 tam çevrim ölçtünüz" yazmıyor (iki sürüm):** Üç adımın ilki bitince çevrim tam sayılıyordu.

Testler: `Web/tests/tam-cevrim.test.mjs`, `Desktop/SelfTest.cs` › `TestPlayer` (konum, hız, duraklatma, bozuk dosya, adım kareleri; TR/EN, Windows CI).

# v1.15.3 (tarayıcı) · v2.7.2 (Windows) · Video İş Etüdü — İngilizce kullanım düzeltmeleri

22 Aralık 2026.

- **Adım adları İngilizcede de eşleşir:** "PICKING" ile "Picking" önce/sonra ve gözlemci karşılaştırmasında iki ayrı adım sayılıyordu; artık aynı adımdır.
- **İki türlü okunabilen sayı kabul edilmez:** İngilizcede "1,250" (Türkçede "1.250") sessizce 1,25 okunuyordu; uygulama artık hangisi olduğunu sorar.

# v1.15.2 (tarayıcı) · v2.7.1 (Windows) · Video İş Etüdü — Windows paketi tarayıcıyla eşitlendi

22 Aralık 2026. Windows'un v2.5.2'den sonraki ilk paketi; v2.5.3, v2.6.1 ve v2.7.0 ayrıca yayımlanmamıştı, hepsi bunun içinde. **v2.5.2 kullanıyorsan güncelle:** makine süresi gereken operatör sayısını olduğundan fazla gösteriyordu.

- **Gereken operatör ve istasyon yalnız operatörün işiyle hesaplanır.** Türü "Makine" olan adım taktla ayrıca karşılaştırılır.
- **Baz süre için üç seçenek:** ortalama, en düşük tekrar eden süre, en sık görülen süre. Eski etütler kaydedildikleri kuralla açılır, standart süreleri değişmez.
- **ILO tolerans önerisi:** kişisel ihtiyaç (%5 ya da %7) sorusu, üç başlık, kalem kalem sonuç. Oran doğru tabana, normal süreye göre yazılır.
- **Tempo %10–%300 dışında reddedilir;** pay %40'ı geçince uyarı çıkar.
- **Program tek pencerede açılır:** iki pencere aynı etüdü birbirinin üstüne yazamaz.
- **Demo gerçek bir iş videosuyla açılır** (paket etiketleme).

Ayrıntılar aşağıdaki sürüm bölümlerindedir.

# v1.15.2 (tarayıcı) · Video İş Etüdü — geri bildirim şablonu

20 Aralık 2026. Windows sürümü değişmedi (v2.7.1).

- Ortak `geri-bildirim.js` sürüm 4 (üst çubuk yer tutucusu tanır; uygulama kendi "Geri bildirim ver" düğmesini kullandığı için görünen değişiklik yok); önbellek adı `vze-1.15.2`.

# v1.15.1 (tarayıcı) · v2.7.1 (Windows) · Video İş Etüdü — gerçek videolu demo

20 Aralık 2026. Demo artık animasyon değil, gerçek bir iş videosu.

- **Demo gerçek bir iş videosuyla açılır.** "Demo etüdü aç" ve "Hazır sonucu gör" bir tekstil fabrikasında paket etiketleme işini (Pexels videosu, 19 sn) adımları ve çevrimleri işaretlenmiş olarak açar: çevrim başına standart süre 9,258 sn, VA %22. İki çevrim olduğu için uygulama yeterliliğin eksik olduğunu da gösterir. İngilizce arayüzde aynı video İngilizce adımlarla açılır; Windows sürümü de aynı demoyu açar.
- **Sentetik depo etüdü test fikstürü oldu.** Hesap denetimleri onun bilinen sonuçlarını kullanmaya devam eder; tarayıcıda `?demo=sentetik` ile açılır.

Testler: `Web/tests/demo-gercek.test.mjs`, `Web/tests/e2e_chrome.py` (gerçek demo TR/EN), `Desktop/SelfTest.cs`.

# v1.15.0 (tarayıcı) · v2.7.0 (Windows) · Video İş Etüdü — kullanıcı kararları

Tur 2'den sonra verilen kararlar (19 Aralık 2026). İki sürüm aynı kuralları uygular.

- **Tempo %10–%300 dışında reddedilir.** Genel tempo, adım temposu ve kayıt temposu ekranda, içe alınan etüt paketinde ve Windows'ta aynı sınırla denetlenir; %300 üstü ya da %10 altı tempo hiçbir ölçümde olamaz. 50–150 dışındaki tempo eskisi gibi kabul edilir ve uyarılır.
- **Pay %40'ın üstündeyse uyarı.** "Tolerans %51 olağan dışı yüksek" uyarısı Analiz'de tolerans alanının altında ve yeterlilik kartında çıkar (Windows'ta tempo uyarısı satırında). Hesap değişmez; uyarı 15 yerine 51 gibi yazım hatasını yakalar.
- **Windows tek pencerede açılır.** Program ikinci kez açılınca yeni pencere açmaz, açık pencereyi öne getirir; iki pencere aynı etüdü açıp birbirinin kaydını ezemez.
- **Telefonda grafikler taşmaz.** 360 px genişlikte Analiz grafikleri ekrandan 14 px taşıyordu; "Her N çevrimde" alanı 6 haneyle sınırlı.
- **Ortak ekran testi her PR'da.** `Web/tests/ekran/ekran.json` (14 ekran TR/EN telefon ve bilgisayar düzeni, TR/EN sayı eşitliği, tempo sınırları, boş yeni etüt, Excel raporu) `windows.yml` › `web-e2e` işinde koşar.

Testler: `Web/tests/kararlar.test.mjs`, `Checks/V2Checks.cs`, `Checks/ExtraChecks.cs`, `windows.yml` › "Tek pencere" adımı.

# v1.14.3 (tarayıcı) · Video İş Etüdü — bozulmayan Excel raporu

Tur 2 testinde (19 Aralık 2026) bulunan. Windows sürümü değişmedi (v2.6.1).

- **Excel raporu olamayacak değerde bozuk açılmaz.** Paketteki ya da elle yazılan tempo 1e308 gibi bir değer sonsuz süre üretince Excel'e `Infinity` sayısı yazılıyor, dosya "onarılsın mı" diye açılıyordu. Sonlu olmayan sonuç artık boş hücre olur.

Testler: `Web/tests/tur2.test.mjs`, `npm test`.

# v1.14.2 (tarayıcı) · Video İş Etüdü — iki sekmede aynı etüt

Gece ön testinde (18 Aralık 2026) bulunanlar. Windows sürümü değişmedi (v2.6.1); masaüstü metin dosyasına yalnız tarayıcının yeni iletileri eklendi.

- **İki sekmede aynı etüt artık birbirini silmez.** Uygulama açılınca son etüde döndüğü için aynı etüt iki sekmede kolayca açık kalıyordu; son kaydeden sekme ötekinin kayıtlarını ve değişikliklerini sessizce siliyordu. Artık kayıt, etüt bu sekme açıldıktan sonra başka yerde kaydedildiyse üzerine yazmaz ve sorar: "Son hâli aç" ya da bilerek "Bu sekmedekini kaydet".
- **Uzun adım adı ölçüm ekranını taşırmaz.** Boşluksuz uzun adım adı "Sıradaki kayıt" kutusunu ekranın binlerce piksel dışına itiyordu; artık satıra sarılır.
- **Uçtan uca tarayıcı testi her PR'da koşar.** `Web/tests/e2e_chrome.py` hata defterinde birkaç kaydın koruması olarak anılıyordu ama hiçbir iş akışında koşmuyordu; `windows.yml` › `web-e2e` işine eklendi.

Testler: `Web/tests/e2e_chrome.py` (iki sekme denetimleri), `npm test`.

# v2.6.1 (Windows) · v1.14.1 (tarayıcı) · Video İş Etüdü — ILO pay önerisi

Yöntem uygunluğu denetiminden sonra verilen kararlarla (17 Aralık 2026) "Oranı bilmiyorum" kutusu yenilendi. İki sürüm aynı. `.vzetud` paketine isteğe bağlı bir alan eklendi: `AllowanceAnswers`. (v1.14.0 / v2.6.0 yayımlanmadı; o ara sürümdeki zihinsel yük ve usandırıcılık soruları kullanıcı kararıyla v1.14.1 / v2.6.1'de kaldırıldı.)

- **Kişisel ihtiyaç payı sorusu (%5 ya da %7).** Kaynak tablonun iki sütunu vardır; soru sütunu seçer, cinsiyet sormaz ve saklamaz. İkinci sütunda ayakta ve eğilerek çalışma payı daha yüksektir. Örnek: ayakta iş, ikinci sütun **%15** (önce her durumda %11).
- **Üç başlık ve depo örnekleri.** Sorular Bedensel (duruş, yük), Ortam (ışık, gürültü) ve Zihinsel (dikkat, tekdüzelik) başlıklarında; her birinin altında depodan kısa örnek var. Sonuç kalem kalem yazılır; "Bu oranı yaz" ile yazılan öneri Excel'de de her kalem ayrı satırda görünür.
- **Zihinsel yük ve usandırıcılık soru değil.** Kutunun altındaki kısa not, gerekiyorsa bunları kendi tolerans (ya da tempo) değerinize eklemenizi söyler. Örnek: tekrarlı depo toplama (ayakta, 8 kg) %14; ikinci sütunda %18.
- **Kayıtlı etütler değişmez.** Öneri yalnız siz "Bu oranı yaz" deyince toleransı değiştirir. Cevaplarında zihinsel yük ya da usandırıcılık olan bir paket hata vermeden açılır; bu iki alan yok sayılır, tolerans ve standart süre aynı kalır.
- **Sınır:** tablonun ikinci sütunundaki yük değerleri kaynaklarda doğrulanamadı; bu sütunda yük payı birinci sütundan alınır ve ekranda yazar.

Testler: `Web/tests/v28.test.mjs`, `Shared/ek-alanlar.json` › `PayOnerisi` ile `Checks/V2Checks.cs`, `Web/tests/e2e_chrome.py`, Windows öz-denemesi.

# v2.5.3 (Windows) · v1.13.4 (tarayıcı) · Video İş Etüdü — yöntem uygunluğu (kaynağa göre düzeltmeler)

Yöntem uygunluğu denetiminde (17 Aralık 2026) her formül kaynağıyla karşılaştırıldı. İki sürüm aynı düzeltmeleri taşır. `.vzetud` paketine isteğe bağlı bir alan eklendi: ayarlarda `RepeatedRule`.

- **Gereken operatör ve istasyon yalnız operatörün işiyle hesaplanır** (Rother ve Harris, *Creating Continuous Flow*). Türü "Makine" olan adımın süresi takt doluluğuna, gereken operatöre, istasyon yüküne ve en az istasyon sayısına girmez; makine taktla ayrıca karşılaştırılır ("Makine Pres: 46 sn, taktı aşıyor; operatör eklemek bunu çözmez"). Örnek: Yükle 10 + Pres 40 (makine) + Boşalt 10 sn, takt 30 → artık 1 operatör (önce 3). Çevrim başına standart süre değişmez. **Hesap değişikliği:** makine adımı olan eski etütlerde takt ve dengeleme sonuçları değişir; standart süreleri değişmez.
- **"En düşük tekrar eden süre" eklendi** (Toyota tanımı: en az iki kez görülen en kısa süre). Örnek: 10, 10, 12, 12, 12, 13 → 10 sn. Eski kural (en kalabalık grup, 12 sn) **"En sık görülen süre (mod)"** adıyla kalır; bu sürümden önce kaydedilmiş etütler o kuralla açılır, standart süreleri değişmez. Ayarda üç seçenek var.
- **ILO tolerans önerisi doğru tabanla yazılır.** ILO payları normal sürenin yüzdesidir: × (1 + p). Etüt ÷ (1 − p) ile hesaplıyorsa öneri kutusu bunu söyler ve "Bu oranı yaz" önce pay yöntemini değiştirmeyi sorar; hayır derseniz hiçbir şey değişmez. Demo etüdü artık × (1 + p) ile gelir: çevrim başına 13,915 sn (önce 14,235 sn).
- **Sınıf payları aynı anı iki kez saymaz.** Eşzamanlı adımın ev sahibinin içine düşen süresi bir kez sayılır, ne kadar olduğu kartın altında yazar. Demo: VA %71 · SVA %23 · NVA %6 (önce 61 · 34 · 5).
- **Tempo uyarısı:** 50–150 dışındaki tempo (Niebel ve Freivalds) kabul edilir ama uyarılır; genel tempo 300'ü aşarsa yazım hatası olabileceği de söylenir.
- **Yeterlilik etiketi:** baz tekrar eden süreyse "Yeterli (ortalamaya göre)" yazar; hesap ortalamanın güven aralığıdır.
- **ILO önerisinin sınırı ekranda:** değerler tablonun erkek sütunudur; zihinsel yük ve usandırıcılık etmenleri öneride yoktur.

Testler: `Web/tests/v27.test.mjs` (rapordaki sayılı örnekler), `Shared/ek-alanlar.json` › `Yontem` ile `Checks/V2Checks.cs` (aynı sayılar C#'ta), `Web/tests/e2e_chrome.py`, Windows öz-denemesi.

# v2.5.2 (Windows, değişmedi) · v1.13.3 (tarayıcı) · Video İş Etüdü — açılamayan video hemen söylenir

- **Düzeltme:** Boş, bozuk ya da tarayıcının açamadığı bir video seçilince uyarı ancak etüt oluşturulduktan sonra çıkıyordu. Artık seçildiği anda yazar.
- **Düzeltme:** Telefonda ölçüm ekranındaki zaman çizgisi 4 piksel yana taşmıyor.

Windows sürümü değişmedi (v2.5.2). Testler: `Web/tests/e2e_chrome.py`, `Web/tests/ekran/hoyrat.py`.

# v2.5.2 (Windows) · v1.13.2 (tarayıcı) · Video İş Etüdü — paylar 100 eder

- **Düzeltme:** Hat dengelemede denge verimi ve kaybı, Analiz'de VA / SVA / NVA payları ayrı ayrı yuvarlandığı için toplamı 100,1 ya da 101 görünebiliyordu. Artık ekrandaki paylar her zaman 100 eder. Yalnız gösterim değişti: hesaplar, Excel ve `.vzetud` paketi aynı.

Testler: `Web/tests/v26.test.mjs`, `Web/tests/e2e_chrome.py`, `Checks/V2Checks.cs`, Windows öz-denemesi.

# v2.5.1 (Windows) · v1.13.1 (tarayıcı) · Video İş Etüdü — listede iş örneklemesi

- **Düzeltme:** İş örneklemesi etütleri listede gözlem sayısı ne olursa olsun "0" ve "Ölçüm yok" görünüyordu. Artık gözlem sayısı ve hedefe kalan gözlem ("310 gözlem daha gerekli") yazar. Hesaplar ve `.vzetud` paketi değişmedi.

Testler: `Web/tests/v26.test.mjs`, `Web/tests/e2e_chrome.py`, `Checks/V2Checks.cs`, Windows öz-denemesi.

# v2.5.0 (Windows) · v1.13.0 (tarayıcı) · Video İş Etüdü — uzman incelemesi

İki sürüm aynı hesabı yapar. `.vzetud` paketine isteğe bağlı alanlar eklendi: kayıtta `Loss`, ayarlarda `MachineAllowance`, etütte `ExtraVideos`.

- **Makine adımı:** Türü "Makine" olan adıma genel tempo uygulanmaz (makinenin hızı operatöre bağlı değildir). Adıma özel tempo girilirse o geçerlidir. Tolerans varsayılan olarak eklenir; "Makine adımlarına da tolerans ekle" kapatılabilir. **Hesap değişikliği:** makine adımı olan ve temposu 100'den farklı eski etütlerin standart süresi de değişir.
- **Sonuç neyi kapsıyor:** Yeterlilik kartı kaç video ve kaç operatörden geldiğini yazar; tek operatörde ekip standardı için başka operatör ölçülmesini önerir.
- **Bir etütte birden çok video:** Ölçüm › "+ Başka video ekle" (en çok 20). Her videonun operatörü yazılır, çevrimler tek sonuçta birleşir, "Videolara göre çevrim" kartı farkı gösterir. Excel'de video sütunu ve videoya göre konum.
- **Önerilen çevrim sayısı işin süresine göre:** General Electric (Erie Works) Time Study Manual tablosu. Alt sınır 10 (kararlı işte 5) kalır; çok uzun işlerde tablonun önerdiği daha küçük sayı yeterlidir.
- **Tolerans önerisi:** "Oranı bilmiyorum" altında birkaç soru; ILO'nun önerdiği paylarla (Niebel ve Freivalds'ta yayımlanan tablo) başlangıç oranı yazar. Onayı yine kullanıcı verir. Sıcak/nemli ortam ve kaçınılmaz gecikme dahil değildir.
- **"Kapsam dışı" ikiye ayrıldı:** *Kayıp* (gerçekten yaşandı, standarda girmez, NVA payında görünür) ve *ölçüm hatası* (hiç sayılmaz). Eski paketlerdeki "kapsam dışı" ölçüm hatası sayılır. Ölçerken işaretlenen kayıt kayıptır.

Testler: `Web/tests/v26.test.mjs`, `Web/tests/e2e_chrome.py` (11b); C# `Checks/V2Checks.cs` (v2.5) ve Windows öz-denemesi (`ExpertUse`, iki dil). Elle Windows denemesi: `docs/WINDOWS_KONTROL_LISTESI.md` "v2.5" bölümü.

# v2.4.0 (Windows) · v1.12.0 (tarayıcı) · Video İş Etüdü — sade akış

İki sürüm aynı akışta çalışır; formüller değişmedi. `.vzetud` paketine isteğe bağlı `Basis` (tempo ve tolerans onayı) alanı eklendi; eski sürümler bu alanı atlar.

- **Tempo ve tolerans ayrı adım:** Yeni etütte bu iki değer onaylanana kadar sonuç "standart süre" değil "ortalama süre" (değer girilip onaylanmadıysa "geçici süre") diye görünür; saatlik kapasite ve takt yükü yazılmaz. Excel özeti, yazdırma, karşılaştırma ve İyileştirme sekmesi de aynı uyarıyı verir. Onaylı ya da tempo/tolerans girilmiş eski etütler değişmez.
- **Yöntem seçimi:** Etüt türü listesi ve araç kutucukları yerine dört yöntem kartı (zaman etüdü, iş örneklemesi, hat dengeleme, önce/sonra); her kartta cevapladığı soru ve bir örnek.
- **Ölçüm ekranı:** Ölç ve Kayıtlar iki görünüm. Oynat/Duraklat tek düğme, "Durdur" yerine yalnız ölçerken görünen "Ölçümü bitir"; çevrim, otomatik ilerleme, kayıt temposu "Gelişmiş"te.
- **Hiç bilmeyen kullanıcı:** "Başla" videoyu da oynatır, ölçerken düğmede biten adımın adı yazar ("Koliyi al" bitti); yalnız Oynat'a basılırsa ölçümün başlamadığı söylenir. Kaç tam çevrim ölçüldüğü, önerilen en az sayı ve "Sonucu gör" ölçüm ekranında. Tolerans boş gelir; "Bilmiyorum" denirse sonuç ortalama süre kalır. Ölçüm sayısı yetersizse standart süre "Ön sonuç" diye işaretlenir.
- **İş örneklemesi:** Çalışıyor / Yürüyor / Bekliyor hazır gelir, kategori seçilince sonraki rastgele ana geçer (Gelişmiş'ten değişir), sonuç payları tek satırda söyler.
- **Daha az soru:** Etüt kodu boşsa kendiliğinden (E-01), ad video dosyasından önerilir; Tanım'da sınıf, eşzamanlı iş, araçlar ve etüt bilgileri istenince açılır.
- **Tekrarlar kalktı:** Takt tek yerde; süre grupları yalnız "en çok tekrar eden" yönteminde; iki gözlemci karşılaştırması önce/sonra penceresinde (yalnız tarayıcı); geri bildirim düğmesi üst satırda; demo yalnız temel alanlarla açılır.
- **Erken "yeterli" denmez:** Tek kategoride az gözlem formülde "0 gözlem gerekir, ±0" verdiği için iş örneklemesinde ilk gözlemden sonra "hedeflenen kesinliğe ulaşıldı" yazıyordu. Gösterilen hedef en az 30 gözlem oldu. Zaman etüdünde önerilen çevrim sayısına (10, kararlı işte 5) ulaşılmadıysa standart süre "Ön sonuç" diye işaretlenir.
- **Windows düzeltmesi:** Etüt açılınca ve "Takta göre otomatik dağıt" kullanılınca adımların "eşzamanlı iş" işareti siliniyordu; o adımın süresi toplama ekleniyordu. Adımlar artık bütün alanlarıyla kopyalanır. v2.3 ile açılıp kaydedilmiş etütlerde işareti Tanım'dan yeniden verin.

Testler: `Web/tests/v25.test.mjs`, `Web/tests/e2e_chrome.py`; C# `Checks/V2Checks.cs` (v2.4 satırları) ve Windows öz-denemesi (ilk kullanım yolu, iki dil). Elle Windows denemesi: `docs/WINDOWS_KONTROL_LISTESI.md` "v2.4" bölümü.

# v2.3.1 (Windows) · v1.11.1 (tarayıcı) · Video İş Etüdü — onaylı etüt değişince Taslak'a döner

Kullanıcı kararı (14 Aralık 2026, C12 → B). İki sürüm aynı davranır; `.vzetud` paket biçimi değişmedi.

- **Onaylı etüt sessizce değişmez:** Onaylı etütte standart süreyi etkileyen ilk değişiklikten önce bir kez "Onay kaldırılsın mı?" diye sorulur: yeni ölçüm, kayıt ekleme/düzeltme/silme, kapsam dışı işareti, ölçülmüş adımın adı/sınıfı/eşzamanlı işareti ya da silinmesi, ayarlar (güven, hedef hata, tempo, adım sıklığı ve temposu…) ve pay. Evet: durum Taslak'a döner, onaylayan ve onay tarihi silinir, etüt notuna "Onay kaldırıldı: 14.12.2026, M. Yıldız, neden: kayıt eklendi" kaydı düşer (Excel Özet'te ve pakette görünür). Hayır: hiçbir şey değişmez. Yalnız not, takt, istasyon gibi standart süreyi etkilemeyen değişikliklerde sorulmaz. Not 200 karakteri geçerse önce en eski onay kaldırma kaydı atılır. Web ve Windows aynı davranır.
- Ölçüm ekranındaki onay notu artık "durumu güncelleyin" demiyor; ilk değişiklikte sorulacağını söylüyor.
- Kapsam dışı NVA sınıf payına hâlâ katılmıyor (C19, karar: şimdilik ayrı satır). Sonraki sürümde kayıtta iki işaret olacak: "hesaptan çıkar (hata)" ve "standarda girmez, kayıp say" (DURUM.md › Yol haritası).

Testler: `Web/tests/v24.test.mjs` (C12), `Web/tests/e2e_chrome.py`; C# `Checks/V2Checks.cs` (Remaining) ve Windows öz-denemesi. Elle Windows denemesi: `docs/WINDOWS_KONTROL_LISTESI.md` "v2.3.1" bölümü.

# v2.3.0 (Windows) · v1.11.0 (tarayıcı) · Video İş Etüdü — eşzamanlı adım, pay yöntemi ve inceleme düzeltmeleri

Aralık 2026 kullanıcı gözüyle incelemesinde doğrulanan bulgular (C1–C51). İki sürüm aynı çekirdeği kullanır; `.vzetud` paket biçimi sürüm 1 olarak kalır, yeni alanlar isteğe bağlıdır ve eski sürümler onları atlar.

**Hesap ve sonuç**
- **Eşzamanlı (iç iş) adım:** Tanım sekmesinde işaretlenen adım (demoda toplarken tarama) ölçülür, ayrı gösterilir; çevrim standardına, kapasiteye, takta, hat dengelemeye ve standart iş operatör süresine eklenmez. Demo standart süresi 16,824 → 14,235 sn (= 11 sn ortalama çevrim × 1,10 ÷ 0,85).
- **Pay yöntemi** ayarı: "Normal sürenin yüzdesi" × (1 + p) yeni etütlerde varsayılan; "Vardiyanın yüzdesi" ÷ (1 − p). Ayarı olmayan eski ve içe alınan etütler ÷ (1 − p) ile kalır, sonuçları değişmez. Formül Özet kartında, yazdırmada ve Excel'de.
- **Yarım son çevrim** ortalamaya, değişkenliğe ve sapma işaretine girmez; listede "yarım" yazar.
- **Kapsam dışı süre kaybolmaz:** "Ölçülen sürenin dağılımı" kartının altında "Kapsam dışı (paylara katılmadı): 2,000 sn, ölçülen toplam sürede payı %5 · Bekleme"; iyileştirme fikirlerinde katkısı olmayan NVA satırında "kapsam dışı · 2,000 sn ölçüldü"; Excel Özet'te iki satır, İyileştirme sayfasında sütun.
- Yeterlilik sayımı liste, Analiz ve Excel'de aynı; Excel adım sayfaları süreç sırasında; takt kartı taşmayı yazar; saatlik kapasite tam sayı.

**Ölçüm ve kayıt**
- Ölçülmüş aralığın içinden Başla ya da kayıtla çakışan Ölç sorulur. Kayıt düzeltmede başlangıç/bitiş alanları ve "Videodaki konumu al"; çevrim 1 ile (en büyük + 1) arası.
- **Onay:** "Onaylandı" Onaylayan adı olmadan kaydedilmez; yetersiz adımlar onaydan önce adıyla sorulur.
- **Video yeniden bağlama:** Ölçüm yokken de farklı adlı video için sorulur (Windows'ta da). Adı farklı video bağlanınca ilk ad saklanır: listede "yeni.mp4 (ilk: eski.mp4)", Excel Ayarlar'da "İlk video dosyası", pakette `OriginalVideoName`.
- Aynı kodla içe almada ikisini de tut / değiştir / vazgeç; geçersiz alanlar alanında işaretlenir.

**Metin ve demo**
- Türkçe arayüzde tek terim ve tek hitap: sekmeler **1 Etütler · 2 Tanım** (önceden Çalışmalar · Hazırlık; "Hazırlık" demoda ve sahada sık bir adım adıydı), "Yeni etüt başlat", "Kendiniz ölçün".
- Demo etüdünde her adımın bitiş anı ve etüt bilgileri (Operatör A, Toplama-paketleme masası 1, Gündüz, 02.11.2026, Gözlemci A) dolu. İki gözlemci demosunda iki kişinin Hazırlık bitiş tanımı farklı görünür.
- Demo videoları güncel adla ("VİDEO İŞ ETÜDÜ", "VIDEO WORK STUDY") yeniden üretildi; başlık videonun içine de yazılır ve test betikle karşılaştırır.
- Telefonda sekmeler iki satır, Tanım adım tablosu kart; dokunma hedefleri en az 24 px.

**Değişmeyen / karar bekleyen:** Onaylı etüt hâlâ ölçülebiliyor (yalnız not çıkıyor; v2.3.1 / v1.11.1'de değişti); kapsam dışı NVA'nın sınıf payına katılıp katılmayacağı. İkisi kullanıcı kararı bekliyor.

Testler: `Web/tests/inceleme.test.mjs`, `v23.test.mjs`, `v24.test.mjs`, `Web/tests/e2e_chrome.py`; C# `Checks/V2Checks.cs` (Remaining, V23Shared) ve Windows öz-denemesi. Elle Windows denemesi: `docs/WINDOWS_KONTROL_LISTESI.md` "v2.3" bölümleri.
# v2.2.8 (Windows) · tarayıcı v1.10.5 · Video İş Etüdü — Geri bildirim ver

- Üstte **Geri bildirim ver** düğmesi: pencere üç soru sorar, e-posta programını ya da GitHub'da konu açmayı açar, adresi kopyalar. Uygulama hiçbir veri göndermez; etüt, video ya da kayıt eklenmez.
- Kurum ayarı: `VideoZamanEtudu.exe` yanına ya da `%LOCALAPPDATA%\VideoZamanEtudu` klasörüne `geri-bildirim.json` → `{"adres": "kalite@kurum.example"}` kurumun adresine yönlendirir (GitHub düğmesi gizlenir), `{"kapali": true}` düğmeyi kaldırır.
- Tarayıcı sürümü resmî demo dışında (kurum sunucusu, yerel kopya) ortak ölçüm yerine aynı ağ isteği göndermeyen düğmeyi gösterir; ayarı `index.html`'deki `<meta name="geri-bildirim">` etiketinde.

# v2.2.7 (Windows) · Video İş Etüdü — çalışma zamanı .NET 10

- Çalışma zamanı .NET 10 (LTS); .NET 8 desteği 10 Kasım 2026'da bitti. Windows paketi çalışma zamanını kendi içinde taşıdığı için (ayrı .NET kurulumu gerekmez) eski paket artık güvenlik yaması almayan .NET 8'i içeriyordu; yeni pakette desteği Kasım 2028'e kadar sürecek .NET 10 var. Hesaplar, `.vzetud` paket biçimi ve ekranlar değişmedi.
- Kaynaktan çalıştıranlar için: Windows'a .NET 10 SDK kurulmalı (README).

# v2.2.6 (Windows) · Video İş Etüdü — PDF raporda kesik kart

- Yazdır / PDF'te sonuç kartlarının sağ sütunu sayfadan taşıyor, "İstatistiksel yeterlilik" kartındaki açıklama kesik çıkıyordu. Sebep: tablo sütunları içerik genişliğini tam paylaşıyor, hücre aralıkları bunun üstüne ekleniyordu. Sütun genişliği artık aralıklar düşülerek hesaplanıyor (`Core/PrintLayout.cs`); aynı düzeltme adım kartları yazdırmasında da var. Hesap `Checks` içinde sınanıyor.
- Bulan: Windows 11 bilgisayarda 2.2.5 sürümüyle Excel + PDF dışa aktarma denemesi (02.12.2026). Excel çıktısı (8 sayfa) ekrandaki değerlerle aynıydı.

# v2.2.5 (Windows) · Video İş Etüdü — kaldığın yere dönüşte video

- Kaldığın etüde dönünce video son kayda, yani çoğu zaman videonun tam sonuna konuyordu: ekran siyah kalıyor, **Oynat** hiçbir şey yapmıyordu. Artık son kareden biraz önceye konur; video sona gelmişse **Oynat** baştan başlatır.
- Duraklatılmışken zaman çubuğu kaydırılınca ya da ◀/▶ ile ilerleyince ilgili kare gösterilir (önceden oynatana kadar siyah kalıyordu).
- Bulan: gerçek Windows 11 bilgisayarda 2.2.4 denemesi (22.11.2026).

# v1.10.3 (tarayıcı) · Anonim kullanım ölçümü ve geri bildirim

- Yalnız herkese açık demoda (zaman-etudu.ysfdurak.com) ekran açılışları anonim sayılır ve sağ altta "Geri bildirim" düğmesi görünür (ortak servis: olcum.ysfdurak.com). Video ve etüt verisi gönderilmez, çerez yok; tarayıcıda Do Not Track / GPC açıksa hiçbir şey gönderilmez.
- Kendi sunucuna ya da şirket içine kurulan kopyalar dışarıya istek atmaz.

# v1.10.2 (tarayıcı) · Video İş Etüdü — yeni ad ve sade ilk ekran

- Uygulamanın adı Video İş Etüdü oldu (İngilizce: Video Work Study); iş örneklemesi ve hat dengelemeyi de kapsadığı için. Adres ve `.vzetud` dosya biçimi değişmedi; eski etütler açılır.
- İlk girişte yalnız iki seçenek (Hazır sonucu gör / Kendin ölç) ve içe alma satırı görünür; form, düğmeler ve etüt listesi "Kendin ölç" ile açılır. Kayıtlı etüdü olan ekranı eskisi gibi görür.

# v1.10.1 (tarayıcı) · Video Zaman Etüdü — güvenlik düzeltmesi

- Yedekten geri yüklemede açıldığında 32 MB'ı aşan dosya (zip bombası) artık belleğe alınmaz, okunamayan dosya olarak bildirilir. Aynı sınır Windows sürümünde de, bildirilen boyuta güvenmeden uygulanır.

# v1.10.0 (tarayıcı) · Video Zaman Etüdü — iki gözlemci karşılaştırması

- **Çalışmalar → İki gözlemci karşılaştır…:** Aynı videoyu iki kişi bağımsız ölçer; adımlar ada, ölçümler çevrim ve sırayla eşleşir. Her adım için iki kişinin ortalama süresi, süre farkı (%), başlangıç ve bitiş anı farkı (ortalama mutlak, sn) ve eşleşen ölçüm sayısı. Sınır (varsayılan 0,5 sn ve %5) aşılan adımlarda başlangıç tanımı (önceki adımın bitişi ya da çevrimin başı) ve iki kişinin yazdığı bitiş anı yan yana gösterilir; tanım yoksa ya da farklıysa ne yapılacağı yazılır.
- **Demo:** "Demo için ikinci gözlemci ölçümü ekle" düğmesi aynı sentetik videonun ikinci ölçümünü (DEMO-01-B) oluşturur: B, Hazırlık adımını terminali eline aldığında bitiriyor. İki adım işaretlenir, gerisi tutarlı çıkar.
- **Windows sürümü:** Bu özellik yalnız tarayıcıda. Paket biçimi ve hesaplar değişmedi; iki sürüm birbirinin etütlerini açmaya devam eder.
- Kod: `Web/js/core.js › observerAgreement`; test: `Web/tests/v20.test.mjs`.

# v2.2.4 (Windows) · Video İş Etüdü — gerçek Windows denemesinden düzeltmeler

- **Uygulama dosyasının adı `VideoZamanEtudu.exe`** (önceden `Desktop.exe`). Paketteki başlangıç notu `_BASLAT_START.txt` adıyla listenin en üstünde durur.
- **Kaldığı yerden devam gerçekten kaldığı yerden oynatır:** Etüt açılınca video son kaydın bitişine gidiyordu ama Oynat'a basınca baştan başlıyordu (WPF oynatıcısı hiç oynatılmamış videoda konumu sıfırlıyor). Konum saklanır ve oynatma başlarken uygulanır; rastgele an ve ince konumlama da aynı yolu kullanır.
- **Anlaşılır hata:** Uygulama ZIP'in içinden açılıp yanındaki bir kütüphane bulunamazsa ham .NET mesajı yerine "önce ZIP'i ayıklayın" açıklaması çıkar. Beklenmeyen hatalarda da ne yapılacağı yazılır.
- **Kayıt bilgisi:** Değişiklikler kendiliğinden kaydedilir; başlıkta "otomatik kaydedildi 14:32:05" görünür.
- **Demo notu** güncel sekme adlarıyla (1 Çalışmalar … 4 Analiz) ve "Demo etüdü aç" kısa yoluyla yazıldı.

# v2.2.3 (Windows) · Video Zaman Etüdü — güvenlik güncellemesi

- **SQLite güvenlik yaması:** Etütlerin saklandığı veritabanı kütüphanesi güncellendi. Önceki sürümün içindeki SQLite'ta bellek bozulmasına yol açabilen kritik bir açık vardı (CVE-2025-6965). Yeni sürüm SQLitePCLRaw 3.0.5 ve Microsoft.Data.Sqlite 8.0.28 kullanıyor.
- **Özellik değişikliği yok.** Kayıtlı etütler olduğu gibi açılır; paket biçimi ve hesaplar değişmedi.
- **Tarayıcı sürümü:** Değişiklik yok.

# v1.9.4 (tarayıcı) · Video Zaman Etüdü — yetersiz adım ayrıntısı

- **Analiz → Özet → İstatistiksel yeterlilik:** "Toplama: yaklaşık 21 gözlem gerekir (şu an 3)" gibi satırlar tıklanabilir. Açılan pencerede adımın şu anki ve hedef gözlem sayısı, kaç gözlem daha gerektiği, neden yetmediği, adımın tüm gözlemleri (hesaba katılan / çıkarılan ve notu) ve her gözlem için **Videoda aç** (Ölçüm sekmesinde o ana gider) var.
- **Windows sürümü:** Değişiklik yok (metin sözlüğü yeniden üretildi).

# v1.9.3 (tarayıcı) · Video Zaman Etüdü — ilk giriş ve dokunma hedefleri

- **İlk giriş:** Hiç etüdü olmayan kullanıcı iki net seçenekle karşılanır: **Hazır sonucu gör** (sentetik depo etüdü açılır ve doğrudan Analiz sekmesine geçer) ve **Kendin ölç** (yeni etüt formuna götürür). Kısa tur artık yalnızca kayıtlı etüdü olana kendiliğinden açılır; her zaman üstteki "Kısa tur" ile açılabilir.
- **Dokunma hedefleri:** Düğme ve seçim kutuları en az 36 px; dokunmatik ekranda en az 44 px.
- **Windows sürümü:** Değişiklik yok (metin sözlüğü yeni anahtarlarla yeniden üretildi).

**Uyumluluk:** Paket biçimi ve hesaplar değişmedi.

# v1.9.2 (tarayıcı) · Video Zaman Etüdü — çevrimdışı çalışma

Tarayıcı sürümü artık internet olmadan da tamamen çalışıyor. Sayfa bir kez açıldıktan sonra bağlantı kesilse ya da internet hiç olmasa da etüt açılır, ölçülür, analiz edilir ve Excel'e aktarılır. Demo etüdü de çevrimdışı açılır.

- **Nasıl:** Tarayıcı, uygulamanın kendi dosyalarını (sayfa, kod, demolar) kendi önbelleğinde saklar. İnternet varken her açılışta en yeni sürüm alınır; yoksa önbellekteki kullanılır.
- **Gizlilik:** Hiçbir şey değişmedi ve bu, kendi gözünle sınanabilir hale geldi: interneti kapat, uygulama yine çalışır. Video ve etütler zaten bilgisayarda; önbelleğe yalnız sitenin kendi dosyaları girer. Sayfanın güvenlik politikası (`connect-src 'self'`) dış adreslere bağlantıyı engellemeye devam ediyor.
- **Windows sürümü:** Zaten internet gerektirmiyor; değişiklik yok.

**Uyumluluk:** Paket biçimi ve hesaplar değişmedi.

**Testler**
- Node: yeni `sw.test.mjs` (önbellek sürümü uygulama sürümüyle aynı, önbellek listesi bütün dosyaları kapsıyor, dış adres yok).
- Chrome: sayfa açıldıktan sonra ağ kesilip yeniden yüklendiğinde uygulama ve demo açılıyor.

# v2.2.2 (Windows) · v1.9.1 (tarayıcı) · Video Zaman Etüdü — kullanım kolaylıkları

Son gözden geçirmede bulunan sorunlar düzeltildi ve ölçümü hızlandıran küçük eklemeler yapıldı. Hepsi tarayıcıda ve Windows'ta, Türkçe ve İngilizce.

**Düzeltmeler**
- **Yeterlilik kartı:** Hiçbir adımın yeterliliği hesaplanamıyorken (adım başına tek ölçüm) özet kartı "Tüm adımlar yeterli" diyordu. Artık "Henüz karar verilemiyor" diyor.
- **Grafik ölçeği (tarayıcı):** Az adımlı grafikler sayfa genişliğine büyütülüyor, yazılar şişiyordu. Grafik artık çizildiği boyuttan büyümüyor; yazdırmada da öyle.
- **Boş kutuda Enter:** "Yeni adım" kutusu boşken Enter'a basınca hata penceresi çıkıyordu. Artık sessizce yok sayılıyor.
- **Adım ekleme sırası:** Henüz ölçüm yokken arka arkaya adım eklenince sıradaki kayıt son eklenen adıma atlıyordu. Artık ilk adımda kalıyor. Ölçüm başladıktan sonra eklenen adım yine seçilir; araya giren kayıt için davranış aynı.
- **Telefonda düğme çubuğu (tarayıcı):** Alta sabitlenen Ölç / Durdur / Geri al tek satırda ve gölgeli. İçeriğin üstüne binmesi azaldı.

**Eklemeler**
- **Adım düğmesinde yeterlilik göstergesi:** Ölçüm sekmesinde her adım düğmesinde geçerli ölçüm ve gereken ölçüm sayısı görünür (ör. "3/21"); yeterliyse "✓". Ölçmeyi ne zaman bırakacağına Analiz'e gitmeden karar verilir.
- **X kısayolu:** "Sonraki kayıt kapsam dışı" işaretini açar ya da kapatır.
- **Adım tablosundan kayda gitme:** Analiz → Adım tablosunda bir adıma çift tıklayınca o adımın kayıtları Ölçüm sekmesinde süzülmüş açılır.
- **Kaldığın etüde dön:** Program ya da sayfa yeniden açılınca Çalışmalar'da son açılan etüt seçili gelir. Üstte "Kaldığın etüde dön" düğmesi çıkar.

**Uyumluluk:** Paket biçimi ve hesaplar değişmedi.

**Testler**
- Node: 199/199.
- Chrome uçtan uca: 93/93.
- Windows öz-denemesi: iki dilde, yeni denetimler dahil.

# v2.2.1 (Windows) · Video Zaman Etüdü — metin düzeltmeleri

v2.2.0'daki sade düzen aynen geçerli. Bu sürümde yalnız metinler düzeltildi; hesaplar ve paket biçimi değişmedi. Tarayıcı sürümünde aynı düzeltmeler zaten yayında.

- **İngilizce tekil/çoğul:** Sayı 1 olunca bozulan ifadeler ("1 stations", "1 records selected" gibi) sayıdan bağımsız kalıba çevrildi. Etkilenen yerler: toplu düzenleme, adım kopyalama, hat dengeleme özeti, yedek ve geri yükleme, aykırı kayıt iletileri.
- **Eski ekran adı:** Üç iletide kalan "Video ve ölçüm" / "Video & measurement" adı "Ölçüm sekmesi" / "Measure tab" oldu.

Yenilikler için bkz. v2.2.0.

# v2.2.0 (Windows) · v1.9.0 (tarayıcı) · Video Zaman Etüdü — sade düzen ve yeni kolaylıklar

Program büyüdükçe ölçüm ve analiz ekranları kalabalıklaşmıştı. Ekranlar işin sırasına göre yeniden düzenlendi ve dört yeni özellik eklendi. Değişiklikler tarayıcı ve Windows sürümünde, Türkçe ve İngilizce arayüzde aynı.

**Yeni düzen: beş sekme**
1. **Çalışmalar:** Etüt listesi. Yeni sütun: **Durum** (taslak, tamamlandı, onaylandı). Eski "Durum" sütununun adı **Yeterlilik** oldu.
2. **Hazırlık (yeni):** Ölçmeden önce yapılan her şey burada.
   - Adım tablosu: ad, sınıf, tür, bitiş anı, israf, fikir, sıra ve silme tek tabloda.
   - Etüdün kapsamı.
   - Etüt bilgileri.
   - Ölçüm ekranındaki adım araçları kaldırıldı.
3. **Ölçüm:** Yalnız ölçmek için gerekenler kaldı: video, adım düğmeleri, Başla/Ölç, çevrim ve kapsam dışı. Kayıt temposu, paralel aralık ve adım görseli **Gelişmiş** bölümüne taşındı.
4. **Analiz:** Dört alt sekmesi var: **Özet · Adım tablosu · Çevrimler · Dağılım ve aykırılar**.
   - Ayarlar katlı durur. Başlıkta tek satırlık özet görünür (ör. "güven %95 · tempo %110 · tolerans %15"); tıklayınca açılır.
   - Excel, Yazdır/PDF, adım kartları ve t tablosu tek **Çıktı al** menüsünde.
5. **İyileştirme (yeni):** Yalın araçlar analizden ayrıldı ve her biri kendi alt sekmesinde: hat dengeleme, standart iş, fikirler, adım kartları.

**Seçime göre sadelik: etüdün kapsamı**
- Yeni etüt açarken standart sürenin yanında hangi araçların kullanılacağı seçilir: hat dengeleme, standart iş, israf ve fikirler, adım kartları. Varsayılan olarak hiçbiri seçili gelmez; o zaman program yalnız standart süreyi gösterir.
- Seçilmeyen araçların sekmesi, tablo sütunu ve Excel sayfası çıkmaz.
- Seçim sonradan Hazırlık sekmesinden değiştirilebilir. Eski etütlerde bütün araçlar açık kalır.
- İş örneklemesi kendi akışında kalır; İyileştirme sekmesi görünmez.

**Yeni özellikler**
- **Adımları başka etütten al:** Hazırlık'ta "Başka etütten al…" ya da yeni etüt formunda "Adımları şu etütten al".
  - Gelenler: ad, sınıf, tür, bitiş anı, israf, fikir ve istasyon. Ölçümler ve adım görselleri gelmez.
  - Mevcut liste korunup eksikler eklenebilir ya da liste değiştirilebilir. Değiştirmede ölçülmüş adımlar silinmez.
- **Toplu kayıt düzenleme:** Birden çok kayıt seçilip adım, çevrim, sınıf, kapsam dışı ve tempo birlikte değiştirilir ya da kayıtlar birlikte silinir. Boş bırakılan alan değişmez.
  - Tarayıcıda işaret kutularıyla seçilir.
  - Windows'ta Ctrl/Shift ile seçilir.
- **Etüt durumu ve onay:** Taslak, Tamamlandı ya da Onaylandı. Onayda onaylayan ve tarih tutulur; tarih boşsa bugün yazılır.
  - Durum listede, yazdırma başlığında ve Excel özetinde görünür.
  - Onaylı etüt ölçüm ekranında uyarı notu gösterir.
- **İlk kullanım turu:** İlk açılışta beş adımlık kısa tur sekmeleri sırayla tanıtır. Sağ üstteki **Kısa tur** ile her zaman yeniden açılır.

**Düzeltme (Windows):** Etüt açılınca adımın tür, israf, fikir, istasyon ve kare bilgisi kopyalanırken düşüyordu; şimdi korunuyor.

**Erişilebilirlik:** Sekmeler ve alt sekmeler ok tuşlarıyla gezilir (WAI-ARIA sekme deseni). Adım tablosundaki her alanın okunabilir bir adı var.

**Uyumluluk:** Paket sürümü 1 olarak kalır. Etütte dört yeni isteğe bağlı alan var: `Modules` (boş liste "yalın araç yok" demektir; alan yoksa hepsi açık), `Status`, `ApprovedBy`, `ApprovedAt`. Eski sürümler bu alanları yok sayar. Excel'de durum satırları yalnız durum girilmişse yazılır; eski etütlerin çıktısı değişmez.

**Testler**
- Node: 199/199.
- Chrome uçtan uca: 86/86.
- axe: iki dilde, masaüstünde ve telefonda, beş sekme ve alt sekmelerin hepsinde 0 ihlal.
- C# kontrolleri: v2 için 73 denetim (modül, durum ve adım kopyalama `Shared/ek-alanlar.json` ile tarayıcıyla eşdeğer).
- Windows öz-denemesi: iki dilde, Hazırlık, kapsam, onay, toplu düzenleme ve adım kopyalama dahil.

# v2.1.0 (Windows) · v1.8.0 (tarayıcı) · Video Zaman Etüdü — muadil yazılımlardaki eksik özellikler

Timer Pro, AVIX, UMT Plus ve Proplanner gibi zaman etüdü yazılımlarında olup bizde olmayan özellikler eklendi. Hepsi tarayıcı ve Windows sürümünde, Türkçe ve İngilizce.

**Analiz**
- **Kayıt başına tempo puanı:** Klasik etüt formundaki gibi her kayda ayrı tempo verilebilir (ölçerken "Tempo puanı %" alanı ya da kayıt düzenleyici). Adımın temposu kayıtlardan hesaplanır: ortalama yönteminde süreyle ağırlıklı, tekrar yönteminde düz ortalama. Puansız kayıt adım ya da genel tempoyu alır.
- **Dağılım ve aykırı değerler:** Seçili adımın histogramı. Çeyrekler arası açıklığın 1,5 katı dışındaki kayıtlar (en az 4 kayıtlı adımlarda) listelenir. Tek düğmeyle kapsam dışı bırakılır; silinmez, not alanına "aykırı (IQR)" yazılır.
- **Hat dengeleme (Yamazumi):** Adımlar istasyonlara ya da operatörlere atanır. Yığılmış çubuk grafikte takt çizgisi görünür. Darboğaz, denge verimi, denge kaybı ve takta göre en az istasyon sayısı hesaplanır. Takta göre otomatik dağıtım süreç sırasını korur.
- **Standart iş kombinasyon tablosu:** Adım türü seçilir (el işi, makine, yürüme, bekleme). Makine işi paralel ilerler; takt çizgisiyle Gantt görünümü çizilir.
- **İyileştirme fikirleri:** Adıma 7 israftan biri ve iyileştirme fikri girilir. NVA adımlarla birlikte ayrı bir listede, katkı ve payıyla gösterilir.

**Çalışma ve çıktılar**
- **İş örneklemesi:** Yeni etüt türü. Videoda rastgele ya da düzenli anlara gidilir ve o anki kategori 1–9 tuşlarıyla kaydedilir. Sonuçta paylar, güven aralığı ve hedef hata için gereken gözlem sayısı (n = z²·p(1−p)/e²) görünür. Excel raporu da bunlarla çıkar.
- **Adım kartları (storyboard):** Her adımın bir video karesi, sınıfı, türü, bitiş anı, standart süresi, israfı ve fikri. Görsel iş talimatı olarak ayrıca yazdırılabilir. Kare "Bu kareyi adım görseli yap" ile seçilir; seçilmezse adımın ilk kaydının ortası alınır.
- **Yan yana önce / sonra video:** Karşılaştırma penceresinde iki etüdün videosu yan yana izlenir. Adım seçilince ikisi de o adımın başına gider; oynat ve duraklat ikisine birden uygulanır.
- **Excel:** Ham sayfada tempo sütunu (veri varsa). Yeni sayfalar: Standart iş, Hat dengeleme, İyileştirme. Özet sayfasında aykırı kayıt sayısı, denge verimi, darboğaz ve en az istasyon.

**Uyumluluk:** Paket sürümü 1 olarak kalır. Yeni alanlar isteğe bağlıdır: kayıtta `Rating`; adımda `Type`, `Station`, `Waste`, `Idea`, `FrameMs`; etütte `StudyType`, `Categories`, `Samples`, `SampleError`. Eski sürümler bu alanları yok sayar.

**Testler**
- Node 196/196.
- Chrome uçtan uca 64/64.
- axe iki dilde, masaüstünde ve telefonda 0 ihlal.
- C# kontrolleri: v2 için 70 denetim. Yeni hesapların tarayıcıyla eşdeğerliği `Shared/ek-alanlar.json` ile denetlenir.
- Windows öz-denemesi iki dilde 66 denetim (video kareleri dahil).

# v2.0.0 · Video Zaman Etüdü — Windows sürümü tarayıcıyla eşit, Türkçe ve İngilizce

Windows masaüstü sürümü v1.2.0'dan v2.0.0'a geçti. Tarayıcı sürümündeki v1.5–v1.7 kurallarının hepsi artık Windows'ta da var ve arayüz Türkçe ile İngilizce arasında değiştirilebiliyor.

**Dil**
- Sağ üstteki düğme arayüzü Türkçe ↔ İngilizce değiştirir; seçim hatırlanır. Açık etüt ve bölüm korunur.
- Metinler tarayıcı sürümünün sözlüğünden üretilir; iki sürüm aynı ifadeleri kullanır. Excel başlıkları ve sonuç metinleri de seçilen dilde.

**Ölçüm**
- Adım listesi (sınıf ve bitiş anı açıklamasıyla), 1–9 tuşlarıyla adım seçimi, Ölç'ten sonra sıradaki adıma ve çevrime otomatik geçiş.
- Kapsam dışı ara kayıt sırayı bozmaz; önceki adıma dönülür. Ctrl+Z son kaydı geri alır.
- Zaman çizgisinde gezinmek ölçümü kesmez; Ölç başlangıcın gerisindeyse kayıt eklenmez ve uyarı çıkar.
- Zaman çizgisinde ölçülen aralıklar sınıf rengiyle görünür; süren ölçüm canlı gösterilir.
- Etüt kaldığı yerden açılır. Kayıt notu, kayıt düzenleyici, adım ve çevrim süzgeci.

**Analiz ve çıktılar**
- Ayarlar yazıldıkça uygulanır; tolerans kalemleri, takt süresi, adıma özel tempo.
- Özet kartları, adım katkısı ve çevrim süresi grafikleri, çevrim değişkenliği, süreç sırasında adım tablosu.
- Excel'de ilk sayfa **Özet** (gereken n ve tolerans kalemleri dahil). **Yazdır / PDF**.
- Etüt bilgileri (operatör, istasyon, vardiya…), önce / sonra karşılaştırması, **Tümünü yedekle (.zip)** ve yedekten geri yükleme. Yedek tarayıcı sürümüyle aynı biçimde.
- Demo etüdü uygulama içinden açılır.

**Uyumluluk:** Paket sürümü 1 olarak kalır. v1.2 kayıtları ve paketleri v2.0'da açılır. v2.0 paketleri v1.2'de de açılır; v1.2 yeni alanları görmez.

**Testler:** C# kontrolleri v2 için 54 yeni denetim (`Shared/ek-alanlar.json` ile tarayıcıyla bayt düzeyinde eşdeğerlik dahil). Windows'ta arayüz öz-denemesi iki dilde geçti. Node 184/184.

# v1.7.0 · Video Zaman Etüdü — tolerans kalemleri, toplu yedek ve çıktı düzeltmeleri

Yalnız tarayıcı sürümü değişti; v1.5.0 ve v1.6.0 ile aynı PR'da yayınlanır. Bütün yenilikler Türkçe ve İngilizce arayüzde var.

**Yeni**
- **Tolerans kalemleri:** Kişisel ihtiyaç, yorgunluk, kaçınılmaz gecikme ve diğer ayrı girilebilir. Tolerans % bunların toplamı olur. Özet kartında, Excel özetinde ve yazdırmada döküm görünür. Windows yalnız toplamı görür ve aynı sonucu bulur.
- **Toplu yedek:** "Tümünü yedekle (.zip)" bütün etütleri tek dosyaya alır. "Etüdü içe al…" bu yedeği de açar. Zaten kayıtlı olan etüt ikinci kez eklenmez, mevcut etütler değişmez.
- **Kaldığı yerden devam:** Etüt açılınca video son kaydın bitişine gider. Sıradaki adım ve çevrim son kayda göre ayarlanır.
- **Kayıt süzgeci:** Ölçüm tablosu adıma ve çevrime göre daraltılabilir.

**Çıktı düzeltmeleri**
- Excel özeti "1 yetersiz + 1 hesaplanamayan" adımı "2 yetersiz" diye sayıyordu; şimdi ayrı satırlar. Yetersiz adıma "Gereken n (yaklaşık)" sütunu eklendi.
- Yazdırma: adım tablosu sayfadan taşıyordu (Yöntem sütunu kesiliyordu); artık sığıyor. Başlıkta etüt bilgileri ve dayanılan ayarlar (güven, hedef hata, tempo, tolerans, baz süre yöntemi, takt) yazıyor. Altta sürüm var. Ctrl+P ile de aynı çıktı alınıyor.
- Çevrim grafiğinde y ekseni ve çubuk değerleri var; ortalama etiketi artık çubuğun üstüne binmiyor.
- Çalışmalar ekranındaki düğmeler gruplandı: oluştur/aç · içe al/dışa aktar/yedekle · karşılaştır · sil.

**Paket:** Sürüm 1. Yeni isteğe bağlı alan: `AllowanceParts`. Windows okurken yok sayar.

**Testler:** Node 180/180; Chrome uçtan uca 47/47; axe Türkçe ve İngilizce, masaüstü ve telefonda 0 ihlal; telefonda yatay taşma yok.

# v1.6.0 · Video Zaman Etüdü — etüt için eksik kalan bilgiler ve ekran düzeni

Yalnız tarayıcı sürümü değişti; v1.5.0 ile aynı PR'da yayınlanır. Bütün yenilikler Türkçe ve İngilizce arayüzde var.

**Etüt için gereken bilgiler**
- **Adımın bitiş anı / açıklaması:** Her adıma bir kırılma noktası yazılır (ör. "ürün kutuya bırakılınca biter"). Ölçüm sırasında Sıradaki kayıt kutusunda görünür, Excel özetine girer.
- **Kayıt notu:** Seçili kayda not eklenir (ör. "forklift bekledi"). Tabloda ve Excel'in ham sayfasında görünür; not yoksa ham sayfa Windows çıktısıyla aynı kalır.
- **Adım temposu:** Seçili adıma genel tempodan farklı bir tempo verilebilir. Tabloda `*` ile işaretlenir. Windows sürümü bunu tanımaz, genel tempoyu kullanır.
- **Takt süresi:** İsteğe bağlı. Özette takt doluluğu ve gereken operatör sayısı (standart ÷ takt) görünür; Excel özetine de girer.
- **Yazdır / PDF:** Analiz sayfası etüt bilgileriyle birlikte yazdırılır ya da PDF olarak kaydedilir.
- Ölçüm sürerken geçen süre Sıradaki kayıt kutusunda görünür.

**Ekran ve bulunabilirlik**
- Analiz sayfası bölümlere ayrıldı: Analiz ayarları, Sonuç, Adım analizi. Sıklık ve adım temposu "Seçili adım" kutusunda; hangi adıma uygulanacağı yazıyor.
- Ölçüm yokken analizde tek bir boş durum mesajı ve Video ve ölçüme git düğmesi var.
- Çalışmalar ekranında seçim ipucu var; seçim yokken Aç / Dışa aktar / Sil, iki etütten azken Karşılaştır kapalı.
- Adım araçları yalnız bir adım seçiliyken görünüyor (önceden boş listede de görünüyordu).
- Telefonda analiz sayfası yana taşmıyor; grafikler ekran genişliğine göre çiziliyor.
- "Nasıl çalışır" metni yeni ölçüm akışına göre güncellendi.

**Paket:** Sürüm 1. Yeni isteğe bağlı alanlar: `Takt`, `StepPace`, adım `Note`, kayıt `Note`. Windows sürümü okurken yok sayar.

**Testler:** Node 174/174; Chrome uçtan uca 39/39; axe Türkçe ve İngilizce, masaüstü ve telefonda 0 ihlal.

# v1.5.0 · Video Zaman Etüdü — ölçüm akışı, grafikler, özet rapor ve önce/sonra

Yalnız tarayıcı sürümü değişti. Windows sürümü v1.2.0 olarak kalır ve tarayıcıdan dışa aktarılan paketleri açar; yeni adım listesi ve etüt bilgileri Windows'ta görünmez.

**Ölçüm akışı**
- **Zaman çizgisinde gezinmek ölçümü kesmiyor.** Adımın bittiği kare çizgide aranıp Ölç'e basılabilir. Ölç başlangıcın gerisindeyse kayıt eklenmez ve uyarı çıkar.
- **Adım listesi:** Etüt başında ya da ölçüm ekranında süreç adımları sırasıyla tanımlanır. Adım tıklanarak ya da 1–9 tuşlarıyla seçilir. Ölç'ten sonra sıradaki adıma geçilir; son adımdan sonra çevrim kendiliğinden 1 artar.
- **Sınıf adıma bağlı:** VA/SVA/NVA adım tanımında seçilir ve kayıtlara oradan gelir.
- **Kapsam dışı tek kayıtlık:** İşaret kayıttan sonra kalkar. Araya giren kapsam dışı kayıt (ör. bekleme) sırayı ilerletmez; önceki adıma dönülür.
- **Son kaydı geri al** (düğme ve Ctrl+Z): adım, çevrim ve ölçüm başlangıcı o kaydın öncesine döner.

**Ölçüm ekranı**
- Süreler okunur biçimde (0:14,000). Zaman çizgisinin üstünde ölçülen aralıklar sınıf rengiyle görünür; süren ölçüm de işaretlidir.
- Video solda, adımlar ve ölçüm düğmeleri sağda. Seçili kaydın düzenlenmesi ayrı bir kutuda. Bağımsız aralık katlanır bölümde.
- Telefonda Başla/Ölç düğmeleri ekranın altına sabitlenir.

**Analiz**
- Adımlar süreç sırasında. Ayarlar alan değişince uygulanır (Ayarları uygula düğmesi kalktı); geçersiz değer satır içinde gösterilir. Tolerans %0 ise uyarı çıkar.
- Grafikler: adımların çevrim başına standart katkısı (sınıf rengiyle) ve çevrim süreleri (ortalama çizgisi; ortalamadan %20'den fazla sapan çevrim işaretli).
- Çevrimler tablosunda ortalamadan fark; özette çevrim değişkenliği.

**Rapor ve etüt bilgileri**
- Excel'in ilk sayfası **Özet**: etüt bilgileri, çevrim başına standart süre, saatlik kapasite, çevrim değişkenliği, VA/SVA/NVA payı ve süreç sırasında adım tablosu. Diğer sayfalar Windows çıktısıyla aynı.
- **Etüt bilgileri:** operatör, istasyon/hat, vardiya, çekim tarihi, gözlemci, not. Yeni etütte ya da Analiz ekranında girilir.
- Etüt listesinde istasyon · operatör, ölçüm ve çevrim sayısı, yeterlilik durumu.
- **Önce / sonra karşılaştırması:** iki etüdün adım katkıları, toplam standart süre ve saatlik kapasite farkı.

**Paket:** `.vzetud` sürümü 1 olarak kaldı. Adım listesi ve etüt bilgileri isteğe bağlı `Steps` ve `Info` alanlarında taşınır; Windows bunları okurken yok sayar.

**Testler:** Node 170/170 (yeni: adım listesi, paket alanları, değişkenlik, karşılaştırma, özet sayfası). Chrome uçtan uca testi yeni akışa göre yeniden yazıldı: 27/27.

# v1.4.1 · Video Zaman Etüdü — İngilizce demo

Yalnız tarayıcı sürümü ve demo dosyaları değişti; Windows sürümü v1.2.0 olarak kalır (İngilizce demo paketini de açar).

- İngilizce arayüzde **Open demo study** İngilizce adım adlarıyla (Preparation, Picking, Scanning, Packing, Waiting, Periodic check) ve İngilizce yazılı sentetik videoyla açılır. Zamanlar ve sonuçlar Türkçe demoyla birebir aynıdır.
- `Tools/DemoVideo/demo_video.py`: demo videosunu Türkçe veya İngilizce yeniden üretir.
- Testler: İngilizce demonun Türkçe demoyla aynı sonuçları verdiği (Node ve C#), demo kopyalarının eşitliği; e2e 66/66.

# v1.4.0 · Video Zaman Etüdü — tarayıcıda öğretici ekranlar ve analiz özeti

Yalnız tarayıcı sürümü değişti; hesap kuralları, `.vzetud` biçimi ve Excel raporu aynı. Windows sürümü v1.2.0 olarak kalır.

- **Analiz özeti:** Analiz ekranının üstünde çevrim başına standart süre (katkıların toplamı), saatlik kapasite, yetersiz adımlar için gereken yaklaşık gözlem sayısı (t değeri yinelemeli) ve ölçülen sürenin VA/SVA/NVA dağılımı.
- **Öğretici içerik:** Çalışmalar ekranında 3 adımlık "Nasıl çalışır"; ölçüm ekranında VA/SVA/NVA, çevrim ve kapsam dışı açıklaması; analiz ekranında güven, hedef hata, tempo, tolerans, baz → normal → standart ve katkı sütunlarının açıklaması (katlanır, TR/EN).
- Süre grupları tablosu boş kaldığında ne yapılacağını söyler.
- **Telefon ve erişilebilirlik:** Sekmeler tek satırda yatay kayar; sekme listesi gezinme bölgesi içinde; kaydırılabilir tablolar klavyeyle odaklanır; pasif sekme rengi koyulaştı. axe denetimi masaüstü ve telefonda 0 ihlal; Chrome uçtan uca testi 65/65.

# v1.3.0 · Video Zaman Etüdü — tarayıcıda İngilizce arayüz

Yalnız tarayıcı sürümü değişti; Windows sürümü v1.2.0 (Türkçe) olarak kalır. Hesap kuralları ve `.vzetud` biçimi değişmedi.

- **Türkçe / English:** Arayüz, mesajlar, t tablosu ve Excel raporu iki dilde. Dil sırası: adresteki `?lang=tr|en` → son seçim → tarayıcı dili. Sağ üstteki düğmeyle değiştirilir ve hatırlanır.
- İngilizcede sayılar ondalık noktayla, tarihler `yyyy-MM-dd` biçiminde gösterilir; Excel dosyası `_analysis` ekiyle adlandırılır. Türkçe Excel çıktısı masaüstüyle birebir aynı kalır.
- Hesap çekirdeği Türkçe sonuç metinleri üretmeye devam eder (masaüstüyle eşdeğerlik testleri için); ekranda ve raporda çevrilir. Çekirdek hataları çeviri anahtarı taşır.
- Testler: iki dilin sözlük anahtarlarının eşitliği, çekirdek hata anahtarlarının çevirisi, iki dilde Excel; Chrome uçtan uca testine İngilizce ziyaretçi senaryosu (65/65).
- Demo etütteki adım adları ve video etiketleri Türkçedir; İngilizce arayüzde bu belirtilir.

# v1.2.1 · Video Zaman Etüdü — tarayıcıda tek tıkla demo

Yalnız tarayıcı sürümü değişti; Windows sürümü v1.2.0 olarak kalır.

- **Demo etüdü aç:** Çalışmalar ekranındaki bağlantı örnek depo etüdünü ve videosunu tek tıkla açar; dosya indirmek gerekmez. Demo zaten ekliyse yenisi oluşturulmaz.
- Demo videosunu bekleyen etütlere (`sentetik-depo-etudu.mp4`) video kendiliğinden bağlanır.
- Demo dosyaları sitenin kendisinden gelir (`Web/demo/`, kökteki `demo/` ile aynı olduğu testle denetlenir); içerik güvenliği politikası yalnız aynı siteye istek izni verir.

# v1.2.0 · Video Zaman Etüdü — tarayıcı sürümü

**Kullanım**
- **Windows:** aşağıdaki `VideoZamanEtudu_Windows_x64.zip` dosyasını indir, bir klasöre çıkar, `Desktop.exe`'yi aç. .NET kurulumu gerekmez; örnek etüt `demo` klasöründe.
- **Tarayıcı:** https://zaman-etudu.ysfdurak.com — kurulum yok, video bilgisayardan çıkmaz.
- Paket imzasız olduğu için Windows SmartScreen uyarı verebilir: **Ek bilgi → Yine de çalıştır**.

**Yeni: tarayıcı sürümü (`Web/`)**
- Masaüstüyle aynı üç ekran, ölçüm akışı, kısayollar, analiz, Excel ve `.vzetud` aktarımı. Sunucu gerektirmez; video ve ölçümler bilgisayardan çıkmaz.
- Etütler tarayıcının yerel deposunda (IndexedDB) saklanır; okunamayan kayıt atlanır ve uyarılır.
- Chrome/Edge'de video dosyası izni hatırlanır; diğer tarayıcılarda video yeniden seçilir.
- Bağımlılıksız Excel yazıcı (5 sayfa, masaüstüyle aynı sütunlar ve “0.000” biçimi).
- Katı paket okuyucu: masaüstünün kabul/ret kararlarıyla birebir aynı (ör. tam sayı alanında `1000.0` reddedilir).

**İki sürümün eşdeğerliği**
- `Shared/esdeger-ornekler.json`: 61 hesap örneği (sabit + rastgele), 175 t değeri, 86 paket senaryosu. C# Checks ve `Web/tests` aynı dosyaya karşı çalışır.
- `Tools/EsdegerUretici`: kurallar değişirse örnek dosyasını C# çekirdeğinden yeniden üretir.
- GitHub Actions: Windows işi + ayrı tarayıcı test işi; siteye konacak dosyalar **VideoZamanEtudu_Web** paketi olarak üretilir.

# v1.1.0 · Video Zaman Etüdü

**Düzeltmeler**
- Excel sütun genişlikleri artık tüm satırlara göre ayarlanır (önceden yalnız 10–48. satırlar dikkate alınıyordu).
- Analiz ayarları geçersiz olan `.vzetud` paketleri diğer bozuk paketlerle aynı “geçersiz paket” hatasıyla reddedilir.
- Yerel kayıtta okunamayan bir etüt uygulamanın açılmasını engellemez; atlanır ve kullanıcı uyarılır.
- Başlık açık etüdün kodunu ve adını gösterir.

**İyileştirmeler**
- Dışa aktarılan `.vzetud` ve Excel dosyalarına etüt kodundan ad önerilir (ör. `DEMO-01.vzetud`, `DEMO-01_analiz.xlsx`).
- Paket dosyasında Türkçe harfler okunur biçimde yazılır. Paket biçimi ve sürümü (1) değişmedi; eski paketler açılır.
- `.gitignore` demo dışındaki video, Excel ve etüt paketlerini depoya almaz.
- Otomatik kontrollere 56 ek kontrol eklendi (kenar durumları, bozuk paketler, yerel kayıt biçimi, dosya adı).

**Yeni**
- Klavye kısayolları: Boşluk, Enter, Esc, ←/→ (0,1 sn), Shift (1 sn), Ctrl (0,04 sn).
- İnce konumlama düğmeleri ve 0,25×–2× oynatma hızı.
- Etüt silme (onaylı, video dosyasına dokunmaz).
- Excel “Ayarlar” sayfasına video adı, kayıt sayıları, süreç kararlılığı, dışa aktarım zamanı ve program sürümü eklendi.

# v1.0.0 · Video Zaman Etüdü

Video zaman çizelgesinden manuel iş adımı ölçümü alan Windows masaüstü uygulaması. Ölçümler adım ve çevrim bazında saklanabilir, VA/SVA/NVA olarak sınıflandırılabilir ve Excel’e aktarılabilir.

- Adım bazında gözlem yeterliliği, baz süre, tempo ve tolerans hesapları.
- Kapsam dışı aralıkların saklanması, paralel işlerde geçen süre ve iş yükünün ayrı gösterilmesi, seyrek iş katkısı.
- Etütleri `.vzetud` dosyasıyla bilgisayarlar arasında taşıma. Alıcı etüdü ayrı bir kayıt olarak açabilir ve videoyu yerelden bağlayabilir.
- Sentetik depo videosu, örnek etüt ve beklenen sonuçlar.

**GitHub depo açıklaması:** Video üzerinden iş adımlarını ölçen, standart süreyi hesaplayan ve sonuçları Excel’e aktaran Türkçe Windows uygulaması.

**Yayın kontrolü:** Windows derlemesi ve otomatik kontroller geçtikten sonra sentetik video ile manuel kabulü tamamlayın. Ardından yayımlanan Windows klasörünü ZIP olarak sürüme ekleyin.
