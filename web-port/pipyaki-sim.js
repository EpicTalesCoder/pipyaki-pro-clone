/**
 * Port of fb.java, q.java, hb.java, p.java, s.java, j.java, sb.java, v.java, y.java
 * Complete 1:1 Fixed-Timestep (25 Hz / 40ms) Simulation Engine for Pipyaki Pro.
 */

import { ITEM_ICON_CODES, ITEM_START_CAMPAIGN, WEAPON_ICON_CODES, WEAPON_START_CAMPAIGN } from './pipyaki-loader.js';

const DIR_DX = [0, -1, 0, 1]; // ab.gb: 0=down, 1=left, 2=up, 3=right
const DIR_DY = [1, 0, -1, 0]; // ab.hb

/**
 * Port of q.v() (q.java:4860-4937) — Max HP per archetype & difficulty.
 */
export function calcMaxHp(charType, hpSkill = 0, themeLevel = 0, isMainPlayer = false, isCampaign = true) {
  let hp = 90;
  if (charType === 0) hp = 90 + 30 * (hpSkill | 0);
  else if (charType === 1) hp = 90;
  else if (charType === 3) hp = 50;
  else if (charType === 4) hp = 240;
  else if (charType === 5) hp = 90;
  else if (charType === 6) hp = 120;
  else if (charType === 7 || charType === 8) hp = 90;
  else if (charType === 9) hp = 30;
  else if (charType === 2) hp = 300; // slonyaka boss

  if (isCampaign && !isMainPlayer) {
    hp = Math.floor((hp * (100 + themeLevel * 15)) / 100);
  }
  return hp;
}

/**
 * Port of q.b(q, int weaponId) (q.java:4939-5121) — Weapon Damage & Blast Radius.
 */
export function calcWeaponDamage(owner, weaponId, isCampaign = true, isMainPlayer = false, themeLevel = 0) {
  const sk = owner?.skills || [];
  let dmg = 60;
  switch (weaponId) {
    case 0: dmg = 90 + 25 * (sk[2] || 0); break;   // Normal Melon
    case 1: dmg = 120 + 30 * (sk[2] || 0); break;  // Hard Melon
    case 2: dmg = 15 + 15 * (sk[3] || 0); break;   // Brick
    case 3: dmg = 40 + 10 * (sk[4] || 0); break;   // Sticky Melon
    case 4: dmg = 50 + 15 * (sk[4] || 0); break;   // Sticky Hard
    case 5: dmg = 60 + 15 * (sk[5] || 0); break;   // Rubber Melon
    case 6: dmg = 90 + 20 * (sk[5] || 0); break;   // Rubber Hard
    case 7: dmg = 90 + 25 * (sk[6] || 0); break;   // Pineapple
    case 8: dmg = 120 + 30 * (sk[6] || 0); break;  // Forest Pineapple
    case 9: dmg = 90 + 45 * (sk[7] || 0); break;   // Stinky Sock
    case 10: dmg = 6; break;                        // Banana Peel
    case 11: dmg = 60 + 60 * (sk[8] || 0); break;  // Rake
    case 12: dmg = 90; break;                       // Time Bomb
    case 13: dmg = 60; break;                       // Trap Mine
    case -4: dmg = 5; break;                        // Snail spit
    case -5: dmg = 30; break;                       // Cannon core
    case -6: dmg = 45; break;                       // Homing rocket
    default: dmg = 60; break;
  }
  if (isCampaign && !isMainPlayer && owner && owner.team !== 0) {
    dmg = Math.floor(((10 + themeLevel) * dmg) / 10);
  }
  return dmg;
}

/**
 * Port of hb.java:88-340, 696-698 — Original blast radius N per weaponId & kicked state.
 * Note: 0, 1, 12 use radius 5 when stationary and 3 when kicked.
 */
export function getWeaponRadius(weaponId, isKicked = false) {
  switch (weaponId) {
    case 0:
    case 1:
    case 12:
      return isKicked ? 3 : 5;
    case 5:
    case 6:
    case 7:
    case 8:
      return 5;
    case -6:
      return 3;
    case 3:
    case 4:
    case 9:
    case 13:
    case -5:
      return 2;
    case 2:
      return 1;
    default:
      return 0;
  }
}

/**
 * Port of q.java:1831 — Skill-scaled weapon cooldown ticks (25 Hz).
 */
export function getWeaponCooldownTicks(weaponId, owner = null) {
  const sk = owner?.skills || [];
  switch (weaponId) {
    case 2: return Math.max(4, 30 - 12 * (sk[3] || 0));
    case 3:
    case 4: return Math.max(6, 30 - 6 * (sk[4] || 0));
    case 5:
    case 6: return Math.max(12, 80 - 16 * (sk[5] || 0));
    case 7:
    case 8: return Math.max(12, 60 - 9 * (sk[6] || 0));
    case 9: return Math.max(12, 80 - 40 * (sk[7] || 0));
    default: return 2; // q.java:1831 placed bombs/traps have near-zero cooldown
  }
}

export function getBrickStunTicks(owner, isCampaign = false) {
  const sk = owner?.skills || [];
  const baseSec = 6 + 3 * (sk[3] || 0); // q.java:4014
  return (isCampaign ? baseSec * 2 : baseSec) * 25; // hb.java:717-720
}

export function getRakeStunTicks(owner) {
  const sk = owner?.skills || [];
  return (2 + 2 * (sk[8] || 0)) * 25;
}

/**
 * Port of fb.java:4851-4853 — Skill #1 (ac[1]) mission coin bonus percentage.
 */
export function getMissionBonusPercent(actor) {
  const sk1 = actor?.skills?.[1] || 0;
  return sk1 * 10 + 10;
}

export class PipyakiWorld {
  constructor(parsedMap, opts = {}) {
    this.width = parsedMap.width;
    this.height = parsedMap.height;
    this.musicTrack = parsedMap.musicTrack;
    this.themeLevel = parsedMap.themeLevel || 0;
    this.specialCutscene = parsedMap.specialCutscene;
    this.isCampaign = opts.isCampaign !== false;
    this.mode = this.isCampaign ? 1 : (opts.mode ?? 0); // arena: 0=DM, 1=TM, 2=CTF
    this.isTeamMode = !this.isCampaign && (this.mode === 1 || this.mode === 2);
    this.friendlyFire = !!opts.friendlyFire;
    this.weatherEnabled = opts.weatherEnabled !== false;
    this.bloodEnabled = opts.bloodEnabled !== false;
    this.onSfx = opts.onSfx || (() => {});
    this.onCampaignEnd = opts.onCampaignEnd || (() => {});
    this.onShowText = opts.onShowText || (() => {});
    this.onOpenShop = opts.onOpenShop || (() => {});
    this.cutsceneHero = null;
    this.cutsceneAutoPlay = Boolean(this.specialCutscene && this.isCampaign);

    this.tiles = parsedMap.tiles.map((col) =>
      col.map((cell) => ({
        b: cell.b,
        c: cell.c,
        d: null,
        e: [],
        f: [],
      }))
    );

    this.props = parsedMap.props.map((p) => ({ ...p }));
    this.props.forEach((p, idx) => {
      if (this.tiles[p.tx] && this.tiles[p.tx][p.ty]) {
        const pyMod = p.py % 30;
        if (pyMod >= 22 || p.layer === 1 || p.layer === 3) {
          this.tiles[p.tx][p.ty].f.push(idx);
        } else {
          this.tiles[p.tx][p.ty].e.push(idx);
        }
      }
    });

    this.obstacles = [];
    for (const o of parsedMap.obstacles) {
      if (!this.inBounds(o.tx, o.ty)) continue;
      if (o.onlyIfEmpty && this.tiles[o.tx][o.ty].d) continue;
      const obs = this.createObstacle(o.type, o.frame, o.tx, o.ty, o.extra);
      this.tiles[o.tx][o.ty].d = obs;
      this.obstacles.push(obs);
    }

    // Port of k.java (VF:537-563): props on layer 1 or 3 (bushes/barrows/ridges) block empty tiles
    for (const p of this.props) {
      if ((p.layer === 1 || p.layer === 3) && p.objType >= 2 && p.objType <= 5) {
        if (this.inBounds(p.tx, p.ty) && !this.tiles[p.tx][p.ty].d) {
          const obs = this.createObstacle(-1, 0, p.tx, p.ty, 0);
          this.tiles[p.tx][p.ty].d = obs;
          this.obstacles.push(obs);
        }
      }
    }

    this.spawners = parsedMap.spawners.map((sp, i) => ({
      id: i,
      ...sp,
      remaining: sp.quota < 0 ? 9999 : sp.quota,
      aliveIds: [],
      cooldown: 0,
      capsuleFrame: 0,
      capsuleAnim: null,
      hasFiredFirst: false,
    }));

    // Port of sb.java:56-58, fb.java:1390-1397 — Total campaign enemies across ALL enemy spawners (active & inactive)
    this.totalEnemies = this.spawners.reduce((sum, sp) => {
      if (sp.team !== 0 && sp.team !== 2 && sp.charType !== 0 && sp.quota > 0) {
        return sum + sp.quota;
      }
      return sum;
    }, 0);

    // Port of k.java:338-343: Spider capsule spawners (charType === 9) place solid blockers on empty tiles
    for (const sp of this.spawners) {
      if (sp.hasCapsule && this.inBounds(sp.tx, sp.ty) && !this.tiles[sp.tx][sp.ty].d) {
        const obs = this.createObstacle(-1, 0, sp.tx, sp.ty, 0);
        obs.isCapsuleBlocker = true;
        this.tiles[sp.tx][sp.ty].d = obs;
        this.obstacles.push(obs);
      }
    }

    this.actors = [];
    this.bombs = [];
    this.explosions = [];
    this.pickups = [];
    this.decals = [];
    this.particles = [];
    this.floatingTexts = [];
    this.killfeed = [];
    // Port of k.java:388-404 & r.java:53-101: params[3] === 0 means r.A = true (paused/inactive)
    this.emitters = (parsedMap.emitters || []).map((em, i) => ({
      id: i,
      ...em,
      kind: em.params?.[0] ?? 0,
      offX: em.params?.[1] ?? 0,
      offY: em.params?.[2] ?? 0,
      active: (em.params?.[3] ?? 1) !== 0,
      interval: (em.params?.[0] ?? 0) === 0 ? 10 : 5,
      timer: 1,
      ttl: (em.params?.[4] ?? 0) > 0 ? em.params[4] * 25 : -1,
      removed: false,
    }));
    // Port of v.java:29-98 trigger fields from k.java:385 params[0..14]
    this.triggers = parsedMap.triggers.map((t, i) => {
      const p = t.p || [];
      let targetFilter = p[3] ?? 0;
      if (!this.isCampaign && targetFilter === 0) targetFilter = 3;
      const repeats = p[6] ?? 1;
      const delaySec = p[7] ?? 0;
      return {
        id: i,
        tx: t.tx,
        ty: t.ty,
        action: p[0] ?? t.action,
        w: Math.max(1, p[1] ?? 1),
        h: Math.max(1, p[2] ?? 1),
        targetFilter,
        targetX: p[4] ?? -1,
        targetY: p[5] ?? -1,
        repeats,
        infinite: repeats === 0,
        delayTicks: Math.max(0, delaySec * 25),
        active: (p[8] ?? 1) === 1,
        needFire: (p[9] ?? 0) === 1,
        needInteract: (p[10] ?? 0) === 1,
        chainX: p[11] ?? -1,
        chainY: p[12] ?? -1,
        chainForce: (p[13] ?? 0) === 1,
        hintId: p[14] ?? 0,
        p,
        insideActor: null,
        waiting: false,
        timer: 0,
        forced: false,
        forceImmediate: false,
        forcedActor: null,
        fired: false,
      };
    });
    this.markers = parsedMap.markers || [];
    this.objective = null;
    this.flagBases = [];
    this.flags = [];
    this.teamScores = [0, 0];
    this.scoreLimit = opts.scoreLimit ?? (this.mode === 2 ? 3 : 10);

    this.nextActorId = 1;
    this.nextBombId = 1;
    this.tickCount = 0;
    this.startTimeMs = Date.now();
    this.itemsPicked = 0;
    this.coinsEarned = 0;
    this.secretsFound = 0;
    this.secretsTotal = parsedMap.pickups.filter((pk) => pk.isKind3 && pk.itemIdx === 13).length;
    this.campaignWinCountdown = -1;
    this.finished = false;
    this.winnerTeam = -1;
    this.showLeaderboard = false;
    this.modal = null;
    this.camX = 0;
    this.camY = 0;
    this.targetCamX = 0;
    this.targetCamY = 0;
    this.camLocked = false;
    this.camLockTimer = 0;
    this.camLockX = 0;
    this.camLockY = 0;
    this.shakeAmp = 0;
    this.shakeTicks = 0;
    this.lightningFlash = 0;
    this.letterbox = this.cutsceneAutoPlay ? 28 : 0;
    this.walkability = Array.from({ length: this.width }, () => new Uint8Array(this.height));
    this.rebuildWalkability();

    // Place initial map pickups (k.java:1497-1590: modeFilter !== 0 spawns at init; 0 awaits c=13 trigger)
    for (const pk of parsedMap.pickups) {
      if (pk.isKind3) {
        if ((pk.modeFilter ?? 1) !== 0) {
          this.spawnKind3Pickup(pk.itemIdx, pk.tx, pk.ty, pk.respawn);
        }
      } else {
        this.spawnPickup(pk.type, pk.tx, pk.ty, false);
      }
    }
    this.syncHarvestableProps();

    // Place initial traps / hazards (k.java:1464-1495: mpModeFilter !== 0 spawns at init; 0 awaits c=12 trigger)
    for (const tr of parsedMap.initialTraps) {
      if ((tr.mpModeFilter ?? 1) !== 0) {
        this.spawnKind1Trap(tr.trapKind, tr.tx, tr.ty);
      }
    }
    for (const hz of parsedMap.hazards) {
      this.spawnBomb(hz.hazardType, hz.tx, hz.ty, null);
    }

    // Setup CTF flag bases if arena CTF (mode == 2)
    if (this.mode === 2) {
      for (const m of this.markers) {
        if (m.kind === 4 || m.kind === 5 || (m.params && (m.params[0] === 4 || m.params[0] === 5))) {
          const team = (m.kind === 4 || m.params?.[0] === 4) ? 0 : 1;
          this.flagBases.push({ team, tx: m.tx, ty: m.ty });
        }
      }
      if (this.flagBases.length < 2) {
        this.flagBases = [
          { team: 0, tx: 2, ty: 2 },
          { team: 1, tx: Math.max(3, this.width - 3), ty: Math.max(3, this.height - 3) },
        ];
      }
      this.flags = this.flagBases.map((b) => ({
        team: b.team,
        homeTx: b.tx,
        homeTy: b.ty,
        x: b.tx * 30 + 15,
        y: b.ty * 30 + 15,
        carrierId: null,
        droppedTimer: 0,
      }));
    }

    // Spawn players & bots or campaign hero (fb.java:1434-1453: specialCutscene plays without user-controlled player)
    this.player = null;
    if (this.isCampaign) {
      if (this.specialCutscene) {
        this.letterbox = 20;
        this.nextActorId = 10;
        this.stepSpawners(true);
        this.cutsceneHero = this.actors.find((a) => a.charType === 0) || this.actors[0] || null;
        for (const tr of this.triggers) {
          if (!tr.fired && tr.active && tr.targetFilter === 7) {
            this.fireTrigger(tr, this.cutsceneHero);
          }
        }
      } else {
        const save = opts.campaignSave;
        const heroSp = this.spawners.find((s) => s.charType === 0 || s.team === 0);
        const sx = heroSp ? heroSp.tx : 2;
        const sy = heroSp ? heroSp.ty : 2;
        if (heroSp) {
          heroSp.remaining = 0;
        }
        this.player = this.spawnActor({
          id: 1,
          charType: 0,
          team: 0,
          tx: sx,
          ty: sy,
          name: opts.nickname || 'Pipyaka',
          weapons: [...(save?.weapons || WEAPON_START_CAMPAIGN)],
          items: [...(save?.items || ITEM_START_CAMPAIGN.map((v, i) => (i === 5 ? 3 : v)))],
          skills: [...(save?.skills || new Array(11).fill(0))],
          coins: save?.coins ?? 200,
          primaryWeapon: save?.primary ?? 0,
          secondaryWeapon: save?.secondary ?? 14,
          isBot: false,
          isPlayerOrBot: true,
        });
        this.nextActorId = 10;
        // Trigger initial spawners & startup triggers (v.d == 7, fb.java:1412-1420)
        this.stepSpawners(true);
        for (const tr of this.triggers) {
          if (!tr.fired && tr.active && tr.targetFilter === 7) {
            this.fireTrigger(tr, this.player);
          }
        }
      }
    } else {
      this.initArenaParticipants(opts);
    }

    this.snapCameraToTarget();
  }

  initArenaParticipants(opts) {
    const save = opts.arenaSave;
    const humans = opts.humanRoster && opts.humanRoster.length > 0
      ? opts.humanRoster
      : [{ id: 1, name: opts.nickname || 'Pipyaka', team: opts.teamColor ?? 0, isLocal: true }];
    const botCount = Math.max(0, Math.min(3, opts.botCount ?? (4 - humans.length)));
    const totalCount = Math.min(4, humans.length + botCount);

    const team0Spawns = this.isTeamMode ? this.findArenaSpawns(totalCount, 0) : null;
    const team1Spawns = this.isTeamMode ? this.findArenaSpawns(totalCount, 1) : null;
    const dmSpawns = !this.isTeamMode ? this.findArenaSpawns(totalCount, -1) : null;
    const teamCursor = [0, 0];
    const botNames = ['Bomba', 'Kaka', 'Yaki', 'Toto'];

    for (let i = 0; i < totalCount; i++) {
      const isHuman = i < humans.length;
      const cfg = isHuman ? humans[i] : {
        id: i + 1,
        name: botNames[i % botNames.length],
        team: this.isTeamMode ? (i % 2) : i,
      };
      const team = this.isTeamMode ? (cfg.team % 2) : i;
      let sp;
      if (this.isTeamMode) {
        const pool = team === 0 ? team0Spawns : team1Spawns;
        sp = pool[teamCursor[team]++ % pool.length];
      } else {
        sp = dmSpawns[i % dmSpawns.length];
      }
      const actor = this.spawnActor({
        id: cfg.id || (i + 1),
        charType: 0,
        team,
        tx: sp.tx,
        ty: sp.ty,
        name: cfg.name,
        weapons: [...(save?.weapons || WEAPON_START_CAMPAIGN)],
        items: [...(save?.items || ITEM_START_CAMPAIGN)],
        skills: [...(save?.skills || new Array(11).fill(0))],
        coins: save?.coins ?? 250,
        primaryWeapon: save?.primary ?? 0,
        secondaryWeapon: save?.secondary ?? 14,
        isBot: !isHuman,
        botSkill: (opts.botDifficulty ?? 1) * 3,
        isPlayerOrBot: true,
      });
      if ((isHuman && cfg.isLocal) || (!this.player && isHuman)) {
        this.player = actor;
      }
    }
    this.nextActorId = totalCount + 10;
  }

  /**
   * Port of fb.java:1355-1388 & sb.java:42-52 — Arena spawns come from charType=0 spawners (team 0: params[5]=0, team 1: params[5]=3).
   */
  findArenaSpawns(needed, team = -1) {
    const pts = [];
    const char0 = this.spawners.filter((sp) => sp.charType === 0 && this.isWalkable(sp.tx, sp.ty));
    if (team === 0 || team === 1) {
      const matching = char0.filter((sp) => (team === 0 ? (sp.team === 0 || sp.team === 2) : sp.team === 3));
      for (const sp of matching) pts.push({ tx: sp.tx, ty: sp.ty });
    }
    if (pts.length === 0) {
      for (const sp of char0) pts.push({ tx: sp.tx, ty: sp.ty });
    }
    if (pts.length >= needed) return pts;
    const candidates = [
      { tx: 2, ty: 2 },
      { tx: this.width - 3, ty: this.height - 3 },
      { tx: this.width - 3, ty: 2 },
      { tx: 2, ty: this.height - 3 },
    ];
    for (const c of candidates) {
      if (this.isWalkable(c.tx, c.ty)) {
        pts.push(c);
      } else {
        const free = this.findNearestFreeTile(c.tx, c.ty);
        if (free) pts.push(free);
      }
    }
    return pts.length > 0 ? pts : [{ tx: 2, ty: 2 }];
  }

  findNearestFreeTile(cx, cy) {
    for (let rad = 0; rad < 6; rad++) {
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dy = -rad; dy <= rad; dy++) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (this.isWalkable(tx, ty)) return { tx, ty };
        }
      }
    }
    return { tx: Math.max(1, Math.min(this.width - 2, cx)), ty: Math.max(1, Math.min(this.height - 2, cy)) };
  }

  createObstacle(type, frame, tx, ty, extra) {
    const destructibleWall = type === 0 && frame >= 5 && frame <= 12;
    const woodBox = type === 1;
    let maxHp = 0;
    let hp = 0;
    let baseFrame = frame;
    let destructKind = 0;
    if (type === 0) {
      maxHp = 240;
      if (frame >= 5 && frame <= 8) {
        baseFrame = 5;
        destructKind = 1;
        hp = Math.floor((240 / 4) * (9 - frame));
      } else if (frame >= 9 && frame <= 12) {
        baseFrame = 9;
        destructKind = 1;
        hp = Math.floor((240 / 4) * (13 - frame));
      }
    } else if (woodBox) {
      baseFrame = -1;
      maxHp = hp = 30;
      destructKind = 2;
    }

    return {
      tx,
      ty,
      x: tx * 30,
      y: ty * 30,
      type,
      frame,
      baseFrame,
      extra,
      maxHp,
      hp,
      destructKind,
      destructible: destructibleWall || woodBox,
      hasRoof: type === 3,
      hasCrown: type === 4 && extra > 0,
      tallFront: type === 2,
      isWell: type === 5,
      isEasterEgg: type === 6, // j.java:92-94, 437-440 ("Use the Force, Pipyaka! :)")
      isRocket: false,
      isCrateEnd: type === 7,  // j.java:95-98, 441-443 (box.png Workshop chest)
      wellReady: true,
      wellCooldown: 0,
      bailFrame: 4,
      shakeX: 0,
      shakeY: 0,
      removed: false,
    };
  }

  inBounds(tx, ty) {
    return tx >= 0 && tx < this.width && ty >= 0 && ty < this.height;
  }

  rebuildWalkability() {
    for (let x = 0; x < this.width; x++) {
      for (let y = 0; y < this.height; y++) {
        const t = this.tiles[x][y];
        if (t.d && !t.d.removed || x === 0 || y === 0 || x === this.width - 1 || y === this.height - 1) {
          this.walkability[x][y] = 0;
        } else if (t.c > 0 && t.c <= 16) {
          this.walkability[x][y] = 2; // slower swamp/water/road modifier
        } else {
          this.walkability[x][y] = 1;
        }
      }
    }
  }

  isWalkable(tx, ty) {
    if (!this.inBounds(tx, ty)) return false;
    return this.walkability[tx][ty] !== 0;
  }

  /**
   * Port of q.b(byte tx, byte ty, byte dir) (q.java:1117-1151): checks walls, borders, cannons, and solid actors.
   */
  canActorEnterTile(actor, tx, ty) {
    if (!this.isWalkable(tx, ty)) return false;
    if (!actor || (tx === actor.tx && ty === actor.ty)) return true;

    let blocker = null;
    for (const other of this.actors) {
      if (other === actor || other.dead || other.spawning || other.burrowTicks > 0 || other.jumping?.flying) continue;
      if (other.tx !== tx || other.ty !== ty) continue;
      // q.java:1150: stationary Cannons (charType === 4) strictly block all movement
      if (other.charType === 4) return false;
      blocker = other;
    }
    if (!blocker) return true;
    if (actor.berserkTicks > 0 || actor.jumping) return true;
    if (actor.charType === 9) {
      return this.isAlly(actor, blocker); // q.java:1124-1128: spiders overlap allies, blocked by enemies
    }
    if (this.isCampaign) {
      // q.java:1130-1145: only block when at least one cardinal escape neighbor is free
      return !this.hasFreeAdjacentEscape(actor);
    }
    return false;
  }

  hasFreeAdjacentEscape(actor) {
    for (let d = 0; d < 4; d++) {
      const nx = actor.tx + DIR_DX[d];
      const ny = actor.ty + DIR_DY[d];
      if (!this.isWalkable(nx, ny)) continue;
      const occupied = this.actors.some(
        (other) => other !== actor && !other.dead && !other.spawning && other.burrowTicks <= 0 && !other.jumping?.flying && other.tx === nx && other.ty === ny
      );
      if (!occupied) return true;
    }
    return false;
  }

  findMultiTileObsAt(tx, ty, pred) {
    if (!this.inBounds(tx, ty)) return null;
    const direct = this.tiles[tx][ty].d;
    if (direct && !direct.removed && pred(direct)) return direct;
    if (direct && !direct.removed && direct.type === -1 && tx > 0) {
      const left = this.tiles[tx - 1][ty].d;
      if (left && !left.removed && pred(left)) return left;
    }
    return null;
  }

  findFacingObstacleKind(tx, ty, propFlag) {
    return this.findMultiTileObsAt(tx, ty, (o) => Boolean(o[propFlag]));
  }

  /**
   * Port of q.r() (q.java:1560-1630): returns true when facing an interactable object/trigger/pickup.
   */
  canInteractAhead(actor) {
    if (!actor || actor.dead) return false;
    const ftx = actor.tx + DIR_DX[actor.dir];
    const fty = actor.ty + DIR_DY[actor.dir];

    for (const tr of this.triggers) {
      if (tr.fired || !tr.active || !tr.needInteract) continue;
      const hitFront = ftx >= tr.tx && ftx < tr.tx + tr.w && fty >= tr.ty && fty < tr.ty + tr.h;
      const hitHere = actor.tx >= tr.tx && actor.tx < tr.tx + tr.w && actor.ty >= tr.ty && actor.ty < tr.ty + tr.h;
      if ((hitFront || hitHere) && this.matchesTriggerFilter(actor, tr.targetFilter)) return true;
    }

    const wellObs = this.findFacingObstacleKind(ftx, fty, 'isWell');
    if (wellObs && wellObs.wellReady && actor.charType === 0 && actor.hp < actor.maxHp) return true;

    if (actor === this.player) {
      // j.java:441-443: box.png (type===7) Workshop chest works in both Campaign AND Arena/Skirmish
      if (this.findFacingObstacleKind(ftx, fty, 'isCrateEnd')) return true;
      if (this.findFacingObstacleKind(ftx, fty, 'isEasterEgg')) return true;
    }

    const frontObs = this.inBounds(ftx, fty) ? this.tiles[ftx][fty].d : null;
    if (!frontObs || frontObs.removed || frontObs.type === -1) {
      const hasHarvest = this.pickups.some(
        (pk) => !pk.removed && pk.tx === ftx && pk.ty === fty && (pk.type === 4 || pk.type === 7 || pk.type === 10)
      );
      if (hasHarvest) return true;
    }

    return this.bombs.some(
      (b) => !b.removed && b.kind === 11 && b.ownerId === actor.id && ((b.tx === ftx && b.ty === fty) || (b.tx === actor.tx && b.ty === actor.ty))
    );
  }

  getHarvestPropTypeForPickup(pkType) {
    if (pkType === 4) return 3;   // Banana -> bushes_bananas
    if (pkType === 7) return 4;   // Brick -> telega_bricks
    if (pkType === 10) return 5;  // Carrot -> ridge
    return -1;
  }

  setHarvestPropState(tx, ty, pkType, isFull) {
    const objType = this.getHarvestPropTypeForPickup(pkType);
    if (objType === -1) return false;
    const prop = this.props.find((pr) => pr.tx === tx && pr.ty === ty && pr.objType === objType);
    if (!prop) return false;
    const base = prop.objSub % 2;
    prop.objSub = isFull ? base : base + 2;
    return true;
  }

  syncHarvestableProps() {
    for (const pk of this.pickups) {
      if (!pk.removed) {
        this.setHarvestPropState(pk.tx, pk.ty, pk.type, true);
      }
    }
  }

  isPickupBlockedByObstacle(pk) {
    if (!pk || pk.type === 1) return false;
    const obs = this.inBounds(pk.tx, pk.ty) ? this.tiles[pk.tx][pk.ty].d : null;
    return Boolean(obs && !obs.removed);
  }

  spawnKind3Pickup(itemIdx, tx, ty, respawn = false) {
    // Port of k.c() (k.java:1497-1590): maps map item index 0..13 -> s.u sprite/pickup type
    const typeMap = [2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17];
    const sType = typeMap[itemIdx] ?? 17;
    const pk = this.spawnPickup(sType, tx, ty, respawn);
    this.setHarvestPropState(tx, ty, sType, true);
    return pk;
  }

  spawnKind1Trap(trapKind, tx, ty) {
    // Port of k.b() (k.java:564-590): 0=rake(11), 1=banana(10), 2=mine(13), 3..6=rubber melon(5) dir=(trapKind-3)
    if (trapKind === 0) return this.spawnBomb(11, tx, ty, null);
    if (trapKind === 1) return this.spawnBomb(10, tx, ty, null);
    if (trapKind === 2) return this.spawnBomb(13, tx, ty, null);
    if (trapKind >= 3 && trapKind <= 6) {
      const dir = trapKind - 3; // 3->0(down), 4->1(left), 5->2(up), 6->3(right)
      return this.spawnBomb(5, tx, ty, null, dir, { launchedTrap: true });
    }
    return null;
  }

  spawnActor(cfg) {
    const id = cfg.id ?? this.nextActorId++;
    const maxHp = calcMaxHp(cfg.charType, cfg.skills?.[0] || 0, this.themeLevel, id === 1, this.isCampaign);
    const actor = {
      id,
      charType: cfg.charType ?? 1,
      team: cfg.team ?? 1,
      tx: cfg.tx,
      ty: cfg.ty,
      px: (cfg.tx * 30 + 15) * 10,
      py: (cfg.ty * 30 + 15) * 10,
      pz: 0,
      vz: 0,
      dir: 0, // 0=down,1=left,2=up,3=right
      speed: cfg.charType === 4 ? 0 : cfg.charType === 9 ? 50 : cfg.charType === 2 ? 30 : 40,
      moving: false,
      stepProgress: 0,
      dashing: false,
      dashSteps: 0,
      dashDir: 0,
      dashInvuln: false,
      dashCooldown: 0,
      jumping: null,
      lastTrampolineKey: null,
      burrowTicks: 0,
      burrowTarget: null,
      slipHurt: false,
      dead: false,
      spawning: !!cfg.spawning,
      spawnFrame: 0,
      deathTimer: 0,
      deathAnimIdx: 0,
      respawnTimer: 0,
      hp: cfg.invincible ? 999999 : maxHp,
      maxHp: cfg.invincible ? 999999 : maxHp,
      invincible: !!cfg.invincible,
      kills: 0,
      deaths: 0,
      coins: cfg.coins ?? 0,
      name: cfg.name || 'Bot',
      weapons: cfg.weapons || [999, 0, 5, 5, 0, 5, 0, 5, 0, 0, 0, 0, 0, 0],
      items: cfg.items || [0, 0, 0, 0, 0, 0],
      skills: cfg.skills || new Array(11).fill(0),
      primaryWeapon: cfg.primaryWeapon ?? (cfg.charType === 0 ? 0 : -4),
      secondaryWeapon: cfg.secondaryWeapon ?? -1,
      weaponCooldowns: new Array(14).fill(0),
      stunTicks: 0,
      berserkTicks: 0,
      invisTicks: 0,
      kaskaTicks: 0,
      poisonTicks: 0,
      poisonOwnerId: -1,
      hurtFlash: 0,
      isBot: !!cfg.isBot,
      botSkill: cfg.botSkill ?? 3,
      botThinkTimer: 0,
      aiRush: !!cfg.rush,
      spawnerId: cfg.spawnerId ?? -1,
      isPlayerOrBot: !!cfg.isPlayerOrBot,
    };
    // Port of y.java:160-191 — Exact archetype primary weapons
    if (actor.charType !== 0) {
      actor.weapons = new Array(14).fill(-1);
      if (actor.charType === 1) actor.primaryWeapon = 12;      // Bombaka: Time Bomb (y.java:163)
      else if (actor.charType === 5) actor.primaryWeapon = 12; // Kamikaze bomb
      else if (actor.charType === 6) actor.primaryWeapon = -6; // Rocketman homing rocket
      else if (actor.charType === 7) actor.primaryWeapon = 13; // Miner: Trap Mine (y.java:184)
      else if (actor.charType === 8) actor.primaryWeapon = -1; // Burrower (y.java:527)
      else if (actor.charType === 3) actor.primaryWeapon = -4; // Snail/Ulityaka spit
      else if (actor.charType === 4) actor.primaryWeapon = -5; // Cannon core
      else actor.primaryWeapon = 0;                            // Slonyaka / default
    } else if (actor.isBot && cfg.primaryWeapon === undefined) {
      actor.primaryWeapon = actor.botSkill >= 6 ? 1 : 0; // y.java:167-170
    }
    this.actors.push(actor);
    return actor;
  }

  spawnPickup(type, tx, ty, respawn = false) {
    const pk = {
      id: this.pickups.length + 1,
      type,
      tx,
      ty,
      x: tx * 30 + 15,
      y: ty * 30 + 15,
      raised: type !== 1,
      hideShadow: type === 1,
      respawn,
      respawnTimer: 0,
      removed: false,
    };
    this.pickups.push(pk);
    return pk;
  }

  scanTargetAhead(tx, ty, dir, maxTiles, owner, ignoreWalls = false) {
    for (let d = 1; d <= maxTiles; d++) {
      const cx = tx + DIR_DX[dir] * d;
      const cy = ty + DIR_DY[dir] * d;
      if (!this.inBounds(cx, cy)) break;
      if (!ignoreWalls && !this.isWalkable(cx, cy)) break;
      const hit = this.actors.find((a) => !a.dead && !a.spawning && a.burrowTicks <= 0 && a.tx === cx && a.ty === cy && !this.isAlly(owner, a));
      if (hit) return { actor: hit, dist: d };
    }
    return null;
  }

  /**
   * Port of hb.java:75-340, 485-580 & u.java — Exact weapon speeds, bounce, friction, fuse & radius.
   */
  spawnBomb(kind, tx, ty, owner, extraDir = null, opts = {}) {
    const dir = extraDir !== null ? extraDir : (owner ? owner.dir : 0);
    const kickable = kind === 0 || kind === 1 || kind === 12;
    const isTrap = kind === 10 || kind === 11 || kind === 13 || (kind <= -1 && kind >= -3);

    let px = opts.px ?? (tx * 30 + 15) * 10;
    let py = opts.py ?? (ty * 30 + 15) * 10;
    let pz = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    let bouncePct = 0;
    let frictionPct = 0;
    let flyIgnoresFriction = false;
    let collideWalls = true;
    let fuse = -1;
    let bouncesLeft = 0;
    let targetActorId = opts.targetId ?? -1;
    let reaimCharges = 0;
    let usesLeft = 1;
    let airborne = false;

    if (kind === 0) {
      fuse = 75; bouncePct = 1; frictionPct = 10;
    } else if (kind === 1) {
      fuse = 75; bouncePct = 100; frictionPct = 0;
    } else if (kind === 12) {
      fuse = 100; bouncePct = 0; frictionPct = 100; flyIgnoresFriction = true;
    } else if (kind === 2) {
      pz = 100; vz = 30; vx = DIR_DX[dir] * 100; vy = DIR_DY[dir] * 100;
      frictionPct = 1; airborne = true;
    } else if (kind === 3 || kind === 4) {
      pz = 100; vz = 30; vx = DIR_DX[dir] * 150; vy = DIR_DY[dir] * 150;
      frictionPct = 1; airborne = true;
      reaimCharges = kind === 4 ? 1 : 0;
    } else if (kind === 5 || kind === 6) {
      const spd = kind === 6 ? 60 : 50;
      pz = 120; vz = 40; vx = DIR_DX[dir] * spd; vy = DIR_DY[dir] * spd;
      bouncePct = 100; frictionPct = 0; airborne = true;
      // Map-placed rubber melons (owner==null, launchedTrap) bounce endlessly (hb.java:1133-1175)
      bouncesLeft = opts.launchedTrap && !owner ? -1 : 5;
      usesLeft = kind === 6 ? 2 : 1;
    } else if (kind === 7 || kind === 8) {
      // High-arc pineapple flies over walls (hb.java:217-261: M=true, D=false, max 8 tiles)
      const scan = this.scanTargetAhead(tx, ty, dir, 8, owner, true);
      const spd = scan ? Math.max(12, Math.min(60, Math.round((scan.dist * 300) / 41))) : 60;
      pz = 120; vz = 60; vx = DIR_DX[dir] * spd; vy = DIR_DY[dir] * spd;
      frictionPct = 100; flyIgnoresFriction = true; collideWalls = false; airborne = true;
      if (kind === 8 && scan) targetActorId = scan.actor.id;
    } else if (kind === 9) {
      // Stinky Sock thrown projectile that sticks & emits persistent poison gas (hb.java:303-312)
      pz = 100; vz = 30; vx = DIR_DX[dir] * 100; vy = DIR_DY[dir] * 100;
      frictionPct = 5; airborne = true;
    } else if (kind === 11) {
      usesLeft = 2 + 2 * (owner?.skills?.[8] || 0);
    } else if (kind === -4) {
      pz = 100; vz = 20; vx = DIR_DX[dir] * 150; vy = DIR_DY[dir] * 150;
      frictionPct = 5; airborne = true;
    } else if (kind === -5) {
      pz = 100; vz = 30; vx = DIR_DX[dir] * 100; vy = DIR_DY[dir] * 100;
      frictionPct = 100; flyIgnoresFriction = true; airborne = true;
    } else if (kind === -6) {
      // Rocket homing over obstacles (hb.java:116-126, 1601-1620)
      pz = 180; vz = 0; vx = DIR_DX[dir] * 75; vy = DIR_DY[dir] * 75;
      flyIgnoresFriction = true; collideWalls = false; airborne = true;
      fuse = 65;
    }

    const bomb = {
      id: this.nextBombId++,
      kind,
      tx: Math.floor(px / 300),
      ty: Math.floor(py / 300),
      px,
      py,
      pz,
      vx,
      vy,
      vz,
      dir,
      ownerId: owner ? owner.id : -1,
      ownerTeam: owner ? owner.team : -1,
      damage: calcWeaponDamage(owner, kind, this.isCampaign, owner === this.player, this.themeLevel),
      radius: getWeaponRadius(kind, false),
      fuse,
      // hb.java:80, 284-286, 296-298, 334-336: map-placed traps/hazards (owner==null) start armed immediately!
      armed: (!isTrap || !owner) && !opts.requireExit,
      ownerCleared: !owner,
      flying: kind === -6 || kind === 7 || kind === 8 || kind === 2 || kind === 3 || kind === 4 || kind === 5 || kind === 6 || kind === 9 || kind === -5 || kind === -4,
      airborne,
      collideWalls,
      bouncePct,
      frictionPct,
      flyIgnoresFriction,
      isTrap,
      kickable,
      kicked: false,
      activeHit: false,
      stuck: false,
      gasActive: false,
      gasTimer: 0,
      gasDuration: 250 + 25 * (owner?.skills?.[7] || 0),
      attachedActorId: -1,
      rearmCooldown: 0,
      bouncesLeft,
      reaimCharges,
      usesLeft,
      targetActorId,
      launchedTrap: Boolean(opts.launchedTrap),
      frame: 0,
      removed: false,
    };

    this.bombs.push(bomb);
    return bomb;
  }

  /**
   * Advance simulation 1 fixed J2ME tick (40ms = 25 Hz).
   */
  step(localInput = null, remoteInputs = new Map()) {
    this.tickCount++;
    if (this.modal) {
      return;
    }

    if (this.lightningFlash > 0) this.lightningFlash--;
    if (this.shakeTicks > 0) this.shakeTicks--;

    // 1. Update Killfeed TTL
    for (let i = this.killfeed.length - 1; i >= 0; i--) {
      this.killfeed[i].ttl--;
      if (this.killfeed[i].ttl <= 0) this.killfeed.splice(i, 1);
    }

    // 2. Update Obstacles (Well recharge in Arena/MP per j.java:171 & crate shake)
    for (const obs of this.obstacles) {
      if (obs.removed) continue;
      if (obs.isWell && !obs.wellReady && !this.isCampaign) {
        obs.wellCooldown--;
        if (obs.wellCooldown <= 0) {
          obs.wellReady = true;
          obs.bailFrame = 4;
        }
      }
      if (obs.shakeX || obs.shakeY) {
        obs.shakeX = 0;
        obs.shakeY = 0;
      }
    }

    // 3. Apply Local Input + Network Guest Inputs
    if (!this.finished) {
      if (this.specialCutscene && this.isCampaign && localInput &&
        (localInput.skipCutscene || localInput.interact || localInput.firePrimary || localInput.fireSecondary)) {
        this.finishCampaignVictory();
      } else if (this.player) {
        this.applyActorInput(this.player, localInput);
      }
      for (const actor of this.actors) {
        if (actor !== this.player && !actor.isBot) {
          const rInput = remoteInputs.get(actor.id);
          if (rInput) this.applyActorInput(actor, rInput);
        }
      }
    }

    // 4. Bot & Monster AI (y.java)
    for (const actor of this.actors) {
      if (actor.dead || actor.spawning || !actor.isBot) continue;
      this.stepAi(actor);
    }

    // 5. Actors Physics, Status & Regen
    for (const actor of this.actors) {
      this.stepActor(actor);
    }

    // 6. Bombs, Rockets & Mines (hb.java)
    this.stepBombs();

    // 7. Blast Waves (p.java)
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.ticks++;
      ex.frame = Math.floor(ex.ticks / 2);
      if (ex.ticks >= ex.maxTicks) {
        ex.removed = true;
        this.explosions.splice(i, 1);
      }
    }

    // 8. Pickups & CTF Flags (s.java)
    this.stepPickupsAndFlags();

    // 9. Floating text & particles (w.java / t.java)
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.ticks++;
      ft.rise += 0.5;
      if (ft.ticks >= 42) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.ticks++;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.frame = Math.floor((pt.ticks / pt.maxTicks) * pt.frames);
      if (pt.ticks >= pt.maxTicks) this.particles.splice(i, 1);
    }

    // 9b. Step Map Particle Emitters (r.java:53-101, fb.java:3651-3663)
    this.stepEmitters();

    // 10. Campaign Spawners & Triggers
    if (this.isCampaign && !this.finished) {
      this.stepSpawners(false);
    }
    if (!this.finished) {
      this.stepTriggers();
    }
    if (this.isCampaign && !this.finished) {
      this.checkCampaignState();
    }

    // 11. Weather thunder & random droplets
    if (this.weatherEnabled && Math.random() < 0.0025) {
      this.lightningFlash = 4;
    }

    // 12. Update camera follow
    this.updateCamera();
  }

  applyActorInput(actor, inp) {
    if (!inp || actor.dead || actor.spawning) return;
    if (inp.skipCutscene && this.specialCutscene && this.isCampaign && !this.finished) {
      this.finishCampaignVictory();
      return;
    }
    if (actor.stunTicks > 0 || actor.jumping || actor.burrowTicks > 0) return;

    if (inp.selectPrimary !== undefined && inp.selectPrimary >= 0 && inp.selectPrimary < 14) {
      actor.primaryWeapon = inp.selectPrimary;
    }
    if (inp.selectSecondary !== undefined && inp.selectSecondary >= 0) {
      actor.secondaryWeapon = inp.selectSecondary;
    }

    if (inp.interact) {
      this.performInteract(actor);
    }

    if (inp.firePrimary) {
      this.fireWeapon(actor, actor.primaryWeapon);
    }
    if (inp.fireSecondary && actor.secondaryWeapon !== -1) {
      if (actor.secondaryWeapon < 14) {
        this.fireWeapon(actor, actor.secondaryWeapon);
      } else {
        this.useSupportItem(actor, actor.secondaryWeapon - 14);
      }
    }
    if (inp.useItem !== undefined && inp.useItem >= 0 && inp.useItem < 6) {
      this.useSupportItem(actor, inp.useItem);
    }

    if (inp.dashDir !== undefined && inp.dashDir !== -1 && actor.dashCooldown <= 0 && !actor.dashing) {
      actor.dashing = true;
      actor.dashDir = inp.dashDir;
      actor.dashSteps = 4;
      actor.dashInvuln = false;
      actor.dashCooldown = 14;
      this.onSfx('jump');
    }

    if (inp.moveDir !== undefined && inp.moveDir !== -1) {
      actor.wantMoveDir = inp.moveDir;
    } else {
      actor.wantMoveDir = -1;
    }
  }

  /**
   * Port of q.b(false, -1, -1, false, false) (q.java:1632-1740) & v.c(actor) (v.java:690-708)
   * Handles 0-key interact on wells, crates, end rockets, rakes, switches & cutscene skip.
   */
  performInteract(actor) {
    if (!actor || actor.dead) return false;
    if (this.specialCutscene && this.isCampaign && actor === this.player) {
      this.finishCampaignVictory();
      return true;
    }
    const ftx = actor.tx + DIR_DX[actor.dir];
    const fty = actor.ty + DIR_DY[actor.dir];

    let acted = false;
    // Fire interact-gated triggers (v.v === true) at facing or current tile
    for (const tr of this.triggers) {
      if (tr.fired || !tr.active || !tr.needInteract) continue;
      const hitFront = ftx >= tr.tx && ftx < tr.tx + tr.w && fty >= tr.ty && fty < tr.ty + tr.h;
      const hitHere = actor.tx >= tr.tx && actor.tx < tr.tx + tr.w && actor.ty >= tr.ty && actor.ty < tr.ty + tr.h;
      if ((hitFront || hitHere) && this.matchesTriggerFilter(actor, tr.targetFilter)) {
        this.fireTrigger(tr, actor);
        acted = true;
      }
    }

    // Interact with Well (2-tile wide) / Workshop Chest (type === 7, j.java:441-443) / Rocket ahead
    const wellObs = this.findFacingObstacleKind(ftx, fty, 'isWell');
    if (wellObs && wellObs.wellReady && actor.charType === 0 && actor.hp < actor.maxHp) {
      this.healActor(actor, actor.maxHp - actor.hp, false);
      wellObs.wellReady = false;
      wellObs.wellCooldown = 375;
      wellObs.bailFrame = 0;
      acted = true;
    }

    const frontObs = this.inBounds(ftx, fty) ? this.tiles[ftx][fty].d : null;
    // j.java:437-440: type === 6 Easter Egg statue ("Use the Force, Pipyaka! :)")
    const eggObs = this.findFacingObstacleKind(ftx, fty, 'isEasterEgg');
    if (eggObs && actor === this.player) {
      this.floatingTexts.push({
        x: eggObs.x + 45,
        y: eggObs.y + 10,
        text: 'Use the Force, Pipyaka! :)',
        rise: 0,
        ticks: 0,
        tone: 0,
      });
      return true;
    }

    // Check 2-tile Shop/Workshop chest (box.png, type === 7 -> j.D = true at (tx,ty) or (tx+1,ty)) (j.java:441-443, q.java:1716-1722)
    // Works in BOTH Campaign AND Arena/Skirmish!
    if (actor === this.player) {
      const chest = this.findFacingObstacleKind(ftx, fty, 'isCrateEnd');
      if (chest) {
        this.onOpenShop(actor, chest);
        return true;
      }
    }

    // Harvest bananas (4), bricks (7), carrots (10) from solid props (bushes_bananas / telega_bricks / ridge) or border (q.java:1612, 1733)
    const harvestPk = (!frontObs || frontObs.removed || frontObs.type === -1)
      ? this.pickups.find(
          (pk) => !pk.removed && pk.tx === ftx && pk.ty === fty &&
            (pk.type === 4 || pk.type === 7 || pk.type === 10)
        )
      : null;
    if (harvestPk && this.collectPickup(actor, harvestPk, true)) {
      return true;
    }

    // Pick up/disarm un-triggered Rake (11) at facing or current tile if owned by player
    for (const b of this.bombs) {
      if (!b.removed && b.kind === 11 && b.ownerId === actor.id && ((b.tx === ftx && b.ty === fty) || (b.tx === actor.tx && b.ty === actor.ty))) {
        b.removed = true;
        if (actor.weapons[11] >= 0) actor.weapons[11]++;
        if (actor === this.player) this.onSfx('pickup');
        acted = true;
        break;
      }
    }
    return acted;
  }

  /**
   * Port of q.b(byte weaponId, ...) & weapon ammo handling (q.java:2245-2279).
   */
  fireWeapon(actor, weaponId, opts = {}) {
    if (actor.dead || weaponId < -6 || actor.stunTicks > 0 || actor.jumping || actor.burrowTicks > 0) return false;

    const ftx = actor.tx + DIR_DX[actor.dir];
    const fty = actor.ty + DIR_DY[actor.dir];
    for (const tr of this.triggers) {
      if (tr.fired || !tr.active || !tr.needFire) continue;
      const hitFront = ftx >= tr.tx && ftx < tr.tx + tr.w && fty >= tr.ty && fty < tr.ty + tr.h;
      const hitHere = actor.tx >= tr.tx && actor.tx < tr.tx + tr.w && actor.ty >= tr.ty && actor.ty < tr.ty + tr.h;
      if ((hitFront || hitHere) && this.matchesTriggerFilter(actor, tr.targetFilter)) {
        this.fireTrigger(tr, actor);
      }
    }

    const isPlaced = weaponId === 0 || weaponId === 1 || weaponId === 10 || weaponId === 11 || weaponId === 12 || weaponId === 13;
    if (isPlaced) {
      const occupied = this.bombs.some(
        (b) => !b.removed && b.tx === actor.tx && b.ty === actor.ty && ((b.kickable && !b.kicked) || (b.isTrap && !b.stuck))
      );
      if (occupied) return false;
    }

    if (weaponId >= 0) {
      if ((actor.weaponCooldowns[weaponId] || 0) > 0) return false;
      const count = actor.weapons[weaponId] ?? 0;
      if (count === 0) {
        if (actor === this.player) this.onSfx('denied');
        this.autoFallbackWeapon(actor);
        return false;
      }
      if (count > 0) actor.weapons[weaponId]--;
      actor.weaponCooldowns[weaponId] = getWeaponCooldownTicks(weaponId, actor);
    }

    if (actor === this.player) this.onSfx('throw');
    this.spawnBomb(weaponId, actor.tx, actor.ty, actor, actor.dir, opts);
    return true;
  }

  autoFallbackWeapon(actor) {
    for (let i = 0; i < 14; i++) {
      if ((actor.weapons[i] ?? 0) !== 0) {
        actor.primaryWeapon = i;
        return;
      }
    }
    actor.primaryWeapon = -1;
  }

  /**
   * Port of q.d(byte itemId, boolean fromNet) (q.java:3054-3109).
   */
  useSupportItem(actor, itemId) {
    if (actor.dead || (actor.items[itemId] ?? 0) === 0 || itemId === 5) return false;
    if ((itemId === 1 || itemId === 2 || itemId === 3) && (actor.berserkTicks > 0 || actor.invisTicks > 0 || actor.kaskaTicks > 0)) {
      return false;
    }
    if (actor.items[itemId] > 0) actor.items[itemId]--;

    if (itemId === 0) {
      // Banana: +1 peel weapon (10) & heal 50% maxHP
      actor.weapons[10] = (actor.weapons[10] || 0) + 1;
      this.healActor(actor, Math.floor(actor.maxHp / 2), false);
    } else if (itemId === 1) {
      actor.berserkTicks = (30 + 15 * (actor.skills?.[9] || 0)) * 25;
      this.onSfx('pickup');
    } else if (itemId === 2) {
      actor.invisTicks = (30 + 30 * (actor.skills?.[10] || 0)) * 25;
      this.onSfx('pickup');
    } else if (itemId === 3) {
      actor.kaskaTicks = 30 * 25;
      this.onSfx('pickup');
    } else if (itemId === 4) {
      // Carrot (q.java:2391): restores/overheals HP up to maxHp + 90
      const targetCap = actor.maxHp + 90;
      const gain = Math.max(0, targetCap - actor.hp);
      if (gain > 0) this.healActor(actor, gain, true, targetCap);
    }
    return true;
  }

  healActor(actor, amount, overheal = false, customCap = null) {
    if (actor.dead) return;
    const cap = customCap !== null ? customCap : (overheal ? actor.maxHp + 90 : actor.maxHp);
    const prev = actor.hp;
    actor.hp = Math.min(cap, actor.hp + amount);
    const diff = actor.hp - prev;
    if (diff > 0) {
      this.floatingTexts.push({
        x: actor.px / 10,
        y: actor.py / 10 - 20,
        text: `+${diff}`,
        rise: 0,
        ticks: 0,
        tone: 2,
      });
      if (actor === this.player) this.onSfx('heal');
    }
  }

  stepActor(actor) {
    if (actor.hurtFlash > 0) actor.hurtFlash--;
    if (actor.dashCooldown > 0) actor.dashCooldown--;
    if (actor.stunTicks > 0) actor.stunTicks--;
    if (actor.berserkTicks > 0) actor.berserkTicks--;
    if (actor.invisTicks > 0) actor.invisTicks--;
    if (actor.kaskaTicks > 0) actor.kaskaTicks--;

    if (actor.poisonTicks > 0) {
      actor.poisonTicks--;
      if (actor.poisonTicks % 25 === 0) {
        this.damageActor(actor, 5, actor.poisonOwnerId, 9);
      }
    }

    for (let i = 0; i < actor.weaponCooldowns.length; i++) {
      if (actor.weaponCooldowns[i] > 0) actor.weaponCooldowns[i]--;
    }

    if (actor.dead) {
      if (actor.deathTimer > 0) {
        actor.deathTimer--;
        actor.deathAnimIdx += 0.35;
      }
      if (!this.isCampaign && actor.isPlayerOrBot) {
        actor.respawnTimer--;
        if (actor.respawnTimer <= 0) {
          this.respawnArenaActor(actor);
        }
      }
      return;
    }

    if (actor.spawning) {
      actor.spawnFrame += 0.35;
      if (actor.spawnFrame >= 8) actor.spawning = false;
      return;
    }

    // Dashing & berserker contact bump
    if (actor.berserkTicks > 0) {
      for (const other of this.actors) {
        if (other !== actor && !other.dead && !this.isAlly(actor, other) && other.tx === actor.tx && other.ty === actor.ty) {
          const dmg = Math.max(50, Math.floor(other.maxHp / 2) + 30 * (actor.skills?.[9] || 0));
          this.damageActor(other, dmg, actor.id, 0);
        }
      }
    }

    // Underground burrow (charType === 8, q.java:1531-1546)
    if (actor.burrowTicks > 0) {
      actor.burrowTicks--;
      if (actor.burrowTarget) {
        const destPx = (actor.burrowTarget.tx * 30 + 15) * 10;
        const destPy = (actor.burrowTarget.ty * 30 + 15) * 10;
        const dx = destPx - actor.px;
        const dy = destPy - actor.py;
        const dist = Math.hypot(dx, dy);
        if (dist <= 120 || actor.burrowTicks <= 0) {
          actor.px = destPx;
          actor.py = destPy;
          actor.tx = actor.burrowTarget.tx;
          actor.ty = actor.burrowTarget.ty;
          actor.burrowTicks = 0;
          actor.burrowTarget = null;
          // Strike adjacent target on emerge
          for (const other of this.actors) {
            if (!other.dead && !this.isAlly(actor, other) && Math.abs(other.tx - actor.tx) <= 1 && Math.abs(other.ty - actor.ty) <= 1) {
              this.damageActor(other, 20 + 5 * (actor.botSkill || 0), actor.id, 0);
            }
          }
        } else {
          actor.px = Math.round(actor.px + (dx / dist) * 120);
          actor.py = Math.round(actor.py + (dy / dist) * 120);
          actor.tx = Math.floor(actor.px / 300);
          actor.ty = Math.floor(actor.py / 300);
        }
      }
      actor.moving = true;
      return;
    }

    // Trampoline parabolic flight & banana slip-slide (q.java:1400-1495, 3274-3350)
    if (actor.jumping) {
      const jp = actor.jumping;
      jp.tick++;
      actor.dir = jp.dir;
      actor.moving = true;
      if (jp.flying) {
        const t = Math.min(1, jp.tick / jp.totalTicks);
        actor.px = Math.round(jp.startPx + (jp.endPx - jp.startPx) * t);
        actor.py = Math.round(jp.startPy + (jp.endPy - jp.startPy) * t);
        actor.tx = Math.max(0, Math.min(this.width - 1, Math.floor(actor.px / 300)));
        actor.ty = Math.max(0, Math.min(this.height - 1, Math.floor(actor.py / 300)));
        jp.vz -= 3;
        actor.pz = Math.max(0, actor.pz + jp.vz);
        if (jp.tick >= jp.totalTicks) {
          actor.px = jp.endPx;
          actor.py = jp.endPy;
          actor.tx = jp.targetTx;
          actor.ty = jp.targetTy;
          actor.pz = 0;
          actor.jumping = null;
          actor.slipHurt = false;
          // Spider (9) deals leap bite damage on landing
          if (actor.charType === 9) {
            for (const other of this.actors) {
              if (!other.dead && !this.isAlly(actor, other) && other.tx === actor.tx && other.ty === actor.ty) {
                this.damageActor(other, 25 + 5 * (actor.botSkill || 0), actor.id, 0);
              }
            }
          }
        }
      } else {
        // Ground banana slip (stop at wall)
        const slideSpd = jp.speed;
        const nx = actor.px + DIR_DX[jp.dir] * slideSpd;
        const ny = actor.py + DIR_DY[jp.dir] * slideSpd;
        const checkTx = Math.floor((nx + DIR_DX[jp.dir] * 140) / 300);
        const checkTy = Math.floor((ny + DIR_DY[jp.dir] * 140) / 300);
        if (!this.isWalkable(checkTx, checkTy) || jp.tick >= jp.totalTicks) {
          actor.px = (actor.tx * 30 + 15) * 10;
          actor.py = (actor.ty * 30 + 15) * 10;
          actor.pz = 0;
          actor.jumping = null;
          actor.slipHurt = false;
          actor.moving = false;
        } else {
          actor.px = nx;
          actor.py = ny;
          actor.tx = Math.floor(actor.px / 300);
          actor.ty = Math.floor(actor.py / 300);
        }
      }
      return;
    }

    if (actor.stunTicks > 0) {
      actor.moving = false;
      return;
    }

    // Tile-aligned grid movement (q.java:3274-3365, 4195-4365)
    const centerX = (actor.tx * 30 + 15) * 10;
    const centerY = (actor.ty * 30 + 15) * 10;

    if (actor.dashing) {
      const dx = DIR_DX[actor.dashDir];
      const dy = DIR_DY[actor.dashDir];
      const dashSpd = 90;
      const nx = dx !== 0 ? actor.px + dx * dashSpd : Math.round(actor.px + Math.sign(centerX - actor.px) * Math.min(Math.abs(centerX - actor.px), dashSpd));
      const ny = dy !== 0 ? actor.py + dy * dashSpd : Math.round(actor.py + Math.sign(centerY - actor.py) * Math.min(Math.abs(centerY - actor.py), dashSpd));
      const checkTx = Math.floor((nx + dx * 145) / 300);
      const checkTy = Math.floor((ny + dy * 145) / 300);

      // Kick stationary placed bomb encountered mid-dash
      const dashBomb = this.bombs.find(
        (b) => !b.removed && b.kickable && !b.kicked && (b.ownerCleared || b.ownerId !== actor.id) &&
          Math.hypot(nx - b.px, ny - b.py) <= 210
      );
      if (dashBomb) {
        this.kickBomb(dashBomb, actor.dashDir, actor);
      }

      if (this.canActorEnterTile(actor, checkTx, checkTy)) {
        actor.px = nx;
        actor.py = ny;
        actor.tx = Math.floor(actor.px / 300);
        actor.ty = Math.floor(actor.py / 300);
        actor.moving = true;
        actor.dir = actor.dashDir;
      } else {
        if (dx !== 0 && Math.sign(centerX - actor.px) === dx) {
          actor.px = Math.round(actor.px + dx * Math.min(Math.abs(centerX - actor.px), dashSpd));
        } else if (dy !== 0 && Math.sign(centerY - actor.py) === dy) {
          actor.py = Math.round(actor.py + dy * Math.min(Math.abs(centerY - actor.py), dashSpd));
        }
        actor.dashing = false;
      }
      actor.dashSteps--;
      if (actor.dashSteps <= 0) {
        actor.dashing = false;
        actor.px = (actor.tx * 30 + 15) * 10;
        actor.py = (actor.ty * 30 + 15) * 10;
      }
      return;
    }

    const moveDir = actor.wantMoveDir ?? -1;

    if (moveDir !== -1 && actor.speed > 0) {
      actor.dir = moveDir;
      // fb.java:1003-1007 & ab.java:630-631: stone road (walkability === 2, ab.vc = 3) is faster than grass (ab.uc = 2)
      const spd = Math.round(actor.speed * (actor.berserkTicks > 0 ? 1.45 : 1) * (this.walkability[actor.tx]?.[actor.ty] === 2 ? 1.25 : 1));
      const nx = actor.px + DIR_DX[moveDir] * spd;
      const ny = actor.py + DIR_DY[moveDir] * spd;

      // Align orthogonal axis smoothly toward lane center so 1-tile turns never snag
      const alignX = DIR_DX[moveDir] === 0 ? Math.round(actor.px + Math.sign(centerX - actor.px) * Math.min(Math.abs(centerX - actor.px), spd)) : nx;
      const alignY = DIR_DY[moveDir] === 0 ? Math.round(actor.py + Math.sign(centerY - actor.py) * Math.min(Math.abs(centerY - actor.py), spd)) : ny;

      // Symmetric lookahead (145 sub-units around tile center) prevents left/up offset wall blocks
      const checkTx = Math.floor((alignX + DIR_DX[moveDir] * 145) / 300);
      const checkTy = Math.floor((alignY + DIR_DY[moveDir] * 145) / 300);

      // Check bomb kick before blocking on stationary placed bombs (0, 1, 12)
      const aheadBomb = this.bombs.find(
        (b) => !b.removed && b.kickable && !b.kicked && (b.ownerCleared || b.ownerId !== actor.id) &&
          Math.hypot(alignX - b.px, alignY - b.py) <= 210
      );
      if (aheadBomb) {
        this.kickBomb(aheadBomb, moveDir, actor);
      }

      if (this.canActorEnterTile(actor, checkTx, checkTy)) {
        actor.px = alignX;
        actor.py = alignY;
        actor.tx = Math.floor(actor.px / 300);
        actor.ty = Math.floor(actor.py / 300);
        actor.moving = true;
      } else {
        // Step up to current tile center cleanly along moveDir if shy of center
        let nudged = false;
        if (DIR_DX[moveDir] !== 0 && Math.sign(centerX - actor.px) === DIR_DX[moveDir]) {
          actor.px = Math.round(actor.px + Math.sign(centerX - actor.px) * Math.min(Math.abs(centerX - actor.px), spd));
          nudged = true;
        } else if (DIR_DY[moveDir] !== 0 && Math.sign(centerY - actor.py) === DIR_DY[moveDir]) {
          actor.py = Math.round(actor.py + Math.sign(centerY - actor.py) * Math.min(Math.abs(centerY - actor.py), spd));
          nudged = true;
        }
        // Smooth corner-assist: if turning into a corridor just beside a wall corner (<=9px), slide toward the open lane
        if (!nudged) {
          if (DIR_DX[moveDir] === 0) {
            const offX = actor.px - centerX;
            if (Math.abs(offX) >= 40) {
              const adjTx = actor.tx + Math.sign(offX);
              if (this.canActorEnterTile(actor, adjTx, actor.ty) && this.canActorEnterTile(actor, adjTx, checkTy)) {
                actor.px += Math.sign(offX) * spd;
                actor.tx = Math.floor(actor.px / 300);
                nudged = true;
              }
            }
          } else {
            const offY = actor.py - centerY;
            if (Math.abs(offY) >= 40) {
              const adjTy = actor.ty + Math.sign(offY);
              if (this.canActorEnterTile(actor, actor.tx, adjTy) && this.canActorEnterTile(actor, checkTx, adjTy)) {
                actor.py += Math.sign(offY) * spd;
                actor.ty = Math.floor(actor.py / 300);
                nudged = true;
              }
            }
          }
        }
        // Check interactive Well bump (j.java:418-436)
        const wellObs = this.findFacingObstacleKind(checkTx, checkTy, 'isWell');
        if (wellObs && wellObs.wellReady && actor.charType === 0 && actor.hp < actor.maxHp) {
          this.healActor(actor, actor.maxHp - actor.hp, false);
          wellObs.wellReady = false;
          wellObs.wellCooldown = 375; // 15s recharge in Arena/MP
          wellObs.bailFrame = 0;
        }
        actor.moving = nudged;
      }
      if (actor.lastTrampolineKey && `${actor.tx},${actor.ty}` !== actor.lastTrampolineKey) {
        actor.lastTrampolineKey = null;
      }
    } else {
      // Snap gently to tile center when released (q.j())
      const dx = centerX - actor.px;
      const dy = centerY - actor.py;
      if (Math.abs(dx) <= 35 && Math.abs(dy) <= 35) {
        actor.px = centerX;
        actor.py = centerY;
        actor.moving = false;
      } else {
        actor.px += Math.sign(dx) * Math.min(30, Math.abs(dx));
        actor.py += Math.sign(dy) * Math.min(30, Math.abs(dy));
      }
      if (actor.lastTrampolineKey && `${actor.tx},${actor.ty}` !== actor.lastTrampolineKey) {
        actor.lastTrampolineKey = null;
      }
    }
  }

  startActorJump(actor, dir, distTiles, flying = true, fast = false) {
    if (!actor || actor.dead || distTiles <= 0) return false;
    let dist = distTiles;
    let landX = actor.tx;
    let landY = actor.ty;
    if (flying) {
      while (dist > 0) {
        const tx = actor.tx + DIR_DX[dir] * dist;
        const ty = actor.ty + DIR_DY[dir] * dist;
        const allowOccupied = this.markers.some((m) => m.kind === 6 && m.tx === tx && m.ty === ty);
        if (this.inBounds(tx, ty) && (allowOccupied || this.isWalkable(tx, ty))) {
          landX = tx;
          landY = ty;
          break;
        }
        dist--;
      }
      if (dist <= 0) return false;
      const wb = (fast ? 9 : 5) * (dist + 1);
      const totalTicks = Math.max(4, Math.round((dist * 300) / Math.max(25, wb)));
      const vz = Math.round(totalTicks * 1.5);
      actor.jumping = {
        flying: true,
        dir,
        targetTx: landX,
        targetTy: landY,
        totalTicks,
        tick: 0,
        vz,
        startPx: actor.px,
        startPy: actor.py,
        endPx: (landX * 30 + 15) * 10,
        endPy: (landY * 30 + 15) * 10,
      };
      actor.dashing = false;
      return true;
    }

    // Ground slide (banana slip)
    actor.jumping = {
      flying: false,
      dir,
      speed: 75,
      totalTicks: Math.max(4, Math.round((dist * 300) / 75)),
      tick: 0,
    };
    actor.slipHurt = true;
    actor.dashing = false;
    return true;
  }

  kickBomb(b, dir, kicker) {
    if (!b || b.removed || !b.kickable || b.kicked) return false;
    b.kicked = true;
    b.dir = dir;
    b.activeHit = false;
    b.kickerId = kicker ? kicker.id : -1;
    // hb.java:696-698: kicked stationary bombs use radius 3 and 2/3 damage
    b.radius = getWeaponRadius(b.kind, true);
    b.damage = Math.max(10, Math.floor((b.damage * 2) / 3));
    const kickSpd = b.kind === 0 ? 160 : 100;
    const kickVz = b.kind === 0 ? 0 : 30;
    b.vx = DIR_DX[dir] * kickSpd;
    b.vy = DIR_DY[dir] * kickSpd;
    b.vz = kickVz;
    if (kickVz > 0) b.airborne = true;
    this.onSfx('bounce');
    return true;
  }

  isFriendlyTeam(team) {
    return team === 0 || team === 2;
  }

  isAlly(a, b) {
    if (!a || !b) return false;
    if (a.id === b.id) return !this.friendlyFire;
    if (this.isCampaign) {
      // sb.java:42-52, y.java:554-564: team 0 (player) & team 2 (allied NPC) are friendly; team -1 (neutral snail) only allies with -1
      if (this.isFriendlyTeam(a.team) && this.isFriendlyTeam(b.team)) return true;
      return a.team === b.team;
    }
    if (this.isTeamMode) return a.team === b.team && !this.friendlyFire;
    return false;
  }

  damageActor(target, amount, attackerId = -1, weaponId = 0) {
    if (!target || target.dead || target.dashInvuln || target.invincible || target.burrowTicks > 0 || amount <= 0) return;
    const attacker = attackerId !== -1 ? this.actors.find((a) => a.id === attackerId) : null;
    if (attacker && attacker !== target && this.isAlly(attacker, target)) return;

    // q.java:690-691: Cannons (charType === 4) take 2x damage from Time Bomb (12)
    let rawDmg = (target.charType === 4 && weaponId === 12) ? amount * 2 : amount;
    const finalDmg = target.kaskaTicks > 0 ? Math.max(1, Math.floor(rawDmg / 2)) : rawDmg;
    target.hp -= finalDmg;
    target.hurtFlash = 5;

    this.floatingTexts.push({
      x: target.px / 10,
      y: target.py / 10 - 20,
      text: `-${finalDmg}`,
      rise: 0,
      ticks: 0,
      tone: 1,
    });

    if (this.bloodEnabled) {
      this.decals.push({
        sheet: 'bmBloodPool',
        x: target.px / 10,
        y: target.py / 10 + 4,
        frame: 0,
      });
      if (this.decals.length > 80) this.decals.shift();
    }

    if (target === this.player) {
      this.onSfx('pain');
    }

    if (target.hp <= 0) {
      target.hp = 0;
      target.dead = true;
      target.deathTimer = 25;
      target.deathAnimIdx = 0;
      target.respawnTimer = 200; // 8s arena respawn
      target.deaths++;

      // Drop CTF flag if holding one
      if (this.mode === 2 && this.flags) {
        for (const f of this.flags) {
          if (f.carrierId === target.id) {
            f.carrierId = null;
            f.x = target.tx * 30 + 15;
            f.y = target.ty * 30 + 15;
            f.droppedTimer = 300;
            this.addKillfeed(`${target.name} ^17~`);
          }
        }
      }

      if (attacker && attacker !== target) {
        attacker.kills++;
        if (this.isTeamMode && !this.isCampaign && this.mode === 1) {
          this.teamScores[attacker.team] = (this.teamScores[attacker.team] || 0) + 1;
        }
        if (attacker === this.player && this.isCampaign) {
          const reward = target.charType === 4 ? 14 : target.charType === 2 ? 25 : 6;
          this.player.coins += reward;
          this.coinsEarned += reward;
          this.floatingTexts.push({
            x: target.px / 10,
            y: target.py / 10 - 30,
            text: `+${reward}^41~`,
            rise: 0,
            ticks: 0,
            tone: 2,
          });
        }
        this.addKillfeed(`${attacker.name} (${attacker.kills}) ${WEAPON_ICON_CODES[weaponId] || '^9~'} ${target.name}`);
      } else {
        this.addKillfeed(`${target.name} ^9~`);
      }

      if (target === this.player) this.onSfx('death');
      // Port of q.java:775-798: In Arena/MP, defeated players/bots drop a Loot Bag (type=16) with half of one weapon
      if (!this.isCampaign && target.isPlayerOrBot && Array.isArray(target.weapons)) {
        let bestW = -1;
        let bestAmt = 0;
        for (let w = 13; w >= 0; w--) {
          const cnt = target.weapons[w] || 0;
          if (cnt >= 2 && cnt > bestAmt) {
            bestW = w;
            bestAmt = cnt;
          }
        }
        if (bestW !== -1) {
          const dropAmt = Math.max(1, Math.floor(bestAmt / 2));
          target.weapons[bestW] -= dropAmt;
          const bag = this.spawnPickup(16, target.tx, target.ty, false);
          bag.bagWeapon = bestW;
          bag.bagAmmo = dropAmt;
        }
      }
      if (target.spawnerId >= 0 && this.spawners[target.spawnerId]) {
        const sp = this.spawners[target.spawnerId];
        sp.aliveIds = sp.aliveIds.filter((id) => id !== target.id);
      }

      if (!this.isCampaign && this.mode === 0 && attacker && attacker.kills >= this.scoreLimit) {
        this.finished = true;
        this.winnerTeam = attacker.id;
      } else if (!this.isCampaign && this.mode === 1 && attacker && this.teamScores[attacker.team] >= this.scoreLimit) {
        this.finished = true;
        this.winnerTeam = attacker.team;
      }
    }
  }

  respawnArenaActor(actor) {
    const spawns = this.findArenaSpawns(4, this.isTeamMode ? actor.team : -1);
    const sp = spawns[Math.floor(Math.random() * spawns.length)];
    actor.dead = false;
    actor.deathTimer = 0;
    actor.spawning = true;
    actor.spawnFrame = 0;
    actor.hp = actor.maxHp;
    actor.tx = sp.tx;
    actor.ty = sp.ty;
    actor.px = (sp.tx * 30 + 15) * 10;
    actor.py = (sp.ty * 30 + 15) * 10;
    actor.pz = 0;
    actor.stunTicks = 0;
    actor.poisonTicks = 0;
    if (actor === this.player) this.snapCameraToTarget();
  }

  stepBombs() {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (b.removed) {
        this.bombs.splice(i, 1);
        continue;
      }
      b.frame++;
      if (b.rearmCooldown > 0) b.rearmCooldown--;

      // Stuck Stinky Sock (9) follows attached victim or stays pinned emitting poison cloud (hb.java:722, 1043)
      if (b.kind === 9 && b.stuck) {
        if (b.attachedActorId !== -1) {
          const victim = this.actors.find((a) => a.id === b.attachedActorId && !a.dead);
          if (victim) {
            b.px = victim.px;
            b.py = victim.py;
            b.pz = victim.pz + 100;
            b.tx = victim.tx;
            b.ty = victim.ty;
          } else {
            b.attachedActorId = -1;
            b.pz = 0;
          }
        }
        b.gasTimer--;
        if (b.gasTimer <= 0) {
          b.removed = true;
          continue;
        }
        if (b.gasTimer % 25 === 0) {
          this.spawnGasWave(b, b.damage);
        }
        continue;
      }

      // Check owner exit distance >= 20px (200 sub-units) to arm traps / enable kick impact (hb.java:986-1035)
      if (!b.ownerCleared && b.ownerId !== -1) {
        const owner = this.actors.find((a) => a.id === b.ownerId);
        if (!owner || owner.dead || Math.hypot(owner.px - b.px, owner.py - b.py) >= 200) {
          b.ownerCleared = true;
          if (b.isTrap) b.armed = true;
        }
      }
      if (b.kicked && !b.activeHit && b.kickerId !== -1) {
        const kicker = this.actors.find((a) => a.id === b.kickerId);
        if (!kicker || kicker.dead || Math.hypot(kicker.px - b.px, kicker.py - b.py) >= 200) {
          b.activeHit = true;
        }
      }

      // Forest Pineapple (8) & Rocket (-6) homing steer in air (hb.java:1601-1620)
      if ((b.kind === 8 || b.kind === -6) && b.targetActorId !== -1 && (b.airborne || b.kind === -6)) {
        const tgt = this.actors.find((a) => a.id === b.targetActorId && !a.dead && a.burrowTicks <= 0);
        if (tgt) {
          const dx = tgt.px - b.px;
          const dy = tgt.py - b.py;
          const dist = Math.hypot(dx, dy);
          if (dist > 1) {
            const spd = b.kind === -6 ? 75 : Math.max(20, Math.round(Math.hypot(b.vx, b.vy)));
            b.vx = Math.round((dx / dist) * spd);
            b.vy = Math.round((dy / dist) * spd);
          }
          if (b.kind === -6 && dist < 210) {
            this.detonateBomb(b);
            continue;
          }
        }
      }

      // Vertical physics (u.java:125-149, gravity s=3)
      let floorBounced = false;
      if (b.airborne || b.pz > 0 || b.vz !== 0) {
        b.vz -= 3;
        b.pz += b.vz;
        if (b.pz <= 0) {
          b.pz = 0;
          floorBounced = true;
          b.vz = b.bouncePct > 0 ? Math.trunc(((-b.vz - 3) * b.bouncePct) / 100) : 0;
          if (b.vz <= 0) {
            b.vz = 0;
            b.airborne = false;
          }
        }
      }

      // Ground friction (u.java:170-192)
      if (!b.flyIgnoresFriction || b.pz < 15) {
        if (b.frictionPct > 0) {
          if (b.vx !== 0) {
            b.vx -= Math.trunc((b.vx * b.frictionPct) / 100);
            if (Math.abs(b.vx) <= 10) b.vx = 0;
          }
          if (b.vy !== 0) {
            b.vy -= Math.trunc((b.vy * b.frictionPct) / 100);
            if (Math.abs(b.vy) <= 10) b.vy = 0;
          }
        }
      }

      // Horizontal movement + per-axis wall reflection (u.java:201-255)
      let wallHit = false;
      if (b.vx !== 0 || b.vy !== 0) {
        const prevTx = b.tx;
        const prevTy = b.ty;
        const nextPx = b.px + b.vx;
        const nextPy = b.py + b.vy;
        const candTx = Math.floor(nextPx / 300);
        const candTy = Math.floor(nextPy / 300);

        if (!this.inBounds(candTx, candTy)) {
          wallHit = true;
        } else if (b.collideWalls) {
          let hitX = false;
          let hitY = false;
          if (candTx !== prevTx && !this.isWalkable(candTx, prevTy)) hitX = true;
          const checkX = hitX ? prevTx : candTx;
          if (candTy !== prevTy && !this.isWalkable(checkX, candTy)) hitY = true;
          if (!hitX && !hitY && !this.isWalkable(candTx, candTy)) {
            hitX = true;
            hitY = true;
          }
          if (hitX || hitY) {
            wallHit = true;
            if (b.bouncePct > 0) {
              if (hitX) b.vx = -Math.trunc((b.vx * b.bouncePct) / 100);
              if (hitY) b.vy = -Math.trunc((b.vy * b.bouncePct) / 100);
              if (!hitX) b.px = nextPx;
              if (!hitY) b.py = nextPy;
              b.tx = Math.floor(b.px / 300);
              b.ty = Math.floor(b.py / 300);
            } else if (b.kickable) {
              if (hitX) b.vx = 0;
              if (hitY) b.vy = 0;
            }
          } else {
            b.px = nextPx;
            b.py = nextPy;
            b.tx = candTx;
            b.ty = candTy;
          }
        } else {
          b.px = nextPx;
          b.py = nextPy;
          b.tx = candTx;
          b.ty = candTy;
        }
      }

      // Impact / Bounce / Stick / Detonate reaction by weapon kind (hb.java)
      if (wallHit) {
        if (b.kind === 5 || b.kind === 6) {
          // hb.java:1133-1175: Map-placed rubber melons (ownerId===-1, bouncesLeft<0) bounce endlessly, picking open perpendicular lanes
          if (b.bouncesLeft < 0) {
            const spd = b.kind === 6 ? 60 : 50;
            const curDir = Math.abs(b.vx) >= Math.abs(b.vy) ? (b.vx >= 0 ? 3 : 1) : (b.vy >= 0 ? 0 : 2);
            const leftDir = (curDir + 3) % 4;
            const rightDir = (curDir + 1) % 4;
            const revDir = (curDir + 2) % 4;
            const leftOpen = this.isWalkable(b.tx + DIR_DX[leftDir], b.ty + DIR_DY[leftDir]);
            const rightOpen = this.isWalkable(b.tx + DIR_DX[rightDir], b.ty + DIR_DY[rightDir]);
            let nextDir = revDir;
            if (leftOpen && rightOpen) nextDir = Math.random() < 0.5 ? leftDir : rightDir;
            else if (leftOpen) nextDir = leftDir;
            else if (rightOpen) nextDir = rightDir;
            b.dir = nextDir;
            b.vx = DIR_DX[nextDir] * spd;
            b.vy = DIR_DY[nextDir] * spd;
            this.onSfx('bounce');
          } else if (b.bouncesLeft > 0) {
            b.bouncesLeft--;
            b.damage += 30; // hb.java:1116
            this.onSfx('bounce');
          } else {
            this.detonateBomb(b);
            continue;
          }
        } else if (b.kind === 9) {
          this.stickStinkySock(b, null);
          continue;
        } else if (b.kind === 2 || b.kind === 3 || b.kind === 4 || b.kind === -4 || b.kind === -5 || b.kind === -6) {
          this.detonateBomb(b);
          continue;
        }
      }

      if (floorBounced) {
        // hb.java:923-927: Kicked Time Bomb (12) stops dead upon landing
        if (b.kind === 12 && b.kicked) {
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.kicked = false;
          b.activeHit = false;
        }
        // hb.java:1192-1194: Rubber melon (5, 6) keeps bouncing vertically
        if (b.kind === 5 || b.kind === 6) {
          b.vz = 35;
          b.airborne = true;
          if (b.ownerId !== -1) b.damage += 30; // hb.java:1115-1116
        }
        if (b.kind === 7 || b.kind === 8 || b.kind === 3 || b.kind === -4 || b.kind === -5 || b.kind === -6 || b.kind === 2) {
          this.detonateBomb(b);
          continue;
        }
        if (b.kind === 4) {
          // Sticky Hard Melon: on floor bounce, re-aim once toward enemy within 5 tiles (hb.java:1032+)
          if (b.reaimCharges > 0) {
            b.reaimCharges--;
            const owner = this.actors.find((a) => a.id === b.ownerId) || null;
            let bestDir = -1;
            let bestDist = 99;
            for (let d = 0; d < 4; d++) {
              const res = this.scanTargetAhead(b.tx, b.ty, d, 5, owner, false);
              if (res && res.dist < bestDist) {
                bestDist = res.dist;
                bestDir = d;
              }
            }
            if (bestDir !== -1) {
              b.dir = bestDir;
              b.vx = DIR_DX[bestDir] * 150;
              b.vy = DIR_DY[bestDir] * 150;
              b.vz = 30;
              b.pz = 100;
              b.airborne = true;
            } else {
              this.detonateBomb(b);
              continue;
            }
          } else {
            this.detonateBomb(b);
            continue;
          }
        }
        if (b.kind === 9) {
          this.stickStinkySock(b, null);
          continue;
        }
      }

      // Direct hit & Trap checks against living actors
      const ownerObj = b.ownerId !== -1 ? this.actors.find((a) => a.id === b.ownerId) : null;
      const canHitActors =
        (b.isTrap && b.armed && b.rearmCooldown <= 0) ||
        (b.kicked && b.activeHit) ||
        (b.kind === 2 || b.kind === 3 || b.kind === 4 || b.kind === 5 || b.kind === 6 || b.kind === 9 || b.kind <= -4);

      if (canHitActors) {
        for (const a of this.actors) {
          if (a.dead || a.spawning || a.burrowTicks > 0) continue;
          if (a.jumping?.flying && b.isTrap) continue; // Airborne jumpers fly over floor traps!
          if (!b.ownerCleared && a.id === b.ownerId) continue;
          if ((b.kind === 2 || b.kind === 3 || b.kind === 4 || b.kind === 5 || b.kind === 6 || b.kind === 9 || b.kind <= -4) && a.id === b.ownerId && !b.kicked) continue;
          if (a.id !== b.ownerId && ownerObj && this.isAlly(ownerObj, a) && (b.kind <= -4 || b.kind === 9 || b.kind === 2 || b.kind === 10 || b.kind === 11)) continue;

          if (Math.hypot(a.px - b.px, a.py - b.py) <= 200) {
            // hb.java:619-630: Environmental pit/water/lava hazards (-1, -2, -3) are persistent instant-kill tiles!
            if (b.kind === -1 || b.kind === -2 || b.kind === -3) {
              if (b.kind === -3 && a.jumping?.flying) continue;
              this.damageActor(a, a.hp + 999, -1, b.kind);
              break;
            } else if (b.kind === 2) {
              this.damageActor(a, b.damage, b.ownerId, 2);
              a.stunTicks = Math.max(a.stunTicks, getBrickStunTicks(ownerObj, this.isCampaign));
              this.explodeTile(b.tx, b.ty, 'brick', 0, b.ownerId, 2);
              b.removed = true;
              break;
            } else if (b.kind === 10) {
              // Banana Peel: Slonyaka Boss (charType===2) is immune (hb.java:667); others slip-slide 6 tiles
              if (a.charType === 2) continue;
              this.damageActor(a, b.damage, b.ownerId, 10);
              this.startActorJump(a, a.dir, 6, false);
              this.onSfx('jump');
              b.removed = true;
              break;
            } else if (b.kind === 11) {
              // Rake: stun + whack damage, multi-use (hb.java:282, 636)
              this.damageActor(a, b.damage, b.ownerId, 11);
              a.stunTicks = Math.max(a.stunTicks, getRakeStunTicks(ownerObj));
              if (a.charType === 2) b.usesLeft = 0; // hb.java:636 boss breaks rake
              b.usesLeft--;
              b.rearmCooldown = 25;
              if (b.usesLeft <= 0) b.removed = true;
              break;
            } else if (b.kind === 9) {
              this.stickStinkySock(b, a);
              break;
            } else if (b.kind === 6 && b.usesLeft > 1) {
              // Rubber Hard bounces off 1st enemy!
              b.usesLeft--;
              this.damageActor(a, b.damage, b.ownerId, 6);
              b.vx = -b.vx;
              b.vy = -b.vy;
              b.ownerCleared = false;
              b.rearmCooldown = 5;
              this.onSfx('bounce');
              break;
            } else {
              this.detonateBomb(b);
              break;
            }
          }
        }
        if (b.removed || b.stuck) continue;
      }

      if (b.fuse > 0) {
        b.fuse--;
        if (b.fuse <= 0) {
          this.detonateBomb(b);
        }
      }
    }
  }

  stickStinkySock(b, victim) {
    if (b.stuck) return;
    b.stuck = true;
    b.flying = !!victim;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.airborne = false;
    b.collideWalls = false;
    b.gasActive = true;
    b.gasTimer = b.gasDuration || 250;
    b.attachedActorId = victim ? victim.id : -1;
    if (victim) {
      b.px = victim.px;
      b.py = victim.py;
      b.tx = victim.tx;
      b.ty = victim.ty;
    }
    this.spawnGasWave(b, b.damage);
  }

  spawnGasWave(b, hitDmg) {
    const rad = getWeaponRadius(9, false); // D = 2 -> cross +-1 + diagonals
    this.forEachBlastTile(b.tx, b.ty, rad, b.px, b.py, (tx, ty, dist, isDiag) => {
      this.explosions.push({ tx, ty, style: 'gas', ticks: 0, maxTicks: 16, frame: 0, removed: false });
      for (const a of this.actors) {
        if (!a.dead && a.burrowTicks <= 0 && a.tx === tx && a.ty === ty) {
          if (a.id !== b.ownerId) {
            a.poisonTicks = Math.max(a.poisonTicks, 100);
            a.poisonOwnerId = b.ownerId;
            if (dist === 0 && hitDmg > 0) {
              this.damageActor(a, Math.floor(hitDmg / 2), b.ownerId, 9);
            }
          }
        }
      }
    }, true);
  }

  /**
   * Port of p.java:348-534, 776-798 — Cross arms (1..D-1) stopping after obstacles,
   * [±1,±1] diagonals (and [±2,±1] if D>5), plus D==1 edge splash.
   */
  forEachBlastTile(cx, cy, radius, px, py, cb, ignoreWalls = false) {
    cb(cx, cy, 0, false);
    if (radius <= 0) return;

    if (radius === 1) {
      // D == 1 edge splash (p.java:776-798)
      const lx = Math.floor(px / 10) % 30;
      const ly = Math.floor(py / 10) % 30;
      if (lx <= 10 && this.inBounds(cx - 1, cy)) cb(cx - 1, cy, 1, false);
      if (lx >= 20 && this.inBounds(cx + 1, cy)) cb(cx + 1, cy, 1, false);
      if (ly <= 10 && this.inBounds(cx, cy - 1)) cb(cx, cy - 1, 1, false);
      if (ly >= 20 && this.inBounds(cx, cy + 1)) cb(cx, cy + 1, 1, false);
      return;
    }

    const openArm = [true, true, true, true];
    for (let d = 0; d < 4; d++) {
      for (let dist = 1; dist <= radius - 1; dist++) {
        const tx = cx + DIR_DX[d] * dist;
        const ty = cy + DIR_DY[d] * dist;
        if (!this.inBounds(tx, ty)) {
          if (dist === 1) openArm[d] = false;
          break;
        }
        const obs = this.tiles[tx][ty].d;
        const blocked = cb(tx, ty, dist, false);
        if (!ignoreWalls && ((obs && !obs.removed) || blocked)) {
          if (dist === 1) openArm[d] = false;
          break;
        }
      }
    }

    // [±1, ±1] diagonals (p.java:460-534): spread if either adjacent cardinal isn't completely blocked
    const diags = [
      [-1, -1, 1, 2],
      [1, -1, 3, 2],
      [-1, 1, 1, 0],
      [1, 1, 3, 0],
    ];
    for (const [dx, dy, d1, d2] of diags) {
      if (!openArm[d1] && !openArm[d2]) continue;
      const tx = cx + dx;
      const ty = cy + dy;
      if (this.inBounds(tx, ty)) cb(tx, ty, 2, true);
    }

    if (radius > 5) {
      const ext = [
        [-2, -1], [2, -1], [-2, 1], [2, 1],
        [-1, -2], [1, -2], [-1, 2], [1, 2],
      ];
      for (const [dx, dy] of ext) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (this.inBounds(tx, ty)) cb(tx, ty, 3, true);
      }
    }
  }

  detonateBomb(b) {
    if (b.removed) return;
    b.removed = true;
    if (b.kind === -4) {
      this.explodeTile(b.tx, b.ty, 'gas', b.damage, b.ownerId, b.kind);
      return;
    }
    if (b.kind === 2) {
      this.explodeTile(b.tx, b.ty, 'brick', b.damage, b.ownerId, b.kind);
      return;
    }

    this.onSfx('explosion');
    this.shakeAmp = 4;
    this.shakeTicks = 6;

    const style = b.kind === 0 || b.kind === 3 || b.kind === 5 ? 'melon' : b.kind === 1 || b.kind === 4 || b.kind === 6 ? 'melonHard' : b.kind === 7 || b.kind === 8 ? 'ananas' : b.kind === 12 || b.kind === 13 ? 'bomb' : 'fire';

    // hb.java:734-744: bombCrater for 12,13,7,8,-6,-5; melonCrater for melons 0,1,3,4,5,6
    const useBombCrater = b.kind === 12 || b.kind === 13 || b.kind === 7 || b.kind === 8 || b.kind === -6 || b.kind === -5;
    this.decals.push({
      sheet: useBombCrater ? 'bombCrater' : 'melonCrater',
      x: b.tx * 30 + 15,
      y: b.ty * 30 + 15,
      frame: 0,
    });
    if (this.decals.length > 80) this.decals.shift();

    const rad = Math.max(1, b.radius);
    const dmg = b.damage;
    const baseStep = Math.max(1, Math.floor((dmg - Math.floor((dmg * 25) / 100)) / rad));
    const chainQueue = [];

    this.forEachBlastTile(b.tx, b.ty, rad, b.px, b.py, (tx, ty, dist, isDiag) => {
      const tileDmg = dist <= 1 ? dmg : isDiag ? Math.max(5, (rad - 1) * baseStep) : Math.max(5, (rad + 1 - dist) * baseStep);
      const obs = this.tiles[tx][ty].d;
      if (obs && !obs.removed && dist > 0) {
        if (obs.destructible) {
          obs.hp -= tileDmg;
          obs.shakeX = (Math.random() - 0.5) * 4;
          obs.shakeY = (Math.random() - 0.5) * 4;
          this.explodeTile(tx, ty, style, 0, b.ownerId, b.kind);
          // j.java:365-394: spawn dust/smoke debris clouds on damaged/destroyed walls
          const puffs = obs.hp <= 0 ? 4 : 2;
          for (let k = 0; k < puffs; k++) {
            this.particles.push({
              sheet: 'cloudBlackMedium',
              x: tx * 30 + 15 + (Math.random() - 0.5) * 18,
              y: ty * 30 + 15 + (Math.random() - 0.5) * 18,
              vx: (Math.random() - 0.5) * 0.6,
              vy: -0.5 - Math.random() * 0.4,
              ticks: 0,
              maxTicks: 14,
              frames: 6,
              frame: 0,
            });
          }
          if (obs.hp <= 0) {
            obs.removed = true;
            this.tiles[tx][ty].d = null;
            this.rebuildWalkability();
          } else if (obs.destructKind === 1 && obs.maxHp > 0) {
            const pct = Math.floor((100 * obs.hp) / obs.maxHp);
            obs.frame = obs.baseFrame + Math.min(3, Math.floor((99 - pct) / 25));
          }
        }
        return true; // block further propagation along this arm
      }

      this.explodeTile(tx, ty, style, tileDmg, b.ownerId, b.kind);

      // Chain-detonate Trap Mines (13) and nearby bombs in blast tiles (p.java:612-694)
      for (const other of this.bombs) {
        if (other !== b && !other.removed && other.tx === tx && other.ty === ty && (other.kind === 13 || (dist > 0 && other.kickable))) {
          chainQueue.push(other);
        }
      }
      return false;
    });

    for (const chained of chainQueue) {
      if (!chained.removed) this.detonateBomb(chained);
    }
  }

  explodeTile(tx, ty, style, dmg, ownerId, weaponId) {
    this.explosions.push({
      tx,
      ty,
      style,
      frame: 0,
      ticks: 0,
      maxTicks: 14,
      removed: false,
    });
    if (dmg > 0) {
      for (const a of this.actors) {
        if (!a.dead && a.tx === tx && a.ty === ty) {
          // p.java:559: Sticky Melon (3, 4) never damages its own thrower
          if ((weaponId === 3 || weaponId === 4) && a.id === ownerId) continue;
          this.damageActor(a, dmg, ownerId, weaponId);
        }
      }
    }
  }

  collectPickup(a, pk, fromHarvestProp = false) {
    if (!a || !pk || pk.removed || pk.type === 1) return false;
    if (pk.type === 2 || pk.type === 3 || pk.type === 12) {
      if (a.berserkTicks > 0 || a.invisTicks > 0 || a.kaskaTicks > 0) return false;
    }
    let floatText = '';
    if (pk.type === 2) {
      a.berserkTicks = (30 + 15 * (a.skills?.[9] || 0)) * 25;
      floatText = ITEM_ICON_CODES[1];
    } else if (pk.type === 3) {
      a.invisTicks = (30 + 30 * (a.skills?.[10] || 0)) * 25;
      floatText = ITEM_ICON_CODES[2];
    } else if (pk.type === 12) {
      a.kaskaTicks = 30 * 25;
      floatText = ITEM_ICON_CODES[3];
    } else if (pk.type === 4) {
      // s.java:286: Banana gives +1 (+2 more when harvested from bushes_bananas)
      const amt = 1 + (fromHarvestProp ? 2 : 0);
      a.items[0] = (a.items[0] || 0) + amt;
      floatText = `+${amt}${ITEM_ICON_CODES[0]}`;
    } else if (pk.type === 10) {
      a.items[4] = (a.items[4] || 0) + 1;
      floatText = `+1${ITEM_ICON_CODES[4]}`;
    } else if (pk.type === 17) {
      const val = 8 + Math.floor(Math.random() * 7);
      a.coins += val;
      if (a === this.player) {
        this.coinsEarned += val;
        this.secretsFound++;
      }
      floatText = `+${val}^41~`;
    } else if (pk.type === 7) {
      // s.java:317: Brick gives (5..10) * 2 when harvested from telega_bricks
      const amt = (5 + Math.floor(Math.random() * 6)) * (fromHarvestProp ? 2 : 1);
      a.weapons[2] = (a.weapons[2] || 0) + amt;
      floatText = `+${amt}${WEAPON_ICON_CODES[2]}`;
    } else if (pk.type === 16) {
      // s.java:380-387: Dropped Loot Bag (items/bag.png)
      const wid = pk.bagWeapon ?? 0;
      const amt = pk.bagAmmo ?? 5;
      if (wid >= 0 && wid < 14 && a.weapons[wid] >= 0) {
        a.weapons[wid] += amt;
        floatText = `+${amt}${WEAPON_ICON_CODES[wid] || ''}`;
      }
    } else {
      // Exact J2ME random ammo pickup ranges (s.java:291-379)
      const rand = (min, span) => min + Math.floor(Math.random() * span);
      let grant = null;
      if (pk.type === 5) grant = [9, rand(1, 5)];
      else if (pk.type === 8) grant = [5, rand(5, 11)];
      else if (pk.type === 9) grant = [3, rand(10, 11)];
      else if (pk.type === 11) grant = [0, rand(8, 7)];
      else if (pk.type === 13) grant = [7, rand(5, 11)];
      else if (pk.type === 14) grant = [12, rand(10, 11)];
      else if (pk.type === 15) grant = [13, rand(5, 11)];
      if (grant) {
        a.weapons[grant[0]] = (a.weapons[grant[0]] || 0) + grant[1];
        floatText = `+${grant[1]}${WEAPON_ICON_CODES[grant[0]] || ''}`;
      }
    }
    this.setHarvestPropState(pk.tx, pk.ty, pk.type, false);
    pk.removed = true;
    pk.respawnTimer = pk.respawn ? 250 : 0;
    if (a === this.player) {
      this.itemsPicked++;
      if (floatText) {
        this.floatingTexts.push({
          x: a.px / 10,
          y: a.py / 10 - 22,
          text: floatText,
          rise: 0,
          ticks: 0,
          tone: 2,
        });
      }
      this.onSfx('pickup');
    }
    return true;
  }

  stepPickupsAndFlags() {
    for (const pk of this.pickups) {
      if (pk.removed) {
        if (pk.respawn) {
          pk.respawnTimer--;
          if (pk.respawnTimer <= 0) {
            pk.removed = false;
            this.setHarvestPropState(pk.tx, pk.ty, pk.type, true);
          }
        }
        continue;
      }
      if (this.isPickupBlockedByObstacle(pk)) continue;
      for (const a of this.actors) {
        if (a.dead || a.spawning || a.tx !== pk.tx || a.ty !== pk.ty) continue;
        if (this.isCampaign && a !== this.player && pk.type !== 1) continue;

        if (pk.type === 1) {
          // Port of q.java:3274-3289 & fb.java:1159 — Trampoline directional flight jump over obstacles
          const key = `${pk.tx},${pk.ty}`;
          if (!a.jumping && a.lastTrampolineKey !== key) {
            const gMarker = this.markers.find((m) => m.kind === 2 && m.tx === pk.tx && m.ty === pk.ty);
            const jumpDir = (gMarker && gMarker.params?.[0] >= 0 && gMarker.params?.[0] < 4) ? gMarker.params[0] : a.dir;
            const jumpDist = Math.max(1, gMarker?.params?.[1] || 3);
            a.lastTrampolineKey = key;
            a.px = (pk.tx * 30 + 15) * 10;
            a.py = (pk.ty * 30 + 15) * 10;
            if (this.startActorJump(a, jumpDir, jumpDist, true, false)) {
              this.onSfx('jump');
            }
          }
        } else if (this.collectPickup(a, pk, false)) {
          break;
        }
      }
    }

    // CTF Flags (s.java + fb.java:1228)
    if (this.mode === 2 && this.flags) {
      for (const f of this.flags) {
        if (f.carrierId !== null) {
          const holder = this.actors.find((a) => a.id === f.carrierId);
          if (!holder || holder.dead) {
            f.carrierId = null;
            f.droppedTimer = 300;
          } else {
            f.x = holder.px / 10;
            f.y = holder.py / 10;
            const myBase = this.flagBases.find((b) => b.team === holder.team);
            const myFlag = this.flags.find((fl) => fl.team === holder.team);
            const isHome = myFlag && Math.floor(myFlag.x / 30) === myBase?.tx && Math.floor(myFlag.y / 30) === myBase?.ty;
            if (myBase && isHome && holder.tx === myBase.tx && holder.ty === myBase.ty) {
              this.teamScores[holder.team] = (this.teamScores[holder.team] || 0) + 1;
              holder.kills += 5;
              this.addKillfeed(`${holder.name} ^20~`);
              f.carrierId = null;
              f.x = f.homeTx * 30 + 15;
              f.y = f.homeTy * 30 + 15;
              this.onSfx('pickup');
              if (this.teamScores[holder.team] >= this.scoreLimit) {
                this.finished = true;
                this.winnerTeam = holder.team;
              }
            }
          }
        } else {
          if (f.droppedTimer > 0) {
            f.droppedTimer--;
            if (f.droppedTimer === 0) {
              f.x = f.homeTx * 30 + 15;
              f.y = f.homeTy * 30 + 15;
            }
          }
          const ftx = Math.floor(f.x / 30);
          const fty = Math.floor(f.y / 30);
          for (const a of this.actors) {
            if (a.dead || a.spawning || a.tx !== ftx || a.ty !== fty) continue;
            if (a.team !== f.team) {
              f.carrierId = a.id;
              this.addKillfeed(`${a.name} ^16~`);
              this.onSfx('pickup');
              break;
            } else if (ftx !== f.homeTx || fty !== f.homeTy) {
              // Return friendly dropped flag home
              f.x = f.homeTx * 30 + 15;
              f.y = f.homeTy * 30 + 15;
              this.addKillfeed(`${a.name} ^17~`);
              this.onSfx('pickup');
            }
          }
        }
      }
    }
  }

  /**
   * Port of y.java (Bot/Monster AI: exact archetype ranges, burrow/leap/rocket/kamikaze, dodge bombs).
   */
  stepAi(actor) {
    if (actor.aiAttackCooldown > 0) actor.aiAttackCooldown--;
    if (actor.jumping || actor.burrowTicks > 0 || actor.speed === 0 && actor.charType !== 4) return;
    if (actor.botThinkTimer > 0) {
      actor.botThinkTimer--;
      return;
    }
    actor.botThinkTimer = actor.charType === 0 ? Math.max(1, 4 - Math.floor(actor.botSkill / 3)) : 2;

    // Avoid active ticking bombs whose cross blast radius covers actor tile
    const dangerHere = this.bombs.some((b) => {
      if (b.removed || (b.fuse <= 0 && !b.kicked)) return false;
      const dx = Math.abs(b.tx - actor.tx);
      const dy = Math.abs(b.ty - actor.ty);
      const rad = Math.max(1, b.radius || 2);
      return (dx === 0 && dy < rad) || (dy === 0 && dx < rad) || (dx <= 1 && dy <= 1);
    });
    if (dangerHere && actor.speed > 0) {
      for (let d = 0; d < 4; d++) {
        const ntx = actor.tx + DIR_DX[d];
        const nty = actor.ty + DIR_DY[d];
        if (this.canActorEnterTile(actor, ntx, nty) && !this.bombs.some((b) => !b.removed && b.tx === ntx && b.ty === nty)) {
          actor.wantMoveDir = d;
          return;
        }
      }
    }

    // Special map0 cutscene east-side runner heads toward (34, 5)
    if (this.specialCutscene && this.isCampaign && actor.tx >= 27) {
      if (actor.ty < 5 && this.isWalkable(actor.tx, actor.ty + 1)) actor.wantMoveDir = 0;
      else if (this.isWalkable(actor.tx + 1, actor.ty)) actor.wantMoveDir = 3;
      else actor.wantMoveDir = -1;
      return;
    }

    // Find closest enemy (within sight range ~8 tiles unless rushing)
    let target = null;
    let bestDist = 999;
    for (const other of this.actors) {
      if (other.dead || other.invisTicks > 0 || other.burrowTicks > 0 || this.isAlly(actor, other)) continue;
      const d = Math.abs(other.tx - actor.tx) + Math.abs(other.ty - actor.ty);
      if (d < bestDist) {
        bestDist = d;
        target = other;
      }
    }

    if (!target) {
      if (actor.speed > 0 && Math.random() < 0.25) {
        actor.wantMoveDir = Math.floor(Math.random() * 4);
      } else {
        actor.wantMoveDir = -1;
      }
      return;
    }

    // Archetype-specific attack ranges (y.java:515-535, 864-905)
    const alignedX = target.tx === actor.tx;
    const alignedY = target.ty === actor.ty;
    const attackRange =
      actor.charType === 5 ? 1 :
      actor.charType === 9 ? 3 :
      actor.charType === 3 ? 5 :
      (actor.charType === 6 || actor.charType === 8) ? 7 :
      actor.charType === 4 ? 8 : 7;

    if ((alignedX || alignedY) && bestDist <= attackRange) {
      const aimDir = alignedX ? (target.ty > actor.ty ? 0 : 2) : (target.tx > actor.tx ? 3 : 1);
      const ignoreWalls = actor.charType === 6 || actor.charType === 8;
      if (ignoreWalls || this.hasLineOfSight(actor.tx, actor.ty, aimDir, bestDist)) {
        actor.dir = aimDir;
        if ((actor.aiAttackCooldown || 0) <= 0) {
          if (actor.charType === 5) {
            // Kamikaze self-destruct explosion (y.java:512-523, p.b(6, 3, ..., this.d.mc))
            const b = this.spawnBomb(12, actor.tx, actor.ty, actor, aimDir);
            b.radius = 3;
            b.damage = actor.maxHp;
            this.detonateBomb(b);
            this.damageActor(actor, actor.maxHp + 999, actor.id, 12);
            return;
          } else if (actor.charType === 6) {
            this.fireWeapon(actor, -6, { targetId: target.id });
            actor.aiAttackCooldown = 100;
          } else if (actor.charType === 7) {
            // Miner (charType===7, y.java:182-184): lays Trap Mines (13)
            this.fireWeapon(actor, 13);
            actor.aiAttackCooldown = 40;
          } else if (actor.charType === 8) {
            actor.burrowTicks = 20;
            actor.burrowTarget = { tx: target.tx, ty: target.ty };
            actor.aiAttackCooldown = 75;
            return;
          } else if (actor.charType === 9) {
            this.startActorJump(actor, aimDir, Math.min(3, Math.max(1, bestDist)), true, true);
            actor.aiAttackCooldown = 50;
            return;
          } else if (actor.charType === 3) {
            this.fireWeapon(actor, -4);
            actor.aiAttackCooldown = 50;
          } else if (actor.charType === 4) {
            this.fireWeapon(actor, -5);
            actor.aiAttackCooldown = 25;
            // y.java:468-510: Cannon muzzle smoke puff
            this.particles.push({
              sheet: 'cloudBlackMedium',
              x: actor.px / 10 + DIR_DX[aimDir] * 20,
              y: actor.py / 10 + DIR_DY[aimDir] * 18,
              vx: DIR_DX[aimDir] * 0.8,
              vy: DIR_DY[aimDir] * 0.8,
              ticks: 0,
              maxTicks: 14,
              frames: 6,
              frame: 0,
            });
          } else {
            this.fireWeapon(actor, actor.primaryWeapon);
            actor.aiAttackCooldown = 35;
          }
        }
        actor.wantMoveDir = (actor.speed > 0 && bestDist > (actor.charType === 5 ? 0 : 3)) ? aimDir : -1;
        return;
      }
    }

    if (actor.speed === 0) {
      actor.wantMoveDir = -1;
      return;
    }

    // Step toward target (or enemy flag in CTF)
    let goalX = target.tx;
    let goalY = target.ty;
    if (this.mode === 2 && this.flags) {
      const holding = this.flags.some((f) => f.carrierId === actor.id);
      if (holding) {
        const home = this.flagBases.find((b) => b.team === actor.team);
        if (home) {
          goalX = home.tx;
          goalY = home.ty;
        }
      } else {
        const enemyFlag = this.flags.find((f) => f.team !== actor.team);
        if (enemyFlag) {
          goalX = Math.floor(enemyFlag.x / 30);
          goalY = Math.floor(enemyFlag.y / 30);
        }
      }
    }

    const dx = goalX - actor.tx;
    const dy = goalY - actor.ty;
    const prefDirs = Math.abs(dx) >= Math.abs(dy)
      ? [dx > 0 ? 3 : 1, dy > 0 ? 0 : 2, dy > 0 ? 2 : 0, dx > 0 ? 1 : 3]
      : [dy > 0 ? 0 : 2, dx > 0 ? 3 : 1, dx > 0 ? 1 : 3, dy > 0 ? 2 : 0];

    for (const d of prefDirs) {
      const ntx = actor.tx + DIR_DX[d];
      const nty = actor.ty + DIR_DY[d];
      if (this.canActorEnterTile(actor, ntx, nty)) {
        actor.wantMoveDir = d;
        return;
      }
    }
    actor.wantMoveDir = -1;
  }

  hasLineOfSight(tx, ty, dir, maxDist) {
    for (let i = 1; i < maxDist; i++) {
      const cx = tx + DIR_DX[dir] * i;
      const cy = ty + DIR_DY[dir] * i;
      if (!this.isWalkable(cx, cy)) return false;
    }
    return true;
  }

  /**
   * Port of r.java:53-101 & k.java:388-404 — Step map smoke/particle emitters.
   */
  stepEmitters() {
    for (const em of this.emitters) {
      if (em.removed || !em.active) continue;
      if (em.ttl > 0) {
        em.ttl--;
        if (em.ttl <= 0) {
          em.removed = true;
          continue;
        }
      }
      em.timer--;
      if (em.timer <= 0) {
        em.timer = em.interval || 10;
        if (this.particles.length < 80) {
          this.particles.push({
            sheet: 'cloudBlackMedium',
            x: em.tx * 30 + 15 + (em.offX || 0),
            y: em.ty * 30 + 15 + (em.offY || 0),
            vx: (Math.random() - 0.5) * 0.3,
            vy: -0.6,
            ticks: 0,
            maxTicks: 24,
            frames: 6,
            frame: 0,
          });
        }
      }
    }
  }

  stepSpawners(initialPass) {
    for (const sp of this.spawners) {
      // Animate Spider Capsule hatch open/close (sb.java:110-112, 155-163)
      if (sp.hasCapsule && sp.capsuleAnim && this.tickCount % 5 === 0) {
        if (sp.capsuleAnim === 'open') {
          sp.capsuleFrame = Math.min(5, sp.capsuleFrame + 1);
          if (sp.capsuleFrame >= 5) sp.capsuleAnim = null;
        } else if (sp.capsuleAnim === 'close') {
          sp.capsuleFrame = Math.max(0, sp.capsuleFrame - 1);
          if (sp.capsuleFrame <= 0) sp.capsuleAnim = null;
        }
      }
      if (sp.inactive || sp.remaining <= 0 || (sp.charType === 0 && sp.team === 0)) continue;
      const activeCount = sp.aliveIds.filter((id) => {
        const a = this.actors.find((x) => x.id === id);
        return a && !a.dead;
      }).length;
      // Port of sb.java:53-55, 123-138: maxAlive === 0 means unlimited concurrent alive!
      const maxAlive = sp.maxAlive > 0 ? sp.maxAlive : Infinity;
      if (activeCount >= maxAlive) continue;
      if (!initialPass && sp.cooldown > 0) {
        sp.cooldown--;
        continue;
      }
      if (sp.hasCapsule) {
        if (!sp.hasFiredFirst) {
          sp.capsuleFrame = 1;
          sp.capsuleAnim = 'open';
        } else if (sp.remaining === 1) {
          sp.capsuleAnim = 'close';
        }
      }
      sp.hasFiredFirst = true;
      // Port of sb.java:42-52: team 0=player, 1=neutral/hostile(-1), 2=ally(2), 3=enemy(1)
      const actorTeam = sp.team === 0 ? 0 : sp.team === 2 ? 2 : sp.team === 1 ? -1 : 1;
      const mob = this.spawnActor({
        charType: sp.charType,
        team: actorTeam,
        tx: sp.tx,
        ty: sp.ty,
        name: `Mob${sp.id}`,
        isBot: true,
        invincible: this.specialCutscene && sp.team === 2,
        botSkill: sp.skill,
        spawning: !initialPass && !sp.rush,
        spawnerId: sp.id,
        rush: sp.rush,
      });
      if (this.specialCutscene && sp.team === 2 && sp.charType === 0) {
        mob.primaryWeapon = 1;
      }
      sp.aliveIds.push(mob.id);
      sp.remaining--;
      sp.cooldown = Math.max(10, sp.respawnSec * 25);
    }
  }

  matchesTriggerFilter(actor, filter) {
    if (!actor || actor.dead || actor.burrowTicks > 0) return false;
    // Port of v.java:454-478
    switch (filter) {
      case 0: return actor === this.player;
      case 1: return false; // only via explicit chain/force
      case 2: return true;
      case 3: return this.isFriendlyTeam(actor.team);
      case 4: return !this.isFriendlyTeam(actor.team);
      case 5: return actor.team === 0;
      case 6: return actor.team === 1;
      default: return false;
    }
  }

  /**
   * Port of v.java:100-758 — Full trigger region, delay, chaining & map actions (1..24).
   */
  stepTriggers() {
    for (const tr of this.triggers) {
      if (tr.fired) continue;

      if (tr.forced) {
        const imm = !!tr.forceImmediate;
        tr.forced = false;
        tr.forceImmediate = false;
        this.fireTrigger(tr, tr.forcedActor, imm);
        continue;
      }

      if (!tr.active) continue;

      if (tr.waiting) {
        tr.timer--;
        if (tr.timer <= 0) {
          tr.waiting = false;
          this.executeTriggerAction(tr, tr.forcedActor);
        }
        continue;
      }

      // c == 24: purge projectiles/bombs in trigger zone (v.java:106-119)
      if (tr.action === 24) {
        for (const b of this.bombs) {
          if (!b.removed && b.tx >= tr.tx && b.tx < tr.tx + tr.w && b.ty >= tr.ty && b.ty < tr.ty + tr.h) {
            b.removed = true;
          }
        }
        continue;
      }

      if (tr.targetFilter === 1) continue;
      // Port of v.java:106-109: targetFilter === 7 triggers fire automatically once active (including when activated later by a chain!)
      if (tr.targetFilter === 7) {
        this.fireTrigger(tr, this.player || this.cutsceneHero, false);
        continue;
      }

      if (tr.insideActor) {
        const a = tr.insideActor;
        if (a.dead || a.tx < tr.tx || a.tx >= tr.tx + tr.w || a.ty < tr.ty || a.ty >= tr.ty + tr.h) {
          tr.insideActor = null;
        }
      }

      if (!tr.insideActor && !tr.needFire && !tr.needInteract) {
        for (const a of this.actors) {
          if (this.matchesTriggerFilter(a, tr.targetFilter) && a.tx >= tr.tx && a.tx < tr.tx + tr.w && a.ty >= tr.ty && a.ty < tr.ty + tr.h) {
            tr.insideActor = a;
            this.fireTrigger(tr, a, false);
            break;
          }
        }
      }
    }
  }

  fireTrigger(tr, actor, forceNow = false) {
    if (tr.fired || !tr.active) return; // v.java:150 always requires active
    if (!forceNow && tr.delayTicks > 0) {
      tr.waiting = true;
      tr.timer = tr.delayTicks;
      tr.forcedActor = actor;
      return;
    }
    this.executeTriggerAction(tr, actor);
  }

  executeTriggerAction(tr, actor) {
    if (tr.fired) return;
    const act = tr.action;
    const hx = tr.targetX;
    const hy = tr.targetY;

    if (act === 1 || act === 2 || act === 8) {
      for (const other of this.triggers) {
        if (other !== tr && other.tx === hx && other.ty === hy) {
          if (act === 2 || act === 8) {
            if (act === 8) other.timer = 0;
            other.forced = true;
            other.forceImmediate = act === 8;
            other.forcedActor = actor;
          } else {
            other.active = !other.active;
          }
        }
      }
    } else if (act === 3) {
      this.finishCampaignVictory();
    } else if (act === 4) {
      if (!this.finished) {
        this.finished = true;
        this.onCampaignEnd(false, this.buildStats());
      }
    } else if (act === 5) {
      // Port of v.java:202-265: determine objective pointer icon (0=arrow, 1=fire, 2=interact, 3=wait)
      let objKind = 0;
      for (const other of this.triggers) {
        if (other.fired) continue;
        if (hx >= other.tx && hx < other.tx + other.w && hy >= other.ty && hy < other.ty + other.h) {
          if (other.needFire) { objKind = 1; break; }
          if (other.needInteract) { objKind = 2; break; }
          if (other.tx === tr.chainX && other.ty === tr.chainY && other.delayTicks > 0) { objKind = 3; break; }
        }
      }
      this.objective = { x: hx, y: hy, kind: objKind };
    } else if (act === 6) {
      this.objective = null;
    } else if (act === 7 || act === 22) {
      if (actor && !actor.dead) {
        const half = Math.max(1, Math.floor(actor.hp / 2));
        if (act === 22) actor.hp = half;
        else this.damageActor(actor, Math.max(1, actor.hp - half), -1, 0);
      }
    } else if (act === 9 || act === 10) {
      for (const sp of this.spawners) {
        if (sp.tx === hx && sp.ty === hy) {
          sp.inactive = act === 10;
          if (!sp.inactive) sp.cooldown = 0;
        }
      }
    } else if (act === 11) {
      for (const em of this.emitters) {
        if (em.tx === hx && em.ty === hy) em.active = !em.active;
      }
    } else if (act === 12) {
      const m = this.markers.find((g) => g.kind === 1 && g.tx === hx && g.ty === hy);
      if (m && (m.params?.[1] ?? 0) !== 1) {
        this.spawnKind1Trap(m.params[0], m.tx, m.ty);
      }
    } else if (act === 13) {
      const m = this.markers.find((g) => g.kind === 3 && g.tx === hx && g.ty === hy);
      if (m && (m.params?.[2] ?? 0) !== 1) {
        this.spawnKind3Pickup(m.params[0], m.tx, m.ty, m.params[1] === 1);
      }
    } else if (act === 14) {
      if (this.inBounds(hx, hy) && !this.tiles[hx][hy].d) {
        const obs = this.createObstacle(0, Math.floor(Math.random() * 3), hx, hy, 0);
        this.tiles[hx][hy].d = obs;
        this.obstacles.push(obs);
        this.rebuildWalkability();
      }
    } else if (act === 15) {
      // Remove obstacle (opens locked gates / walls on map4, map6, map24!)
      if (this.inBounds(hx, hy) && this.tiles[hx][hy].d) {
        this.tiles[hx][hy].d.removed = true;
        this.tiles[hx][hy].d = null;
        this.rebuildWalkability();
      }
    } else if (act === 16 || act === 17 || act === 23) {
      this.camLocked = true;
      this.camLockX = hx * 30 + 15;
      this.camLockY = hy * 30 + 15;
      if (act === 16) {
        const clamped = this.clampCamera(this.camLockX - 120, this.camLockY - 160);
        this.camX = clamped.x;
        this.camY = clamped.y;
      }
    } else if (act === 18) {
      this.camLocked = false;
    } else if (act === 19) {
      if (actor && actor !== this.player) {
        actor.dead = true;
        actor.hp = 0;
        actor.deathTimer = 0;
        if (actor.spawnerId >= 0 && this.spawners[actor.spawnerId]) {
          const sp = this.spawners[actor.spawnerId];
          sp.aliveIds = sp.aliveIds.filter((id) => id !== actor.id);
        }
      }
    } else if (act === 20) {
      if (!tr.infinite && tr.repeats > 1) {
        tr.repeats--;
        return;
      }
    } else if (act === 21) {
      this.onShowText(tr.hintId);
    }

    // Chain to secondary trigger at (chainX, chainY) (v.java:640-670)
    if (this.inBounds(tr.chainX, tr.chainY)) {
      for (const nxt of this.triggers) {
        if (nxt !== tr && nxt.tx === tr.chainX && nxt.ty === tr.chainY) {
          if (tr.chainForce) {
            nxt.forced = true;
            nxt.forceImmediate = false;
            nxt.forcedActor = actor;
          } else {
            nxt.active = true;
          }
          break;
        }
      }
    }

    if (!tr.infinite) {
      tr.repeats--;
      if (tr.repeats <= 0) {
        tr.fired = true;
      }
    }
    if (!tr.fired) {
      tr.waiting = false;
      tr.timer = 0;
    }
  }

  checkCampaignState() {
    if (this.finished) return;
    if (this.player && this.player.dead) {
      if (this.player.items[5] > 0 && this.player.deathTimer === 1) {
        // Auto-consume an Easter Egg extra life!
        this.player.items[5]--;
        this.player.dead = false;
        this.player.hp = this.player.maxHp;
        this.player.spawning = true;
        this.player.spawnFrame = 0;
        this.onSfx('pickup');
      } else if (this.player.items[5] <= 0 && this.player.deathTimer <= 0) {
        this.finished = true;
        this.onCampaignEnd(false, this.buildStats());
      }
      return;
    }

    // Port of fb.java:1390-1397, 3999 — Check ALL enemy spawners (active AND inactive!) excluding allies (team 0 / 2)
    const aliveEnemies = this.actors.some((a) => !a.dead && !this.isFriendlyTeam(a.team));
    const pendingSpawners = this.spawners.some((s) => !this.isFriendlyTeam(s.team) && s.charType !== 0 && s.remaining > 0);
    if (!aliveEnemies && !pendingSpawners && !this.hasWinTriggerZone()) {
      if (this.campaignWinCountdown < 0) {
        this.campaignWinCountdown = 75; // 3s celebratory clear countdown
      } else if (this.campaignWinCountdown > 0) {
        this.campaignWinCountdown--;
      } else {
        this.finishCampaignVictory();
      }
    }
  }

  hasWinTriggerZone() {
    return this.triggers.some((t) => t.action === 3);
  }

  finishCampaignVictory() {
    if (this.finished) return;
    this.finished = true;
    // Port of fb.java:1550, 4851-4853 — Award Skill #1 mission bonus coins
    if (this.player) {
      const bonusPct = getMissionBonusPercent(this.player);
      const bonusCoins = Math.floor((bonusPct * this.coinsEarned + 50) / 100);
      this.player.coins += bonusCoins;
      this._lastBonusPercent = bonusPct;
      this._lastBonusCoins = bonusCoins;
    }
    this.onCampaignEnd(true, this.buildStats());
  }

  buildStats() {
    const p = this.player;
    const bonusPercent = this._lastBonusPercent ?? getMissionBonusPercent(p);
    const bonusCoins = this._lastBonusCoins ?? Math.floor((bonusPercent * this.coinsEarned + 50) / 100);
    return {
      kills: p?.kills ?? 0,
      totalEnemies: this.totalEnemies,
      itemsPicked: this.itemsPicked,
      secretsFound: this.secretsFound,
      secretsTotal: this.secretsTotal,
      coinsEarned: this.coinsEarned,
      bonusPercent,
      bonusCoins,
      totalCoins: p?.coins ?? 0,
      elapsedSec: Math.max(1, Math.floor((Date.now() - this.startTimeMs) / 1000)),
      player: p,
    };
  }

  addKillfeed(text) {
    this.killfeed.unshift({ text, ttl: 75 });
    if (this.killfeed.length > 3) this.killfeed.pop();
  }

  /**
   * Port of fb.java:3564-3575, 4880 (Ae = 15): Inset camera bounds by 15px on borders larger than viewport.
   */
  clampCamera(rawX, rawY) {
    const worldW = this.width * 30;
    const worldH = this.height * 30;
    const minX = worldW - 240 > 30 ? 15 : 0;
    const minY = worldH - 320 > 30 ? 15 : 0;
    const maxX = Math.max(minX, worldW - 240 - minX);
    const maxY = Math.max(minY, worldH - 320 - minY);
    return {
      x: Math.max(minX, Math.min(maxX, rawX)),
      y: Math.max(minY, Math.min(maxY, rawY)),
    };
  }

  updateCamera() {
    let tx;
    let ty;
    if (this.camLocked) {
      tx = this.camLockX - 120;
      ty = this.camLockY - 160;
    } else {
      const focus = this.player || this.cutsceneHero || this.actors[0];
      if (!focus) return;
      tx = focus.px / 10 - 120;
      ty = focus.py / 10 - 160;
      if (focus === this.player) {
        tx += DIR_DX[focus.dir] * 28;
        ty += DIR_DY[focus.dir] * 28;
      }
    }
    const clamped = this.clampCamera(tx, ty);
    this.targetCamX = clamped.x;
    this.targetCamY = clamped.y;
    this.camX += (this.targetCamX - this.camX) * 0.25;
    this.camY += (this.targetCamY - this.camY) * 0.25;
    if (this.shakeTicks > 0) {
      this.camX += (Math.random() - 0.5) * this.shakeAmp;
      this.camY += (Math.random() - 0.5) * this.shakeAmp;
    }
  }

  snapCameraToTarget() {
    if (this.camLocked) {
      const clamped = this.clampCamera(this.camLockX - 120, this.camLockY - 160);
      this.camX = clamped.x;
      this.camY = clamped.y;
      this.targetCamX = clamped.x;
      this.targetCamY = clamped.y;
      return;
    }
    const focus = this.player || this.cutsceneHero || this.actors[0];
    if (!focus) return;
    const clamped = this.clampCamera(focus.px / 10 - 120, focus.py / 10 - 160);
    this.camX = clamped.x;
    this.camY = clamped.y;
    this.targetCamX = clamped.x;
    this.targetCamY = clamped.y;
  }

  /**
   * Compact serializable state snapshot for 2-4 player online MP Host -> Guest sync.
   */
  exportNetSnapshot() {
    return {
      t: this.tickCount,
      fin: this.finished ? 1 : 0,
      win: this.winnerTeam,
      ts: this.teamScores,
      kf: this.killfeed.slice(0, 3).map((k) => k.text),
      obsRm: this.obstacles.filter((o) => o.removed).map((o) => [o.tx, o.ty]),
      obsFr: this.obstacles.filter((o) => !o.removed && o.destructible && o.hp < o.maxHp).map((o) => [o.tx, o.ty, o.frame, o.hp]),
      prSub: this.props.filter((p) => p.objType >= 3 && p.objType <= 5).map((p) => [p.tx, p.ty, p.objType, p.objSub]),
      a: this.actors.map((a) => ({
        id: a.id,
        px: Math.round(a.px),
        py: Math.round(a.py),
        pz: Math.round(a.pz),
        d: a.dir,
        m: a.moving ? 1 : 0,
        hp: a.hp,
        mhp: a.maxHp,
        k: a.kills,
        dt: a.deaths,
        c: a.coins,
        tm: a.team,
        nm: a.name,
        dd: a.dead ? 1 : 0,
        sp: a.spawning ? 1 : 0,
        st: a.stunTicks,
        ps: a.poisonTicks,
        rt: a.respawnTimer,
        inv: a.invisTicks,
        bsk: a.berserkTicks,
        ksk: a.kaskaTicks,
        pw: a.primaryWeapon,
        sw: a.secondaryWeapon,
        wc: a.weapons,
        ic: a.items,
      })),
      b: this.bombs.map((b) => ({
        id: b.id,
        k: b.kind,
        px: Math.round(b.px),
        py: Math.round(b.py),
        pz: Math.round(b.pz),
        tx: b.tx,
        ty: b.ty,
        f: b.frame,
      })),
      ex: this.explosions.map((e) => [e.tx, e.ty, e.style, e.frame]),
      pk: this.pickups.filter((p) => !p.removed).map((p) => [p.id, p.type, p.tx, p.ty]),
      fl: this.flags.map((f) => [f.team, Math.round(f.x), Math.round(f.y), f.carrierId]),
    };
  }

  /**
   * Apply Host snapshot cleanly on Guest side + rebind local player perspective.
   */
  applyNetSnapshot(snap, localPlayerId) {
    if (!snap) return;
    this.tickCount = snap.t;
    this.finished = !!snap.fin;
    this.winnerTeam = snap.win;
    if (Array.isArray(snap.ts)) this.teamScores = [...snap.ts];
    if (Array.isArray(snap.kf)) {
      this.killfeed = snap.kf.map((text) => ({ text, ttl: 40 }));
    }

    // Reconcile destroyed & damaged obstacles + harvested props
    if (Array.isArray(snap.obsRm)) {
      for (const [tx, ty] of snap.obsRm) {
        if (this.inBounds(tx, ty) && this.tiles[tx][ty].d) {
          this.tiles[tx][ty].d.removed = true;
          this.tiles[tx][ty].d = null;
        }
      }
      this.rebuildWalkability();
    }
    if (Array.isArray(snap.obsFr)) {
      for (const [tx, ty, frame, hp] of snap.obsFr) {
        const obs = this.inBounds(tx, ty) ? this.tiles[tx][ty].d : null;
        if (obs && !obs.removed) {
          obs.frame = frame;
          obs.hp = hp;
        }
      }
    }
    if (Array.isArray(snap.prSub)) {
      for (const [tx, ty, objType, objSub] of snap.prSub) {
        const pr = this.props.find((p) => p.tx === tx && p.ty === ty && p.objType === objType);
        if (pr) pr.objSub = objSub;
      }
    }

    // Update actors
    if (Array.isArray(snap.a)) {
      const nextIds = new Set();
      for (const s of snap.a) {
        nextIds.add(s.id);
        let a = this.actors.find((x) => x.id === s.id);
        if (!a) {
          a = this.spawnActor({ id: s.id, charType: 0, team: s.tm, tx: Math.floor(s.px / 300), ty: Math.floor(s.py / 300), name: s.nm, isPlayerOrBot: true });
        }
        a.px = s.px;
        a.py = s.py;
        a.pz = s.pz;
        a.tx = Math.floor(s.px / 300);
        a.ty = Math.floor(s.py / 300);
        a.dir = s.d;
        a.moving = !!s.m;
        a.hp = s.hp;
        a.maxHp = s.mhp;
        a.kills = s.k;
        a.deaths = s.dt;
        a.coins = s.c;
        a.team = s.tm;
        a.dead = !!s.dd;
        if (s.sp !== undefined) a.spawning = !!s.sp;
        if (s.st !== undefined) a.stunTicks = s.st;
        if (s.ps !== undefined) a.poisonTicks = s.ps;
        a.respawnTimer = s.rt;
        a.invisTicks = s.inv;
        a.berserkTicks = s.bsk;
        a.kaskaTicks = s.ksk;
        a.primaryWeapon = s.pw;
        a.secondaryWeapon = s.sw;
        if (s.wc) a.weapons = s.wc;
        if (s.ic) a.items = s.ic;
        if (s.id === localPlayerId) {
          this.player = a;
        }
      }
      this.actors = this.actors.filter((a) => nextIds.has(a.id));
    }

    if (Array.isArray(snap.b)) {
      this.bombs = snap.b.map((b) => ({
        id: b.id,
        kind: b.k,
        px: b.px,
        py: b.py,
        pz: b.pz,
        tx: b.tx,
        ty: b.ty,
        frame: b.f,
        flying: b.k === -6 || b.k === 7 || b.k === 8 || b.k === 2 || b.k === -5 || b.k === -4,
        removed: false,
      }));
    }
    if (Array.isArray(snap.ex)) {
      this.explosions = snap.ex.map(([tx, ty, style, frame]) => ({ tx, ty, style, frame, removed: false }));
    }
    if (Array.isArray(snap.pk)) {
      const liveIds = new Set(snap.pk.map((p) => p[0]));
      for (const pk of this.pickups) {
        pk.removed = !liveIds.has(pk.id);
      }
      for (const [id, type, tx, ty] of snap.pk) {
        if (!this.pickups.find((p) => p.id === id)) {
          this.pickups.push({ id, type, tx, ty, x: tx * 30 + 15, y: ty * 30 + 15, raised: type !== 1, hideShadow: type === 1, removed: false });
        }
      }
    }
    if (Array.isArray(snap.fl)) {
      this.flags = snap.fl.map(([team, x, y, carrierId]) => {
        const base = this.flagBases.find((b) => b.team === team);
        return { team, x, y, carrierId, homeTx: base?.tx ?? 2, homeTy: base?.ty ?? 2 };
      });
    }
    this.updateCamera();
  }
}
