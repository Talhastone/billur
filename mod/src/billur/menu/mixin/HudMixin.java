package billur.menu.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import billur.menu.Hud;
import net.minecraft.class_329;
import net.minecraft.class_332;
import net.minecraft.class_9779;

@Mixin(value = class_329.class, remap = false)
public class HudMixin {
    @Inject(method = "method_1753(Lnet/minecraft/class_332;Lnet/minecraft/class_9779;)V", at = @At("TAIL"), remap = false)
    private void billur$hud(class_332 context, class_9779 ticks, CallbackInfo ci) {
        Hud.render(context);
    }
}
