import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { generateRoomCode, MultiplayerClient, normalizeRoomCode, ROOM_PREFIX } from '../multiplayer.js';
import { defaultArenaSave, defaultCampaignSave, defaultSettings } from '../storage-i18n.js';
import { parseStandardMidi, PipyakiAudio } from '../pipyaki-audio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');

test('uses isolated PKxxxx room code namespace', () => {
  assert.equal(ROOM_PREFIX, 'PK');
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.match(code, /^PK\d{4}$/);
  }
  assert.equal(normalizeRoomCode('4829'), 'PK4829');
  assert.equal(normalizeRoomCode('pk9102'), 'PK9102');
  assert.equal(normalizeRoomCode(''), '');
});

test('assigns up to 4 human slots on Host and rejects 5th join', () => {
  const events = [];
  const host = new MultiplayerClient({
    onMatchStart(cfg) {
      events.push(cfg);
    },
  });
  // Disable external sockets/HTTP inside Node test
  host._wireRelays = () => {};
  const code = host.createRoom('ChuPhong', { mode: 2, mapName: 'ctf_headphones', botCount: 0 });
  assert.match(code, /^PK\d{4}$/);
  assert.equal(host.lobby.players.length, 1);

  for (let i = 2; i <= 4; i++) {
    host.handleMessage({ type: 'guestJoin', clientId: `g_${i}`, guestName: `Ban_${i}`, team: i - 1 });
  }
  assert.equal(host.lobby.players.length, 4);
  assert.deepEqual(host.lobby.players.map((p) => p.slot), [0, 1, 2, 3]);

  // 5th player must NOT overflow 4 slots
  host.handleMessage({ type: 'guestJoin', clientId: 'g_5', guestName: 'Extra', team: 0 });
  assert.equal(host.lobby.players.length, 4);

  host.startMatchNow();
  assert.equal(events.length, 1);
  assert.equal(events[0].players.length, 4);
  assert.equal(events[0].mapName, 'ctf_headphones');
  assert.equal(events[0].mode, 2);
  host.leaveRoom();
});

test('Guest binds local actor slot from Host lobbySync and receives snapshots', () => {
  let guestStart = null;
  let guestSnap = null;
  const guest = new MultiplayerClient({
    onMatchStart(cfg) { guestStart = cfg; },
    onSnapshot(s) { guestSnap = s; },
  });
  guest._wireRelays = () => {};
  assert.equal(guest.joinRoom('PK7777', 'Khach', 1), true);
  assert.equal(guest.role, 'guest');

  guest.handleMessage({
    type: 'lobbySync',
    lobby: {
      roomCode: 'PK7777',
      mode: 0,
      mapName: 'dm_crossroad',
      botCount: 2,
      scoreLimit: 10,
      players: [
        { clientId: 'host_1', name: 'Host', team: 0, slot: 0, ready: true, isHost: true },
        { clientId: guest.clientId, name: 'Khach', team: 1, slot: 1, ready: false, isHost: false },
      ],
      status: 'lobby',
    },
  });

  assert.equal(guest.getLocalActorId(), 2);

  guest.handleMessage({
    type: 'matchStart',
    matchConfig: {
      mode: 0,
      mapName: 'dm_crossroad',
      botCount: 2,
      scoreLimit: 10,
      players: [
        { id: 1, clientId: 'host_1', name: 'Host', team: 0, slot: 0 },
        { id: 2, clientId: guest.clientId, name: 'Khach', team: 1, slot: 1 },
      ],
    },
  });
  assert.ok(guestStart);
  guest.handleMessage({ type: 'snap', snap: { t: 42, a: [], b: [] } });
  assert.equal(guestSnap.t, 42);
  guest.leaveRoom();
});

test('handles guestLeave, hostClosed, and Host returnToLobby cleanly', () => {
  const sentByHost = [];
  const host = new MultiplayerClient({});
  host._wireRelays = () => {};
  host.sendRaw = (msg) => { sentByHost.push(msg); return true; };

  host.createRoom('HostPlayer', { mode: 1, mapName: 'tm_bouncing', botCount: 1 });
  host.handleMessage({ type: 'guestJoin', clientId: 'g_2', guestName: 'Guest2', team: 1 });
  assert.equal(host.lobby.players.length, 2);

  host.setReady(true);
  host.handleMessage({ type: 'guestReady', clientId: 'g_2', ready: true });
  assert.equal(host.lobby.status, 'playing');

  host.returnToLobby();
  assert.equal(host.lobby.status, 'lobby');
  assert.ok(host.lobby.players.every((p) => !p.ready));
  assert.ok(sentByHost.some((m) => m.type === 'lobbySync' && m.lobby.status === 'lobby'));

  host.handleMessage({ type: 'guestLeave', clientId: 'g_2' });
  assert.equal(host.lobby.players.length, 1);

  let closedNotified = false;
  const guest = new MultiplayerClient({
    onHostClosed() { closedNotified = true; },
  });
  guest._wireRelays = () => {};
  guest.joinRoom('PK1234', 'Guest2', 1);
  guest.connected = true;
  guest.handleMessage({ type: 'hostClosed', roomCode: 'PK1234' });
  assert.equal(closedNotified, true);
  assert.equal(guest.connected, false);

  host.leaveRoom();
  guest.leaveRoom();
});

test('storage defaults match J2ME ab.e() campaign and ab.f() arena specs', () => {
  const camp = defaultCampaignSave();
  assert.equal(camp.weapons.length, 14);
  assert.equal(camp.weapons[0], 50);
  assert.equal(camp.weapons.slice(1).every((w) => w === 0), true);
  assert.equal(camp.items[5], 3); // 3 Easter Eggs
  assert.equal(camp.knownWeapons[0], true);
  assert.equal(camp.knownItems[5], true);

  const arena = defaultArenaSave();
  assert.equal(arena.weapons.length, 14);
  assert.equal(arena.weapons[0], 50);
  assert.equal(arena.weapons[2], 20);
  assert.equal(arena.items[0], 5);
  assert.equal(arena.items[1], 1);

  const s = defaultSettings();
  assert.equal(s.musicOn, true);
  assert.equal(s.sfxOn, true);
});

test('parseStandardMidi decodes all 3 original .mid soundtracks cleanly', () => {
  for (const name of ['music_menu.mid', 'music_game0.mid', 'music_game1.mid']) {
    const bytes = readFileSync(path.join(ASSETS_DIR, 'midi', name));
    const parsed = parseStandardMidi(bytes);
    assert.ok(parsed.events.length > 500, `${name} should have >500 note events`);
    assert.ok(parsed.durationSec > 30, `${name} should have >30s duration`);
  }
  const audio = new PipyakiAudio();
  audio.applySettings({ musicEnabled: false, sfxEnabled: true, musicVolume: 0.4, sfxVolume: 0.8 });
  audio.pause();
  audio.resume();
  assert.equal(audio.pausedByVisibility, false);
});
