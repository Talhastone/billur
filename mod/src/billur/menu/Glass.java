package billur.menu;

import net.minecraft.class_332;

/** A rounded translucent panel built from plain rectangles (no blur, so it costs next to nothing). */
final class Glass {
    static void panel(class_332 g, int x, int y, int w, int h, int color) {
        g.method_25294(x + 2, y, x + w - 2, y + 1, color);
        g.method_25294(x + 1, y + 1, x + w - 1, y + 2, color);
        g.method_25294(x, y + 2, x + w, y + h - 2, color);
        g.method_25294(x + 1, y + h - 2, x + w - 1, y + h - 1, color);
        g.method_25294(x + 2, y + h - 1, x + w - 2, y + h, color);
        g.method_25294(x + 2, y, x + w - 2, y + 1, 0x50FFFFFF); // highlight on the top edge
    }
}
