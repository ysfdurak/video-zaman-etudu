# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | tarayıcı 1.14.3 · 2.6.1 (Windows, `v2.6.1` sürümü) |
| **Son doğrulama** | 2026-12-19 · v1.14.3 tur 2 (kötü niyetli paket): HTML/formül metinli, 20.000 harfli, 1e308, NaN, −0, sürüm 999, __proto__ alanlı 11 paket tarayıcıda içe alındı; ekranda HTML çalışmadı, bozuklar anlamlı iletiyle reddedildi; tempo 1e308 Excel'e `Infinity` yazıp dosyayı bozuyordu, düzeltildi (`tests/tur2.test.mjs`); `npm test` geçti · önceki: 2026-12-18 · v1.14.2 gece ön testi: hata defterinin uyan kuralları, hoyrat (tohum 20261218), elle hesap doğrulaması (yeterlilik %17,85 ve 35 gözlem, normal/standart süre iki pay yöntemiyle, ILO %18, iş örneklemesi ±%8,98 ve 323 gözlem); iki sekmede veri kaybı düzeltildi, uçtan uca test CI'a alındı · 2026-12-17 · v1.14.1 / v2.6.1 ILO pay önerisi (kişisel ihtiyaç sütunu, üç başlık; zihinsel yük ve usandırıcılık soru değil, altta not): `npm test` 295/295, Chrome uçtan uca 184/184, TR/EN masaüstü ve 390 px elle deneme 88/88 (hoyrat kg girişleri dahil), C# denetimleri (Core + Checks) yerelde; WPF derlemesi ve Windows öz-denemesi CI'da · 2026-12-17 · v1.13.4 / v2.5.3 yöntem uygunluğu düzeltmeleri (H1-1, H2-2, H2-3, H3-1, H4-1, H5-1, H5-2, H5-3): `npm test` 282/282, Chrome uçtan uca 179/179, C# denetimleri (Core + Checks) yerelde; WPF derlemesi ve Windows öz-denemesi CI'da · 2026-12-17 · v1.13.3 hoyrat testi: açılamayan video seçildiği anda söylenir · 2026-12-16 · v1.13.2 / v2.5.2 ekrandaki paylar 100 eder · v1.13.1 / v2.5.1 listede iş örneklemesi gözlem sayısı düzeltildi: `npm test`, Chrome uçtan uca; C# denetimleri ve Windows öz-denemesi CI'da · önceki: 2026-12-16 · v1.13.0 / v2.5.0 uzman incelemesi: `npm test` 271/271, Chrome uçtan uca 168/168; C# denetimleri ve Windows öz-denemesi CI'da · önceki: 2026-12-15 · C12 onay kuralı (kullanıcı kararı B): `npm test`, Chrome uçtan uca 127/127; C# denetimleri ve Windows öz-denemesi CI'da · önceki: 2026-12-15 · inceleme kalanları main ile birleştirildi (Geri bildirim ver, v2.2.8 / v1.10.5 değişiklikleri dahil); testler aşağıdaki gibi yeniden çalıştırıldı · önceki: 2026-12-14 · Geri bildirim ver (masaüstü düğme + kurum geri-bildirim.json; tarayıcıda resmî demo dışında ağ isteği göndermeyen düğme) · 2026-12-14 · kullanıcı gözüyle inceleme bulguları (C1–C51) düzeltildi: tarayıcı testleri (`npm test`), Chrome uçtan uca (`Web/tests/e2e_chrome.py`), C# denetimleri; Windows öz-denemesi CI'da. Elle Windows denemesi `docs/WINDOWS_KONTROL_LISTESI.md` v2.3 bölümleriyle yapılmadı · önceki: 2026-12-08 · DURUM çelişkisi giderildi; 2026-12-02 · Windows 11'de Excel ve PDF dışa aktarımı elle denendi |
| **Test** | `npm test` (bağımsız istatistik referansları) + .NET eşdeğerlik denetimi |
| **Demo** | https://zaman-etudu.ysfdurak.com/ |
| **Yayın** | Cloudflare Workers (statik varlık, `cf-derleme.yml`); Windows paketi `windows.yml` |
| **Bilinen sınır** | Yöntem kaynaklarla karşılaştırıldı (17 Aralık 2026) ama iş etüdü uzmanınca incelenmedi; ILO önerisinde ikinci sütunun yük satırları doğrulanamadı (yük payı birinci sütundan, ekranda yazar); aynı video iki kişiye bağımsız ölçtürülmedi. |
| **Sonraki adım** | Windows v2.6.1 elle denemesi (öneri kutusunun üç başlığı, alttaki not, kişisel ihtiyaç seçimi, Excel'de "ILO önerisi" satırları); Windows v2.5.3 elle denemesi (takt kartı, üç baz yöntemi, ILO önerisinde yöntem sorusu); Windows v2.5.2 elle denemesi (v2.3–v2.5 bölümleri); uzman incelemesi ve aynı kısa videonun iki kişiye bağımsız ölçümü. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.

## Yol haritası

- Kayıtta iki ayrı işaret (kayıp / ölçüm hatası, C19) v2.5.0 / v1.13.0 ile yapıldı.
- Sırada: iş etüdü uzmanının yöntemi incelemesi; tolerans önerisinde sıcaklık ve nem; iki operatörün çevrim farkı için güven aralığı.
