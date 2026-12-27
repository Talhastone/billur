package billur.menu;

import java.io.IOException;
import java.io.Reader;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Properties;

/** config/billur-hud.properties */
public final class Settings {
    private static final Properties CFG = new Properties();
    private static final Path FILE = Paths.get("config", "billur-hud.properties");
    static final String[] ACCENT_NAMES = { "Nane", "Mavi", "Mor", "Pembe" };
    private static final int[] ACCENTS = { 0x8FF0D2, 0x9DB4FF, 0xD7A6FF, 0xFF9EB8 };

    static {
        if (Files.exists(FILE)) {
            try (Reader r = Files.newBufferedReader(FILE)) { CFG.load(r); }
            catch (IOException e) { System.err.println("[Billur] ayar okunamadi: " + e); }
        }
    }

    static int number(String key, int fallback) {
        try { return Integer.parseInt(CFG.getProperty(key, "")); }
        catch (NumberFormatException e) { return fallback; }
    }
    static boolean on(String key) { return number(key, key.equals("session") ? 0 : 1) != 0; }
    static boolean right() { return number("side", 0) == 1; }
    static int accentIndex() { return Math.floorMod(number("accent", 0), ACCENTS.length); }
    static int accent() { return 0xFF000000 | ACCENTS[accentIndex()]; }

    static void change(String key) {
        int v;
        if (key.equals("side")) v = right() ? 0 : 1;
        else if (key.equals("accent")) v = (accentIndex() + 1) % ACCENTS.length;
        else v = on(key) ? 0 : 1;
        CFG.setProperty(key, Integer.toString(v));
        try {
            Files.createDirectories(FILE.getParent());
            try (Writer out = Files.newBufferedWriter(FILE)) { CFG.store(out, "Billur"); }
        } catch (IOException e) { System.err.println("[Billur] ayar kaydedilemedi: " + e); }
    }
}
