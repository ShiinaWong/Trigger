import zstandard, json, sys
fp = sys.argv[1]
dctx = zstandard.ZstdDecompressor()
out = b''
with open(fp, 'rb') as f:
    with dctx.stream_reader(f) as r:
        while True:
            c = r.read(65536)
            if not c: break
            out += c
lines = out.decode('utf-8', errors='replace').strip().split('\n')
types = []
for l in lines:
    if l.strip().startswith('{'):
        try: types.append(json.loads(l).get('type'))
        except: pass
es = [i for i, t in enumerate(types) if t == 'session/end-seed']
print(json.dumps({'total': len(types), 'turns': types.count('turn/start'), 'esPositions': es, 'esCount': len(es)}))
