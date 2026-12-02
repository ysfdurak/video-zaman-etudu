# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 2.2.6 |
| **Son doğrulama** | 2026-12-02 · Windows 11'de Excel ve PDF dışa aktarımı elle denendi; GitHub proje denetim kaydı (GH-001…038) gözden geçirmesi, CI yeşil |
| **Test** | `npm test` (bağımsız istatistik referansları) + .NET eşdeğerlik denetimi |
| **Demo** | https://zaman-etudu.ysfdurak.com/ |
| **Yayın** | Cloudflare Workers (statik varlık, `cf-derleme.yml`); Windows paketi `windows.yml` |
| **Bilinen sınır** | Windows Excel/PDF dışa aktarımı bu sürümde elle denenmedi; yöntem uzman incelemesi bekliyor. |
| **Sonraki adım** | Windows’ta dışa aktarımları dene (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
