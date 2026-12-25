#!/bin/bash
socat TCP-LISTEN:25565,bind=127.0.0.1,fork,reuseaddr UNIX-CONNECT:/pipe/minecraft.sock &
cd /golem
: > bot.log
trap 'kill $(jobs -p); exit' TERM
while true; do
    node bot.js >> bot.log 2>&1 &
    wait $!
    sleep 5
done
