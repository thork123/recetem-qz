# Reçetem – QZ Tray ile tek tıkla reçete yazdırma

Reçetem'de (e-reçete) açık reçeteyi, Chrome'un yazdırma önizlemesi çıkmadan, doğrudan yazıcıya
gönderen bir yer imi (bookmarklet), onu kuran tek bir kurulum dosyası ve yazıcı/kağıt seçilen,
test baskısı yapılan bir ayar sayfası.

- A5 kâğıda, siyah-beyaz, arka plan grafikleri olmadan basar; sayfayı enine boyuna doldurur.
- Türkçe karakterler bozulmaz.
- QZ Tray'in "Allow / Block" izin penceresi çıkmaz: her bilgisayar kendi imza sertifikasını üretir
  ve kurulum bu sertifikayı QZ Tray'de önceden onaylar.

> Bu proje Sağlık Bakanlığı, e-Nabız/Reçetem veya QZ Industries ile ilişkili değildir.

## Kurulum

Depoyu indirin (Code → Download ZIP) ve klasörü açın. Kurulum yönetici izni **istemez**.

**Windows:** `kurulum.cmd` dosyasına çift tıklayın.
- SmartScreen "Windows bilgisayarınızı korudu" derse: *Ek bilgi → Yine de çalıştır*.
- QZ Tray kurulurken Windows bir sertifika güvenlik uyarısı gösterirse *Evet* deyin
  (QZ Tray'in kendi yerel bağlantı sertifikasıdır).

**Linux:** Klasörde bir terminal açıp, `sudo` olmadan:

```bash
bash kurulum.cmd
```

Gerekenler: `curl` veya `wget`, `openssl`.

### Kurulum ne yapar?

| Adım | Windows | Linux |
|---|---|---|
| QZ Tray 2.3.0'ı indirip kurar | `C:\qz-tray` | `~/.local/opt/qz-tray` |
| Bu bilgisayara özel imza sertifikası + anahtar üretir | `%LOCALAPPDATA%\recetem-qz` | `~/.local/share/recetem-qz` |
| Sertifikayı QZ Tray'e tanıtır ve önceden onaylar | `override.crt`, `%APPDATA%\qz\allowed.dat` | `override.crt`, `~/.qz/allowed.dat` |
| Oturum açılınca QZ Tray'i başlatır | `HKCU\…\Run` | `~/.config/autostart/qz-tray.desktop` |
| **Reçete Yazdırma Ayarları** sayfasını üretip Chrome'da açar | `recetem-qz` klasöründe | `recetem-qz` klasöründe |

Bilgisayarda daha önce kurulmuş başka bir QZ Tray (ör. `C:\Program Files\QZ Tray`) varsa,
kurulum onun oturum açılışında başlamasını engeller; iki QZ Tray çakışmaz.

### Reçete Yazdırma Ayarları sayfası

Kurulumun sonunda açılır; kurulum bitene kadar kapatmayın.

1. QZ Tray'e bağlanır.
2. **Kağıt boyutu ve yazdırma yöntemi:** A5 veya A4.
   - *PDF ile yazdır (önerilen, varsayılan):* reçeteyi Chrome çizer, PDF olarak yazıcıya gider.
     Türkçe harfler ve yazı tipi ekrandaki gibi çıkar. Gönderme 1–3 saniye daha uzun sürer.
   - *HTML ile yazdır (daha hızlı):* reçeteyi QZ Tray kendisi çizer. Bazı bilgisayarlarda harfler
     bozulabilir; o zaman gelişmiş ayarlardaki yazı tipi seçeneklerine bakın.
3. **Yazı büyüklüğü:** %60–%110 arası (varsayılan %75, A5 için en uygun); kağıttaki yaklaşık boyut önizlenir.
4. **Yazıcı:** bilgisayardaki tüm yazıcılar listelenir, reçete yazıcısını seçersiniz.
5. **Test sayfası:** kağıdın kenarına çerçeve, Türkçe karakterler ve gri tonlar basar.
6. **Örnek reçete:** rastgele, anonim bir reçete basar ("ÖRNEK – GEÇERSİZ" yazılı).
   Düzgün çıktıysa *Evet*'e basın; çıkmadıysa sayfa, yazıcıyı ayrı adla ve A5 ayarıyla
   ekleme açıklamasını açar.
7. **Yer imi:** animasyonlu anlatımla, mavi düğmeyi yer imleri çubuğuna sürüklersiniz.
   Yer imi bir kez eklenir. Ayarlar QZ Tray'e kaydedilir (`~/.qz/sandbox/…/recete-ayarlari.json`,
   Windows'ta `%APPDATA%\qz\sandbox\…`); yer imi her yazdırmada güncel ayarları okur.
   QZ Tray'e ulaşamazsa yer imine eklendiği andaki ayarlarla basar.

**Gelişmiş ayarlar** (sayfanın altında):
- *Türkçe karakterler:* Güvenli kodlama (önerilen) · Bozuk karakterleri onar (“Ã§” → “ç”,
  “Ä±” → “ı”, “ÅŸ” → “ş”) · Olduğu gibi (UTF-8).
- *Yazı tipi:* Bilgisayarın yazı tipi (önerilen; Reçetem'in web yazı tipleri yüklenmez) · Reçetem'in yazı tipi.
- *Reçeteyi resim olarak gönder:* HTML yönteminde, yazı tipi değiştirmek de harfleri düzeltmezse.
- *Kenar boşluğu:* 0–20 mm (varsayılan 5).

Ayarları sonradan değiştirmek için `recetem-qz` klasöründeki *Recete Yazdirma Ayarlari.html*
dosyasını açın (ya da kurulumu yeniden çalıştırın). Değişiklikler yer imine kendiliğinden yansır;
yer imini yeniden eklemek gerekmez.

Kurulumu tekrar çalıştırmak güvenlidir: mevcut sertifika korunur.
QZ Tray'i yeniden indirip kurmak için: `kurulum.cmd --qz-yeniden`.

## Kullanım

1. Reçetem'de reçeteyi açın.
2. **Reçete Yazdır (QZ)** yer imine tıklayın.

Sayfanın üstünde **"Yazdırılıyor…"** bildirimi çıkar; reçete QZ Tray'e ulaşınca
"Yazıcıya gönderildi" yazıp kaybolur. Bu sürede sayfa kapatılmak istenirse tarayıcı uyarır.

İlk yazdırmada Chrome "yerel ağdaki cihazlara erişim" izni isterse **İzin ver** deyin. Daha önce
engellediyseniz adres çubuğundaki site ayarlarından açın.

## Yazıcı A5 basmıyorsa

Bazı yazıcı sürücüleri kağıt boyutunun ve siyah-beyaz ayarının QZ Tray tarafından değiştirilmesine
izin vermez. Aynı yazıcıyı ikinci kez, farklı bir adla (ör. `Recete A5`) ekleyip bu kopyanın
varsayılanlarını *A5 + siyah-beyaz* yapın, sonra ayar sayfasında onu seçin. Adım adım Windows ve
Linux anlatımı ayar sayfasının en altındadır.

## Geliştirme

`qz-recete.js` yer iminin okunabilir kaynağıdır; ayarları ayar sayfası doldurur.
Değiştirdikten sonra şablonu yeniden üretin ve kurulumu tekrar çalıştırın:

```bash
python3 araclar/sablon-olustur.py
```

| Dosya | Açıklama |
|---|---|
| `kurulum.cmd` | Tek kurulum dosyası (Windows: cmd + PowerShell, Linux: bash) |
| `ayarlar-sablon.html` | Ayar sayfası şablonu; kurulum sertifika, anahtar ve yer imi şablonunu içine yerleştirir |
| `qz-recete.js` | Yer iminin okunabilir kaynak kodu |
| `yer-imi-sablon.js` | Kaynaktan üretilmiş tek satırlık yer imi; `__CERT__`, `__KEY__`, `__PRINTER__`, `__PAPER__`, `__ZOOM__`, `__MARGIN__`, `__CHARSET__` yer tutucularıyla |
| `araclar/sablon-olustur.py` | `qz-recete.js` → `yer-imi-sablon.js` |

## Güvenlik

Her bilgisayarın imza anahtarı yalnızca o bilgisayarda üretilir ve depoya girmez. Yer imi ve ayar
sayfası bu anahtarı içerir: yer imini, ayar sayfasını veya `recetem-qz` klasörünü başkasıyla paylaşmayın. Anahtar ele
geçerse, o bilgisayardaki QZ Tray'e izin sorulmadan yazdırma isteği gönderilebilir; bu durumda
`recetem-qz` klasörünü silip kurulumu yeniden çalıştırın (yeni anahtar üretilir).

## Kaldırma

**Windows:** QZ Tray'i sistem tepsisinden kapatın; `C:\qz-tray` ve `%LOCALAPPDATA%\recetem-qz`
klasörlerini silin; `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` altındaki `QZ Tray`
değerini silin; yer imini silin.

**Linux:** QZ Tray'i kapatın; `~/.local/opt/qz-tray`, `~/.local/share/recetem-qz` ve
`~/.config/autostart/qz-tray.desktop` silin; yer imini silin.

## Lisans

MIT, ayrıntılar için `LICENSE` dosyasına bakın.
