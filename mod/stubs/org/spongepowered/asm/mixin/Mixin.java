package org.spongepowered.asm.mixin;

import java.lang.annotation.*;
@Target(ElementType.TYPE) @Retention(RetentionPolicy.CLASS)
public @interface Mixin { Class<?>[] value(); boolean remap() default true; }
