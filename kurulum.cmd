:; # Recetem QZ yazdirma kurulumu.  Windows: cift tiklayin.  Linux: bash kurulum.cmd
:; exec bash -c "$(sed -n '/^#LINUX-BASLA$/,/^#LINUX-BITIR$/p' "$0")" kurulum "$0" "$@"
@echo off
setlocal
set "RQZ_SELF=%~f0"
set "RQZ_ARGS=%*"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:RQZ_SELF); iex $s.Substring($s.IndexOf('#WINDOWS'+'-BASLA'))"
exit /b %errorlevel%

Bu dosya hem Windows (cmd + PowerShell) hem Linux (bash) kurulumudur.
Yukaridaki iki ":;" satiri Windows'ta etiket sayilip atlanir, Linux'ta asagidaki
LINUX bolumunu calistirir. Windows'ta "exit /b" satirinda cmd biter; PowerShell
WINDOWS bolumunu okuyup calistirir.

#LINUX-BASLA
# ============================ LINUX ==========================================
set -euo pipefail
SELF="$1"; shift
DIR=$(cd "$(dirname "$SELF")" && pwd)

QZ_VER=2.3.0
QZ_FILE_VER=2.3.0%2B1                 # GitHub'daki dosya adı: qz-tray-2.3.0+1-<mimari>.run
DEST="$HOME/.local/opt/qz-tray"      # QZ Tray'in --user kurulum yeri
DATA="$HOME/.local/share/recetem-qz" # bu bilgisayarın sertifikası, anahtarı ve yer imi

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m    %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mHATA: %s\033[0m\n' "$*" >&2; exit 1; }
ask()  { local a; read -r -p "$1" a </dev/tty || a=''; printf '%s' "$a"; }

[ "$(id -u)" != 0 ] || die "Kurulumu sudo ile değil, normal kullanıcı olarak çalıştırın: bash kurulum.cmd"
command -v openssl >/dev/null || die "openssl bulunamadı. Paket yöneticinizle 'openssl' kurun."
[ -f "$DIR/yer-imi-sablon.js" ] || die "yer-imi-sablon.js, kurulum.cmd ile aynı klasörde olmalı."

# 1) QZ Tray (yönetici izni olmadan, ~/.local/opt altına)
if [ -x "$DEST/qz-tray" ] && [ "${1:-}" != "--qz-yeniden" ]; then
  say "QZ Tray zaten kurulu: $DEST"
else
  case "$(uname -m)" in
    x86_64|amd64)  ARCH=x86_64 ;;
    aarch64|arm64) ARCH=arm64 ;;
    riscv64)       ARCH=riscv64 ;;
    *) die "Desteklenmeyen işlemci mimarisi: $(uname -m)" ;;
  esac
  TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
  URL="https://github.com/qzind/tray/releases/download/v$QZ_VER/qz-tray-$QZ_FILE_VER-$ARCH.run"
  say "QZ Tray $QZ_VER indiriliyor (yaklaşık 150 MB)..."
  if command -v curl >/dev/null; then curl -fL --progress-bar -o "$TMP/qz.run" "$URL"
  else wget -q --show-progress -O "$TMP/qz.run" "$URL"; fi
  say "QZ Tray kuruluyor (yönetici izni gerekmez)..."
  bash "$TMP/qz.run" -- --user
  [ -x "$DEST/qz-tray" ] || die "QZ Tray kurulamadı. Ayrıntı: ~/.qz/qz-install.log"
fi

# 2) Bu bilgisayara özel imza sertifikası (varsa yeniden kullanılır, yer imi geçerli kalır)
mkdir -p "$DATA"; chmod 700 "$DATA"
if [ ! -s "$DATA/private-key.pem" ] || [ ! -s "$DATA/override.crt" ]; then
  say "Bu bilgisayara özel imza sertifikası oluşturuluyor..."
  (
    umask 077
    openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 7300 \
      -subj "/CN=Recetem QZ Yazdirma/O=Recetem QZ" \
      -keyout "$DATA/gecici.pem" -out "$DATA/override.crt" 2>/dev/null
    openssl pkcs8 -topk8 -nocrypt -in "$DATA/gecici.pem" -out "$DATA/private-key.pem"
    rm -f "$DATA/gecici.pem"
  )
else
  say "Bu bilgisayarın mevcut sertifikası kullanılıyor."
fi
install -m 644 "$DATA/override.crt" "$DEST/override.crt"

# 3) Sertifikayı QZ Tray'de önceden "izin verildi" yap: "Allow" penceresi hiç çıkmaz
FP=$(openssl x509 -in "$DATA/override.crt" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g' | tr 'A-F' 'a-f')
FROM=$(date -u -d "$(openssl x509 -in "$DATA/override.crt" -noout -startdate | cut -d= -f2)" '+%Y-%m-%d %H:%M:%S')
TO=$(date -u -d "$(openssl x509 -in "$DATA/override.crt" -noout -enddate | cut -d= -f2)" '+%Y-%m-%d %H:%M:%S')
mkdir -p "$HOME/.qz"; touch "$HOME/.qz/allowed.dat"
grep -q "^$FP" "$HOME/.qz/allowed.dat" || \
  printf '%s\tRecetem QZ Yazdirma\tRecetem QZ\t%s\t%s\ttrue\n' "$FP" "$FROM" "$TO" >> "$HOME/.qz/allowed.dat"

# 4) Ayar sayfasını üret: sertifika, anahtar, QZ kütüphanesi ve yer imi şablonu gömülü
[ -f "$DIR/ayarlar-sablon.html" ] || die "ayarlar-sablon.html, kurulum.cmd ile aynı klasörde olmalı."
PAGE="$DATA/Recete Yazdirma Ayarlari.html"
KEY=$(grep -v -- '-----' "$DATA/private-key.pem" | tr -d '\r\n')
CERT=$(tr -d '\r' < "$DATA/override.crt")
TPL=$(tr -d '\r\n' < "$DIR/yer-imi-sablon.js")
P=$(cat "$DIR/ayarlar-sablon.html")
P=${P/@@SERTIFIKA@@/"$CERT"}; P=${P/@@ANAHTAR@@/"$KEY"}; P=${P/@@QZ_JS@@/"file://$DEST/demo/js/qz-tray.js"}
P=${P/@@SABLON@@/"$TPL"}
( umask 077; printf '%s\n' "$P" > "$PAGE" )
rm -f "$DATA/yer-imi.txt" "$DATA/yer-imi-ekle.html"

# 6) Oturum açılınca bu QZ Tray başlasın. Aynı adlı kullanıcı dosyası, varsa sistem genelindeki
#    (/etc/xdg/autostart) eski QZ Tray kısayolunu da geçersiz kılar; iki QZ Tray çakışmaz.
mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/qz-tray.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=QZ Tray
Exec="$DEST/qz-tray"
Path=$DEST
Icon=$DEST/qz-tray.svg
Terminal=false
X-GNOME-Autostart-enabled=true
EOF

# 7) Çalışan tüm QZ Tray'leri (eski kurulumlar dahil) kapat, bunu başlat (sertifikayı okusun)
say "QZ Tray yeniden başlatılıyor..."
pkill -u "$(id -u)" -f 'qz-tray[.]jar' 2>/dev/null || true
for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -u "$(id -u)" -f 'qz-tray[.]jar' >/dev/null || break; sleep 1; done
setsid -f "$DEST/qz-tray" >/dev/null 2>&1 </dev/null || nohup "$DEST/qz-tray" >/dev/null 2>&1 &

# 8) Ayar sayfasını Chrome'da aç (yazıcı/kağıt seçimi, test baskısı, yer imi)
say "Ayar sayfası açılıyor. Kurulumu oradan tamamlayın."
sleep 3
OPENED=0
for b in google-chrome google-chrome-stable chromium chromium-browser brave-browser microsoft-edge; do
  if command -v "$b" >/dev/null; then setsid -f "$b" "$PAGE" >/dev/null 2>&1 && OPENED=1; break; fi
done
[ "$OPENED" = 1 ] || xdg-open "$PAGE" >/dev/null 2>&1 || true

say "QZ Tray kuruldu."
echo "    QZ Tray:      $DEST (oturum açılınca otomatik başlar)"
echo "    Sertifika:    $DATA (bu bilgisayara özel, kimseyle paylaşmayın)"
echo "    Ayar sayfası: $PAGE"
echo "    Açılan sayfada yazıcıyı seçin, test baskısı yapın ve yer imini ekleyin."
echo "    Chrome yerel ağ / cihaz erişimi izni sorarsa 'İzin ver' deyin."
#LINUX-BITIR

#WINDOWS-BASLA
# ============================ WINDOWS (PowerShell 5.1+) ======================
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072

$Dir        = Split-Path -Parent $env:RQZ_SELF
$QzVer      = '2.3.0'
$QzFileVer  = '2.3.0%2B1'                       # GitHub'daki dosya adı: qz-tray-2.3.0+1-<mimari>.exe
$Dest       = 'C:\qz-tray'
$Data       = Join-Path $env:LOCALAPPDATA 'recetem-qz'
$QzUserDir  = Join-Path $env:APPDATA 'qz'
$Utf8       = New-Object Text.UTF8Encoding $false

function Say($m)  { Write-Host "`n==> $m" -ForegroundColor Green }
function Warn($m) { Write-Host "    $m" -ForegroundColor Yellow }

# --- DER/PEM yardımcıları (PKCS#8 anahtar dışa aktarımı için) ---
function DerLen([int]$n) {
  if ($n -lt 128) { return ,[byte[]]@($n) }
  if ($n -lt 256) { return ,[byte[]]@(0x81, $n) }
  return ,[byte[]]@(0x82, ($n -shr 8), ($n -band 0xFF))
}
function Der([byte]$tag, [byte[]]$body) {
  $l = New-Object Collections.Generic.List[byte]
  $l.Add($tag); $l.AddRange((DerLen $body.Length)); $l.AddRange($body)
  return ,$l.ToArray()
}
function DerInt([byte[]]$v) {
  $i = 0; while ($i -lt $v.Length - 1 -and $v[$i] -eq 0) { $i++ }
  $v = [byte[]]$v[$i..($v.Length - 1)]
  if ($v[0] -ge 0x80) { $v = [byte[]](@([byte]0) + $v) }
  return ,(Der 0x02 $v)
}
function JoinBytes([byte[][]]$parts) {
  $l = New-Object Collections.Generic.List[byte]
  foreach ($p in $parts) { $l.AddRange($p) }
  return ,$l.ToArray()
}
function Pem([string]$label, [byte[]]$der) {
  $b = [Convert]::ToBase64String($der)
  $lines = for ($i = 0; $i -lt $b.Length; $i += 64) { $b.Substring($i, [Math]::Min(64, $b.Length - $i)) }
  return "-----BEGIN $label-----`n" + ($lines -join "`n") + "`n-----END $label-----`n"
}

try {
  if (-not (Test-Path (Join-Path $Dir 'yer-imi-sablon.js'))) { throw 'yer-imi-sablon.js, kurulum.cmd ile aynı klasörde olmalı.' }

  # 1) QZ Tray -> C:\qz-tray (yönetici izni istemeden)
  if ((Test-Path "$Dest\qz-tray.exe") -and ($env:RQZ_ARGS -notmatch 'qz-yeniden')) {
    Say "QZ Tray zaten kurulu: $Dest"
  } else {
    $arch = 'x86_64'
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { $arch = 'arm64' }
    $exe = Join-Path $env:TEMP "qz-tray-$QzVer-$arch.exe"
    $url = "https://github.com/qzind/tray/releases/download/v$QzVer/qz-tray-$QzFileVer-$arch.exe"
    Say "QZ Tray $QzVer indiriliyor (yaklaşık 140 MB)..."
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
      & curl.exe -fL --progress-bar -o $exe $url
      if ($LASTEXITCODE -ne 0) { throw 'QZ Tray indirilemedi.' }
    } else {
      Invoke-WebRequest -Uri $url -OutFile $exe -UseBasicParsing
    }
    Say "QZ Tray $Dest klasörüne kuruluyor (yönetici izni istenmez)..."
    Warn "Windows bir sertifika güvenlik uyarısı gösterirse 'Evet' deyin (QZ Tray'in kendi bağlantı sertifikası)."
    $env:__COMPAT_LAYER = 'RunAsInvoker'     # kurucunun yönetici izni istemesini engeller
    $p = Start-Process -FilePath $exe -ArgumentList '/S', "/D=$Dest" -Wait -PassThru
    Remove-Item Env:\__COMPAT_LAYER -ErrorAction SilentlyContinue
    Remove-Item $exe -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path "$Dest\qz-tray.exe")) { throw "QZ Tray kurulamadı (çıkış kodu $($p.ExitCode))." }
  }

  # 2) Bu bilgisayara özel imza sertifikası (varsa yeniden kullanılır)
  New-Item -ItemType Directory -Force -Path $Data | Out-Null
  $crtPath = Join-Path $Data 'override.crt'
  $keyPath = Join-Path $Data 'private-key.pem'
  if (-not (Test-Path $crtPath) -or -not (Test-Path $keyPath)) {
    Say 'Bu bilgisayara özel imza sertifikası oluşturuluyor...'
    $dn  = New-Object Security.Cryptography.X509Certificates.X500DistinguishedName 'CN=Recetem QZ Yazdirma, O=Recetem QZ'
    $now = [DateTimeOffset]::UtcNow
    $cert = $null
    foreach ($type in 'Security.Cryptography.RSACng', 'Security.Cryptography.RSACryptoServiceProvider') {
      try {
        $rsa  = New-Object $type 2048
        $req  = New-Object Security.Cryptography.X509Certificates.CertificateRequest $dn, $rsa,
                  ([Security.Cryptography.HashAlgorithmName]::SHA256), ([Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $cert = $req.CreateSelfSigned($now.AddDays(-1), $now.AddYears(20))
        $k    = $rsa.ExportParameters($true)
        break
      } catch { $cert = $null; $err = $_.Exception.Message }
    }
    if (-not $cert) { throw "Sertifika oluşturulamadı: $err (Windows 10 / .NET Framework 4.7.2 veya üstü gerekir)" }
    $rsaKey = Der 0x30 (JoinBytes @((DerInt @(0)), (DerInt $k.Modulus), (DerInt $k.Exponent), (DerInt $k.D),
                              (DerInt $k.P), (DerInt $k.Q), (DerInt $k.DP), (DerInt $k.DQ), (DerInt $k.InverseQ)))
    $algId  = [byte[]](0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00)
    $pkcs8  = Der 0x30 (JoinBytes @((DerInt @(0)), $algId, (Der 0x04 $rsaKey)))
    [IO.File]::WriteAllText($crtPath, (Pem 'CERTIFICATE' $cert.RawData), $Utf8)
    [IO.File]::WriteAllText($keyPath, (Pem 'PRIVATE KEY' $pkcs8), $Utf8)
  } else {
    Say 'Bu bilgisayarın mevcut sertifikası kullanılıyor.'
  }
  Copy-Item $crtPath (Join-Path $Dest 'override.crt') -Force

  # 3) Sertifikayı QZ Tray'de önceden "izin verildi" yap: "Allow" penceresi hiç çıkmaz
  $crtB64 = (([IO.File]::ReadAllText($crtPath) -split "`r?`n") | Where-Object { $_ -and $_ -notmatch '-----' }) -join ''
  $c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 (,[Convert]::FromBase64String($crtB64))
  $fp = $c.Thumbprint.ToLower()
  New-Item -ItemType Directory -Force -Path $QzUserDir | Out-Null
  $allowed = Join-Path $QzUserDir 'allowed.dat'
  if (-not (Test-Path $allowed) -or -not (Select-String -Path $allowed -Pattern "^$fp" -Quiet)) {
    $line = "$fp`tRecetem QZ Yazdirma`tRecetem QZ`t" + $c.NotBefore.ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss') +
            "`t" + $c.NotAfter.ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss') + "`ttrue`n"
    [IO.File]::AppendAllText($allowed, $line, $Utf8)
  }

  # 4) Ayar sayfasını üret: sertifika, anahtar, QZ kütüphanesi ve yer imi şablonu gömülü
  if (-not (Test-Path (Join-Path $Dir 'ayarlar-sablon.html'))) { throw 'ayarlar-sablon.html, kurulum.cmd ile aynı klasörde olmalı.' }
  $page   = Join-Path $Data 'Recete Yazdirma Ayarlari.html'
  $keyB64 = (([IO.File]::ReadAllText($keyPath) -split "`r?`n") | Where-Object { $_ -and $_ -notmatch '-----' }) -join ''
  $tpl    = ([IO.File]::ReadAllText((Join-Path $Dir 'yer-imi-sablon.js'))).Trim()
  $html   = [IO.File]::ReadAllText((Join-Path $Dir 'ayarlar-sablon.html'))
  $html   = $html.Replace('@@SERTIFIKA@@', [IO.File]::ReadAllText($crtPath).Trim()).Replace('@@ANAHTAR@@', $keyB64)
  $html   = $html.Replace('@@QZ_JS@@', 'file:///' + ($Dest -replace '\\', '/') + '/demo/js/qz-tray.js').Replace('@@SABLON@@', $tpl)
  [IO.File]::WriteAllText($page, $html, $Utf8)
  Remove-Item (Join-Path $Data 'yer-imi.txt'), (Join-Path $Data 'yer-imi-ekle.html') -ErrorAction SilentlyContinue

  # 6) Oturum açılınca bu QZ Tray başlasın (yalnızca bu kullanıcı için, yönetici izni gerekmez).
  #    .autostart=0: varsa "Program Files" altındaki eski QZ Tray'in başlangıç kısayolu
  #    (--honorautostart ile çalışır) açılmaz, iki QZ Tray çakışmaz. Bizimki bu ayara bakmaz.
  Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'QZ Tray' -Value "`"$Dest\qz-tray.exe`""
  [IO.File]::WriteAllText((Join-Path $QzUserDir '.autostart'), '0', $Utf8)

  # 7) Çalışan tüm QZ Tray'leri (eski kurulumlar dahil) kapat, bunu başlat (sertifikayı okusun)
  Say 'QZ Tray yeniden başlatılıyor...'
  Get-Process -Name 'qz-tray', 'java', 'javaw' -ErrorAction SilentlyContinue |
    Where-Object { try { $_.Path -match '\\(qz-tray|QZ Tray)\\' } catch { $false } } |
    Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  Start-Process "$Dest\qz-tray.exe"

  # 8) Ayar sayfasını Chrome'da aç (yazıcı/kağıt seçimi, test baskısı, yer imi)
  Say 'Ayar sayfası açılıyor. Kurulumu oradan tamamlayın.'
  Start-Sleep -Seconds 3
  $chrome = $null
  foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe') {
    try { $v = (Get-ItemProperty -Path $k -ErrorAction Stop).'(default)'; if ($v -and (Test-Path $v)) { $chrome = $v; break } } catch {}
  }
  $pageUri = ([Uri]$page).AbsoluteUri
  if ($chrome) { Start-Process -FilePath $chrome -ArgumentList $pageUri } else { Start-Process $page }

  Say 'QZ Tray kuruldu.'
  Write-Host "    QZ Tray:       $Dest (oturum açılınca otomatik başlar)"
  Write-Host "    Sertifika:     $Data (bu bilgisayara özel, kimseyle paylaşmayın)"
  Write-Host "    Ayar sayfası:  $page"
  Write-Host "    Açılan sayfada yazıcıyı seçin, test baskısı yapın ve yer imini ekleyin."
  Write-Host "    Chrome yerel ağ / cihaz erişimi izni sorarsa 'İzin ver' deyin."
  $code = 0
} catch {
  Write-Host "`nHATA: $($_.Exception.Message)" -ForegroundColor Red
  $code = 1
}
Read-Host "`nKapatmak için Enter'a basın" | Out-Null
exit $code
