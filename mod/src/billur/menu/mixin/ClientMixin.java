package billur.menu.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import billur.menu.MenuScreen;
import net.minecraft.class_310;
import org.lwjgl.glfw.GLFW;

/** Right Shift opens the menu while no other screen is open. */
@Mixin(value = class_310.class, remap = false)
public class ClientMixin {
    private boolean billur$held;

    @Inject(method = "method_1574()V", at = @At("TAIL"), remap = false)
    private void billur$tick(CallbackInfo ci) {
        class_310 mc = (class_310) (Object) this;
        boolean down = GLFW.glfwGetKey(mc.method_22683().method_4490(), 344) == 1;
        if (down && !billur$held && mc.field_1755 == null) mc.method_1507(new MenuScreen(null));
        billur$held = down;
    }
}
