package billur.menu;

import java.time.LocalTime;
import java.util.ArrayDeque;
import net.minecraft.class_310;
import net.minecraft.class_332;
import org.lwjgl.glfw.GLFW;

public final class Hud {
    private static final ArrayDeque<Long> FRAMES = new ArrayDeque<>(), LEFT = new ArrayDeque<>(), RIGHT = new ArrayDeque<>();
    private static final long STARTED = System.nanoTime();
    private static boolean leftDown, rightDown;
    private static final String[] lines = new String[4];
    private static long built;

    public static void render(class_332 g) {
        class_310 mc = class_310.method_1551();
        if (mc.field_1690.field_1842) return; // F1
        long window = mc.method_22683().method_4490(), now = System.nanoTime();
        boolean lmb = GLFW.glfwGetMouseButton(window, 0) == 1, rmb = GLFW.glfwGetMouseButton(window, 1) == 1;
        if (mc.field_1755 == null) {
            if (lmb && !leftDown) LEFT.add(now);
            if (rmb && !rightDown) RIGHT.add(now);
        }
        leftDown = lmb;
        rightDown = rmb;
        FRAMES.add(now);
        trim(FRAMES, now);
        trim(LEFT, now);
        trim(RIGHT, now);

        // Formatting text every frame wastes CPU on slow machines: four times a second is enough.
        if (now - built > 250_000_000L) {
            built = now;
            long s = (now - STARTED) / 1_000_000_000L;
            lines[0] = Settings.on("fps") ? FRAMES.size() + " FPS" : null;
            lines[1] = Settings.on("cps") ? LEFT.size() + " | " + RIGHT.size() + " CPS" : null;
            lines[2] = Settings.on("clock") ? String.format("%tR", LocalTime.now()) : null;
            lines[3] = Settings.on("session") ? String.format("%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : null;
        }
        int screen = g.method_51421(), y = 6;
        for (String line : lines) {
            if (line == null) continue;
            int w = mc.field_1772.method_1727(line) + 10;
            int x = Settings.right() ? screen - 6 - w : 6;
            Glass.panel(g, x, y, w, 15, 0xA0101430);
            g.method_25303(mc.field_1772, line, x + 5, y + 4, Settings.accent());
            y += 17;
        }
        if (!Settings.on("keys")) return;
        int x = Settings.right() ? screen - 6 - 64 : 6;
        key(g, mc, "W", down(window, 87), x + 22, y, 20, 18);
        key(g, mc, "A", down(window, 65), x, y + 20, 20, 18);
        key(g, mc, "S", down(window, 83), x + 22, y + 20, 20, 18);
        key(g, mc, "D", down(window, 68), x + 44, y + 20, 20, 18);
        key(g, mc, "LMB", lmb, x, y + 40, 31, 16);
        key(g, mc, "RMB", rmb, x + 33, y + 40, 31, 16);
        boolean space = down(window, 32);
        key(g, mc, "", space, x, y + 58, 64, 11);
        g.method_25294(x + 20, y + 63, x + 44, y + 64, space ? 0xFF10132A : 0xFFFFFFFF);
    }

    private static void trim(ArrayDeque<Long> q, long now) {
        while (!q.isEmpty() && now - q.peekFirst() > 1_000_000_000L) q.removeFirst();
    }

    private static boolean down(long window, int key) { return GLFW.glfwGetKey(window, key) == 1; }

    private static void key(class_332 g, class_310 mc, String label, boolean down, int x, int y, int w, int h) {
        Glass.panel(g, x, y, w, h, down ? Settings.accent() : 0xA0101430);
        g.method_25300(mc.field_1772, label, x + w / 2, y + (h - 8) / 2, down ? 0xFF10132A : 0xFFFFFFFF);
    }
}
