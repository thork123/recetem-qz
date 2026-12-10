// Reçete yazdırma: Chrome önizlemesi yerine QZ Tray ile doğrudan yazıcıya gönderir.
// Kurulum (kurulum.cmd) bu dosyadan üretilen yer-imi-sablon.js'e her bilgisayarın kendi sertifikasını yerleştirir.
(async () => {
  // ---- AYARLAR -------------------------------------------------------------
  // Buradaki değerler yedektir: her yazdırmada ayar sayfasının QZ Tray'e kaydettiği
  // güncel ayarlar okunur (ayar değişince yer imini yeniden eklemek gerekmez).
  let PRINTER = '__PRINTER__'; // yazıcı adı; boş ya da bulunamazsa varsayılan yazıcı
  let PAPER   = '__PAPER__';   // 'A5' veya 'A4'
  const num   = (v, d) => (v === '' || v === null || v === undefined || isNaN(v)) ? d : Number(v);
  let ZOOM    = num('__ZOOM__', 0.75);   // yazı büyüklüğü: 0.6 küçük … 1.1 büyük
  let MARGIN  = num('__MARGIN__', 5);   // kenar boşluğu, mm (gelişmiş)
  let CHARSET = '__CHARSET__';          // Türkçe karakter gönderimi (gelişmiş): 'ascii' önerilen, 'utf8', 'onar'
  let FONT    = 'sistem';               // 'sistem': bilgisayarın yazı tipi (önerilen), 'sayfa': Reçetem'in web yazı tipi
  let RASTER  = false;                  // true: sayfa yazıcıya resim olarak gönderilir (yalnızca HTML yönteminde)
  let METHOD  = 'pdf';                  // 'pdf': Chrome çizer, PDF olarak gönderilir (önerilen, harfler doğru); 'html': QZ çizer (daha hızlı)
  const SET_FILE = 'recete-ayarlari.json'; // QZ Tray'in bu sertifikaya özel klasöründe
  const COPIES  = 1;
  const QZ_JS   = [              // sırayla denenir
    'https://unpkg.com/qz-tray@2.3.0/qz-tray.js',
    'https://cdn.jsdelivr.net/npm/qz-tray@2.3.0/qz-tray.js',
  ];
  // -------------------------------------------------------------------------

  const SIZES = { A4: { width: 210, height: 297 }, A5: { width: 148, height: 210 } };
  let size = SIZES[PAPER] || SIZES.A5;

  const $ = window.jQuery;
  const area = $ && $('#prescriptionPrintArea');
  if (!area || !area.length) {
    alert('Reçete yazdırma alanı bulunamadı. Bu yer imini reçete imzalandıktan sonraki ekranda kullanın.');
    return;
  }

  // Çift tıklamaya karşı: önceki yazdırma bitmeden ikincisini başlatma
  if (window.__qzBusy) { alert('Yazdırma sürüyor, lütfen bekleyin.'); return; }
  window.__qzBusy = true;

  // "Yazdırılıyor" bildirimi; iş QZ Tray'e ulaşana kadar sayfanın kapatılmasını engeller
  const guard = (e) => { e.preventDefault(); e.returnValue = ''; return ''; };
  window.addEventListener('beforeunload', guard);
  const note = document.createElement('div');
  note.style.cssText = 'position:fixed;left:0;right:0;top:24px;margin:0 auto;width:380px;max-width:92vw;z-index:2147483647;'
    + 'background:#fff;color:#1d2430;border:1px solid #c9d0da;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);'
    + 'padding:16px 18px;font:15px/1.45 Arial,sans-serif;display:flex;gap:14px;align-items:center;text-align:left';
  note.innerHTML = '<style>@keyframes qzDon{to{transform:rotate(360deg)}}</style>'
    + '<span style="flex:none;width:24px;height:24px;box-sizing:border-box;border:3px solid #d6e2f8;border-top-color:#1a73e8;border-radius:999px;animation:qzDon .8s linear infinite"></span>'
    + '<span><b>Yazdırılıyor…</b><br><span style="font-size:13px;color:#5d6777">Reçete yazıcıya gönderilirken bu sayfayı kapatmayın.</span></span>';
  document.body.appendChild(note);
  const hideNote = () => { window.removeEventListener('beforeunload', guard); note.remove(); };
  let printed = false;
  try {

  // 1) QZ Tray kütüphanesini yükle (sayfada yoksa, yalnızca bir kez)
  if (!window.qz) {
    window.__qzLoad = window.__qzLoad || (async () => {
      for (const url of QZ_JS) {
        try {
          await new Promise((ok, fail) => {
            const s = document.createElement('script');
            s.src = url; s.onload = ok; s.onerror = () => { s.remove(); fail(); };
            document.head.appendChild(s);
          });
          if (window.qz) return;
        } catch (e) {}
      }
      throw new Error('yok');
    })();
    try { await window.__qzLoad; }
    catch (e) {
      window.__qzLoad = null;
      hideNote();
      alert('QZ Tray kütüphanesi yüklenemedi (site dış betikleri engelliyor olabilir).');
      return;
    }
  }
  const qz = window.qz;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Bağlantı: önce wss://localhost:8181, olmazsa ws://localhost:8182.
  // Yarım kalmış bir deneme varsa bitmesini bekler.
  const ensureConnected = async () => {
    let err;
    for (const opt of [{}, { usingSecure: false }]) {
      for (let i = 0; i < 20; i++) {
        if (qz.websocket.isActive()) return;
        try { await qz.websocket.connect(opt); return; }
        catch (e) {
          err = e;
          if (qz.websocket.isActive()) return;
          if (/already exists|not returned yet|previous disconnect/i.test(e && e.message)) { await sleep(500); continue; }
          break; // bu porttan olmadı, sıradakini dene
        }
      }
    }
    throw err;
  };

  // İmzalı kullanım: QZ Tray'deki override.crt ile eşleşen anahtarla imzala.
  // İlk seferde "Remember this decision" işaretlenince bir daha sormaz.
  const CERT = '__CERT__';
  const KEY  = '__KEY__';
  qz.security.setCertificatePromise((resolve) => resolve(CERT));
  qz.security.setSignatureAlgorithm('SHA512');
  qz.security.setSignaturePromise((toSign) => async (resolve, reject) => {
    try {
      window.__qzKey = window.__qzKey || await crypto.subtle.importKey('pkcs8',
        Uint8Array.from(atob(KEY), (c) => c.charCodeAt(0)),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, false, ['sign']);
      const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', window.__qzKey, new TextEncoder().encode(toSign));
      resolve(btoa(String.fromCharCode(...new Uint8Array(sig))));
    } catch (e) { reject(e); }
  });

  // Güncel ayarları QZ Tray'den oku (ayar sayfası kaydeder). Okunamazsa yer imindeki değerler kullanılır.
  try {
    await Promise.race([ensureConnected(), sleep(8000)]);
    if (qz.websocket.isActive()) {
      const txt = await Promise.race([qz.file.read(SET_FILE, { sandbox: true, shared: false }), sleep(4000).then(() => '')]);
      const a = txt ? JSON.parse(txt) : {};
      if (typeof a.printer === 'string') PRINTER = a.printer;
      if (SIZES[a.paper]) PAPER = a.paper;
      if (num(a.zoom, 0) >= 0.3 && num(a.zoom, 0) <= 2) ZOOM = Number(a.zoom);
      if (num(a.margin, -1) >= 0 && num(a.margin, -1) <= 30) MARGIN = Number(a.margin);
      if (['ascii', 'utf8', 'onar'].includes(a.charset)) CHARSET = a.charset;
      if (['sistem', 'sayfa'].includes(a.font)) FONT = a.font;
      if (typeof a.raster === 'boolean') RASTER = a.raster;
      if (['pdf', 'html'].includes(a.method)) METHOD = a.method;
      size = SIZES[PAPER] || SIZES.A5;
    }
  } catch (e) { console.warn('[QZ] Ayar dosyası okunamadı, yer imindeki ayarlar kullanılıyor:', e && e.message || e); }

  // 2) Yazdırılacak HTML'i hazırla
  const src = area[0];
  const clone = src.cloneNode(true);

  // ikon fontları QZ'de kutucuk olarak çıkıyor: ikonları kaldır
  const sAll = src.querySelectorAll('*'), cAll = clone.querySelectorAll('*');
  sAll.forEach((el, i) => {
    for (const p of ['::before', '::after']) {
      const c = getComputedStyle(el, p).content;
      if (c && /[-]/.test(c)) { cAll[i].classList.add('qz-noicon'); break; }
    }
  });
  const tw = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) if (/[-]/.test(n.data)) n.data = n.data.replace(/[-]/g, '');

  // canvas -> img (karekod/barkod canvas ise kaybolmasın)
  const srcCanvases = src.querySelectorAll('canvas');
  clone.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img');
    try { img.src = srcCanvases[i].toDataURL('image/png'); } catch (e) {}
    img.style.cssText = c.style.cssText;
    img.width = srcCanvases[i].width; img.height = srcCanvases[i].height;
    c.replaceWith(img);
  });

  // img -> PNG data URL (QZ çerez göremez; barkodlar BMP, logo çok büyük)
  const srcImgs = src.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((img, i) => {
    const o = srcImgs[i];
    if (!o || !o.complete || !o.naturalWidth) return;
    try {
      const k = Math.min(1, (o.width * 4 || o.naturalWidth) / o.naturalWidth);
      const cv = document.createElement('canvas');
      cv.width = Math.round(o.naturalWidth * k); cv.height = Math.round(o.naturalHeight * k);
      const cx = cv.getContext('2d');
      // beyazla doldurma yok: saydam resimler (filigran, damga) saydam kalsın, altındaki yazıyı örtmesin
      cx.drawImage(o, 0, 0, cv.width, cv.height);
      // gri tonlamaya çevir
      const px = cx.getImageData(0, 0, cv.width, cv.height), d = px.data;
      for (let j = 0; j < d.length; j += 4) { const g = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; d[j] = d[j + 1] = d[j + 2] = g; }
      cx.putImageData(px, 0, 0);
      img.src = cv.toDataURL('image/png');
      if (!img.getAttribute('width') && !img.style.width) img.style.width = o.width + 'px';
    } catch (e) { img.src = o.src; }
  });

  // form alanlarının o anki değerleri
  const srcInputs = src.querySelectorAll('input,textarea,select');
  clone.querySelectorAll('input,textarea,select').forEach((el, i) => {
    const o = srcInputs[i];
    if (el.tagName === 'TEXTAREA') el.textContent = o.value;
    else if (el.tagName === 'SELECT') [...el.options].forEach((op, j) => op.toggleAttribute('selected', j === o.selectedIndex));
    else if (o.type === 'checkbox' || o.type === 'radio') el.toggleAttribute('checked', o.checked);
    else el.setAttribute('value', o.value);
  });

  // sayfanın CSS'i (printThis'in yaptığı gibi)
  let css = '';
  for (const sh of document.styleSheets) {
    // @media print kurallarını düz kural yap (QZ sayfayı ekran gibi çizer)
    try { css += [...sh.cssRules].map((r) => (r.media && /print/.test(r.media.mediaText) && r.cssRules) ? [...r.cssRules].map((x) => x.cssText).join('\n') : r.cssText).join('\n') + '\n'; }
    catch (e) { if (sh.href) css += '@import url("' + sh.href + '");\n'; }
  }
  // Web yazı tipleri (Google Fonts, ikon fontları) QZ Tray'in baskı motorunda harfleri bozabiliyor:
  // 'sistem' kipinde hiç yüklenmez, bilgisayarın Türkçe harfleri olan yazı tipi kullanılır.
  const SYS_FONT = 'Arial,"Liberation Sans","DejaVu Sans",Tahoma,"Segoe UI",sans-serif';
  if (FONT === 'sistem') {
    css = css.replace(/@import[^;]*;/g, '').replace(/@font-face\s*\{[^}]*\}/g, '');
  }

  // Medula kuyruk uyarısı (eski yer imindeki mantık)
  let footer = '';
  if ($('#prescriptionQueueWarningDisplayArea').css('display') !== 'none') {
    try { const m = String(window.printPage).match(/footer:\s*'([^']*)'/); if (m) footer = m[1]; } catch (e) {}
    if (!footer) {
      footer = '<footer>Sayın Eczacı İş bu reçete Medula kesintisi nedeniyle kuyruk mekanizması üzerinden tanzim edilmiş olup reçeteyi karşılamadan önce;<br/>1- Reçetem Eczacı ekranından Medula numarası alıp almadığını kontrol ediniz.<br/>2- Başvuru sahibine SMS üzerinden reçetem numarası gelip gelmediğini sorunuz.<br/><b>Çağrı Merkezi 44 44 680</b></footer>';
    }
    footer = footer.replace(/position:\s*absolute;?/gi, ''); // QZ'de sayfa altına sabitleme yok, akışa ekle
  }

  // Türkçe karakterler: sayfa iso-8859-9; 'ascii' kipinde QZ'ye yalnızca ASCII gönderilir
  // (HTML'de &#NNN; , CSS'te \HHHH kaçışları) ki hiçbir kodlama dönüşümü bozamasın.
  // 'onar' kipi ayrıca "Ã§, Ä±, ÅŸ" gibi bozulmuş metni (UTF-8'in Latin-1/1252 okunmuşu) düzeltir.
  const ent = (s) => s.replace(/[^\x00-\x7f]/gu, (c) => '&#' + c.codePointAt(0) + ';');
  const cssEsc = (s) => s.replace(/[^\x00-\x7f]/gu, (c) => '\\' + c.codePointAt(0).toString(16) + ' ');
  const CP1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f'
    + '\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
  const byteOf = (c) => { const n = c.charCodeAt(0); if (n < 0x100) return n; const i = CP1252.indexOf(c); return i < 0 ? -1 : 0x80 + i; };
  const repair = (s) => s.replace(/[\u00c2-\u00f4][\u0080-\u00bf\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018-\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]{1,3}/g, (m) => {
    const b = [...m].map(byteOf);
    if (b.includes(-1)) return m;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(b)); } catch (e) { return m; }
  });
  const enc = (s) => CHARSET === 'utf8' ? s : ent(CHARSET === 'onar' ? repair(s) : s);
  const encCss = (s) => CHARSET === 'utf8' ? s : cssEsc(s);
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><base href="' + location.href + '">'
    + '<style>' + encCss(css) + '</style>'
    + '<style>html,body{margin:0;padding:0;background:#fff}footer{margin-top:8mm;font-size:11px}'
    + '#prescriptionPrintArea{width:auto!important;max-width:none!important;margin:0!important}'
    // siyah-beyaz: QZ Tray (colorType: grayscale) ve gri PNG'ye çevrilen resimler sağlar.
    // CSS filter kullanılmaz: QZ'nin HTML motorunda (JavaFX WebKit) sayfanın sağ kısmında gri gölge bırakıyordu.
    + '*,*:before,*:after{-webkit-filter:none!important;filter:none!important;-webkit-mask-image:none!important;mask-image:none!important}'
    + '*{color:#000!important;text-shadow:none!important}'
    // Chrome'daki "Arka plan grafikleri" kapalı gibi: arka plan rengi/resmi ve gölgeler basılmaz
    + '*,*:before,*:after{background-color:transparent!important;background-image:none!important;box-shadow:none!important}'
    + 'html,body{background:#fff!important}'
    // kaydırma çubukları kâğıtta siyah çizgi olarak çıkıyordu: kaldır, taşan tabloyu kesme
    + '*{overflow:visible!important}html,body{overflow:hidden!important}'
    + '::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}'
    + '.qz-noicon:before,.qz-noicon:after{content:none!important}'
    + (FONT === 'sistem' ? '*,*:before,*:after{font-family:' + SYS_FONT + '!important}' : '')
    + '</style>'
    + '</head><body>' + enc(clone.outerHTML + footer) + '</body></html>';

  // Sayfayı doldur: reçete uzunsa genişliği artırıp yüksekliğe tam sığacak genişliği bul
  // (yoksa sayfa yüksekliğe göre küçülür ve sağ taraf boş kalır)
  const availW = size.width - 2 * MARGIN, availH = size.height - 2 * MARGIN;
  const PX = 96 / 25.4;
  let pageWidth = availW / ZOOM;
  try {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;height:100px;border:0;visibility:hidden';
    document.body.appendChild(fr);
    await new Promise((ok) => { fr.onload = ok; fr.srcdoc = html; setTimeout(ok, 4000); });
    const fd = fr.contentDocument;
    try { await Promise.race([fd.fonts.ready, sleep(2000)]); } catch (e) {}
    const setW = (mm) => { fr.style.width = Math.round(mm * PX) + 'px'; const e = fd.documentElement; return { w: Math.max(e.scrollWidth / PX, mm), h: e.scrollHeight / PX }; };
    const fits = (mm) => { const r = setW(mm); return r.h / r.w <= availH / availW; };
    if (!fits(pageWidth)) {
      let lo = pageWidth, hi = pageWidth * 3;
      for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
      pageWidth = hi;
    }
    pageWidth = setW(pageWidth).w; // tablo taşıyorsa kesilmesin
    fr.remove();
  } catch (e) { console.warn('[QZ] ölçüm yapılamadı', e); }

  // ---- PDF ile yazdırma: reçeteyi Chrome çizer (harfler ekrandaki gibi), JPEG'e çevrilir, tek sayfalık PDF yapılır ----
  const H2C = ['https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js', 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'];
  // pageHMm: sayfa yüksekliği (kâğıt oranında); resim sayfanın üstüne yerleşir, ortalanıp aşağı kaymaz
  const pdfFromJpeg = (jpg, pw, ph, wMm, hMm, pageHMm) => {
    const W = (wMm * 72 / 25.4).toFixed(2), H = (hMm * 72 / 25.4).toFixed(2), PH = (Math.max(hMm, pageHMm) * 72 / 25.4).toFixed(2);
    const content = 'q ' + W + ' 0 0 ' + H + ' 0 ' + (PH - H).toFixed(2) + ' cm /Im0 Do Q';
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
      '<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n' + jpg + '\nendstream',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'];
    let out = '\x25PDF-1.4\n'; const off = [];
    objs.forEach((o, i) => { off.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    const x = out.length;
    out += 'xref\n0 6\n0000000000 65535 f \n' + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')
      + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n\x25\x25EOF\n';
    return btoa(out);
  };
  const htmlToPdf = async (html, widthMm, aspect) => {
    const PXMM = 96 / 25.4;
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;height:100px;width:' + Math.round(widthMm * PXMM) + 'px';
    document.body.appendChild(fr);
    try {
      await new Promise((ok) => { fr.onload = ok; fr.srcdoc = html; setTimeout(ok, 4000); });
      const w = fr.contentWindow, d = fr.contentDocument;
      try { await Promise.race([d.fonts.ready, sleep(2000)]); } catch (e) {}
      for (const u of H2C) {
        if (w.html2canvas) break;
        try { await new Promise((ok, no) => { const s = d.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; d.head.appendChild(s); }); } catch (e) {}
      }
      if (!w.html2canvas) throw new Error('PDF hazırlama kütüphanesi (html2canvas) yüklenemedi. Ayarlardan “HTML ile yazdır”ı seçebilirsiniz.');
      const el = d.documentElement, cw = el.scrollWidth, ch = el.scrollHeight;
      fr.style.height = ch + 'px';
      const scale = Math.min(3, Math.sqrt(24e6 / (cw * ch)));
      const cv = await w.html2canvas(d.body, { scale, backgroundColor: '#ffffff', logging: false, useCORS: true,
        width: cw, height: ch, windowWidth: cw, windowHeight: ch, scrollX: 0, scrollY: 0 });
      const jpg = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]);
      return pdfFromJpeg(jpg, cv.width, cv.height, cw / PXMM, ch / PXMM, cw / PXMM * aspect);
    } finally { fr.remove(); }
  };

  // PDF yöntemi: yazıcıya göndermeden önce bir kez hazırla
  let pdf = null;

  // 3) QZ Tray'e bağlan ve yazdır
  const doPrint = async () => {
    if (METHOD === 'pdf' && !pdf) pdf = await htmlToPdf(html, Math.ceil(pageWidth), availH / availW);
    await ensureConnected();
    let printer = null;
    if (PRINTER) { try { printer = await qz.printers.find(PRINTER); } catch (e) {} }
    if (Array.isArray(printer)) printer = printer[0] || null;
    if (!printer) printer = await qz.printers.getDefault();
    const cfg = qz.configs.create(printer, {
      size, units: 'mm', margins: MARGIN, copies: COPIES,
      scaleContent: true, colorType: 'grayscale', rasterize: RASTER,
    });
    await qz.print(cfg, [pdf
      ? { type: 'pixel', format: 'pdf', flavor: 'base64', data: pdf }
      // hesaplanan genişlikte çiz, sonra sayfaya sığdır
      : { type: 'pixel', format: 'html', flavor: 'plain', data: html, options: { pageWidth: Math.ceil(pageWidth) } },
    ]);
    printed = true;
    console.log('[QZ] Reçete gönderildi:', printer);
  };

  try {
    try { await doPrint(); }
    catch (e) {
      // bozuk/kopmuş bağlantı: kapat, yeniden bağlan, bir kez daha dene
      if (!/sendData|closed|not active|null/i.test(e && e.message)) throw e;
      console.warn('[QZ] Bağlantı yenileniyor:', e && e.message);
      try { await Promise.race([qz.websocket.disconnect(), sleep(2000)]); } catch (x) {}
      await sleep(500);
      await doPrint();
    }
  } catch (e) {
    console.error('[QZ]', e);
    hideNote();
    alert('QZ Tray ile yazdırılamadı: ' + (e && e.message || e)
      + '\n\nQZ Tray çalışıyor mu? Bağlantı izni verildi mi?');
  }

  } finally {
    window.__qzBusy = false;
    if (printed) {
      // QZ Tray işi aldı: kısa bir "gönderildi" gösterip kaldır
      window.removeEventListener('beforeunload', guard);
      note.innerHTML = '<span style="flex:none;width:24px;height:24px;border-radius:999px;background:#188038;color:#fff;display:grid;place-items:center;font-weight:bold">\u2713</span>'
        + '<b>Yazıcıya gönderildi</b>';
      setTimeout(hideNote, 1500);
    } else hideNote();
  }
})();
