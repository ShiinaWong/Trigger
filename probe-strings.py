import re
data = open('C:/Users/lmy91/AppData/Local/Programs/Antigravity/resources/bin/language_server.exe', 'rb').read()
found = set()
for m in re.finditer(rb'ANTIGRAVITY_[A-Z_]{3,40}', data):
    found.add(m.group().decode())
print('--- ANTIGRAVITY_ env-like strings:')
for f in sorted(found)[:20]:
    print(f)
found2 = set()
for m in re.finditer(rb'CSRF[A-Z_]{0,30}', data):
    found2.add(m.group().decode())
print('--- CSRF strings:')
for f in sorted(found2)[:10]:
    print(f)
# 找 csrf token 相关的 env/flag 上下文
for m in re.finditer(rb'[a-zA-Z_.-]{0,30}csrf[a-zA-Z_.-]{0,30}', data[:20000000]):
    s = m.group().decode(errors='replace')
    if len(s) > 6:
        print('ctx:', s)
