# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 2.2.8 |
| **Son doğrulama** | 2026-12-14 · Geri bildirim ver (masaüstü düğme + kurum geri-bildirim.json; tarayıcıda resmî demo dışında ağ isteği göndermeyen düğme); Web testleri 243/243, yerel Chromium denemesi · önceki: 2026-12-08 · DURUM çelişkisi giderildi (Son doğrulama Windows dışa aktarımının denendiğini, Bilinen sınır denenmediğini söylüyordu; 2 Aralık Windows 11 denemesi esas); ortak ajan (gezgin, telefon, erişilebilirlik, dosya) 0 bulgu · önceki: 2026-12-02 · Windows 11'de Excel ve PDF dışa aktarımı elle denendi; GitHub proje denetim kaydı (GH-001…038) gözden geçirmesi, CI yeşil |
| **Test** | `npm test` (bağımsız istatistik referansları) + .NET eşdeğerlik denetimi |
| **Demo** | https://zaman-etudu.ysfdurak.com/ |
| **Yayın** | Cloudflare Workers (statik varlık, `cf-derleme.yml`); Windows paketi `windows.yml` |
| **Bilinen sınır** | Yöntem (performans katsayısı, pay oranları) iş etüdü uzmanınca incelenmedi; aynı video iki kişiye bağımsız ölçtürülmedi. |
| **Sonraki adım** | Uzman incelemesi ve aynı kısa videonun iki kişiye bağımsız ölçümü (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
