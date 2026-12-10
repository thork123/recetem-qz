# qz-recete.js -> yer-imi-sablon.js
# qz-recete.js'i değiştirdikten sonra çalıştırın:  python3 araclar/sablon-olustur.py
# Şablon tek satırdır ve '__CERT__', '__KEY__', '__PRINTER__', '__PAPER__', '__ZOOM__', '__MARGIN__',
# '__CHARSET__' yer tutucularını içerir; ayar sayfası bunları o bilgisayarın sertifikası/anahtarı ve
# seçilen ayarlarla doldurur.
import re, pathlib

d = pathlib.Path(__file__).resolve().parent.parent
src = (d / 'qz-recete.js').read_text(encoding='utf-8')
out = []
for line in src.splitlines():
    s = line.strip()
    if not s or s.startswith('//'):
        continue
    out.append(re.sub(r'\s+//\s.*$', '', s))
code = ' '.join(out)
# Türkçe harfleri \uXXXX yap: yer imi tamamen ASCII olsun (sayfa iso-8859-9)
code = re.sub(r'[^\x00-\x7f]', lambda m: '\\u%04x' % ord(m.group()), code)
for ph in ('__CERT__', '__KEY__', '__PRINTER__', '__PAPER__', '__ZOOM__', '__MARGIN__', '__CHARSET__'):
    assert code.count("'" + ph + "'") == 1, ph
assert '%' not in code and code.isascii()
(d / 'yer-imi-sablon.js').write_text('javascript:' + code + '\n', encoding='utf-8', newline='\n')
print('yer-imi-sablon.js:', len(code), 'karakter')
