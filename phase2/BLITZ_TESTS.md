# Blitz Devnet test report, 19 December 2026

The [production frontend](https://tarrrif-devnet.vercel.app/) used a local Ubuntu keeper through a temporary HTTPS tunnel. Railway and the portable Docker image still need a host smoke test.

## Three concurrent rooms

One MagicBlock account read at 06:55:39 UTC showed all three games trading. Health reported three active rooms, three workers and zero retries.

| Room ID | Seats | Evidence |
| --- | --- | --- |
| 9HX95TaBpV45DBFTB7FotetTuT9qieSaRAyYWgJJmhdZ | India and USA, six bots | [Round three strike](https://explorer.solana.com/tx/46g1V9RtB2fsMuEF7Y1cDXY8XcLKzDtiXDS2BzEjFcXWAm1MfT7eNjBXE58WoFseUibrYZXCsgDvCEva8wWcXPzA?cluster=devnet) |
| HbvvoUmgJcuPXdZaUh1g7gfV1oM4t5Tn7R7sYqpMx5Z7 | India and seven bots | [Trophy](https://explorer.solana.com/address/GoVsi7RNYbwiTDGMg8HW1DgZnB5KTq7LccLW6jMCn1EL?cluster=devnet) |
| AYkRXadArT4uCtJvEhFpf3Mg5W5yN1NnfG8d2K4Qf8Au | India and seven bots | [Trophy](https://explorer.solana.com/address/A54sxGYYC8JDK2sbG4tT655xziYG6AUXqpTjgDkcbaKk?cluster=devnet) |

## Browser coverage

- Only one Phantom browser was available. India was claimed in the shared room. USA used a separate Chrome test signer and recovered its seat after refresh. The Phantom-side refresh and two-extension test remain unverified.
- In two earlier invite games, isolated Chrome profiles used temporary test signers. India refreshed mid-round and confirmed Feed without another approval in each game. See [first award](https://explorer.solana.com/address/3NisA1navy7qPQNszVmvpRwQSrrh2bxtsh9KZ2RfVvMP?cluster=devnet) and [second award](https://explorer.solana.com/address/9eXHmpbDGUtT7CMdLopAHKzZon7BM5zSBKeEvUNWAnsk?cluster=devnet).
- Walletless Watch hid gameplay controls. At 390 by 844 CSS pixels the six primary action targets measured 59 by 60 pixels each. [Phone viewport screenshot](Blitz-phone.png).
- Browser-local faults produced RPC Retry, a delayed-round alert and a wrong-network warning from simulated wallet metadata. Watch recovered after retry. The delayed-round check invoked the button programmatically because the alert could disappear as fresh data arrived. Network detection depends on wallet metadata.

## Keeper and regression checks

A repeated signed creation returned the existing room. Altering the signed mode returned HTTP 401. Creating a fourth simultaneous room returned 429. Restarting the supervisor preserved room IDs and timers. After fixing a worker exit issue, completed games released slots for both solo games.

19 Rust, 7 keeper and bot, and 4 frontend tests passed. TypeScript passed. Browser scripts live in phase4/room-test.mjs and phase4/room-recovery.mjs. Use disposable Devnet rooms for gameplay tests.
