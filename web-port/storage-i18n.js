/**
 * Port of n.java + qb.p/q/s/c/d — localStorage RMS Persistence & VI/EN UI Shell Translations.
 */

import { SKILL_COUNT, WEAPON_START_CAMPAIGN, ITEM_START_CAMPAIGN } from './pipyaki-loader.js';

const KEY_SETTINGS = 'pipyaki_pro_settings_v1';
const KEY_AUTOSAVE = 'pipyaki_pro_autosave_v1';
const KEY_BT_AUTOSAVE = 'pipyaki_pro_btautosave_v1';

export function defaultSettings() {
  return {
    musicOn: true,
    sfxOn: true,
    musicVol: 50,
    sfxVol: 70,
    vibra: true,
    blood: true,
    weather: true,
    tips: true,
    wsHelpShown: false,
    nickname: 'Pipyaka',
    bots: 2,
    botLevel: 1,
    mpMode: 0, // 0=DM, 1=TM, 2=CTF
    mapId: 0,
    teamColor: 0,
    friendlyFire: false,
    teamBalance: 1,
    lang: 'vi',
  };
}

// Port of ab.e() (ab.java:268-342): campaign begins with 50 Green Melons, 3 Easter Eggs, 0 coins
export function defaultCampaignSave() {
  const weapons = new Array(14).fill(0);
  weapons[0] = 50;
  const knownWeapons = new Array(14).fill(false);
  knownWeapons[0] = true;
  const items = new Array(6).fill(0);
  items[5] = 3; // Easter Eggs (Extra Lives)
  const knownItems = new Array(6).fill(false);
  knownItems[5] = true;
  return {
    unlockedLevel: 0,
    curLevel: 0,
    score: 0,
    coins: 0,
    weapons,
    knownWeapons,
    skills: new Array(SKILL_COUNT).fill(0),
    items,
    knownItems,
    primary: 0,
    secondary: -1,
  };
}

// Port of ab.f() (ab.java:344-403): Arena/BT starts with hb.g weapons & hb.h items
export function defaultArenaSave() {
  return {
    coins: 150,
    weapons: [...WEAPON_START_CAMPAIGN],
    knownWeapons: new Array(14).fill(true),
    skills: new Array(SKILL_COUNT).fill(0),
    items: [...ITEM_START_CAMPAIGN],
    knownItems: new Array(6).fill(true),
    primary: 0,
    secondary: 14, // Banana heal item
  };
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return defaultSettings();
    return { ...defaultSettings(), ...JSON.parse(raw) };
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(s));
  } catch {}
}

export function loadCampaignSave() {
  try {
    const raw = localStorage.getItem(KEY_AUTOSAVE);
    if (!raw) return defaultCampaignSave();
    const parsed = JSON.parse(raw);
    const def = defaultCampaignSave();
    return {
      ...def,
      ...parsed,
      weapons: parsed.weapons?.length === 14 ? parsed.weapons : def.weapons,
      knownWeapons: parsed.knownWeapons?.length === 14 ? parsed.knownWeapons : def.knownWeapons,
      skills: parsed.skills?.length === SKILL_COUNT ? parsed.skills : def.skills,
      items: parsed.items?.length === 6 ? parsed.items : def.items,
      knownItems: parsed.knownItems?.length === 6 ? parsed.knownItems : def.knownItems,
    };
  } catch {
    return defaultCampaignSave();
  }
}

export function saveCampaignSave(c) {
  try {
    localStorage.setItem(KEY_AUTOSAVE, JSON.stringify(c));
  } catch {}
}

export function resetCampaignSave() {
  const fresh = defaultCampaignSave();
  saveCampaignSave(fresh);
  return fresh;
}

export function loadArenaSave() {
  try {
    const raw = localStorage.getItem(KEY_BT_AUTOSAVE);
    if (!raw) return defaultArenaSave();
    const parsed = JSON.parse(raw);
    const def = defaultArenaSave();
    return {
      ...def,
      ...parsed,
      weapons: parsed.weapons?.length === 14 ? parsed.weapons : def.weapons,
      knownWeapons: parsed.knownWeapons?.length === 14 ? parsed.knownWeapons : def.knownWeapons,
      skills: parsed.skills?.length === SKILL_COUNT ? parsed.skills : def.skills,
      items: parsed.items?.length === 6 ? parsed.items : def.items,
      knownItems: parsed.knownItems?.length === 6 ? parsed.knownItems : def.knownItems,
    };
  } catch {
    return defaultArenaSave();
  }
}

export function saveArenaSave(a) {
  try {
    localStorage.setItem(KEY_BT_AUTOSAVE, JSON.stringify(a));
  } catch {}
}

export function resetArenaSave() {
  const fresh = defaultArenaSave();
  saveArenaSave(fresh);
  return fresh;
}

export const SHELL_STRINGS = {
  vi: {
    backPortal: '← Cổng Game',
    mpLobbyBtn: '⚔️ Phòng MP (2-4P)',
    soundOn: '🔊 Âm thanh',
    soundOff: '🔇 Tắt tiếng',
    fullscreen: '⛶ Toàn màn hình',
    controlsHint: 'Phím: Di chuyển (↑↓←→ / WASD) · Bắn chính (Enter / Space / 5) · Phụ (*) · Túi đồ (#) · Điểm (9) · Thoát (Q/E)',
  },
  en: {
    backPortal: '← Portal',
    mpLobbyBtn: '⚔️ MP Lobby (2-4P)',
    soundOn: '🔊 Sound On',
    soundOff: '🔇 Muted',
    fullscreen: '⛶ Fullscreen',
    controlsHint: 'Keys: Move (Arrows / WASD) · Fire Primary (Enter / Space / 5) · Secondary (*) · Inventory (#) · Board (9) · Softkeys (Q/E)',
  },
};
