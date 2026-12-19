# Blitz keeper on Railway or a Linux VPS

Use one always-on instance with persistent storage. The frontend stays on Vercel. The keeper makes outbound HTTPS requests to Solana Devnet and the MagicBlock Asia rollup.

## Dedicated devnet payer

Generate a fresh test-only wallet outside the checkout on a trusted computer with Solana CLI. Never reuse a development payer, upgrade authority or player key. These commands create a new file and print only its public address.

    umask 077
    mkdir -p "$HOME/.config/tarrrif"
    export ANCHOR_WALLET="$HOME/.config/tarrrif/railway-devnet.json"
    solana-keygen new --silent --no-bip39-passphrase --outfile "$ANCHOR_WALLET"
    solana-keygen pubkey "$ANCHOR_WALLET"

Request **2 devnet SOL** at [the faucet](https://faucet.solana.com/). Check with solana balance "$ANCHOR_WALLET" --url devnet. The three test lobbies used about 0.120 SOL before settlement and trophy rent. Costs vary. Top up below 0.3 SOL. The setup guard requires at least 0.1 SOL. Public users can consume the daily quota.

## Deploy from GitHub

1. Connect Railway to GitHub repository gowthamchoudhary/TARIFF. Create an empty project called tarrrif-blitz. Use production. From the repository root with the current Railway CLI installed, run the following commands. Select the empty project and environment when linking.

       git clone https://github.com/gowthamchoudhary/TARIFF.git
       cd TARIFF
       railway login
       railway link
       railway config plan
       railway config apply

2. Check the plan against [.railway/railway.ts](../.railway/railway.ts). Confirm only that project. See the [Railway infrastructure guide](https://docs.railway.com/infrastructure-as-code). Use branch main, context repository root and Dockerfile phase2/Dockerfile. The service runs one replica without sleeping. It mounts a private volume at /app/phase2/target. The HTTP health path is /healthz with a 120-second timeout. On Failure restarts up to ten times.
3. In tarrrif-keeper > Variables, use Railway's private editor to set and seal KEEPER_WALLET_JSON to the complete Solana CLI JSON keypair array. Never paste it in chat, a public terminal, Git or Vercel. Optional DEVNET_RPC selects a dedicated base-layer Devnet HTTPS endpoint. Seal that too if it contains credentials. Those are the only secrets. Initial startup will fail until the wallet secret exists.
4. Dashboard alternative to the CLI plan: choose Deploy from GitHub, select the same repository and branch, set RAILWAY_DOCKERFILE_PATH=phase2/Dockerfile and PORT=8787, and configure the volume, health and restart settings above. Leave build and start commands unset.
5. Deploy. In Settings > Networking generate an HTTPS domain targeting port 8787. Inspect Deploy Logs or run railway logs --service tarrrif-keeper. The startup line NEXT_PUBLIC_KEEPER prints the public address. Compare with step one.
6. Open https://YOUR-DOMAIN/healthz. Expect ok=true and counts for active rooms, workers, cap and retries. This is process health. Monitor persistent retries, balance and settlement failures separately. Worker exits retry after ten seconds. A 180-second watchdog restarts a stalled worker. Keep the private volume backed up. It holds generated host wallets, timers and settlement receipts.

## Move Vercel to Railway

In tarrrif-devnet > Settings > Environment Variables > Production, change **NEXT_PUBLIC_KEEPER_URL** to the Railway HTTPS origin without a suffix. This is the only URL setting. Set **NEXT_PUBLIC_KEEPER** to the public address printed in the logs when changing payers. Select Deployments > Redeploy on production. Both values are public and built into the frontend. No code changes are needed. Finish existing matches before the switch. Historical trophy lookups depend on the original payer address.

## Linux VPS

From the repo root with Docker and the wallet path exported above, ensure the wallet file is privately readable by container UID 1000. Use a persistent volume and a TLS reverse proxy to the loopback port.

    docker build -f phase2/Dockerfile -t tarrrif-rooms .
    docker volume create tarrrif-state
    docker run --rm -v "$ANCHOR_WALLET:/run/secrets/devnet.json:ro" tarrrif-rooms --address
    docker run -d --name tarrrif-rooms --restart unless-stopped -p 127.0.0.1:8787:8787 -v "$ANCHOR_WALLET:/run/secrets/devnet.json:ro" -v tarrrif-state:/app/phase2/target tarrrif-rooms
    docker logs -f tarrrif-rooms

The container drops privileges before the keeper reads signing material. Never run multiple supervisors on one volume. Use rooms.sh instead of the previous single-lobby service.sh.

## Limits and local development

Production ORIGINS defaults to https://tarrrif-devnet.vercel.app. The laptop launcher adds http://localhost:3000 and http://127.0.0.1:3105. CORS restricts browsers. Creation separately verifies an Ed25519 wallet signature over a mode, wallet, timestamp and nonce. The request expires after two minutes. The API accepts no transaction instructions. Watch is read-only in the UI. Solana accounts are public and room links are not an on-chain access control.

ROOM_CAP defaults to 3, DAILY_ROOMS to 24, WAITING_MINUTES to 15, TRADE to 60 and RESULTS to 15. One active creation per wallet. At most ROOM_CAP creations per rolling minute. POST attempts are limited to 40 per minute globally and 20 per source, or 8 with TRUST_CLOUDFLARE=1 behind Cloudflare only. Finished rooms release capacity after verified settlement and awarding. The index keeps finished entries 24 hours. Underfilled lobbies expire after 15 minutes and interrupted setup after 30. Private wallets and receipts stay on disk.

For the temporary laptop demo run bash local-rooms.sh from phase2 on Ubuntu. Read target/rooms.log. Use a Cloudflare Quick Tunnel targeting only http://127.0.0.1:8787. Its hostname changes on restart. Update the Vercel URL and redeploy each time. Keep the laptop and both processes running until the handoff.
