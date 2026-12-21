// Anonim kullanım ölçümü ve geri bildirim düğmesi (ortak servis: olcum.ysfdurak.com; kaynak: ysfdurak.com → sunucu/olcum).
// Yalnız resmî demo adresinde yüklenir: kendi sunucusuna/şirket içine kurulan kopyalar dışarıya hiç istek atmaz;
// onlarda ağ isteği göndermeyen geri bildirim düğmesi (js/geri-bildirim.js) çıkar.
// Gönderilenler: ekran (sekme) adı, işlem adı (ör. "excel", oturumda bir kez), aktif süre, cihaz türü, dil. Video, etüt verisi, ad, IP gönderilmez; çerez yok; DNT/GPC'ye uyar.
if (location.hostname === "zaman-etudu.ysfdurak.com") {
  const s = document.createElement("script");
  s.src = "https://olcum.ysfdurak.com/olcum.js";
  s.defer = true;
  s.dataset.proje = "is-etudu";
  // Ekran adı uygulamadan gelir (app.js → selectTab): sekmeler adresi değiştirmez, "otomatik" hep "ana" yazıyordu.
  s.dataset.renk = "#1f5f8b";
  s.dataset.dugme = "yok"; // düğme üst satırda (app.js → #feedback), köşede kayıt tablosunu örtmesin
  document.head.appendChild(s);
} else {
  // Resmî demo dışında (kurum kurulumu, yerel kopya) ortak ölçüm yüklenmez; yerine ağ isteği göndermeyen
  // "Geri bildirim ver" düğmesi gelir. Ayarı index.html'deki <meta name="geri-bildirim"> etiketindedir:
  // kurum data-adres ile kendi adresine yönlendirir ya da data-kapali ile kapatır.
  const g = document.createElement("script");
  g.src = "js/geri-bildirim.js";
  g.defer = true;
  document.head.appendChild(g);
}
