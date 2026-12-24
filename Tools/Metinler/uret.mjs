// Desktop/Metinler.json üretir: masaüstü (WPF) arayüz metinleri tarayıcı sözlüğünden (Web/js/i18n.js) gelir,
// böylece iki sürüm aynı ifadeleri kullanır. Masaüstüne özgü metinler ve farklılıklar aşağıdaki DESKTOP içindedir.
// Çalıştırma: node Tools/Metinler/uret.mjs   (Web/tests/metinler.test.mjs dosyanın güncel olduğunu denetler)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DICT, RESULTS } from "../../Web/js/i18n.js";

/** Masaüstünde farklı olan ya da yalnız masaüstünde kullanılan metinler (iki dilde aynı anahtarlar). */
export const DESKTOP = {
  tr: {
    "edition": "Windows sürümü · Video bilgisayarınızdan çıkmaz",
    "home.note": "Etütler bu bilgisayarda, Windows kullanıcınıza ait yerel kayıtta saklanır. Düzenli olarak <b>Tümünü yedekle</b> ile .zip yedeği alın; yedek tarayıcı sürümünde de açılır.",
    "status.videoError": "Video açılamadı. Dosya başka bir programda açılıyorsa H.264 MP4 biçimine çevirip yeniden deneyin.",
    "msg.deleteConfirm": "“{name}” ({code}) etüdü ve tüm ölçümleri bu bilgisayardan silinecek. Video dosyası silinmez. Bu işlem geri alınamaz; gerekirse önce dışa aktarın. Silinsin mi?",
    "x.s.edition": "masaüstü",
    "msg.demoMissing": "Demo dosyaları bulunamadı. Uygulama klasöründeki demo klasörünü kontrol edin: {path}",
    "tour.1.text": "Yeni etüt başlatın ya da kayıtlı bir etüdü açın. Denemek için “Demo etüdü aç” hazır ölçümlerle gelir. Etütler bu bilgisayarda saklanır; ara sıra Tümünü yedekle ile yedek alın.",
    "tour.3.text": "Videoyu oynatın; ilk adım başlarken bir kez Başla, sonra her adım bittiğinde Enter. Sıradaki adım ve çevrim kendiliğinden ilerler. Kayıtları tablodan tek tek ya da Ctrl/Shift ile birden çok seçip toplu düzeltirsiniz.",
    "bulk.hint": "Ctrl veya Shift ile birden çok kayıt seçin. Boş bırakılan alan değişmez.",
    "d.minus": "−", "d.plus": "+",
    "d.filter.package": "Etüt paketi veya yedek (.vzetud, .zip)",
    "d.filter.vzetud": "Video İş Etüdü paketi",
    "d.filter.zip": "Yedek (.zip)",
    "d.filter.excel": "Excel çalışma kitabı",
    "d.filter.all": "Tüm dosyalar",
    "d.autosaved": "otomatik kaydedildi {time}",
    "d.missingFile": "Uygulamanın yanındaki bir dosya bulunamadı. ZIP'in içinden çalıştırıyorsanız önce ZIP'e sağ tıklayıp “Tümünü ayıkla” deyin ve ayıklanan klasördeki VideoZamanEtudu.exe dosyasını açın. Ayrıntı: {detail}",
    "up.ask": "Haftada bir yeni sürüm var mı diye bakılsın mı? Yalnız sürüm numarası okunur; etütleriniz, videolarınız ve kullanım bilginiz gönderilmez.",
    "up.yes": "Evet, bak", "up.no": "Hayır", "up.close": "Kapat",
    "up.new": "Yeni sürüm var: {latest} (sizdeki {mine}). Yeni paketi indirip açın; etütleriniz korunur.",
    "up.open": "İndirme sayfasını aç", "up.later": "Daha sonra", "up.skip": "Bu sürümü atla",
    "up.current": "En güncel sürümü kullanıyorsunuz ({mine}).",
    "up.failed": "Yeni sürüm denetlenemedi. İnternet bağlantınızı denetleyin; program internetsiz de çalışır.",
    "up.weeklyOn": "Haftada bir bak", "up.weeklyOff": "Haftalık denetimi kapat",
    "up.check": "Güncellemeler", "up.checkTip": "Yeni sürüm var mı bak. GitHub'dan yalnız son sürümün numarası okunur; hiçbir veri gönderilmez.",
    "fb.button": "Geri bildirim ver", "fb.title": "Geri bildirim ver",
    "fb.intro": "Video İş Etüdü açık beta aşamasında. Bir hesapta, kuralda ya da metinde hata, eksik bir adım ya da sahadaki pratiğinizle uyuşmayan bir tercih görürseniz bilmek isterim.",
    "fb.privacy": "Etütleriniz gönderilmez: uygulama hiçbir veri yollamaz; yalnız sizin yazdığınız mesaj kendi e-posta programınızdan ya da GitHub hesabınızdan gider.",
    "fb.questions": "1. Bir hesapta ya da kuralda hata gördünüz mü? Hangi ekranda, hangi değerlerle?\n2. Eksik bulduğunuz ya da sahadaki pratiğinizle uyuşmayan bir adım var mı?\n3. İşinizde ya da eğitimde kullanır mıydınız, kullanmazsanız neden?",
    "fb.org": "Görüşünüzü ve karşılaştığınız sorunu kurumunuzdaki sorumluya iletin.",
    "fb.email": "E-postayla gönder", "fb.github": "GitHub’da konu aç", "fb.copy": "Adresi kopyala", "fb.copied": "Adres kopyalandı",
    "fb.address": "E-posta programınız açılmazsa adres: {address}", "fb.close": "Kapat", "fb.subject": "Video İş Etüdü geri bildirimi",
    "fb.version": "Sürüm", "fb.openFailed": "Bağlantı açılamadı. Adresi kopyalayıp e-postanıza yapıştırın: {address}",
  },
  en: {
    "edition": "Windows version · Your video never leaves your computer",
    "home.note": "Studies are stored on this computer, in a local file for your Windows user. Take a .zip backup regularly with <b>Back up all</b>; the backup also opens in the browser version.",
    "status.videoError": "The video could not be opened. If the file plays in another program, convert it to H.264 MP4 and try again.",
    "msg.deleteConfirm": "“{name}” ({code}) and all its measurements will be deleted from this computer. The video file is not deleted. This cannot be undone; export it first if needed. Delete?",
    "x.s.edition": "desktop",
    "msg.demoMissing": "Demo files not found. Check the demo folder in the application folder: {path}",
    "tour.1.text": "Start a new study or open a saved one. To try it out, “Open demo study” comes with ready measurements. Studies are stored on this computer; take a backup with Back up all now and then.",
    "tour.3.text": "Play the video; press Start once when the first step begins, then Enter whenever a step ends. The next step and cycle advance automatically. Fix records one by one in the table, or select several with Ctrl/Shift and change them together.",
    "bulk.hint": "Select several records with Ctrl or Shift. Fields left empty stay unchanged.",
    "d.minus": "−", "d.plus": "+",
    "d.filter.package": "Study package or backup (.vzetud, .zip)",
    "d.filter.vzetud": "Video Work Study package",
    "d.filter.zip": "Backup (.zip)",
    "d.filter.excel": "Excel workbook",
    "d.filter.all": "All files",
    "d.autosaved": "saved automatically at {time}",
    "d.missingFile": "A file next to the application is missing. If you are running it from inside the ZIP, right-click the ZIP, choose “Extract all” and open VideoZamanEtudu.exe in the extracted folder. Detail: {detail}",
    "up.ask": "Check once a week for a new version? Only the version number is read; your studies, videos and usage are not sent.",
    "up.yes": "Yes, check", "up.no": "No", "up.close": "Close",
    "up.new": "New version available: {latest} (you have {mine}). Download and open the new package; your studies are kept.",
    "up.open": "Open download page", "up.later": "Later", "up.skip": "Skip this version",
    "up.current": "You have the latest version ({mine}).",
    "up.failed": "Could not check for a new version. Check your internet connection; the program also works offline.",
    "up.weeklyOn": "Check weekly", "up.weeklyOff": "Turn off weekly check",
    "up.check": "Updates", "up.checkTip": "See if there is a new version. Only the latest version number is read from GitHub; no data is sent.",
    "fb.button": "Give feedback", "fb.title": "Give feedback",
    "fb.intro": "Video Work Study is in open beta. If you see an error in a calculation, a rule or a text, a missing step or a choice that does not match your practice in the field, I would like to know.",
    "fb.privacy": "Your studies are not sent: the app sends no data; only the message you write leaves, from your own email program or GitHub account.",
    "fb.questions": "1. Did you see an error in a calculation or a rule? On which screen, with which values?\n2. Is there a step you found missing or that does not match your practice in the field?\n3. Would you use it in your work or in training? If not, why not?",
    "fb.org": "Send your view or the problem you ran into to the person responsible in your organisation.",
    "fb.email": "Send by email", "fb.github": "Open an issue on GitHub", "fb.copy": "Copy address", "fb.copied": "Address copied",
    "fb.address": "If your email program does not open, the address is: {address}", "fb.close": "Close", "fb.subject": "Video Work Study feedback",
    "fb.version": "Version", "fb.openFailed": "The link could not be opened. Copy the address and paste it into your email: {address}",
  }
};

export function build() {
  const out = { note: "Tools/Metinler/uret.mjs üretir; elle düzenlemeyin. Kaynak: Web/js/i18n.js + masaüstü farkları.", tr: {}, en: {}, results: {} };
  for (const lang of ["tr", "en"]) {
    const merged = { ...DICT[lang], ...DESKTOP[lang] };
    for (const key of Object.keys(merged).sort()) out[lang][key] = merged[key];
  }
  for (const key of Object.keys(RESULTS)) out.results[key] = RESULTS[key];
  return out;
}

export const serialize = (data) => JSON.stringify(data, null, 1) + "\n";

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("../../Desktop/Metinler.json", import.meta.url), serialize(build()));
  console.log("Desktop/Metinler.json yazıldı.");
}
