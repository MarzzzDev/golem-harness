package com.coah.claudelogin;

import com.mojang.authlib.GameProfile;
import io.netty.channel.ChannelHandlerContext;
import io.netty.channel.ChannelInboundHandlerAdapter;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.logging.Level;
import java.util.logging.Logger;
import net.minecraft.network.Connection;
import net.minecraft.network.protocol.handshake.ClientIntentionPacket;
import net.minecraft.network.protocol.login.ServerboundHelloPacket;
import net.minecraft.server.network.ServerLoginPacketListenerImpl;

final class LoginHandler extends ChannelInboundHandlerAdapter {
    private static final Method PRE_LOGIN = loginMethod("callPlayerPreLoginEvents");
    private static final Method FINISH_LOGIN = loginMethod("startOfflineClientVerification");

    private final GameProfile claude;
    private final byte[] key;
    private final Logger logger;
    private boolean keyMatched;

    LoginHandler(GameProfile claude, byte[] key, Logger logger) {
        this.claude = claude;
        this.key = key;
        this.logger = logger;
    }

    @Override
    public void channelRead(ChannelHandlerContext context, Object packet) throws Exception {
        if (packet instanceof ClientIntentionPacket intention) {
            keyMatched = MessageDigest.isEqual(key, intention.hostName().getBytes(StandardCharsets.UTF_8));
            super.channelRead(context, keyMatched ? withoutKey(intention) : packet);
            return;
        }
        if (packet instanceof ServerboundHelloPacket hello) {
            context.pipeline().remove(this);
            if (keyMatched && hello.name().equals(claude.name())) {
                logIn(context);
                return;
            }
        }
        super.channelRead(context, packet);
    }

    private ClientIntentionPacket withoutKey(ClientIntentionPacket intention) {
        return new ClientIntentionPacket(
            intention.protocolVersion(), "localhost", intention.port(), intention.intention()
        );
    }

    private void logIn(ChannelHandlerContext context) {
        Connection connection = (Connection) context.pipeline().get("packet_handler");
        ServerLoginPacketListenerImpl login = (ServerLoginPacketListenerImpl) connection.getPacketListener();
        login.requestedUsername = claude.name();
        login.requestedUuid = claude.id();
        Thread.ofVirtual().name("Claude login").start(() -> {
            try {
                GameProfile accepted = (GameProfile) PRE_LOGIN.invoke(login, claude);
                if (connection.isConnected()) {
                    FINISH_LOGIN.invoke(login, accepted);
                }
            } catch (ReflectiveOperationException error) {
                logger.log(Level.SEVERE, "Could not log Claude in", error);
                login.disconnect("Login failed");
            }
        });
    }

    private static Method loginMethod(String name) {
        try {
            Method method = ServerLoginPacketListenerImpl.class.getDeclaredMethod(name, GameProfile.class);
            method.setAccessible(true);
            return method;
        } catch (NoSuchMethodException error) {
            throw new IllegalStateException("This Paper version changed its login code", error);
        }
    }
}
