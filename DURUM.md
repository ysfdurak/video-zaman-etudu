# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 2.4.0 (Windows) · tarayıcı 1.12.0 (ikisi de `sade-akis` dalında; yayında tarayıcı 1.11.1); etiketlenmedi, Windows paketi henüz yayımlanmadı |
| **Son doğrulama** | 2026-12-16 · v1.12.0 / v2.4.0 sade akış: `npm test` 266/266, Chrome uçtan uca 151/151; C# denetimleri ve Windows öz-denemesi CI'da · önceki: 2026-12-15 · C12 onay kuralı (kullanıcı kararı B): `npm test`, Chrome uçtan uca 127/127; C# denetimleri ve Windows öz-denemesi CI'da · önceki: 2026-12-15 · inceleme kalanları main ile birleştirildi (Geri bildirim ver, v2.2.8 / v1.10.5 değişiklikleri dahil); testler aşağıdaki gibi yeniden çalıştırıldı · önceki: 2026-12-14 · Geri bildirim ver (masaüstü düğme + kurum geri-bildirim.json; tarayıcıda resmî demo dışında ağ isteği göndermeyen düğme) · 2026-12-14 · kullanıcı gözüyle inceleme bulguları (C1–C51) düzeltildi: tarayıcı testleri (`npm test`), Chrome uçtan uca (`Web/tests/e2e_chrome.py`), C# denetimleri; Windows öz-denemesi CI'da. Elle Windows denemesi `docs/WINDOWS_KONTROL_LISTESI.md` v2.3 bölümleriyle yapılmadı · önceki: 2026-12-08 · DURUM çelişkisi giderildi; 2026-12-02 · Windows 11'de Excel ve PDF dışa aktarımı elle denendi |
| **Test** | `npm test` (bağımsız istatistik referansları) + .NET eşdeğerlik denetimi |
| **Demo** | https://zaman-etudu.ysfdurak.com/ |
| **Yayın** | Cloudflare Workers (statik varlık, `cf-derleme.yml`); Windows paketi `windows.yml` |
| **Bilinen sınır** | Yöntem (performans katsayısı, pay oranları) iş etüdü uzmanınca incelenmedi; aynı video iki kişiye bağımsız ölçtürülmedi. Kapsam dışı NVA sınıf payına girmiyor (karar A: şimdilik ayrı satır; sonraki sürümde iki işaret, yol haritası aşağıda). |
| **Sonraki adım** | Windows v2.4.0 elle denemesi (v2.3, v2.3.1 ve v2.4 bölümleri) ve etiket; uzman incelemesi ve aynı kısa videonun iki kişiye bağımsız ölçümü. |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.

## Yol haritası

**Sonraki sürüm (kullanıcı kararı, 14 Aralık 2026; C19 için şimdilik A, sonra C):**
- Kayıtta "kapsam dışı" yerine iki ayrı işaret: **"Hesaptan çıkar (hata)"** — ölçüm hatası ya da olağan dışı olay, hiçbir analize girmez; **"Standarda girmez, kayıp say"** — gözlenen kayıp (ör. forklift beklemesi), standart süreye girmez ama israf payına (NVA) girer.
- Gerekenler: kayıt modelinde yeni alan, `.vzetud` paketinde isteğe bağlı ek (eski paketlerde bugünkü "kapsam dışı" hata sayılır), iki sürümde (tarayıcı, Windows) arayüz, Excel ve eşdeğerlik örnekleri.
- O zamana kadar kapsam dışı süre "Ölçülen sürenin dağılımı" kartının altında ayrı satırda kalır (v2.3.0 / v1.11.0).
