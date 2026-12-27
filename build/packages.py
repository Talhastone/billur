"""Builds a small .deb and a Windows .exe. Both fetch the official Electron runtime
while installing and verify its SHA-256, so each package stays a single small file."""
import json, os, shutil, subprocess, tempfile
from PIL import Image

pkg = json.load(open('package.json'))
VER = pkg['version']
EVER = json.load(open('node_modules/electron/package.json'))['version']
SUMS = json.load(open('node_modules/electron/checksums.json'))
def release(platform):
    name = f'electron-v{EVER}-{platform}-x64.zip'
    return f'https://github.com/electron/electron/releases/download/v{EVER}/{name}', SUMS[name]

os.makedirs('dist', exist_ok=True)
T = tempfile.mkdtemp()

def copy_app(dest):
    shutil.copytree('src', dest + '/src')
    shutil.copytree('node_modules/adm-zip', dest + '/node_modules/adm-zip')
    json.dump({'name': 'billur', 'productName': 'Billur', 'version': VER, 'main': pkg['main'], 'desktopName': 'billur.desktop'},
              open(dest + '/package.json', 'w'))

def write(path, text, mode=0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', newline='\n') as f: f.write(text)
    os.chmod(path, mode)

# ---- Debian / Ubuntu ----
D = T + '/deb'
copy_app(D + '/opt/billur/app')
url, sha = release('linux')
deps = ('ca-certificates, curl, unzip, xdg-utils, libnss3, libgbm1, libgtk-3-0t64 | libgtk-3-0, '
        'libasound2t64 | libasound2, libgl1, libxrandr2, libxcursor1, libxxf86vm1')
write(D + '/DEBIAN/control', f'Package: billur\nVersion: {VER}\nArchitecture: amd64\nMaintainer: Billur <billur@localhost>\n'
      f'Depends: {deps}\nSection: games\nPriority: optional\nDescription: Billur Minecraft launcher\n')
write(D + '/DEBIAN/postinst', f'''#!/bin/sh
set -e
[ "$1" = configure ] || exit 0
R=/opt/billur/runtime
if [ "$(cat $R/version 2>/dev/null)" != "{EVER}" ]; then
  T=$(mktemp -d)
  trap 'rm -rf "$T"' EXIT
  echo "Billur: Electron indiriliyor (yaklasik 100 MB)..."
  curl -fL --retry 3 -o "$T/electron.zip" "{url}"
  echo "{sha}  $T/electron.zip" | sha256sum -c -
  rm -rf $R
  unzip -q "$T/electron.zip" -d $R
  chmod -R a+rX $R
fi
chmod 4755 $R/chrome-sandbox
''', 0o755)
write(D + '/DEBIAN/postrm', '#!/bin/sh\nset -e\nif [ "$1" = remove ] || [ "$1" = purge ]; then rm -rf /opt/billur/runtime; fi\n', 0o755)
write(D + '/usr/bin/billur', '#!/bin/sh\nexec /opt/billur/runtime/electron /opt/billur/app "$@"\n', 0o755)
write(D + '/usr/share/applications/billur.desktop', '[Desktop Entry]\nType=Application\nName=Billur\nComment=Minecraft launcher\n'
      'Exec=billur\nIcon=billur\nTerminal=false\nCategories=Game;\nStartupWMClass=billur\n')
os.makedirs(D + '/usr/share/icons/hicolor/512x512/apps')
shutil.copy('build/icon.png', D + '/usr/share/icons/hicolor/512x512/apps/billur.png')
subprocess.run(['chmod', '-R', 'u=rwX,go=rX', D + '/opt', D + '/usr/share'], check=True)
os.chmod(D, 0o755)
subprocess.run(['dpkg-deb', '--root-owner-group', '--build', D, f'dist/billur_{VER}_amd64.deb'], check=True)

# ---- Windows ----
W = T + '/win'
copy_app(W + '/app')
Image.open('build/icon.png').save(W + '/billur.ico', sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
url, sha = release('win32')
UNINST = r'Software\Microsoft\Windows\CurrentVersion\Uninstall\Billur'
nsi = rf'''Unicode true
!include x64.nsh
!include MUI2.nsh
Name "Billur"
OutFile "{os.path.abspath('dist')}/Billur-Kurulum-{VER}.exe"
InstallDir "$LOCALAPPDATA\Programs\Billur"
RequestExecutionLevel user
!define MUI_ICON "{W}/billur.ico"
!define MUI_UNICON "{W}/billur.ico"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION Start
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Turkish"

Function .onInit
  ${{IfNot}} ${{RunningX64}}
    MessageBox MB_ICONSTOP "Billur 64 bit Windows 10 veya 11 ister."
    Abort
  ${{EndIf}}
FunctionEnd

Function Start
  Exec '"$INSTDIR\runtime\electron.exe" "$INSTDIR\app"'
FunctionEnd

Section
  InitPluginsDir
  ${{DisableX64FSRedirection}}
  DetailPrint "Electron indiriliyor (yaklasik 100 MB)..."
  nsExec::ExecToLog '"$SYSDIR\curl.exe" -fL --retry 3 -o "$PLUGINSDIR\electron.zip" "{url}"'
  Pop $0
  StrCmp $0 "0" 0 failed
  System::Call 'Kernel32::SetEnvironmentVariable(t "BILLUR_ZIP", t "$PLUGINSDIR\electron.zip")'
  nsExec::ExecToLog `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "if ((Get-FileHash -LiteralPath $$env:BILLUR_ZIP -Algorithm SHA256).Hash -ne '{sha}') {{ exit 1 }}"`
  Pop $0
  StrCmp $0 "0" 0 failed
  RMDir /r "$INSTDIR\runtime"
  CreateDirectory "$INSTDIR\runtime"
  nsExec::ExecToLog '"$SYSDIR\tar.exe" -xf "$PLUGINSDIR\electron.zip" -C "$INSTDIR\runtime"'
  Pop $0
  StrCmp $0 "0" 0 failed
  ${{EnableX64FSRedirection}}

  RMDir /r "$INSTDIR\app"
  SetOutPath "$INSTDIR\app"
  File /r "{W}/app/*"
  SetOutPath "$INSTDIR"
  File "{W}/billur.ico"
  CreateShortcut "$SMPROGRAMS\Billur.lnk" "$INSTDIR\runtime\electron.exe" '"$INSTDIR\app"' "$INSTDIR\billur.ico"
  CreateShortcut "$DESKTOP\Billur.lnk" "$INSTDIR\runtime\electron.exe" '"$INSTDIR\app"' "$INSTDIR\billur.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "{UNINST}" "DisplayName" "Billur"
  WriteRegStr HKCU "{UNINST}" "DisplayVersion" "{VER}"
  WriteRegStr HKCU "{UNINST}" "DisplayIcon" "$INSTDIR\billur.ico"
  WriteRegStr HKCU "{UNINST}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  Return
failed:
  ${{EnableX64FSRedirection}}
  MessageBox MB_ICONSTOP "Kurulum indirilemedi veya dosya bozuk. Internetini kontrol edip tekrar dene."
  Abort
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR\runtime"
  RMDir /r "$INSTDIR\app"
  Delete "$INSTDIR\billur.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\Billur.lnk"
  Delete "$DESKTOP\Billur.lnk"
  DeleteRegKey HKCU "{UNINST}"
SectionEnd
'''
open(W + '/billur.nsi', 'w', encoding='utf-8-sig').write(nsi)
subprocess.run(['makensis', '-V2', W + '/billur.nsi'], check=True)
