#!/bin/sh
# Builds a small Arch package that uses the system electron. Needs bsdtar and zstd.
set -e
cd "$(dirname "$0")/.."
VER=$(node -p 'require("./package.json").version')
P=$(mktemp -d); chmod 755 "$P"; L=$P/usr/lib/billur
mkdir -p $L/node_modules $P/usr/bin $P/usr/share/applications $P/usr/share/icons/hicolor/512x512/apps dist
cp -r src $L/; cp -r node_modules/adm-zip $L/node_modules/
node -e 'const p=require("./package.json");require("fs").writeFileSync(process.argv[1],JSON.stringify({name:p.name,productName:"Billur",version:p.version,main:p.main,desktopName:"billur.desktop"}))' $L/package.json
printf '#!/bin/sh\nexec /usr/bin/electron /usr/lib/billur "$@"\n' > $P/usr/bin/billur; chmod 755 $P/usr/bin/billur
printf '[Desktop Entry]\nType=Application\nName=Billur\nComment=Minecraft launcher\nExec=billur\nIcon=billur\nTerminal=false\nCategories=Game;\nStartupWMClass=billur\n' > $P/usr/share/applications/billur.desktop
cp build/icon.png $P/usr/share/icons/hicolor/512x512/apps/billur.png
{
  printf 'pkgname = billur\npkgbase = billur\npkgver = %s-1\npkgdesc = Billur Minecraft launcher\nbuilddate = %s\npackager = Billur\nsize = %s\narch = any\nlicense = MIT\n' "$VER" "$(date +%s)" "$(du -sb $P/usr | cut -f1)"
  for d in electron libglvnd libxrandr libxcursor libxxf86vm; do echo "depend = $d"; done
} > $P/.PKGINFO
OUT=$PWD/dist/billur-$VER-1-any.pkg.tar.zst
cd $P
LANG=C bsdtar -czf .MTREE --format=mtree --uid 0 --gid 0 --options='!all,use-set,type,uid,gid,mode,time,size,md5,sha256,link' .PKGINFO usr
bsdtar --zstd --uid 0 --gid 0 --uname root --gname root -cf "$OUT" .PKGINFO .MTREE usr
echo "$OUT"
