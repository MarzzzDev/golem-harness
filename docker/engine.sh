if command -v docker > /dev/null; then
    engine=docker
    as_me=(--user "$(id -u):$(id -g)")
elif command -v podman > /dev/null; then
    engine=podman
    as_me=(--userns=keep-id --security-opt label=disable)
else
    echo "Install Docker or Podman first, then run this again." >&2
    exit 1
fi
image=golem-body
