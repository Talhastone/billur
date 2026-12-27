package billur.menu.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import billur.menu.MenuScreen;
import net.minecraft.class_2561;
import net.minecraft.class_310;
import net.minecraft.class_4185;
import net.minecraft.class_433;
import net.minecraft.class_437;
import net.minecraft.class_442;

/** Adds a "Billur" button to the title screen and the pause menu. */
@Mixin(value = { class_442.class, class_433.class }, remap = false)
public abstract class ButtonMixin extends class_437 {
    private ButtonMixin() { super(null); }

    @Inject(method = "method_25426()V", at = @At("TAIL"), remap = false)
    private void billur$button(CallbackInfo ci) {
        method_37063(class_4185.method_46430(class_2561.method_43470("Billur"),
            button -> class_310.method_1551().method_1507(new MenuScreen((class_437) (Object) this)))
            .method_46434(6, field_22790 - 34, 64, 20).method_46431());
    }
}
