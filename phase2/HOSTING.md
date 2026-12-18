# Always-on keeper

Run one instance on an always-on Linux host with Docker, persistent storage, outbound HTTPS to api.devnet.solana.com and devnet-as.magicblock.app, and a synchronized clock. No inbound port is required.

## Secrets and state

* Generate a dedicated Solana devnet fee payer outside the checkout. Fund it with test SOL via [the faucet](https://faucet.solana.com/). The service checks for 0.1 SOL before setup. Keep more in reserve for creation, delegation and trophy rent. Monitor the balance.
* Mount only its Solana CLI JSON keypair, read-only at /run/secrets/devnet.json. The file must be readable by container UID 1000. Do not copy an upgrade authority, Phantom seed, program keypair or Vercel credentials onto the host. Never pass the JSON itself in a command or environment variable.
* Keep the private volume at /app/phase2/target. It contains the active pointer, generated per-match host keys, and transaction receipts. Protect backups like the payer. A missing volume loses the ability to resume an active game.
* Set NEXT_PUBLIC_KEEPER to the payer's **public address** in Vercel and rebuild the frontend. This selects both the devnet directory and the trophy mint namespace. Stop the laptop worker after its match settles when switching hosts. An independently funded host can publish its first lobby before changing Vercel.

## Start

Run from the repository root. The Dockerfile-specific ignore file allowlists build inputs.

    docker build -f phase2/Dockerfile -t tarrrif-keeper .
    docker volume create tarrrif-state
    docker run -d --name tarrrif-keeper --restart unless-stopped \
      --mount type=bind,src=/srv/secrets/devnet.json,dst=/run/secrets/devnet.json,readonly \
      --mount type=volume,src=tarrrif-state,dst=/app/phase2/target \
      -e PLAYERS=1 -e WAIT=6 -e TRADE=60 -e RESULTS=15 tarrrif-keeper
    docker logs -f tarrrif-keeper

Wait for "Lobby ready". Gameplay begins only after the player threshold. The service requests VRF, runs bots, settles all ten accounts, verifies the trophy and publishes another lobby. Setup can take minutes with public RPC throttling. A new lobby costs devnet SOL each time. Stop with docker stop tarrrif-keeper. Restart with docker start tarrrif-keeper. Settings apply to the next newly created match. A persistent mint or settlement error keeps the current game for investigation. Check logs and restore funding before restarting.

## Ubuntu without Docker

With Node 24, bash and flock, install via npm ci in phase2. Set ANCHOR_WALLET to the absolute path of the dedicated JSON keypair and run bash service.sh under a process supervisor. The existing laptop uses ./live-service.sh and logs to target/service.log. Do not run a second manual keeper on the same state.
