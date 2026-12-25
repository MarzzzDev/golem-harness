FROM docker.io/library/node:22-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends chromium socat && rm -rf /var/lib/apt/lists/*
ENV HOME=/tmp CHROME_PATH=/usr/bin/chromium
COPY run.sh /run.sh
