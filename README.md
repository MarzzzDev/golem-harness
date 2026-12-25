# Golem for Windows

Play Minecraft Java Edition through a local dashboard or a signed-in Codex pilot. This fork of [coah80/golem-harness](https://github.com/coah80/golem-harness) uses a headless Mineflayer player. Your real Java profile appears to other players. No game window, server plugin or Docker is required.

## Start here

1. Extract the [source ZIP](https://github.com/MarzzzDev/golem-harness/archive/refs/heads/master.zip) to a writable folder. Install [Node.js LTS](https://nodejs.org/) 22 or newer. For solo play, also install [Java 21](https://adoptium.net/temurin/releases/?version=21) on PATH.
2. Double-click **Play.cmd**. The first run installs dependencies. Keep the launcher open. If the browser stays closed, open [the dashboard](http://127.0.0.1:3080).
3. Choose a world below. Enter the displayed code on Microsoft's linked page with the account that owns Minecraft Java. Only use a code from a connection you started. Never share it. Leave other game sessions using that profile first.
4. Use **Disconnect** when done. Wait for Offline before closing the terminal. Closing the browser alone leaves the player in game.

### Remote server

Enter a hostname or IP with an optional port. Use Auto detect or select a compatible Java 1.21.x version to skip the status ping. The client targets up to 1.21.11. Newer servers must already accept a compatible protocol. You need normal access and permission for bots. Servers requiring mods or resource packs may decline the connection. Bedrock and Realms invitations are unsupported.

### Solo world

Select Solo world, review the [Minecraft EULA](https://www.minecraft.net/en-us/eula), and choose Start solo if you agree. Golem downloads and checks the [official server](https://www.minecraft.net/en-us/download/server) for 1.21.11 and launches a private one-player survival world on 127.0.0.1 port 25584. It allows up to 2 GB of Java heap. World generation takes longer the first time. Microsoft authentication still needs internet.

The same persistent world reopens next time. Golem leaves existing launcher saves alone. Back up %LOCALAPPDATA%\GolemDesktop\solo\world while offline. For startup failures check Java 21, available memory, port 25584 and solo\logs\latest.log.

## Play

- **Dashboard** shows health, food, coordinates, a north-up display of nearby perceived entities and supply warnings. Save a waypoint and select it to return. Fill armor slots leaves existing gear alone. Try `gather resource=oak_log amount=4` in Actions and check Jobs.
- **Codex** opens via **Pilot.cmd** after joining. Use [Sign in with ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) in Codex CLI. Give it a goal such as “Save camp, gather four oak logs and return.” Normal approvals and plan limits apply. See [PILOT.md](PILOT.md).
- **Gemini** uses a manual round trip. Copy for Gemini places a limited snapshot on the clipboard, including coordinates and nearby entities. Paste it with your goal into Gemini, then review and paste the proposed steps into Plan a route. Nothing runs until you click Run plan. Google [retired consumer plan access in Gemini CLI](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals).
- **Fast plans** run up to eight steps locally with no model request between steps. Health, fire, air and dimension checks run between steps. Stop actions cancels remaining steps and requests movement and job cancellation. It cannot undo completed actions or instantly interrupt every operation. Disconnect for a full stop.

The desktop path skips the 3D viewer, video, screenshot and event-stream endpoints. Use scene or vista for perception. The original Linux setup is documented in [UPSTREAM.md](UPSTREAM.md).

## Privacy and tests

Protect Microsoft session files under %LOCALAPPDATA%\GolemDesktop\account. Forget saved sign-in removes that local cache while offline. Server settings and per-address waypoint data live under GolemDesktop too. Other programs on your PC can issue local driver commands. Use a trusted Windows session. Never forward port 3080. Only send game data you want to share to a model.

Run `npm test` with the launcher closed for a loopback simulation with mocked authentication. The optional GOLEM_TEST_BROWSER variable takes an Edge or Chrome executable path for dashboard tests.

Based on the MIT-licensed work of [Cormundus and contributors](https://github.com/cormundus/golem-harness). Unofficial project, unaffiliated with Mojang or Microsoft.
