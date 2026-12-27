package billur.menu;

import net.minecraft.class_2561;
import net.minecraft.class_310;
import net.minecraft.class_332;
import net.minecraft.class_4185;
import net.minecraft.class_437;

/** The Billur menu. Buttons are vanilla widgets, so the Billur resource pack gives them the glass look. */
public final class MenuScreen extends class_437 {
    private static final String[] KEYS = { "fps", "cps", "keys", "clock", "session", "side", "accent" };
    private static final String[] NAMES = { "FPS", "CPS", "Tuşlar", "Saat", "Oturum", "Konum", "Renk" };
    private final class_437 parent;

    public MenuScreen(class_437 parent) {
        super(class_2561.method_43470("Billur Menü"));
        this.parent = parent;
    }

    private static String label(int i) {
        String k = KEYS[i];
        String v = k.equals("side") ? (Settings.right() ? "Sağ" : "Sol")
            : k.equals("accent") ? Settings.ACCENT_NAMES[Settings.accentIndex()]
            : Settings.on(k) ? "Açık" : "Kapalı";
        return NAMES[i] + ": " + v;
    }

    @Override
    protected void method_25426() {
        int left = field_22789 / 2 - 122, top = field_22790 / 2 - 58;
        for (int i = 0; i < KEYS.length; i++) {
            int index = i;
            method_37063(class_4185.method_46430(class_2561.method_43470(label(i)), button -> {
                Settings.change(KEYS[index]);
                button.method_25355(class_2561.method_43470(label(index)));
            }).method_46434(left + (i % 2) * 124, top + (i / 2) * 24, 120, 20).method_46431());
        }
        method_37063(class_4185.method_46430(class_2561.method_43470("Bitti"), button -> method_25419())
            .method_46434(left + 124, top + 72, 120, 20).method_46431());
    }

    // A flat dim instead of the vanilla blur, which is slow on weaker GPUs.
    @Override
    public void method_25420(class_332 g, int mouseX, int mouseY, float delta) {
        g.method_25294(0, 0, field_22789, field_22790, parent == null ? 0x66080A18 : 0xE00D0F1E);
    }

    @Override
    public void method_25394(class_332 g, int mouseX, int mouseY, float delta) {
        class_310 mc = class_310.method_1551();
        int x = field_22789 / 2 - 134, y = field_22790 / 2 - 94;
        Glass.panel(g, x, y, 268, 140, 0xC8161A36);
        g.method_25300(mc.field_1772, "B I L L U R", field_22789 / 2, y + 10, Settings.accent());
        g.method_25300(mc.field_1772, "menü", field_22789 / 2, y + 22, 0xFFA9AFD0);
        super.method_25394(g, mouseX, mouseY, delta);
    }

    @Override
    public void method_25419() { class_310.method_1551().method_1507(parent); }

    @Override
    public boolean method_25421() { return false; }
}
