# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 2.3.0 (Windows) · tarayıcı 1.11.0; etiketlenmedi, Windows paketi henüz yayımlanmadı |
| **Son doğrulama** | 2026-12-15 · inceleme kalanları main ile birleştirildi (Geri bildirim ver, v2.2.8 / v1.10.5 değişiklikleri dahil); testler aşağıdaki gibi yeniden çalıştırıldı · önceki: 2026-12-14 · Geri bildirim ver (masaüstü düğme + kurum geri-bildirim.json; tarayıcıda resmî demo dışında ağ isteği göndermeyen düğme) · 2026-12-14 · kullanıcı gözüyle inceleme bulguları (C1–C51) düzeltildi: tarayıcı testleri (`npm test`), Chrome uçtan uca (`Web/tests/e2e_chrome.py`), C# denetimleri; Windows öz-denemesi CI'da. Elle Windows denemesi `docs/WINDOWS_KONTROL_LISTESI.md` v2.3 bölümleriyle yapılmadı · önceki: 2026-12-08 · DURUM çelişkisi giderildi; 2026-12-02 · Windows 11'de Excel ve PDF dışa aktarımı elle denendi |
| **Test** | `npm test` (bağımsız istatistik referansları) + .NET eşdeğerlik denetimi |
| **Demo** | https://zaman-etudu.ysfdurak.com/ |
| **Yayın** | Cloudflare Workers (statik varlık, `cf-derleme.yml`); Windows paketi `windows.yml` |
| **Bilinen sınır** | Yöntem (performans katsayısı, pay oranları) iş etüdü uzmanınca incelenmedi; aynı video iki kişiye bağımsız ölçtürülmedi. Onaylı etüt hâlâ değiştirilebiliyor (yalnız uyarı notu) ve kapsam dışı NVA sınıf payına girmiyor: ikisi kullanıcı kararı bekliyor. |
| **Sonraki adım** | Onaylı etüt değişince ne olacağı ve kapsam dışı sürenin paylara katılıp katılmayacağı için karar (kullanıcı); Windows v2.3.0 elle denemesi ve etiket; uzman incelemesi ve aynı kısa videonun iki kişiye bağımsız ölçümü. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
