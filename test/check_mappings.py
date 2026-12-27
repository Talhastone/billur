"""Checks every Minecraft member the mod jar uses against Yarn's 1.21.11 mappings.
Usage: python3 -I test/check_mappings.py <yarn checkout> src/client/billur-menu.jar"""
import glob, re, subprocess, sys, tempfile, zipfile
yarn, jar = sys.argv[1], sys.argv[2]
members, classes = {}, set()
for f in glob.glob(yarn + '/mappings/**/*.mapping', recursive=True):
    stack = []
    for line in open(f, encoding='utf-8'):
        depth = len(line) - len(line.lstrip('\t'))
        p = line.split()
        if p[0] == 'CLASS':
            name = p[1].split('/')[-1]
            stack = stack[:depth] + [name if depth == 0 or '/' in p[1] else stack[depth - 1] + '$' + name]
            classes.add(stack[-1])
        elif p[0] in ('METHOD', 'FIELD') and len(p) >= 3:
            members.setdefault(stack[depth - 1], set()).add((p[1], p[-1]))
parents = {'MenuScreen': 'class_437', 'class_437': 'class_4068', 'class_4185': 'class_339', 'class_442': 'class_437', 'class_433': 'class_437'}
tmp = tempfile.mkdtemp()
zipfile.ZipFile(jar).extractall(tmp)
checked, bad = set(), []
for cls in glob.glob(tmp + '/billur/**/*.class', recursive=True):
    out = subprocess.run(['javap', '-c', '-p', '-v', cls], capture_output=True, text=True).stdout
    refs = re.findall(r'= (?:Methodref|Fieldref|InterfaceMethodref)\s.*?// +([\w/$]+)\."?([\w<>$]+)"?:(\S+)', out)
    for owner, name, desc in refs:
        if not name.startswith(('method_', 'field_')): continue
        short = owner.split('/')[-1]
        if short.endswith('Mixin'): short = 'class_437'
        c = short
        while c and (name, desc.replace('billur/menu/mixin/ButtonMixin', 'net/minecraft/class_437')) not in members.get(c, set()):
            c = parents.get(c)
        checked.add((short, name, desc))
        if not c: bad.append((short, name, desc))
    for target in re.findall(r'method=\["(method_\d+)(\([^"]*)"\]', out):
        if not any(target in m for m in members.values()): bad.append(('mixin',) + target)
        checked.add(('mixin',) + target)
print(f'{len(checked)} referans kontrol edildi, {len(set(bad))} hata')
for b in sorted(set(bad)): print('  ', b)
sys.exit(1 if bad else 0)
