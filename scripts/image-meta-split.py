#!/usr/bin/env python3
"""src/data/image-meta.json (ana kayıt: boyut + sınıf + LQIP) -> iki küçük dosya:
  image-meta-lite.json  her görsel için w, h, kind, color (+ yalnızca ana sayfa kartlarında kullanılan `thumb` görsellerinin LQIP'i) — uygulama paketine girer
  image-lqip.json       bütün LQIP'ler — yalnızca yazı sayfasındaki bir görselin önizlemesi gerektiğinde tembel yüklenir (ProgressiveImage.tsx `loadLqip`)
Ana sayfa böylece ~145 KB yerine ~25 KB indirir. image-placeholders.py sonunda çağırır; tek başına da çalışır (tests/image-meta.test.js eşleşmeyi sınar).
"""
import json, os

ROOT = os.path.join(os.path.dirname(__file__), '..')
DATA = os.path.join(ROOT, 'src/data')
meta = json.load(open(os.path.join(DATA, 'image-meta.json'), encoding='utf-8'))
thumbs = {a['thumb'] for a in json.load(open(os.path.join(DATA, 'articles.json'), encoding='utf-8')) if a.get('thumb')}

lite = {k: {f: v[f] for f in ('w', 'h', 'kind', 'color') if f in v} | ({'lqip': v['lqip']} if k in thumbs else {}) for k, v in meta.items()}
lqip = {k: v['lqip'] for k, v in meta.items()}
for name, obj in (('image-meta-lite.json', lite), ('image-lqip.json', lqip)):
    with open(os.path.join(DATA, name), 'w', encoding='utf-8') as fh:
        json.dump(obj, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    print(f'{len(obj)} kayıt -> src/data/{name} ({os.path.getsize(os.path.join(DATA, name)) // 1024} KB)')
