import { WebSocket } from 'ws';
import { Menagerie } from '@beast-royale/shared';

type Input = Menagerie.Input;
type Match = Menagerie.Match;
type Entity = Menagerie.Entity;

interface Seat {
  socket: WebSocket;
  beastId: Menagerie.BeastId;
  entityId?: string;
  entryIndex: number;
  input: Input;
  placement: number;
  survived: number;
  lastInput: number;
}

interface Room {
  code: string;
  arenaId: Menagerie.ArenaId;
  seats: Set<Seat>;
  startAt: number;
  match?: Match;
  lastSnapshot: number;
}

const idle = (): Input => ({ x: 0, y: 0 });
const tickSeconds = 1 / 30;
const roomLimit = 40;
const maxPlayers = Menagerie.CONTESTANT_COUNT;

function send(socket: WebSocket, packet: unknown) {
  if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 256_000) return;
  socket.send(JSON.stringify(packet));
}

function inputFrom(value: unknown): Input {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const component = (key: string) => typeof raw[key] === 'number' && Number.isFinite(raw[key])
    ? Math.max(-1, Math.min(1, raw[key] as number)) : 0;
  const x = component('x');
  const y = component('y');
  const scale = Math.max(1, Math.hypot(x, y));
  const aim = (key: string, limit: number) => typeof raw[key] === 'number' && Number.isFinite(raw[key])
    ? Math.max(0, Math.min(limit, raw[key] as number)) : undefined;
  return {
    x: x / scale, y: y / scale,
    aimX: aim('aimX', Menagerie.MAP.width), aimY: aim('aimY', Menagerie.MAP.height),
    attack: raw.attack === true, signature: raw.signature === true,
    defence: raw.defence === true, interact: raw.interact === true,
    talent: raw.talent==='power'||raw.talent==='guard'||raw.talent==='agility'?raw.talent:undefined,
  };
}

function assignBeast(entity: Entity, beastId: Menagerie.BeastId) {
  const beast = Menagerie.BEASTS.find(item => item.id === beastId)!;
  entity.beastId = beast.id;
  entity.name = beast.name;
  entity.hp = beast.hp;
  entity.maxHp = beast.hp;
  entity.radius = beast.radius;
  entity.signatureCd = 0;
}

function start(room: Room) {
  const seats = [...room.seats];
  const match = Menagerie.createMatch(seats[0].beastId, room.arenaId, seats[0].entryIndex);
  const used = new Set<string>();
  // Reserve requested entries first, then place duplicate choices in the closest unused entry.
  const remaining: Seat[] = [];
  const assign = (seat: Seat, entity: Entity) => {
    assignBeast(entity, seat.beastId);
    seat.entityId = entity.id;
    used.add(entity.id);
  };
  for (const seat of seats) {
    const entity = match.entities.find(e => e.spawnIndex === seat.entryIndex && !used.has(e.id));
    if (entity) assign(seat, entity);
    else remaining.push(seat);
  }
  const map = Menagerie.mapFor(match);
  for (const seat of remaining) {
    const requested = map.spawnPoints[seat.entryIndex];
    const entity = match.entities.filter(e => !used.has(e.id)).sort((a,b) =>
      Math.hypot(a.x-requested.x,a.y-requested.y)-Math.hypot(b.x-requested.x,b.y-requested.y))[0];
    if (entity) assign(seat, entity);
  }
  room.match = match;
}

function snapshot(room: Room, seat: Seat) {
  const match = room.match!;
  const own = match.entities.find(entity => entity.id === seat.entityId);
  if (!own) return;
  // Living players receive only enemies visible from their own position.
  const viewer = own.alive ? own : match.entities.find(entity => entity.alive) ?? own;
  const visible = (target: { x: number; y: number }) => Menagerie.visibleFrom(match, viewer, target);
  const clearInk = { ...match, fx: match.fx.filter(effect => effect.kind !== 'smoke') };
  const entities = [own, ...match.entities.filter(entity => entity !== own && (entity === viewer || visible(entity)))];
  const winner = match.finished ? match.entities.find(entity => entity.id === match.winner) : undefined;
  const projected: Match = {
    ...match,
    safePlan: [], // Do not reveal future circles to online clients.
    entities: entities.map(entity => ({
      ...entity,
      botGoal: undefined, botTarget: undefined, buffered: undefined,
    })),
    props: match.props.filter(prop => prop.active && visible(prop)),
    loot: match.loot.filter(loot => loot.active && visible(loot)),
    fx: match.fx.filter(effect =>
      visible(effect) || (effect.owner === own.id && effect.kind !== 'hit') ||
      (effect.kind === 'smoke' && Menagerie.visibleFrom(clearInk, viewer, effect))),
  };
  send(seat.socket, {
    type: 'snapshot', match: projected,
    alive: match.entities.filter(entity => entity.alive).length,
    placement: own.alive && match.finished ? 1 : seat.placement,
    survived: own.alive ? match.elapsed : seat.survived,
    winnerName: winner?.name,
  });
}

export class MenagerieRooms {
  private rooms = new Map<string, Room>();
  private timer = setInterval(() => this.tick(), tickSeconds * 1000);

  connect(socket: WebSocket) {
    let room: Room | undefined;
    let seat: Seat | undefined;

    const leave = () => {
      if (!room || !seat) return;
      room.seats.delete(seat);
      if (room.seats.size === 0) this.rooms.delete(room.code);
      room = undefined;
      seat = undefined;
    };
    socket.on('close', leave);
    socket.on('error', leave);
    socket.on('message', (raw, binary) => {
      if (binary || raw.toString().length > 4096) return;
      let packet: Record<string, unknown>;
      try {
        packet = JSON.parse(raw.toString());
        if (!packet || typeof packet !== 'object') return;
      } catch { return; }

      if (packet.type === 'join' && !seat) {
        const code = typeof packet.code === 'string' ? packet.code.trim().toUpperCase() : '';
        const beast = Menagerie.BEASTS.find(item => item.id === packet.beastId);
        const arenaId: Menagerie.ArenaId = packet.arenaId === 'prison' ? 'prison' : 'zoo';
        if (!/^[A-Z0-9]{3,12}$/.test(code) || !beast) {
          send(socket, { type: 'error', message: 'Use a room code of 3–12 letters or numbers.' });
          return;
        }
        const existing = this.rooms.get(code);
        if (existing?.match || (existing && existing.seats.size >= maxPlayers)) {
          send(socket, { type: 'error', message: 'This room is already in battle. Choose another code.' });
          return;
        }
        if (!existing && this.rooms.size >= roomLimit) {
          send(socket, { type: 'error', message: 'All arenas are busy. Try again shortly.' });
          return;
        }
        room = existing ?? { code, arenaId, seats: new Set(), startAt: Date.now() + 12_000, lastSnapshot: 0 };
        this.rooms.set(code, room);
        const entryIndex = typeof packet.entryIndex === 'number' && Number.isInteger(packet.entryIndex) && packet.entryIndex >= 0 && packet.entryIndex < maxPlayers ? packet.entryIndex : 0;
        seat = { socket, beastId: beast.id, entryIndex, input: idle(), placement: maxPlayers, survived: 0, lastInput: Date.now() };
        room.seats.add(seat);
        if (room.seats.size === maxPlayers) room.startAt = Date.now();
        send(socket, { type: 'waiting', code, arenaId: room.arenaId, count: room.seats.size, seconds: Math.max(0, Math.ceil((room.startAt - Date.now()) / 1000)) });
      } else if (packet.type === 'input' && seat && room?.match && !room.match.finished) {
        const next = inputFrom(packet.input);
        seat.input = {
          ...next,
          signature: next.signature || seat.input.signature,
          defence: next.defence || seat.input.defence,
          interact: next.interact || seat.input.interact,
          attack: next.attack || seat.input.attack,
          talent:next.talent??seat.input.talent,
        };
        seat.lastInput = Date.now();
      }
    });
  }

  private tick() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.seats.size === 0) {
        this.rooms.delete(room.code);
        continue;
      }
      if (!room.match) {
        if (now < room.startAt) {
          if (now - room.lastSnapshot >= 500) {
            room.lastSnapshot = now;
            for (const seat of room.seats) send(seat.socket, {
              type: 'waiting', code: room.code, arenaId: room.arenaId, count: room.seats.size,
              seconds: Math.ceil((room.startAt - now) / 1000),
            });
          }
          continue;
        }
        start(room);
      }
      const match = room.match!;
      if (match.finished) continue;
      const inputs = new Map<string, Input>();
      const before = new Map(match.entities.map(entity => [entity.id, entity.alive]));
      for (const seat of room.seats) {
        if (seat.entityId) inputs.set(seat.entityId, now - seat.lastInput < 750 ? seat.input : idle());
        seat.input = { ...seat.input, attack: false, signature: false, defence: false, interact: false, talent:undefined };
      }
      Menagerie.stepMatch(match, idle(), tickSeconds, inputs);
      for (const seat of room.seats) {
        const entity = match.entities.find(item => item.id === seat.entityId);
        if (entity && before.get(entity.id) && !entity.alive) {
          seat.placement = match.entities.filter(item => item.alive).length + 1;
          seat.survived = match.elapsed;
        }
      }
      if (match.finished || now - room.lastSnapshot >= 65) {
        room.lastSnapshot = now;
        for (const seat of room.seats) snapshot(room, seat);
      }
    }
  }

  shutdown() {
    clearInterval(this.timer);
    for (const room of this.rooms.values()) {
      for (const seat of room.seats) seat.socket.close(1001, 'Server shutting down');
    }
    this.rooms.clear();
  }
}
