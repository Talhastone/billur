<p align="center"><img src="docs/img/icon.png" width="96" alt="Billur"></p>

<h1 align="center">Billur Launcher</h1>

<p align="center">Cam gibi görünen bir Minecraft Java launcher. Linux, Windows ve Android için.</p>

<p align="center"><a href="https://talhastone.github.io/billur/"><b>İndirme sitesi</b></a> · <a href="#in-english">English</a></p>

## İndir

| Sistem | Dosya |
|---|---|
| Windows | [Billur-Kurulum-1.5.0.exe](https://github.com/Talhastone/billur/releases/download/minecraft-launcher/Billur-Kurulum-1.5.0.exe) |
| Debian / Ubuntu | [billur_1.5.0_amd64.deb](https://github.com/Talhastone/billur/releases/download/minecraft-launcher/billur_1.5.0_amd64.deb) |
| Arch Linux | [billur-1.5.0-1-any.pkg.tar.zst](https://github.com/Talhastone/billur/releases/download/minecraft-launcher/billur-1.5.0-1-any.pkg.tar.zst) |
| Android 8+ (64 bit) | [Billur.apk](https://github.com/Talhastone/billur/releases/download/minecraft-launcher/Billur.apk) |

iPhone / iPad sürümü yok.

![Ana ekran](docs/img/ana.png)

## Masaüstü özellikleri

- Instance'lar: Vanilla, Fabric, Quilt, Forge, NeoForge, OptiFine
- Modrinth mod tarayıcı
- FPS Boost (eski ve güçlü bilgisayarlar için)
- Billur Client: özel ana menü ve oyun içi menü modu (Fabric 1.21.11)
- Hesaplar: Offline, Ely.by, Microsoft (kendi uygulama kimliğinle)

![Instance ekranı](docs/img/instance.png)

## Kurulum

- **Debian / Ubuntu:** `sudo apt install ./billur_1.5.0_amd64.deb`
- **Arch:** `sudo pacman -U billur-1.5.0-1-any.pkg.tar.zst`
- **Windows:** kurulum sırasında internet gerekir. Dosya imzasız olduğu için Windows uyarı gösterebilir.
- **Android:** APK'yı indir, "bilinmeyen kaynak" iznini ver.

## Android sürümü

`Billur.apk`, [Zalith Launcher 2](https://github.com/ZalithLauncher/ZalithLauncher2) tabanlı,
**resmi olmayan değiştirilmiş bir sürümdür (Unofficial Modified Version)**. Zalith ekibiyle bağlantısı yoktur.

- Lisans: GPL-3.0 (üst projedeki ek şartlarla birlikte)
- Üst kaynak: https://github.com/ZalithLauncher/ZalithLauncher2/tree/845301186f4de4481417e070a187862f4ebcc598
- Değişiklikler: [`android/brand.py`](android/brand.py) (ad, ikon, tema, güncelleme kontrolü)
- APK'nın derlendiği dal: https://github.com/Talhastone/Schiko-Launcher/tree/billur-apk
- Yeniden derlemek için: **Actions → Billur APK → Run workflow**

Android'de Microsoft girişi çalışmaz; offline ve Ely.by kullanılabilir.

## Kaynaktan derleme (masaüstü)

```sh
npm install
npm test
sh build/arch.sh          # Arch paketi
python3 build/packages.py # .deb ve .exe
sh build/make_mod.sh      # oyun içi menü modu (JDK 21)
```

## Durum

Proje yeni. `.deb` paketinin kurulumu ve açılışı test edildi. Windows ve Android sürümleri henüz
gerçek cihazda denenmedi. Hata bulursan [Issues](https://github.com/Talhastone/billur/issues) sekmesinden yaz.

## In English

Billur is a glassy-looking Minecraft Java launcher for Linux, Windows and Android. The desktop app has instances
(Vanilla, Fabric, Quilt, Forge, NeoForge, OptiFine), a Modrinth browser and one-click performance presets.
The Android build is an **Unofficial Modified Version** of Zalith Launcher 2 (GPL-3.0). The user interface of the
desktop app is in Turkish. Windows and Android builds have not been tested on real devices yet.
You need to own Minecraft. Not affiliated with Mojang or Microsoft.

---

Masaüstü uygulaması yapay zekâ (Claude) ile yazıldı. Oynamak için Minecraft'a sahip olman gerekir.
Mojang veya Microsoft ile bağlantılı değildir.
