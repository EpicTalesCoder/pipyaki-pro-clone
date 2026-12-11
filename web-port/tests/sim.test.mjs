import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseMapBinary } from '../pipyaki-loader.js';
import {
  calcMaxHp,
  calcWeaponDamage,
  getBrickStunTicks,
  getMissionBonusPercent,
  getWeaponCooldownTicks,
  getWeaponRadius,
  PipyakiWorld,
} from '../pipyaki-sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../assets');

function createOpenTestMap(width = 15, height = 15, extra = {}) {
  const tiles = Array.from({ length: width }, () =>
    Array.from({ length: height }, () => ({ b: 1, c: 0, d: null, e: [], f: [] }))
  );
  return {
    version: 2,
    width,
    height,
    musicTrack: 0,
    themeLevel: 0,
    specialCutscene: false,
    campaignUnbeaten: false,
    tiles,
    obstacles: extra.obstacles || [],
    props: extra.props || [],
    spawners: extra.spawners || [
      { tx: 7, ty: 7, charType: 0, quota: 1, maxAlive: 1, respawnSec: 0, minRange: 0, team: 0, inactive: false, skill: 0, rush: false, hasCapsule: false },
    ],
    initialTraps: extra.initialTraps || [],
    pickups: extra.pickups || [],
    hazards: extra.hazards || [],
    triggers: extra.triggers || [],
    emitters: extra.emitters || [],
    markers: extra.markers || [],
  };
}

test('verifies J2ME HP, weapon damage, and blast radius formulas (q.java / hb.java)', () => {
  assert.equal(calcMaxHp(0, 0, 0, true, true), 90);
  assert.equal(calcMaxHp(0, 3, 0, true, true), 180);
  assert.equal(calcMaxHp(2, 0, 0, false, true), 300);

  const hero = { team: 0, skills: [0, 0, 2, 1, 0, 0, 1, 0, 0, 0, 0] };
  assert.equal(calcWeaponDamage(hero, 0, true, true, 0), 90 + 25 * 2);
  assert.equal(calcWeaponDamage(hero, 1, true, true, 0), 120 + 30 * 2);
  assert.equal(calcWeaponDamage(hero, 7, true, true, 0), 90 + 25 * 1);

  assert.equal(getWeaponRadius(0, false), 5);
  assert.equal(getWeaponRadius(0, true), 3);
  assert.equal(getWeaponRadius(1, false), 5);
  assert.equal(getWeaponRadius(1, true), 3);
  assert.equal(getWeaponRadius(12, false), 5);
  assert.equal(getWeaponRadius(5), 5);
  assert.equal(getWeaponRadius(7), 5);
  assert.equal(getWeaponRadius(3), 2);
  assert.equal(getWeaponRadius(9), 2);
  assert.equal(getWeaponRadius(13), 2);
  assert.equal(getWeaponRadius(2), 1);
  assert.equal(getWeaponRadius(-6), 3);
});

test('verifies p.java blast range (N=5 reaches 4 tiles + diagonals), falloff & obstacle blocking', () => {
  const map = createOpenTestMap(15, 15, {
    obstacles: [{ tx: 9, ty: 7, type: 0, frame: 0, extra: 0 }], // solid wall blocks right arm past tile 9
  });
  const world = new PipyakiWorld(map, { isCampaign: true, weatherEnabled: false });
  // Place enemy targets at: 4 tiles up (7, 3), diagonal (8, 8), and behind right wall (10, 7)
  const targetArm = world.spawnActor({ charType: 1, team: 1, tx: 7, ty: 3, isBot: false });
  const targetDiag = world.spawnActor({ charType: 1, team: 1, tx: 8, ty: 8, isBot: false });
  const targetBehindWall = world.spawnActor({ charType: 1, team: 1, tx: 10, ty: 7, isBot: false });
  const targetOutOfRange = world.spawnActor({ charType: 1, team: 1, tx: 7, ty: 2, isBot: false });

  const b = world.spawnBomb(0, 7, 7, world.player);
  world.detonateBomb(b);

  assert.ok(targetArm.hp < targetArm.maxHp, 'Melon N=5 must reach 4 tiles out along open arm');
  assert.ok(targetDiag.hp < targetDiag.maxHp, 'Blast wave must splash [±1, ±1] diagonal tile');
  assert.equal(targetBehindWall.hp, targetBehindWall.maxHp, 'Solid wall at x=9 must block blast past tile 9');
  assert.equal(targetOutOfRange.hp, targetOutOfRange.maxHp, 'Tile dist=5 must be outside N=5 blast arm (1..4)');
});

test('verifies weapon parity: kick, rubber bounce, pineapple over walls, sock poison vs banana slip, mine chain', () => {
  // 1. Pineapple (7) arcs over solid wall and detonates at landing
  const mapWall = createOpenTestMap(15, 15, {
    obstacles: [{ tx: 6, ty: 7, type: 0, frame: 0, extra: 0 }],
  });
  const wPine = new PipyakiWorld(mapWall, { isCampaign: true, weatherEnabled: false });
  wPine.player.tx = 4; wPine.player.ty = 7;
  wPine.player.px = (4 * 30 + 15) * 10; wPine.player.py = (7 * 30 + 15) * 10;
  wPine.player.dir = 3; // right toward wall at x=6
  const enemyBehindWall = wPine.spawnActor({ charType: 4, team: 1, tx: 9, ty: 7, isBot: false });
  wPine.fireWeapon(wPine.player, 7);
  for (let t = 0; t < 50; t++) wPine.step({ moveDir: -1 });
  assert.ok(enemyBehindWall.hp < enemyBehindWall.maxHp, 'Pineapple must arc OVER solid wall at x=6 and hit target at x=9');

  // 2. Rubber Melon (5) reflects off walls with +30 dmg gain; Kick (0) launches bomb with radius=3
  const wMisc = new PipyakiWorld(createOpenTestMap(15, 15), { isCampaign: true, weatherEnabled: false });
  const rMelon = wMisc.spawnBomb(5, 12, 7, wMisc.player, 3);
  const dmgBefore = rMelon.damage;
  for (let t = 0; t < 15; t++) wMisc.step({ moveDir: -1 });
  assert.ok(rMelon.damage >= dmgBefore + 30, 'Rubber melon bouncing off border wall must reflect and gain +30 dmg');

  // Kick stationary melon (0)
  const kBomb = wMisc.spawnBomb(0, 8, 7, wMisc.player);
  wMisc.player.tx = 7; wMisc.player.px = (7 * 30 + 15) * 10;
  wMisc.step({ moveDir: 3 });
  for (let t = 0; t < 5; t++) wMisc.step({ moveDir: 3 });
  assert.equal(kBomb.kicked, true, 'Walking into placed bomb must kick it');
  assert.equal(kBomb.radius, 3, 'Kicked bomb must switch radius to 3 (hb.java:697)');

  // 3. Stinky Sock (9) emits persistent gas & poison vs Banana Peel (10) causes 6-tile slip
  const wTraps = new PipyakiWorld(createOpenTestMap(15, 15), { isCampaign: true, weatherEnabled: false });
  const sockVictim = wTraps.spawnActor({ charType: 1, team: 1, tx: 10, ty: 7, isBot: false });
  wTraps.spawnBomb(9, 7, 7, wTraps.player, 3);
  for (let t = 0; t < 15; t++) wTraps.step({ moveDir: -1 });
  assert.ok(sockVictim.poisonTicks > 0 || sockVictim.hp < sockVictim.maxHp, 'Stinky Sock (9) must stick/poison victim');

  const banana = wTraps.spawnBomb(10, 5, 5, wTraps.player);
  banana.armed = true; banana.ownerCleared = true;
  const slipper = wTraps.spawnActor({ charType: 1, team: 1, tx: 5, ty: 5, isBot: false });
  slipper.dir = 3;
  wTraps.step({ moveDir: -1 });
  assert.ok(slipper.jumping && slipper.jumping.flying === false, 'Banana peel (10) must initiate ground slip slide');

  // 4. Trap Mine (13) chain-detonates adjacent mine
  const m1 = wTraps.spawnBomb(13, 4, 10, wTraps.player);
  const m2 = wTraps.spawnBomb(13, 5, 10, wTraps.player);
  wTraps.detonateBomb(m1);
  assert.equal(m2.removed, true, 'Exploding mine must chain-detonate adjacent mine');
});

test('verifies campaign trampoline jumps (map2), gate triggers (map6 c=15), and interact switches', () => {
  // map2 trampoline jump over walls
  const map2 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map2.map')));
  const w2 = new PipyakiWorld(map2, { isCampaign: true, weatherEnabled: false });
  const gTramp = w2.markers.find((m) => m.kind === 2 && m.params[0] < 4);
  assert.ok(gTramp, 'map2 must contain directional trampoline marker');
  w2.player.tx = gTramp.tx;
  w2.player.ty = gTramp.ty;
  w2.player.px = (gTramp.tx * 30 + 15) * 10;
  w2.player.py = (gTramp.ty * 30 + 15) * 10;
  w2.step({ moveDir: -1 });
  assert.ok(w2.player.jumping && w2.player.jumping.flying, 'Stepping on trampoline must trigger parabolic flying jump');
  for (let t = 0; t < 80; t++) w2.step({ moveDir: -1 });
  assert.equal(w2.player.jumping, null, 'Trampoline flight must complete cleanly at destination tile');
  assert.notEqual(`${w2.player.tx},${w2.player.ty}`, `${gTramp.tx},${gTramp.ty}`, 'Player must traverse across barrier via trampoline');

  // map2 interact switch (23, 17) c=6 clears objective triggered at (22, 18) c=5
  w2.player.tx = 22; w2.player.ty = 18;
  w2.player.px = (22 * 30 + 15) * 10; w2.player.py = (18 * 30 + 15) * 10;
  w2.step({ moveDir: -1 });
  assert.ok(w2.objective, 'Trigger c=5 on map2 (22,18) should set objective marker');
  w2.player.tx = 22; w2.player.ty = 17; w2.player.dir = 3; // face (23, 17)
  w2.step({ moveDir: -1, interact: true });
  assert.equal(w2.objective, null, 'Interact (0 key) facing (23,17) must fire v.v switch and clear objective');

  // map6 ambush lock c=14 at (22, 6) places gate at (25, 8), then c=15 at (30, 1) opens (25, 8)
  const map6 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map6.map')));
  const w6 = new PipyakiWorld(map6, { isCampaign: true, weatherEnabled: false });
  assert.equal(w6.isWalkable(25, 8), true, 'Tile (25, 8) on map6 starts open before ambush');
  w6.player.tx = 22; w6.player.ty = 6;
  w6.player.px = (22 * 30 + 15) * 10; w6.player.py = (6 * 30 + 15) * 10;
  w6.step({ moveDir: -1 });
  assert.equal(w6.isWalkable(25, 8), false, 'Entering ambush (22, 6) c=14 must seal gate at (25, 8)');
  w6.player.tx = 30; w6.player.ty = 1;
  w6.player.px = (30 * 30 + 15) * 10; w6.player.py = (1 * 30 + 15) * 10;
  w6.step({ moveDir: -1 });
  assert.equal(w6.isWalkable(25, 8), true, 'Stepping on map6 trigger (30, 1) c=15 must remove gate at (25, 8)');

  // map1 initial modeFilter=1 pickups must spawn at campaign start
  const map1 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map1.map')));
  const w1 = new PipyakiWorld(map1, { isCampaign: true, weatherEnabled: false });
  assert.ok(w1.pickups.length > 0, 'Campaign maps must spawn modeFilter=1 pickups');
});

test('steps campaign map0 intro cutscene cleanly and advances via skipCutscene', () => {
  let won = false;
  const bytes = fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map0.map'));
  const parsed = parseMapBinary(bytes, { campaignIndex: 0 });
  const world = new PipyakiWorld(parsed, {
    isCampaign: true,
    weatherEnabled: false,
    onCampaignEnd: (v) => { won = v; },
  });

  assert.equal(world.specialCutscene, true, 'map0 must decode with specialCutscene=true');
  assert.equal(world.player, null, 'map0 cutscene must not trap user-controlled player inside blockers');
  assert.ok(world.cutsceneHero && world.cutsceneHero.team === 2, 'map0 cutscene must spawn invincible AI hero');
  assert.ok(world.letterbox > 0, 'map0 cutscene must display letterbox bars');

  for (let i = 0; i < 10; i++) {
    world.step({ moveDir: -1 });
  }
  assert.equal(world.finished, false, 'map0 cutscene stays active until win trigger or skip');

  world.step({ skipCutscene: true });
  assert.equal(world.finished, true, 'skipCutscene must finish map0 cutscene');
  assert.equal(won, true, 'skipping map0 cutscene must advance campaign toward map1');
});

test('steps playable campaign map1 cleanly, fires weapons, and supports full cardinal walk', () => {
  const bytes = fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map1.map'));
  const parsed = parseMapBinary(bytes, { campaignIndex: 1 });
  const world = new PipyakiWorld(parsed, { isCampaign: true, weatherEnabled: false });

  assert.ok(world.player, 'Campaign hero must spawn on map1');
  assert.equal(world.player.tx, 11);
  assert.equal(world.player.ty, 14);
  const startPx = world.player.px;
  const startMelons = world.player.weapons[0];

  world.step({ moveDir: 1, firePrimary: true, fireSecondary: false, dashDir: -1 });
  assert.ok(world.bombs.length >= 1, 'Firing primary should spawn bomb/melon');
  assert.equal(world.player.weapons[0], startMelons - 1);

  for (let i = 0; i < 15; i++) {
    world.step({ moveDir: 1, firePrimary: false, fireSecondary: false, dashDir: -1 });
  }
  assert.ok(world.player.px < startPx, 'Player should walk left cleanly on map1 without wall snag');

  const westPx = world.player.px;
  for (let i = 0; i < 15; i++) {
    world.step({ moveDir: 3, firePrimary: false, fireSecondary: false, dashDir: -1 });
  }
  assert.ok(world.player.px > westPx, 'Player should walk right back across open map1 lane');
});

test('synchronizes arena Host -> Guest snapshot cleanly across CTF/DM worlds', () => {
  const bytes = fs.readFileSync(path.join(ASSETS_DIR, 'maps/ctf_headphones.map'));
  const parsed = parseMapBinary(bytes);
  const roster = [
    { id: 1, name: 'HostPlayer', team: 0, isLocal: true },
    { id: 2, name: 'GuestPlayer', team: 1, isLocal: false },
  ];

  const hostWorld = new PipyakiWorld(parsed, {
    isCampaign: false,
    mode: 2,
    botCount: 2,
    humanRoster: roster,
  });

  const guestWorld = new PipyakiWorld(parsed, {
    isCampaign: false,
    mode: 2,
    botCount: 2,
    humanRoster: roster.map((r) => ({ ...r, isLocal: r.id === 2 })),
  });

  assert.equal(hostWorld.flags.length, 2, 'CTF should spawn 2 team flags');
  const remoteMap = new Map([[2, { moveDir: 0, firePrimary: true, fireSecondary: false, dashDir: -1 }]]);
  for (let t = 0; t < 10; t++) {
    hostWorld.step({ moveDir: 3, firePrimary: t === 0, fireSecondary: false, dashDir: -1 }, remoteMap);
  }

  const snap = hostWorld.exportNetSnapshot();
  guestWorld.applyNetSnapshot(snap, 2);

  assert.equal(guestWorld.tickCount, hostWorld.tickCount);
  assert.equal(guestWorld.player?.id, 2, 'Guest perspective must bind to localPlayerId=2');
  const gHostActor = guestWorld.actors.find((a) => a.id === 1);
  const hHostActor = hostWorld.actors.find((a) => a.id === 1);
  assert.equal(gHostActor.px, hHostActor.px);
  assert.equal(gHostActor.py, hHostActor.py);
  assert.equal(guestWorld.bombs.length, hostWorld.bombs.length);
});

test('verifies collision parity: capsules, cannons, dashing, road speed, type=7 shop, 0-harvest & cutscene', () => {
  // 1. Spider capsule on map14 places solid blocker while letting spawned spider exit cleanly
  const map14 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map14.map')), { campaignIndex: 14 });
  const w14 = new PipyakiWorld(map14, { isCampaign: true, weatherEnabled: false });
  const capSp = w14.spawners.find((s) => s.hasCapsule);
  assert.ok(capSp, 'map14 must have spider capsule spawner');
  assert.equal(w14.isWalkable(capSp.tx, capSp.ty), false, 'Spider capsule tile must block entry');

  // 2. Stationary Cannon (charType=4) blocks actor walk-through & dashing stops cleanly before solid wall
  const mapBox = createOpenTestMap(15, 15, {
    obstacles: [{ tx: 9, ty: 7, type: 0, frame: 0, extra: 0 }],
  });
  const wCol = new PipyakiWorld(mapBox, { isCampaign: true, weatherEnabled: false });
  wCol.spawnActor({ charType: 4, team: 1, tx: 5, ty: 7, isBot: false });
  wCol.player.tx = 6; wCol.player.ty = 7;
  wCol.player.px = (6 * 30 + 15) * 10; wCol.player.py = (7 * 30 + 15) * 10;
  for (let t = 0; t < 15; t++) wCol.step({ moveDir: 1 });
  assert.ok(wCol.player.tx >= 6, 'Player must not walk straight through stationary Cannon');

  wCol.player.tx = 7; wCol.player.ty = 7;
  wCol.player.px = (7 * 30 + 15) * 10; wCol.player.py = (7 * 30 + 15) * 10;
  wCol.step({ moveDir: -1, dashDir: 3 });
  for (let t = 0; t < 6; t++) wCol.step({ moveDir: -1 });
  assert.ok(wCol.player.tx < 9, 'Dashing must stop cleanly before wall at x=9');

  // 3. Stone road (c>0) must move faster than grass (fb.java:1003-1007)
  const wRoad = new PipyakiWorld(createOpenTestMap(15, 15), { isCampaign: true, weatherEnabled: false });
  wRoad.player.tx = 2; wRoad.player.ty = 7;
  wRoad.player.px = (2 * 30 + 15) * 10; wRoad.player.py = (7 * 30 + 15) * 10;
  for (let x = 2; x < 12; x++) wRoad.walkability[x][6] = 2;
  wRoad.step({ moveDir: 3 });
  const grassDx = wRoad.player.px - (2 * 30 + 15) * 10;
  wRoad.player.tx = 2; wRoad.player.ty = 6;
  wRoad.player.px = (2 * 30 + 15) * 10; wRoad.player.py = (6 * 30 + 15) * 10;
  wRoad.step({ moveDir: 3 });
  const roadDx = wRoad.player.px - (2 * 30 + 15) * 10;
  assert.ok(roadDx > grassDx, `Stone road speed (${roadDx}) must exceed grass speed (${grassDx})`);

  // 4. type === 7 (box.png) opens Workshop on 0-key interact, NEVER auto-wins campaign
  let shopOpened = false;
  let endCalled = false;
  const map2 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map2.map')), { campaignIndex: 2 });
  const w2 = new PipyakiWorld(map2, {
    isCampaign: true,
    weatherEnabled: false,
    onOpenShop: () => { shopOpened = true; },
    onCampaignEnd: () => { endCalled = true; },
  });
  const boxObs = w2.obstacles.find((o) => o.type === 7);
  assert.ok(boxObs, 'map2 must contain type=7 box chest');
  w2.player.tx = boxObs.tx + 1; w2.player.ty = boxObs.ty + 1;
  w2.player.px = (w2.player.tx * 30 + 15) * 10; w2.player.py = (w2.player.ty * 30 + 15) * 10;
  for (let t = 0; t < 10; t++) w2.step({ moveDir: 2 });
  assert.equal(endCalled, false, 'Walking into type=7 box chest must NOT trigger campaign win');
  w2.step({ moveDir: -1, interact: true });
  assert.equal(shopOpened, true, 'Pressing 0 while facing type=7 box chest must open Workshop');

  // 5. Harvesting Banana (4) from solid bushes_bananas prop via `0` key gives +3 bananas & switches prop frame
  const bananasBefore = w2.player.items[0] || 0;
  const bananaProp = w2.props.find((p) => p.objType === 3);
  assert.ok(bananaProp, 'map2 must have bushes_bananas solid prop');
  const startPropSub = bananaProp.objSub;
  w2.player.tx = bananaProp.tx; w2.player.ty = bananaProp.ty - 1;
  w2.player.px = (w2.player.tx * 30 + 15) * 10; w2.player.py = (w2.player.ty * 30 + 15) * 10;
  w2.player.dir = 0; // face down toward bananaProp
  assert.equal(w2.canInteractAhead(w2.player), true, 'canInteractAhead must detect harvestable solid prop ahead');
  w2.step({ moveDir: -1, interact: true });
  assert.equal(w2.player.items[0], bananasBefore + 3, '0-key harvest on bushes_bananas must award +3 bananas');
  assert.equal(bananaProp.objSub, (startPropSub % 2) + 2, 'Harvested bushes_bananas prop must switch to empty sprite frame');
  assert.equal(w2.canInteractAhead(w2.player), false, 'canInteractAhead clears after harvesting prop');

  // 6. map7 (5,29) & map17 (10,10) workarounds (k.java:177) + Ae=15 camera bounds (fb.java:3564)
  const map7 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map7.map')), { campaignIndex: 7 });
  const w7 = new PipyakiWorld(map7, { isCampaign: true, weatherEnabled: false });
  assert.equal(w7.isWalkable(5, 29), true, 'map7 (5, 29) bug obstacle must be skipped when campaignIndex=7');

  const map17 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map17.map')), { campaignIndex: 17 });
  const w17 = new PipyakiWorld(map17, { isCampaign: true, weatherEnabled: false });
  assert.equal(w17.isWalkable(10, 10), true, 'map17 (10, 10) bug obstacle must be skipped when campaignIndex=17');

  const map1 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map1.map')), { campaignIndex: 1 });
  const w1 = new PipyakiWorld(map1, { isCampaign: true, weatherEnabled: false });
  assert.ok(w1.camX >= 15 && w1.camY >= 15, `map1 camera must respect Ae=15 inset (got ${w1.camX}, ${w1.camY})`);
});

test('verifies all 11 skills (mb.java), Carrot overheal, Mission Bonus & buildStats parity', () => {
  let endStats = null;
  const world = new PipyakiWorld(createOpenTestMap(15, 15, {
    spawners: [
      { tx: 2, ty: 2, charType: 0, quota: 0, maxAlive: 0, respawnSec: 0, minRange: 0, team: 0, inactive: false, skill: 0, rush: false, hasCapsule: false },
      { tx: 10, ty: 10, charType: 1, quota: 3, maxAlive: 0, respawnSec: 1, minRange: 0, team: 3, inactive: true, skill: 1, rush: false, hasCapsule: false },
    ],
  }), {
    isCampaign: true,
    weatherEnabled: false,
    campaignSave: {
      weapons: [50, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
      items: [2, 1, 1, 1, 2, 3],
      skills: [2, 3, 2, 1, 2, 2, 2, 1, 1, 1, 1],
      coins: 100,
    },
    onCampaignEnd: (_won, stats) => { endStats = stats; },
  });

  // Skill[0] HP, Skill[3..7] weapon cooldown scaling (q.java:1831), Brick 2x campaign stun (hb.java:719)
  assert.equal(world.player.maxHp, 150);
  assert.equal(getWeaponCooldownTicks(2, world.player), 18);
  assert.equal(getWeaponCooldownTicks(3, world.player), 18);
  assert.equal(getWeaponCooldownTicks(5, world.player), 48);
  assert.equal(getWeaponCooldownTicks(7, world.player), 42);
  assert.equal(getWeaponCooldownTicks(9, world.player), 40);
  assert.equal(getBrickStunTicks(world.player, true), 18 * 25);
  assert.equal(getBrickStunTicks(world.player, false), 9 * 25);

  // Carrot (item 4) overheals up to maxHp + 90 (q.java:2391)
  world.player.hp = 60;
  assert.equal(world.useSupportItem(world.player, 4), true);
  assert.equal(world.player.hp, world.player.maxHp + 90);

  // Inactive enemy spawners prevent premature campaign auto-win (fb.java:1390-1397)
  assert.equal(world.totalEnemies, 3);
  for (let t = 0; t < 90; t++) world.step({ moveDir: -1 });
  assert.equal(world.finished, false, 'Campaign must NOT auto-win while inactive enemy spawners remain');

  // Skill[1] mission coin bonus (fb.java:1550, 4852): level 3 -> 40%
  assert.equal(getMissionBonusPercent(world.player), 40);
  world.coinsEarned = 50;
  const coinsBefore = world.player.coins;
  world.finishCampaignVictory();
  assert.ok(endStats, 'finishCampaignVictory must emit stats');
  assert.equal(endStats.totalEnemies, 3);
  assert.equal(endStats.bonusPercent, 40);
  assert.equal(endStats.bonusCoins, 20);
  assert.equal(world.player.coins, coinsBefore + 20);
  assert.equal(typeof endStats.secretsFound, 'number');
  assert.equal(typeof endStats.secretsTotal, 'number');
});

test('verifies Arena spawns, Arena box.png shop, Loot Bag drops & endless bouncing traps', () => {
  // 1. CTF team spawns come from charType=0 spawners (NOT flag bases) & box.png opens shop in Arena!
  let arenaShopOpened = false;
  const ctfMap = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/ctf_headphones.map')));
  const wCtf = new PipyakiWorld(ctfMap, {
    isCampaign: false,
    mode: 2,
    botCount: 3,
    weatherEnabled: false,
    onOpenShop: () => { arenaShopOpened = true; },
  });
  for (const a of wCtf.actors) {
    assert.ok(wCtf.isWalkable(a.tx, a.ty), `Arena actor ${a.id} must spawn on walkable tile`);
    for (const f of wCtf.flags) {
      assert.notEqual(`${a.tx},${a.ty}`, `${f.homeTx},${f.homeTy}`, 'Arena actor must NOT spawn on top of CTF flag base');
    }
  }
  const arenaBox = wCtf.obstacles.find((o) => o.isCrateEnd);
  assert.ok(arenaBox, 'ctf_headphones must contain type=7 box chest');
  wCtf.player.tx = arenaBox.tx;
  wCtf.player.ty = arenaBox.ty + 1;
  wCtf.player.px = (wCtf.player.tx * 30 + 15) * 10;
  wCtf.player.py = (wCtf.player.ty * 30 + 15) * 10;
  wCtf.player.dir = 2;
  assert.equal(wCtf.canInteractAhead(wCtf.player), true, 'canInteractAhead must allow box.png shop in Arena');
  wCtf.step({ moveDir: -1, interact: true });
  assert.equal(arenaShopOpened, true, 'Pressing 0 at box.png in Arena must trigger onOpenShop');

  // 2. Killing an Arena bot drops a Loot Bag (type=16) with weapon ammo (q.java:775-798)
  const victim = wCtf.actors.find((a) => a !== wCtf.player);
  victim.weapons[0] = 20;
  wCtf.damageActor(victim, 9999, wCtf.player.id, 0);
  const bag = wCtf.pickups.find((pk) => !pk.removed && pk.type === 16 && pk.tx === victim.tx && pk.ty === victim.ty);
  assert.ok(bag, 'Defeated Arena participant must drop Loot Bag (type=16)');
  const beforeAmmo = wCtf.player.weapons[bag.bagWeapon];
  assert.equal(wCtf.collectPickup(wCtf.player, bag, false), true);
  assert.equal(wCtf.player.weapons[bag.bagWeapon], beforeAmmo + bag.bagAmmo);

  // 3. map19.map map-placed rubber melons (trapKind 3..6) launch and bounce endlessly without detonating (hb.java:1133-1175)
  const map19 = parseMapBinary(fs.readFileSync(path.join(ASSETS_DIR, 'maps/campaign/map19.map')), { campaignIndex: 19 });
  const w19 = new PipyakiWorld(map19, { isCampaign: true, weatherEnabled: false });
  const traps = w19.bombs.filter((b) => b.kind === 5 && b.launchedTrap);
  assert.ok(traps.length >= 2, 'map19 must have launched rubber melon traps (trapKind 3 & 6)');
  assert.ok(traps.every((b) => b.bouncesLeft < 0 && (b.vx !== 0 || b.vy !== 0)), 'All launched rubber traps must move and bounce endlessly');
  for (let t = 0; t < 40; t++) w19.step({ moveDir: -1 });
  assert.ok(traps.every((b) => !b.removed), 'Map-placed rubber traps must keep bouncing off walls without self-detonating');
});

test('verifies enemy archetypes, hazards (-1..-3), emitters (r.java), sticky self-immunity & filter=7 triggers', () => {
  // 1. Archetype weapons (y.java:160-191), hazards (-1..-3 persistent instakill), sticky self-immunity (p.java:559)
  const map = createOpenTestMap(15, 15, {
    obstacles: [
      { tx: 10, ty: 3, type: 6, frame: 0, extra: 0 }, // Easter egg statue (j.C)
    ],
    hazards: [{ hazardType: -1, tx: 4, ty: 4 }],
    emitters: [
      { tx: 6, ty: 6, params: [0, 0, 0, 1, 0] }, // active emitter (params[3]=1)
      { tx: 8, ty: 6, params: [0, 0, 0, 0, 0] }, // paused emitter (params[3]=0)
    ],
    triggers: [
      // Inactive filter=7 trigger activated by trigger 0 at (2, 7)
      { tx: 2, ty: 7, action: 1, p: [1, 1, 1, 0, 3, 7, 1, 0, 1, 0, 0, -1, -1, 0, 0] },
      { tx: 3, ty: 7, action: 5, p: [5, 1, 1, 7, 12, 12, 1, 0, 0, 0, 0, -1, -1, 0, 0] },
    ],
  });
  const w = new PipyakiWorld(map, { isCampaign: true, weatherEnabled: false });

  const bombaka = w.spawnActor({ charType: 1, team: 1, tx: 11, ty: 11, isBot: true });
  const miner = w.spawnActor({ charType: 7, team: 1, tx: 12, ty: 11, isBot: true });
  const ally = w.spawnActor({ charType: 0, team: 2, tx: 7, ty: 8, isBot: true });
  assert.equal(bombaka.primaryWeapon, 12, 'Bombaka (charType=1) must use Time Bomb (12)');
  assert.equal(miner.primaryWeapon, 13, 'Miner (charType=7) must use Trap Mine (13)');
  assert.equal(w.isAlly(w.player, ally), true, 'Team 2 ally NPC (map5) must be allied with player');

  // Sticky Melon (3) never damages own thrower
  const hpBefore = w.player.hp;
  const sticky = w.spawnBomb(3, w.player.tx, w.player.ty, w.player);
  w.detonateBomb(sticky);
  assert.equal(w.player.hp, hpBefore, 'Sticky Melon (3) must NOT damage its thrower (p.java:559)');

  // Persistent hazard (-1) kills victim without detonating or disappearing (hb.java:619-630)
  const hazard = w.bombs.find((b) => b.kind === -1);
  const victim = w.spawnActor({ charType: 1, team: 1, tx: 4, ty: 4, isBot: false });
  w.step({ moveDir: -1 });
  assert.equal(victim.dead, true, 'Hazard (-1) must instant-kill actor stepping on it');
  assert.equal(hazard.removed, false, 'Hazard (-1) must remain persistent after killing actor');

  // type===6 Easter egg shows floating text instead of auto-winning (j.java:437-440)
  w.player.tx = 10; w.player.ty = 4;
  w.player.px = (10 * 30 + 15) * 10; w.player.py = (4 * 30 + 15) * 10;
  w.player.dir = 2;
  w.step({ moveDir: -1, interact: true });
  assert.equal(w.finished, false, 'Interacting with type=6 statue must NOT auto-win level');
  assert.ok(w.floatingTexts.some((ft) => ft.text.includes('Use the Force')), 'type=6 statue must show Yoda quote');

  // Active emitter produces smoke particles while paused emitter does not
  assert.equal(w.emitters[0].active, true);
  assert.equal(w.emitters[1].active, false);
  for (let t = 0; t < 15; t++) w.step({ moveDir: -1 });
  assert.ok(w.particles.length > 0, 'Active emitter must spawn smoke particles');

  // Chain-activated targetFilter=7 trigger fires once activated (v.java:106-109)
  w.player.tx = 2; w.player.ty = 7;
  w.player.px = (2 * 30 + 15) * 10; w.player.py = (7 * 30 + 15) * 10;
  w.step({ moveDir: -1 });
  w.step({ moveDir: -1 });
  assert.deepEqual(w.objective, { x: 12, y: 12, kind: 0 }, 'Chain-activated filter=7 trigger must fire automatically');
});
