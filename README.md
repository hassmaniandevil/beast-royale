# Beast Royale

A web-based absurd party battle royale game. Last beast standing wins!

## Beast Royale arenas

The default client opens a landscape battle royale with twelve contestants and sixteen playable fantasy creatures. Pick a beast, choose an entry point, hunt for mutations and healing, conceal yourself in terrain, throw objects, and survive a gradually shrinking danger zone. Each match has a different safe-zone path. The Shattered Menagerie mixes an open-air aviary, grove, feeding paddock and plaza with a keeper hall. Blackstone Breakout connects barred cellblocks and guard halls with open exercise and quarry yards.

Eight beasts are initially available; earn coins and account XP from completed runs to unlock additional beasts, cosmetic armour and optional solo-only primers. In each match, gain XP and choose talents at levels 2–5; signature moves evolve at levels 3 and 5. The account and cosmetics are saved locally in your browser.

Play solo against eleven bots, or enter the same 3–12-character room code as friends. Rooms begin after a 12-second gathering period (or when all twelve seats are taken); bots fill empty seats. A disconnected participant becomes a bot.

Controls are WASD or arrow keys to move, mouse to aim, click or Space to attack, Q for the signature, Shift for defence and E to interact with objects. Move over glowing essence pickups to collect them. On touch screens, use the movement joystick and four action buttons. Turn your phone or tablet to landscape to enter a match.

The simulation is shared by the browser's solo mode and the authoritative room server. The development and preview clients proxy `/menagerie-socket` to port 3001. When hosting the static client separately, set `VITE_MENAGERIE_SOCKET_URL` at build time to your deployed game server's Menagerie WebSocket endpoint.

The original online arena remains accessible at `/online.html`.

## Classic features

- **9-19 players** per match
- **2-4 minute** rounds
- **5 starter beasts** with unique abilities
- **Chaos events** that shake up gameplay
- **Mobile & Desktop** support
- **No install required** - plays in browser

## Quick Start

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone or navigate to the project
cd beast-royale

# Install all dependencies
npm install

# Build shared module (required first time)
cd shared && npm run build && cd ..
```

### Development

Run both server and client in development mode:

```bash
npm run dev
```

Or run them separately:

```bash
# Terminal 1 - Server
npm run dev:server

# Terminal 2 - Client
npm run dev:client
```

### Access

- **Client**: http://localhost:5173
- **Server**: ws://localhost:3001
- **Health Check**: http://localhost:3001/health
- **Stats**: http://localhost:3001/stats

## Project Structure

```
beast-royale/
├── shared/           # Shared game logic (types, constants, physics)
│   └── src/
│       ├── types.ts      # TypeScript types
│       ├── constants.ts  # Game constants
│       ├── beasts.ts     # Beast definitions
│       ├── arenas.ts     # Arena definitions
│       ├── physics.ts    # Physics utilities
│       └── chaos.ts      # Chaos event system
├── server/           # Game server (Node.js + WebSocket)
│   └── src/
│       ├── index.ts      # Server entry point
│       ├── matchmaker.ts # Matchmaking system
│       ├── match.ts      # Match game logic
│       └── connections.ts # WebSocket management
├── client/           # Web client (Vite + Pixi.js)
│   └── src/
│       ├── main.ts       # Entry point
│       ├── game.ts       # Main game class
│       ├── renderer.ts   # Pixi.js rendering
│       ├── input.ts      # Input handling
│       ├── network.ts    # WebSocket client
│       └── ui.ts         # UI management
└── README.md
```

## Classic controls

### Desktop

| Action | Key |
|--------|-----|
| Move | WASD / Arrow Keys |
| Attack | Space / J |
| Ability | Q / E / K |
| Panic | P / Shift |

### Mobile

- **Left side**: Virtual joystick for movement
- **Right side**: Attack and Ability buttons
- **Top left**: Panic button

## Beasts

### Starter Beasts

1. **Rock Tortoise** - Heavy, slow, high knockback resistance
2. **Honk Goose** - Fast, annoying, cone knockback ability
3. **Stretchy Ferret** - Fastest, line attack ability
4. **Boom Frog** - Explosive belly flop ability
5. **Punch Crab** - Powerful punches, can only strafe

### Achievement Beasts (10 more unlockable)
### Premium Beasts (5 more purchasable)

## Architecture

### Server

- **Node.js** with **WebSocket** (ws library)
- **Server-authoritative** - all game logic runs on server
- **20 Hz** network tick rate
- **60 Hz** internal physics

### Client

- **Pixi.js** for WebGL rendering
- **Vite** for fast development
- Client prediction with server reconciliation
- Touch and keyboard support

### Networking

- WebSocket-based real-time communication
- Full state snapshots (optimized for simplicity)
- Input buffering and sequence numbers

## License

MIT
