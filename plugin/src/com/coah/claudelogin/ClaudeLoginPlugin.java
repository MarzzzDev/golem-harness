package com.coah.claudelogin;

import com.destroystokyo.paper.event.profile.ProfileWhitelistVerifyEvent;
import com.google.common.collect.ImmutableMultimap;
import com.mojang.authlib.GameProfile;
import com.mojang.authlib.properties.Property;
import com.mojang.authlib.properties.PropertyMap;
import io.papermc.paper.network.ChannelInitializeListenerHolder;
import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import net.kyori.adventure.key.Key;
import net.kyori.adventure.text.Component;
import net.minecraft.core.UUIDUtil;
import net.minecraft.network.chat.SignedMessageChain;
import net.minecraft.server.network.ServerGamePacketListenerImpl;
import org.bukkit.craftbukkit.entity.CraftPlayer;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.AsyncPlayerPreLoginEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.plugin.java.JavaPlugin;

public final class ClaudeLoginPlugin extends JavaPlugin implements Listener {
    private static final String NAME = "Claude";
    private static final int MIN_KEY_LENGTH = 32;
    private static final Key CHANNEL_LISTENER = Key.key("claudelogin", "login");
    private static final Field CHAT_DECODER = chatDecoder();

    private GameProfile claude;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        String key = getConfig().getString("key", "");
        if (key.length() < MIN_KEY_LENGTH) {
            getLogger().severe("The key in config.yml needs at least " + MIN_KEY_LENGTH + " characters");
            getServer().getPluginManager().disablePlugin(this);
            return;
        }
        claude = new GameProfile(UUIDUtil.createOfflinePlayerUUID(NAME), NAME, skin());
        byte[] keyBytes = key.getBytes(StandardCharsets.UTF_8);
        ChannelInitializeListenerHolder.addListener(
            CHANNEL_LISTENER,
            channel -> channel.pipeline().addBefore(
                "packet_handler", "claude_login", new LoginHandler(claude, keyBytes, getLogger())
            )
        );
        getServer().getPluginManager().registerEvents(this, this);
    }

    @Override
    public void onDisable() {
        ChannelInitializeListenerHolder.removeListener(CHANNEL_LISTENER);
    }

    @EventHandler
    public void keepNameReserved(AsyncPlayerPreLoginEvent event) {
        if (event.getName().equalsIgnoreCase(NAME) && !event.getUniqueId().equals(claude.id())) {
            event.disallow(AsyncPlayerPreLoginEvent.Result.KICK_OTHER, Component.text("That name is reserved"));
        }
    }

    @EventHandler
    public void passWhitelist(ProfileWhitelistVerifyEvent event) {
        if (claude.id().equals(event.getPlayerProfile().getId())) {
            event.setWhitelisted(true);
        }
    }

    @EventHandler
    public void acceptUnsignedChat(PlayerJoinEvent event) throws IllegalAccessException {
        if (event.getPlayer().getUniqueId().equals(claude.id())) {
            ServerGamePacketListenerImpl connection = ((CraftPlayer) event.getPlayer()).getHandle().connection;
            CHAT_DECODER.set(connection, SignedMessageChain.Decoder.unsigned(claude.id(), () -> false));
        }
    }

    private static Field chatDecoder() {
        try {
            Field field = ServerGamePacketListenerImpl.class.getDeclaredField("signedMessageDecoder");
            field.setAccessible(true);
            return field;
        } catch (NoSuchFieldException error) {
            throw new IllegalStateException("This Paper version changed its chat code", error);
        }
    }

    private PropertyMap skin() {
        String value = getConfig().getString("skin.value", "");
        String signature = getConfig().getString("skin.signature", "");
        if (value.isEmpty() || signature.isEmpty()) {
            return PropertyMap.EMPTY;
        }
        return new PropertyMap(ImmutableMultimap.of("textures", new Property("textures", value, signature)));
    }
}
