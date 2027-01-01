#!/usr/bin/env python3
"""public/images/*.jpg dosyalarının yanına aynı adlı .webp üretir (ProgressiveImage.tsx <picture> ile önce WebP'yi dener, JPEG yedektir).

JPEG asıl dosyadır (editör, stüdyo, paylaşım görselleri ve eski tarayıcılar onu kullanır); .webp yalnızca okurun tarayıcısına daha küçük dosya gönderir.
Kalite 80, method 6. WebP dosyası JPEG'den güncelse yeniden üretilmez. Her fotoğraf için .webp olmalıdır (tests/webp.test.js).

Kullanım:
  python3 scripts/make-webp.py          # eksik/eski .webp'leri üretir
  python3 scripts/make-webp.py --check  # yalnızca raporlar; eksik varsa 1 ile çıkar
Fotoğraf eklendikten/`optimize-images.py` çalıştırıldıktan sonra çalıştırın. Pillow gerekir.
"""
import glob, os, sys
from PIL import Image

IMG = os.path.join(os.path.dirname(__file__), '..', 'public', 'images')
check = '--check' in sys.argv
todo, made, saved = [], 0, 0
for jpg in sorted(glob.glob(os.path.join(IMG, '*.jpg'))):
    webp = jpg[:-4] + '.webp'
    if os.path.exists(webp) and os.path.getmtime(webp) >= os.path.getmtime(jpg):
        continue
    todo.append(os.path.basename(jpg))
    if check:
        continue
    with Image.open(jpg) as im:
        im.convert('RGB').save(webp, 'WEBP', quality=80, method=6)
    made += 1
    saved += os.path.getsize(jpg) - os.path.getsize(webp)
if check:
    print('eksik/eski:', *todo) if todo else print('tamam')
    sys.exit(1 if todo else 0)
print(f'{made} webp üretildi, JPEG\'e göre {saved // 1024} KB tasarruf')
