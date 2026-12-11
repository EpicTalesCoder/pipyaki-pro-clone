/**
 * Port of ab.java, wb.java, qb.java, gb.java, fb.java, tb.java
 * Main Entry & Complete 1:1 Web Port Orchestrator for Pipyaki Pro (240x320, 25 Hz / 40ms).
 */

import { MidpGraphics } from './midp-graphics.js';
import { PipyakiFontRenderer } from './font-original.js';
import {
  ITEM_BATCH,
  ITEM_MAX_CARRY,
  ITEM_PRICES,
  ITEM_SHOP_ORDER,
  SKILL_COSTS,
  SKILL_MAX_LEVELS,
  SKILL_SPRITE_ICO,
  WEAPON_BATCH,
  WEAPON_PRICES,
  WEAPON_SHOP_ORDER,
  loadPipyakiAssets,
  parseMapBinary,
} from './pipyaki-loader.js';
import { PipyakiAudio } from './pipyaki-audio.js';
import {
  loadArenaSave,
  loadCampaignSave,
  loadSettings,
  resetArenaSave,
  resetCampaignSave,
  saveArenaSave,
  saveCampaignSave,
  saveSettings,
  SHELL_STRINGS,
} from './storage-i18n.js';
import { calcMaxHp, PipyakiWorld } from './pipyaki-sim.js';
import { renderIntro, renderMenu, renderModalBox, renderWorld, VIEW_H, VIEW_W } from './render-original.js';
import { mountPhaserRuntime } from './phaser-engine.js';
import { MultiplayerClient, bindMultiplayerLobby } from './multiplayer.js';

const TOTAL_CAMPAIGN_LEVELS = 25;

// Port of wb.java:155-370 — Intro splash element positions
function createIntroState() {
  // w1..w14: DaSuppaStudios (~112px wide), w15..w22: presents (~60px wide), w23..w32: Pipyaki PRO
  const letters = [];
  let lx = 63;
  const w1Widths = [11, 8, 10, 8, 8, 9, 8, 10, 7, 9, 8, 2, 8, 7];
  for (let i = 0; i < 14; i++) {
    letters.push({ x: lx, y: -3000 - i * 420, targetY: 2400, vy: 0, visible: true, landed: false });
    lx += w1Widths[i] || 8;
  }
  lx = 89;
  const w2Widths = [9, 6, 8, 7, 8, 8, 6, 7];
  for (let i = 0; i < 8; i++) {
    letters.push({ x: lx, y: -3800 - i * 380, targetY: 4000, vy: 0, visible: true, landed: false });
    lx += w2Widths[i] || 7;
  }
  // Big PIPYAKI title letters w23..w31 + w32 emblem (packed to PNG widths)
  const bigX = [42, 92, 106, 110, 121, 131, 141, 151, 161, 174];
  const bigY = [6800, 7900, 8200, 8200, 8400, 8200, 8400, 8400, 8400, 6800];
  for (let i = 0; i < 10; i++) {
    letters.push({
      x: bigX[i],
      y: -3200 - i * 520,
      targetY: bigY[i],
      vy: 0,
      visible: true,
      landed: false,
    });
  }

  return {
    phase: 1,
    tick: 0,
    w: 0,
    x: 0,
    y: 213,
    Q: 40,
    U: 0,
    S: 245,
    T: 174,
    bloodFrame: 0,
    leaving: false,
    soundAnswered: false,
    items: [
      { type: 2, x: 18, y: 18, variant: 0, parallax: 0.35 },
      { type: 2, x: 155, y: 34, variant: 1, parallax: 0.45 },
      { type: 1, x: 64, y: 58, variant: 0, parallax: 0.55 },
      { type: 1, x: 210, y: 42, variant: 2, parallax: 0.6 },
      { type: 0, x: -20, y: 213, variant: 0, parallax: 0.35 },
      { type: 0, x: 110, y: 213, variant: 1, parallax: 0.55 },
      { type: 0, x: 24, y: 213, variant: 2, parallax: 0.78 },
      { type: 0, x: 145, y: 213, variant: 3, parallax: 1.0 },
      { type: 3, x: 40, y: 40, variant: 0, parallax: 0.85, animTick: 0 },
      { type: 3, x: 175, y: 15, variant: 1, parallax: 1.05, animTick: 4 },
      { type: 4, x: 148, y: 118, variant: 0, parallax: 0.1, animTick: 0 },
    ],
    letters,
  };
}

// Entrypoint bootstrap
async function main() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const font = new PipyakiFontRenderer();
  const audio = new PipyakiAudio();

  let settings = loadSettings();
  let campaignSave = loadCampaignSave();
  let arenaSave = loadArenaSave();
  let assets = null;
  let loadProgress = 0;
  let loaded = false;

  const state = {
    phase: 'loading', // 'loading' | 'intro' | 'menu' | 'world'
    tick: 0,
    intro: createIntroState(),
    menu: {
      mode: 'main', // 'main' | 'workshop' | 'credits' | 'quick_select'
      screenId: 'root', // 'root' | 'play' | 'multiplayer' | 'settings' | 'pause'
      camX: 0,
      camY: 0,
      targetCamX: 0,
      targetCamY: 0,
      selectedId: 'play',
      nodes: [],
      canGoBack: false,
      shopCoins: 0,
      shopContext: 'menu', // 'menu' | 'between_levels'
      coinDeltaTimer: 0,
      lastCoinSpent: 0,
      creditsY: VIEW_H - 30,
      creditsHeight: 240,
      quickPage: 0,
      quickSelected: 0,
      quickCurPos: { x: 54, y: 98 },
      modal: null,
    },
    world: null,
    progress: campaignSave,
  };

  // Input state (ordered heldDirStack ensures pressing a new direction immediately overrides older held keys)
  const heldKeys = new Set();
  const heldDirStack = [];
  const queuedCmds = [];
  const lastTapTime = new Map();
  let pendingDashDir = -1;
  const remoteInputs = new Map();
  let isMpGuest = false;
  let lastGuestInputSig = '';
  let lastGuestInputAt = 0;
  let selectedCampaignLevel = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS - 1, campaignSave.curLevel || 0));

  // Bind toolbar buttons
  const btnSound = document.getElementById('btn-sound');
  const btnLang = document.getElementById('btn-lang');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnMpLobby = document.getElementById('btn-mp-lobby');
  const linkPortal = document.getElementById('link-portal');

  function syncToolbarText() {
    const lang = settings.lang === 'en' ? 'en' : 'vi';
    const str = SHELL_STRINGS[lang];
    const soundActive = settings.musicOn || settings.sfxOn;
    if (btnSound) btnSound.textContent = soundActive ? str.soundOn : str.soundOff;
    if (btnLang) btnLang.textContent = lang === 'en' ? '🌐 EN' : '🌐 VI';
    if (btnFullscreen) btnFullscreen.textContent = str.fullscreen;
    if (btnMpLobby) btnMpLobby.textContent = str.mpLobbyBtn;
    if (linkPortal) linkPortal.textContent = str.backPortal;
  }

  function applyAudioSettings() {
    audio.applySettings({
      musicEnabled: Boolean(settings.musicOn),
      sfxEnabled: Boolean(settings.sfxOn),
      musicVolume: (settings.musicVol ?? 50) / 100,
      sfxVolume: (settings.sfxVol ?? 70) / 100,
    });
    syncToolbarText();
  }

  // Merge remote Guest input packets on Host so edge events (fire/interact/dash/useItem) are never dropped or repeated
  function mergeRemoteInput(actorId, input) {
    if (!input || typeof input !== 'object') return;
    const prev = remoteInputs.get(actorId) || {
      moveDir: -1,
      firePrimary: false,
      fireSecondary: false,
      interact: false,
      skipCutscene: false,
      dashDir: -1,
    };
    if (input.moveDir !== undefined) prev.moveDir = input.moveDir;
    if (input.firePrimary) prev.firePrimary = true;
    if (input.fireSecondary) prev.fireSecondary = true;
    if (input.interact) prev.interact = true;
    if (input.skipCutscene) prev.skipCutscene = true;
    if (input.dashDir !== undefined && input.dashDir !== -1) prev.dashDir = input.dashDir;
    if (input.useItem !== undefined && input.useItem >= 0) prev.useItem = input.useItem;
    if (input.selectPrimary !== undefined && input.selectPrimary >= 0) prev.selectPrimary = input.selectPrimary;
    if (input.selectSecondary !== undefined && input.selectSecondary >= 0) prev.selectSecondary = input.selectSecondary;
    remoteInputs.set(actorId, prev);
  }

  function clearRemoteInputEdges() {
    for (const pkt of remoteInputs.values()) {
      pkt.firePrimary = false;
      pkt.fireSecondary = false;
      pkt.interact = false;
      pkt.skipCutscene = false;
      pkt.dashDir = -1;
      delete pkt.useItem;
      delete pkt.selectPrimary;
      delete pkt.selectSecondary;
    }
  }

  // Multiplayer integration (2-4 players)
  let mpUi = null;
  const mpClient = new MultiplayerClient({
    onLobbyChange(lobbyState) {
      mpUi?.refresh(lobbyState);
    },
    onRemoteInput(actorId, input) {
      mergeRemoteInput(actorId, input);
    },
    onMatchStart(matchConfig) {
      mpUi?.closeLobby();
      startMultiplayerMatch(matchConfig);
    },
    onSnapshot(snap) {
      if (isMpGuest && state.world) {
        state.world.applyNetSnapshot(snap, mpClient.getLocalActorId());
      }
    },
    onHostClosed() {
      if (isMpGuest) {
        state.world = null;
        isMpGuest = false;
        openMenuScreen('root');
        playTrackForPhase('menu');
        mpUi?.openLobby();
      }
    },
  });

  // Expose debug helper cleanly
  if (typeof window !== 'undefined') {
    window.__PIPYAKI__ = { state, mpClient, getWorld: () => state.world, getAssets: () => assets };
  }

  function playTrackForPhase(track) {
    audio.playMidi(track);
  }

  function clearInputQueues() {
    heldKeys.clear();
    heldDirStack.length = 0;
    queuedCmds.length = 0;
    pendingDashDir = -1;
  }

  // Menu Node Construction (Port of qb.java:100-550 & gb.java:1-977)
  function getMapsFlat() {
    if (!assets?.mapsList) return ['dm_crossroad'];
    const m = settings.mpMode || 0;
    return m === 1 ? assets.mapsList.tm : m === 2 ? assets.mapsList.ctf : assets.mapsList.dm;
  }

  function getActiveShopStore() {
    return state.menu.shopContext === 'arena_in_level' ? arenaSave : campaignSave;
  }

  function saveActiveShopStore() {
    if (state.menu.shopContext === 'arena_in_level') saveArenaSave(arenaSave);
    else saveCampaignSave(campaignSave);
  }

  function openMenuScreen(screenId, defaultSel = null) {
    clearInputQueues();
    state.phase = 'menu';
    state.menu.mode = screenId === 'workshop' ? 'workshop' : screenId === 'credits' ? 'credits' : screenId === 'quick_select' ? 'quick_select' : 'main';
    state.menu.screenId = screenId;
    state.menu.modal = null;

    if (screenId === 'credits') {
      state.menu.creditsY = VIEW_H - 30;
      state.menu.nodes = [];
      state.menu.canGoBack = true;
      return;
    }

    if (screenId === 'quick_select') {
      state.menu.canGoBack = true;
      updateQuickCursorTarget();
      return;
    }

    const nodes = [];
    if (screenId === 'root') {
      // Port of qb.java main menu cross + gb.java:470-657 icon frames (compact spacing avoids 240px right clipping)
      nodes.push(
        { id: 'play', fx: 0, fy: 0, visible: true, iconFrame: 0, label: font.tMain(1) || 'Bắt đầu chơi', hint: font.tMain(1) || 'Chiến dịch 25 màn' },
        { id: 'multiplayer', fx: 76, fy: 0, visible: true, iconFrame: 1, label: 'Đấu trường', hint: `${font.tMain(3) || 'Nhiều người chơi'} · 2-4P & Bot` },
        { id: 'settings', fx: 0, fy: 80, visible: true, iconFrame: 16, label: font.tMain(9) || 'Cài đặt', hint: font.tMain(9) || 'Âm thanh & Đồ họa' },
        { id: 'help', fx: -76, fy: 0, visible: true, iconFrame: 21, label: font.tMain(35) || 'Trợ giúp', hint: font.tMain(35) || 'Hướng dẫn chơi' },
        { id: 'credits', fx: 0, fy: -80, visible: true, iconFrame: 23, label: font.tMain(15) || 'Giới thiệu', hint: font.tMain(15) || 'Tác giả' }
      );
      state.menu.canGoBack = false;
      state.menu.selectedId = defaultSel || 'play';
    } else if (screenId === 'play') {
      const canContinue = campaignSave.curLevel > 0 || campaignSave.unlockedLevel > 0 || campaignSave.score > 0;
      const maxUnlocked = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS - 1, campaignSave.unlockedLevel || 0));
      selectedCampaignLevel = Math.max(0, Math.min(maxUnlocked, selectedCampaignLevel));
      const curLvlLabel = campaignSave.curLevel === 0 ? 'Mở đầu' : `Màn ${campaignSave.curLevel}/${TOTAL_CAMPAIGN_LEVELS - 1}`;
      nodes.push(
        { id: 'newgame', fx: 0, fy: 0, visible: true, iconFrame: 27, label: font.tMain(4) || 'Chơi mới', hint: canContinue ? 'Chơi lại từ đầu' : 'Chiến dịch 25 màn' },
        { id: 'continue', fx: 0, fy: -80, visible: true, iconFrame: 0, label: font.tMain(31) || 'Tiếp tục', hint: canContinue ? curLvlLabel : 'Chưa có lưu', disabled: !canContinue },
        { id: 'shop', fx: 78, fy: 0, visible: true, iconFrame: 30, label: font.tSub(39) || 'Cửa hàng', hint: `${campaignSave.coins} xu` },
        { id: 'back_root', fx: -78, fy: 0, visible: true, iconFrame: 25, label: font.tMain(16) || 'Quay lại', hint: 'Quay lại menu chính' }
      );
      if (maxUnlocked > 0) {
        // Port of qb.java node o==17 (gb.java:750-751 icon 35 + level_num badge)
        nodes.push({
          id: 'campaign_level',
          fx: 0,
          fy: 80,
          visible: true,
          iconFrame: 35,
          cyclable: true,
          badge: 'level_num',
          value: selectedCampaignLevel,
          label: font.tMain(17) || 'Chọn màn',
          hint: selectedCampaignLevel === 0 ? 'Mở đầu (←/→ đổi)' : `Màn ${selectedCampaignLevel}/${maxUnlocked} (←/→ đổi)`,
        });
      }
      state.menu.canGoBack = true;
      state.menu.selectedId = defaultSel || (canContinue ? 'continue' : 'newgame');
    } else if (screenId === 'multiplayer') {
      // Port of gb.java:484-588 exact menu/icons.png frame indices
      const modes = [font.tSub(0) || 'Deathmatch', font.tSub(1) || 'Nhóm', 'CTF Cướp cờ'];
      const diffs = [font.tSub(8) || 'Thấp', font.tSub(9) || 'Trung bình', font.tSub(10) || 'Cao'];
      const flat = getMapsFlat();
      const mapName = flat[settings.mapId % flat.length] || 'dm_crossroad';
      const mpMode = settings.mpMode || 0;
      nodes.push(
        { id: 'mp_online', fx: 0, fy: 0, visible: true, iconFrame: 2, label: 'Online 2-4P', hint: 'Tạo/vào phòng PKxxxx' },
        { id: 'skirmish_start', fx: 0, fy: -80, visible: true, iconFrame: 11, label: 'Đấu với Bot!', hint: `${modes[mpMode]} · ${mapName}` },
        { id: 'mp_mode', fx: 78, fy: 0, visible: true, iconFrame: 3 + mpMode, cyclable: true, label: modes[mpMode], hint: 'Trái/Phải đổi chế độ' },
        { id: 'mp_map', fx: 78, fy: 80, visible: true, iconFrame: 6, cyclable: true, label: mapName.replace(/^(dm|tm|ctf)_/, ''), hint: `Bản đồ: ${mapName}` },
        { id: 'mp_bots', fx: 0, fy: 80, visible: true, iconFrame: 7, cyclable: true, badge: 'bots_num', value: settings.bots, label: font.tMain(57) || 'Bots', hint: `${settings.bots} Bot AI (0-3)` },
        { id: 'mp_diff', fx: -78, fy: 80, visible: true, iconFrame: 7, cyclable: true, badge: 'bot_diff', value: settings.botLevel, label: diffs[settings.botLevel], hint: 'Độ khó AI' },
        { id: 'mp_ff', fx: 78, fy: -80, visible: true, iconFrame: 15, cyclable: true, badge: 'ff_on', value: settings.friendlyFire, label: settings.friendlyFire ? 'FF: Bật' : 'FF: Tắt', hint: 'Bắn trúng đồng đội' },
        { id: 'back_root', fx: -78, fy: 0, visible: true, iconFrame: 25, label: font.tMain(16) || 'Quay lại', hint: 'Quay lại menu chính' }
      );
      state.menu.canGoBack = true;
      state.menu.selectedId = defaultSel || 'mp_online';
    } else if (screenId === 'settings') {
      // Port of gb.java:54-218, 589-625 — 0..10 volume dot rings for both Music and SFX, compact non-overlapping labels
      const sfxStep = settings.sfxOn ? Math.max(0, Math.min(10, Math.round((settings.sfxVol ?? 70) / 10))) : 0;
      const musicStep = settings.musicOn ? Math.max(0, Math.min(10, Math.round((settings.musicVol ?? 50) / 10))) : 0;
      nodes.push(
        { id: 'set_music', fx: 0, fy: 0, visible: true, iconFrame: 17, cyclable: true, badge: 'vol', value: musicStep, label: `Nhạc: ${settings.musicOn ? `${settings.musicVol}%` : 'Tắt'}`, hint: 'Trái/Phải: âm lượng nhạc' },
        { id: 'set_sound', fx: 78, fy: 0, visible: true, iconFrame: 17, cyclable: true, badge: 'vol', value: sfxStep, label: `SFX: ${settings.sfxOn ? `${settings.sfxVol}%` : 'Tắt'}`, hint: 'Trái/Phải: âm lượng SFX' },
        { id: 'set_weather', fx: 0, fy: 80, visible: true, iconFrame: 32, label: `Mưa: ${settings.weather ? 'Bật' : 'Tắt'}`, hint: 'Thời tiết & sấm chớp' },
        { id: 'set_blood', fx: -78, fy: 80, visible: true, iconFrame: 40, label: `Máu: ${settings.blood ? 'Bật' : 'Tắt'}`, hint: 'Hiệu ứng máu chiến đấu' },
        { id: 'set_tips', fx: 78, fy: 80, visible: true, iconFrame: 37, badge: 'tips_off', value: settings.tips, label: `Mẹo: ${settings.tips ? 'Bật' : 'Tắt'}`, hint: 'Gợi ý trong màn chơi' },
        { id: 'set_reset', fx: 0, fy: -80, visible: true, iconFrame: 19, label: font.tMain(25) || 'Xóa cài đặt', hint: 'Đặt lại tiến độ & cài đặt' },
        { id: 'back_root', fx: -78, fy: 0, visible: true, iconFrame: 25, label: font.tMain(16) || 'Quay lại', hint: 'Lưu & quay lại' }
      );
      state.menu.canGoBack = true;
      state.menu.selectedId = defaultSel || 'set_music';
    } else if (screenId === 'pause') {
      const soundActive = settings.musicOn || settings.sfxOn;
      const volStep = soundActive ? Math.max(1, Math.round(((settings.musicOn ? settings.musicVol : settings.sfxVol) ?? 60) / 10)) : 0;
      nodes.push(
        { id: 'pause_resume', fx: 0, fy: 0, visible: true, iconFrame: 0, label: font.tMain(31) || 'Tiếp tục', hint: 'Quay lại trận đấu' },
        { id: 'pause_sound', fx: 78, fy: 0, visible: true, iconFrame: 17, badge: 'vol', value: volStep, label: font.tMain(10) || 'Âm thanh', hint: soundActive ? 'Âm thanh: Bật' : 'Âm thanh: Tắt' },
        { id: 'pause_help', fx: 0, fy: 80, visible: true, iconFrame: 21, label: font.tMain(35) || 'Trợ giúp', hint: 'Hướng dẫn & phím bấm' },
        { id: 'pause_quit', fx: -78, fy: 0, visible: true, iconFrame: 24, label: font.tMain(32) || 'Thoát', hint: font.tSub(24) || 'Thoát về menu?' }
      );
      state.menu.canGoBack = true;
      state.menu.selectedId = defaultSel || 'pause_resume';
    } else if (screenId === 'workshop') {
      buildWorkshopNodes(nodes, defaultSel);
      state.menu.canGoBack = true;
    }

    state.menu.nodes = nodes;
    snapMenuCameraToSelected();

    // First-time Workshop tutorial modal (qb.java:3843-3852)
    if (screenId === 'workshop' && settings.tips && !settings.wsHelpShown) {
      const wsIntro = (font.workshopStrings[0] || '').trim();
      settings.wsHelpShown = true;
      saveSettings(settings);
      if (wsIntro) {
        openModal({
          badgeKind: 'big',
          badgeFrame: 0,
          text: wsIntro,
          footerLabel: 'Bắt đầu mua',
          onConfirm: closeModal,
        });
      }
    }
  }

  function buildWorkshopNodes(nodes, defaultSel) {
    const store = getActiveShopStore();
    state.menu.shopCoins = store.coins;
    state.progress = store;

    const isInWorld = state.menu.shopContext === 'in_level' || state.menu.shopContext === 'arena_in_level';
    const nextLbl = state.menu.shopContext === 'between_levels'
      ? `Màn ${campaignSave.curLevel}!`
      : isInWorld
        ? 'Chiến đấu'
        : (font.tMain(16) || 'Quay lại');
    nodes.push({
      id: 'shop_go',
      fx: -80,
      fy: 0,
      visible: true,
      iconFrame: state.menu.shopContext === 'between_levels' || isInWorld ? 0 : 25,
      label: nextLbl,
      title: state.menu.shopContext === 'between_levels'
        ? `Vào màn ${campaignSave.curLevel}/${TOTAL_CAMPAIGN_LEVELS - 1}`
        : isInWorld ? 'Quay lại trận đấu' : 'Quay lại Menu',
    });

    // Row 0 (y = 0): 14 weapons ordered by WEAPON_SHOP_ORDER (ab.d = true makes all shop weapons browsable & buyable)
    for (let idx = 0; idx < WEAPON_SHOP_ORDER.length; idx++) {
      const wId = WEAPON_SHOP_ORDER[idx];
      const count = store.weapons[wId] ?? 0;
      const title = (font.workshopStrings[wId + 1] || '').split('\n')[0].trim();
      nodes.push({
        id: `w_${wId}`,
        fx: idx * 78,
        fy: 0,
        visible: true,
        kind: 'weapon',
        itemId: wId,
        count,
        known: true,
        label: '',
        title: title || `Vũ khí #${wId}`,
      });
    }

    // Row 1 (y = 84): 6 support items ordered by ITEM_SHOP_ORDER (id 14..19, itemIdx 0..5; hide Easter Egg in Arena shop)
    let itemCol = 0;
    for (const i of ITEM_SHOP_ORDER) {
      if (state.menu.shopContext === 'arena_in_level' && i === 5) continue;
      const count = store.items[i] ?? 0;
      const title = (font.workshopStrings[15 + i] || '').split('\n')[0].trim();
      nodes.push({
        id: `it_${i}`,
        fx: itemCol * 78,
        fy: 84,
        visible: true,
        kind: 'item',
        itemId: 14 + i,
        itemIdx: i,
        count,
        known: true,
        label: '',
        title: title || `Trang bị #${i}`,
      });
      itemCol++;
    }

    // Row 2 (y = 168): 11 passive skills (mb.java)
    for (let s = 0; s < SKILL_COSTS.length; s++) {
      const lvl = store.skills[s] ?? 0;
      const title = (font.workshopStrings[21 + s] || '').split('\n')[0].trim();
      nodes.push({
        id: `sk_${s}`,
        fx: s * 78,
        fy: 168,
        visible: true,
        kind: 'skill',
        itemId: s,
        level: lvl,
        label: '',
        title: title || `Kỹ năng #${s}`,
      });
    }

    state.menu.selectedId = defaultSel || `w_${WEAPON_SHOP_ORDER[0]}`;
  }

  function snapMenuCameraToSelected() {
    const sel = state.menu.nodes.find((n) => n.id === state.menu.selectedId);
    if (!sel) return;
    state.menu.targetCamX = Math.round(VIEW_W / 2 - sel.fx);
    state.menu.targetCamY = Math.round((VIEW_H - 28) / 2 - sel.fy);
    state.menu.camX = state.menu.targetCamX;
    state.menu.camY = state.menu.targetCamY;
  }

  function moveMenuSelection(dx, dy) {
    const nodes = state.menu.nodes.filter((n) => n.visible);
    const cur = nodes.find((n) => n.id === state.menu.selectedId);
    if (!cur) {
      if (nodes[0]) state.menu.selectedId = nodes[0].id;
      return;
    }
    let best = null;
    let bestScore = Infinity;
    for (const n of nodes) {
      if (n === cur) continue;
      const rx = n.fx - cur.fx;
      const ry = n.fy - cur.fy;
      const proj = rx * dx + ry * dy;
      if (proj <= 10) continue;
      const perp = Math.abs(rx * dy - ry * dx);
      const score = proj + perp * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = n;
      }
    }
    if (best) {
      state.menu.selectedId = best.id;
      audio.playSfx('menu_move');
    }
  }

  function openModal(cfg) {
    const onConfirm = cfg.onConfirm || (() => {});
    const showCancel = Boolean(cfg.showCancel);
    const modal = {
      badgeKind: cfg.badgeKind || 'big',
      badgeFrame: cfg.badgeFrame ?? 0,
      text: cfg.text || '',
      lines: cfg.lines || null,
      align: cfg.align ?? 0,
      scrollY: 0,
      maxScroll: 0,
      footerLabel: cfg.footerLabel || 'OK / Tiếp tục',
      showCancel,
      onConfirm,
      onCancel: cfg.onCancel || (showCancel ? closeModal : onConfirm),
    };
    if (state.phase === 'world' && state.world) {
      state.world.modal = modal;
    } else {
      state.menu.modal = modal;
    }
  }

  function closeModal() {
    if (state.phase === 'world' && state.world) state.world.modal = null;
    else state.menu.modal = null;
  }

  function formatElapsedHMS(sec) {
    const total = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function syncPlayerToStore(actor, store) {
    if (!actor || !store) return;
    store.coins = actor.coins;
    store.weapons = [...actor.weapons];
    store.items = [...actor.items];
    store.skills = [...actor.skills];
    store.primary = actor.primaryWeapon;
    store.secondary = actor.secondaryWeapon;
    if (Array.isArray(store.knownWeapons)) {
      for (let i = 0; i < 14; i++) {
        if ((actor.weapons[i] ?? 0) !== 0) store.knownWeapons[i] = true;
      }
    }
    if (Array.isArray(store.knownItems)) {
      for (let i = 0; i < 6; i++) {
        if ((actor.items[i] ?? 0) > 0) store.knownItems[i] = true;
      }
    }
  }

  function handleMenuCycle(dir) {
    const id = state.menu.selectedId;
    let changed = false;
    if (id === 'campaign_level') {
      const maxUnlocked = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS - 1, campaignSave.unlockedLevel || 0));
      const span = maxUnlocked + 1;
      selectedCampaignLevel = (selectedCampaignLevel + dir + span) % span;
      changed = true;
    } else if (id === 'mp_mode') {
      settings.mpMode = (settings.mpMode + dir + 3) % 3;
      settings.mapId = 0;
      changed = true;
    } else if (id === 'mp_map') {
      const flat = getMapsFlat();
      settings.mapId = (settings.mapId + dir + flat.length) % flat.length;
      changed = true;
    } else if (id === 'mp_bots') {
      settings.bots = Math.max(0, Math.min(3, settings.bots + dir));
      changed = true;
    } else if (id === 'mp_diff') {
      settings.botLevel = (settings.botLevel + dir + 3) % 3;
      changed = true;
    } else if (id === 'mp_ff') {
      settings.friendlyFire = !settings.friendlyFire;
      changed = true;
    } else if (id === 'set_sound') {
      const cur = settings.sfxOn ? (settings.sfxVol ?? 70) : 0;
      const next = Math.max(0, Math.min(100, Math.round((cur + dir * 10) / 10) * 10));
      settings.sfxVol = next;
      settings.sfxOn = next > 0;
      applyAudioSettings();
      changed = true;
    } else if (id === 'set_music') {
      const cur = settings.musicOn ? (settings.musicVol ?? 50) : 0;
      const next = Math.max(0, Math.min(100, Math.round((cur + dir * 10) / 10) * 10));
      settings.musicVol = next;
      settings.musicOn = next > 0;
      applyAudioSettings();
      changed = true;
    }
    if (changed) {
      if (id !== 'campaign_level') saveSettings(settings);
      audio.playSfx('menu_move');
      openMenuScreen(state.menu.screenId, id);
    }
  }

  function purchaseShopItem(sel) {
    if (!sel) return false;
    const store = getActiveShopStore();
    let cost = 0;
    if (sel.kind === 'weapon') {
      const wId = sel.itemId;
      cost = WEAPON_PRICES[wId] || 10;
      const pack = WEAPON_BATCH[wId] || 5;
      const curCount = store.weapons[wId] ?? 0;
      if (curCount === -1 || store.coins < cost) {
        audio.playSfx('denied');
        return false;
      }
      store.coins -= cost;
      store.weapons[wId] = curCount + pack;
      if (store.knownWeapons) store.knownWeapons[wId] = true;
    } else if (sel.kind === 'item') {
      const idx = sel.itemIdx ?? (sel.itemId - 14);
      cost = ITEM_PRICES[idx] || 20;
      const pack = ITEM_BATCH[idx] || 1;
      const maxCarry = ITEM_MAX_CARRY[idx] ?? 9;
      const curCount = store.items[idx] || 0;
      if (store.coins < cost || (maxCarry > 0 && curCount >= maxCarry)) {
        audio.playSfx('denied');
        return false;
      }
      store.coins -= cost;
      store.items[idx] = curCount + pack;
      if (store.knownItems) store.knownItems[idx] = true;
    } else if (sel.kind === 'skill') {
      const sk = sel.itemId;
      cost = SKILL_COSTS[sk] || 50;
      const curLvl = store.skills[sk] || 0;
      if (curLvl >= (SKILL_MAX_LEVELS[sk] ?? 1) || store.coins < cost) {
        audio.playSfx('denied');
        return false;
      }
      store.coins -= cost;
      store.skills[sk] = curLvl + 1;
    } else {
      return false;
    }
    state.menu.lastCoinSpent = cost;
    state.menu.coinDeltaTimer = 30;
    saveActiveShopStore();
    if (state.menu.shopContext === 'in_level' || state.menu.shopContext === 'arena_in_level') {
      syncShopToWorldPlayer();
    }
    audio.playSfx('buy');
    openMenuScreen('workshop', sel.id);
    return true;
  }

  function syncShopToWorldPlayer() {
    const p = state.world?.player;
    if (!p) return;
    const store = getActiveShopStore();
    p.coins = store.coins;
    p.weapons = [...store.weapons];
    p.items = [...store.items];
    p.skills = [...store.skills];
    const oldMax = p.maxHp;
    const newMax = calcMaxHp(p.charType, p.skills?.[0] || 0, state.world.themeLevel, true, state.world.isCampaign);
    p.maxHp = newMax;
    if (newMax > oldMax) p.hp += newMax - oldMax;
  }

  function closeInLevelShop() {
    syncShopToWorldPlayer();
    clearInputQueues();
    state.phase = 'world';
  }

  function handleMenuConfirm() {
    const id = state.menu.selectedId;
    const node = state.menu.nodes.find((n) => n.id === id);
    if (!node || node.disabled) {
      audio.playSfx('denied');
      return;
    }
    audio.playSfx('menu_ok');

    if (state.menu.screenId === 'workshop') {
      if (id === 'shop_go') {
        if (state.menu.shopContext === 'between_levels') {
          launchCampaignLevel(campaignSave.curLevel);
        } else if (state.menu.shopContext === 'in_level' || state.menu.shopContext === 'arena_in_level') {
          closeInLevelShop();
        } else {
          openMenuScreen('play', 'shop');
        }
        return;
      }
      const store = getActiveShopStore();
      const wsIdx = node.kind === 'weapon' ? node.itemId + 1 : node.kind === 'item' ? node.itemId + 1 : 21 + node.itemId;
      const body = (font.workshopStrings[wsIdx] || node.title || '').trim();
      let price = 0;
      let statusLine = '';
      let canBuy = true;
      let badgeFrame = 0;
      if (node.kind === 'weapon') {
        const wId = node.itemId;
        price = WEAPON_PRICES[wId] || 10;
        const pack = WEAPON_BATCH[wId] || 5;
        const curCount = store.weapons[wId] ?? 0;
        badgeFrame = wId + 2;
        if (curCount === -1) {
          statusLine = '`2~Vô hạn đạn';
          canBuy = false;
        } else {
          statusLine = `\`2~Giá: ${price} xu (+${pack}) · Đang có: ${curCount}`;
          canBuy = store.coins >= price;
        }
      } else if (node.kind === 'item') {
        const idx = node.itemIdx ?? (node.itemId - 14);
        price = ITEM_PRICES[idx] || 20;
        const curCount = store.items[idx] || 0;
        const maxCarry = ITEM_MAX_CARRY[idx] ?? 9;
        badgeFrame = node.itemId + 2;
        if (maxCarry > 0 && curCount >= maxCarry) {
          statusLine = `\`2~Đã đầy (${curCount}/${maxCarry})`;
          canBuy = false;
        } else {
          const capTxt = maxCarry > 0 ? `${curCount}/${maxCarry}` : `${curCount}`;
          statusLine = `\`2~Giá: ${price} xu (+1) · Đang có: ${capTxt}`;
          canBuy = store.coins >= price;
        }
      } else if (node.kind === 'skill') {
        const sk = node.itemId;
        price = SKILL_COSTS[sk] || 50;
        const curLvl = store.skills[sk] || 0;
        const maxLvl = SKILL_MAX_LEVELS[sk] ?? 1;
        // Port of qb.java:2291-2294: skill modal shows menu/weapons.png frame mb.b[sk] - 3
        badgeFrame = Math.max(0, (SKILL_SPRITE_ICO[sk] ?? 5) - 3);
        if (curLvl >= maxLvl) {
          statusLine = `\`2~Đã đạt cấp tối đa (${curLvl}/${maxLvl})`;
          canBuy = false;
        } else {
          statusLine = `\`2~Giá: ${price} xu · Cấp: ${curLvl}/${maxLvl}`;
          canBuy = store.coins >= price;
        }
      }
      const coinWarn = canBuy || price === 0 ? '' : (store.coins < price ? `\n\`1~Không đủ xu (Có: ${store.coins})` : '');
      openModal({
        badgeKind: 'weapon',
        badgeFrame,
        text: `${body}\n\n${statusLine}${coinWarn}`,
        footerLabel: canBuy ? 'Mua (Enter)' : 'Đóng',
        showCancel: canBuy,
        onConfirm() {
          closeModal();
          if (canBuy) purchaseShopItem(node);
        },
        onCancel() {
          closeModal();
        },
      });
      return;
    }

    switch (id) {
      case 'play': openMenuScreen('play'); break;
      case 'multiplayer': openMenuScreen('multiplayer'); break;
      case 'settings': openMenuScreen('settings'); break;
      case 'help':
        openModal({
          badgeFrame: 0,
          text: `${font.helpText || SHELL_STRINGS.vi.controlsHint}\n\n\`2~Phím web:\n\`0~Di chuyển: Mũi tên / WASD\nLướt nhanh: Nhấn đúp hướng\nBắn chính: Enter / Space / 5\nBắn phụ: * / F / Shift\nTương tác (rương/giếng): 0 / C\nTúi vũ khí: # / Tab / 3\nBảng điểm: 9 · Tạm dừng: Esc / E`,
          footerLabel: 'Đóng',
          onConfirm: closeModal,
        });
        break;
      case 'credits': openMenuScreen('credits'); break;
      case 'back_root': openMenuScreen('root'); break;

      case 'newgame':
        campaignSave = resetCampaignSave();
        selectedCampaignLevel = 0;
        state.progress = campaignSave;
        launchCampaignLevel(0);
        break;
      case 'continue':
        launchCampaignLevel(Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS - 1, campaignSave.curLevel || 0)));
        break;
      case 'campaign_level':
        launchCampaignLevel(selectedCampaignLevel);
        break;
      case 'shop':
        state.menu.shopContext = 'menu';
        openMenuScreen('workshop');
        break;

      case 'mp_online':
        mpUi?.openLobby();
        break;
      case 'skirmish_start': {
        const flat = getMapsFlat();
        const mapName = flat[settings.mapId % flat.length] || 'dm_crossroad';
        startSingleSkirmish({
          mode: settings.mpMode || 0,
          mapName,
          botCount: settings.bots ?? 2,
          botDifficulty: settings.botLevel ?? 1,
          scoreLimit: settings.mpMode === 2 ? 3 : 10,
        });
        break;
      }
      case 'mp_mode':
      case 'mp_map':
      case 'mp_bots':
      case 'mp_diff':
      case 'mp_ff':
        handleMenuCycle(1);
        break;
      case 'set_sound':
        // Port of qb.java:2236-2265: Enter toggles SFX on/off cleanly
        if (settings.sfxOn && (settings.sfxVol ?? 70) > 0) {
          settings.sfxOn = false;
        } else {
          settings.sfxOn = true;
          if (!settings.sfxVol) settings.sfxVol = 50;
        }
        saveSettings(settings);
        applyAudioSettings();
        openMenuScreen('settings', id);
        break;
      case 'set_music':
        // Port of qb.java:2211-2234: Enter toggles Music on/off cleanly
        if (settings.musicOn && (settings.musicVol ?? 50) > 0) {
          settings.musicOn = false;
        } else {
          settings.musicOn = true;
          if (!settings.musicVol) settings.musicVol = 50;
        }
        saveSettings(settings);
        applyAudioSettings();
        openMenuScreen('settings', id);
        break;
      case 'set_weather':
        settings.weather = !settings.weather;
        saveSettings(settings);
        openMenuScreen('settings', id);
        break;
      case 'set_blood':
        settings.blood = !settings.blood;
        saveSettings(settings);
        openMenuScreen('settings', id);
        break;
      case 'set_tips':
        settings.tips = !settings.tips;
        saveSettings(settings);
        openMenuScreen('settings', id);
        break;
      case 'set_reset':
        openModal({
          badgeFrame: 0,
          align: 2,
          text: font.tSub(37) || 'Xóa các cài đặt?',
          footerLabel: 'Xóa',
          showCancel: true,
          onConfirm() {
            localStorage.clear();
            settings = loadSettings();
            campaignSave = resetCampaignSave();
            arenaSave = resetArenaSave();
            selectedCampaignLevel = 0;
            applyAudioSettings();
            closeModal();
            openMenuScreen('root');
          },
          onCancel: closeModal,
        });
        break;

      case 'pause_resume':
        clearInputQueues();
        state.phase = 'world';
        break;
      case 'pause_sound': {
        const next = !(settings.musicOn || settings.sfxOn);
        settings.musicOn = next;
        settings.sfxOn = next;
        if (next && !settings.musicVol) settings.musicVol = 50;
        if (next && !settings.sfxVol) settings.sfxVol = 70;
        saveSettings(settings);
        applyAudioSettings();
        openMenuScreen('pause', id);
        break;
      }
      case 'pause_help':
        openModal({
          badgeFrame: 0,
          text: `${font.helpText || SHELL_STRINGS.vi.controlsHint}\n\n\`2~Phím web:\n\`0~Di chuyển: Mũi tên / WASD\nLướt nhanh: Nhấn đúp hướng\nBắn chính: Enter / Space / 5\nBắn phụ: * / F / Shift\nTương tác: 0 / C · Túi đồ: # / Tab`,
          footerLabel: 'Đóng',
          onConfirm: closeModal,
        });
        break;
      case 'pause_quit':
        openModal({
          badgeFrame: 0,
          align: 2,
          text: font.tSub(24) || 'Thoát về menu?',
          footerLabel: 'Thoát',
          showCancel: true,
          onConfirm() {
            closeModal();
            if (mpClient.isRoomActive()) {
              if (mpClient.role === 'host') mpClient.returnToLobby();
              else mpClient.leaveRoom();
            }
            state.world = null;
            isMpGuest = false;
            remoteInputs.clear();
            openMenuScreen('root');
            playTrackForPhase('menu');
          },
          onCancel: closeModal,
        });
        break;
    }
  }

  function handleMenuBack() {
    audio.playSfx('menu_move');
    if (state.menu.screenId === 'workshop') {
      if (state.menu.shopContext === 'between_levels') launchCampaignLevel(campaignSave.curLevel);
      else if (state.menu.shopContext === 'in_level' || state.menu.shopContext === 'arena_in_level') closeInLevelShop();
      else openMenuScreen('play', 'shop');
      return;
    }
    if (state.menu.screenId === 'credits') {
      openMenuScreen('root', 'credits');
      return;
    }
    if (state.menu.screenId === 'pause') {
      clearInputQueues();
      state.phase = 'world';
      return;
    }
    if (state.menu.canGoBack) {
      openMenuScreen('root', state.menu.screenId === 'play' ? 'play' : state.menu.screenId === 'multiplayer' ? 'multiplayer' : 'settings');
    }
  }

  // Launchers: Campaign, Skirmish, Online Multiplayer
  async function launchCampaignLevel(levelIdx) {
    isMpGuest = false;
    remoteInputs.clear();
    clearInputQueues();
    const clamped = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS - 1, levelIdx));
    campaignSave.curLevel = clamped;
    selectedCampaignLevel = clamped;
    saveCampaignSave(campaignSave);

    const bytes = await assets.loadMapBytes(`campaign/map${clamped}.map`);
    const parsedMap = parseMapBinary(bytes, { campaignIndex: clamped });

    state.world = new PipyakiWorld(parsedMap, {
      isCampaign: true,
      cutsceneAutoPlay: clamped === 0,
      friendlyFire: false,
      weatherEnabled: settings.weather,
      bloodEnabled: settings.blood,
      nickname: settings.nickname,
      campaignSave,
      onSfx: (name) => audio.playSfx(name),
      onShowText(hintIdx) {
        if (!settings.tips) return;
        // Port of fb.java:9961 (Vietnamese lang.txt offset +70 = weapon select '#' hint on map2, +71 on map7)
        const msg = font.tSub(70 + (hintIdx || 0)) || font.tSub(49);
        if (msg) {
          openModal({ badgeKind: 'pipyaka', text: msg, footerLabel: 'Tiếp tục', onConfirm: closeModal });
        }
      },
      onOpenShop(actor) {
        clearInputQueues();
        if (actor) {
          syncPlayerToStore(actor, campaignSave);
          saveCampaignSave(campaignSave);
        }
        state.menu.shopContext = 'in_level';
        audio.playSfx('menu_ok');
        openMenuScreen('workshop');
      },
      onCampaignEnd(victory, stats) {
        handleCampaignEnd(clamped, victory, stats);
      },
    });

    state.progress = campaignSave;
    state.phase = 'world';
    playTrackForPhase(parsedMap.musicTrack === 1 ? 'game1' : 'game0');

    const story = (assets.campaignLangs[clamped] || '').split(';')[0].trim();
    if (story) {
      openModal({
        badgeKind: 'pipyaka',
        text: clamped === 0
          ? `\`2~Mở đầu — Cốt truyện\n\n\`0~${story}`
          : `\`2~Màn ${clamped}/${TOTAL_CAMPAIGN_LEVELS - 1}\n\n\`0~${story}`,
        footerLabel: 'Chiến đấu!',
        onConfirm: closeModal,
      });
    }
  }

  function handleCampaignEnd(levelIdx, victory, stats) {
    // Port of fb.java:1521-1529: completing/skipping map0 intro cutscene enters map1 immediately
    if (levelIdx === 0 && victory) {
      campaignSave.unlockedLevel = Math.max(campaignSave.unlockedLevel, 1);
      campaignSave.curLevel = 1;
      selectedCampaignLevel = 1;
      saveCampaignSave(campaignSave);
      launchCampaignLevel(1);
      return;
    }
    const p = stats?.player;
    // Port of fb.java:1914-1919 & fb.r() (sim already awards stats.bonusCoins to player.coins in finishCampaignVictory)
    const bonusCoins = victory ? (stats.bonusCoins || 0) : 0;
    const bonusPct = victory ? (stats.bonusPercent || ((p?.skills?.[1] || 0) * 10 + 10)) : 0;
    if (victory && p) {
      syncPlayerToStore(p, campaignSave);
      campaignSave.score += (stats.kills || 0) * 50 + 200;
      const next = Math.min(TOTAL_CAMPAIGN_LEVELS - 1, levelIdx + 1);
      campaignSave.unlockedLevel = Math.max(campaignSave.unlockedLevel, next);
      campaignSave.curLevel = levelIdx + 1 < TOTAL_CAMPAIGN_LEVELS ? levelIdx + 1 : 0;
      selectedCampaignLevel = campaignSave.curLevel;
      saveCampaignSave(campaignSave);
    }

    const totalEnemies = stats.totalEnemies ?? stats.kills ?? 0;
    const secretsTotal = stats.secretsTotal ?? 0;
    const secretsFound = stats.secretsFound ?? stats.itemsPicked ?? 0;
    const killsLine = totalEnemies > 0 ? `${stats.kills}/${totalEnemies}` : `${stats.kills}`;
    const itemsLine = secretsTotal > 0 ? `${secretsFound}/${secretsTotal}` : `${stats.itemsPicked}`;
    let completionPct = 100;
    if (totalEnemies > 0 && secretsTotal > 0) {
      completionPct = Math.min(100, Math.round(((stats.kills * 100) / totalEnemies + (secretsFound * 100) / secretsTotal) / 2));
    } else if (totalEnemies > 0) {
      completionPct = Math.min(100, Math.round((stats.kills * 100) / totalEnemies));
    } else if (secretsTotal > 0) {
      completionPct = Math.min(100, Math.round((secretsFound * 100) / secretsTotal));
    }

    const totalCoinsDisplay = p ? p.coins : (stats.totalCoins || 0);
    const victoryLines = [
      `\`2~${levelIdx + 1 >= TOTAL_CAMPAIGN_LEVELS ? (font.tSub(22) || 'Bạn đã hoàn thành chiến dịch!') : (font.tSub(21) || 'Bạn đã chiến thắng!')}`,
      '',
      `\`0~${font.tSub(40) || 'Cấp độ'} ${levelIdx}:`,
      `${font.tSub(41) || 'Tiêu diệt:'} ${killsLine}`,
      `${font.tSub(42) || 'Các mục:'} ${itemsLine}`,
    ];
    if (stats.coinsEarned > 0) {
      victoryLines.push(`${font.tSub(43) || 'Tiền thưởng:'} ${stats.coinsEarned} xu`);
    }
    if (bonusCoins > 0) {
      victoryLines.push(`${font.tSub(44) || 'Thêm tiền:'} (${bonusPct}%): +${bonusCoins} xu`);
    }
    victoryLines.push(
      `${font.tSub(45) || 'Tổng số tiền:'} ${totalCoinsDisplay} xu`,
      `${font.tSub(46) || 'Thời gian chơi:'} ${formatElapsedHMS(stats.elapsedSec)}`,
      `${font.tSub(47) || 'Hoàn thành:'} ${completionPct}%`
    );

    const defeatTip = font.tSub(50 + Math.floor(Math.random() * 7)) || '';
    const defeatLines = [
      `\`2~${font.tSub(23) || 'Bạn đã thua!'}`,
      '',
      ...(defeatTip ? [`\`0~${defeatTip}`, ''] : []),
      `\`0~${font.tSub(41) || 'Tiêu diệt:'} ${killsLine}`,
      `${font.tSub(46) || 'Thời gian chơi:'} ${formatElapsedHMS(stats.elapsedSec)}`,
    ];

    openModal({
      badgeKind: 'big',
      badgeFrame: victory ? 3 : 1,
      align: 2,
      text: (victory ? victoryLines : defeatLines).join('\n'),
      footerLabel: victory ? (levelIdx + 1 < TOTAL_CAMPAIGN_LEVELS ? 'Cửa hàng →' : 'Menu') : 'Chơi lại',
      showCancel: true,
      onConfirm() {
        closeModal();
        if (victory) {
          if (levelIdx + 1 < TOTAL_CAMPAIGN_LEVELS) {
            state.menu.shopContext = 'between_levels';
            openMenuScreen('workshop');
          } else {
            state.world = null;
            openMenuScreen('root');
            playTrackForPhase('menu');
          }
        } else {
          launchCampaignLevel(levelIdx);
        }
      },
      onCancel() {
        closeModal();
        state.world = null;
        openMenuScreen('root');
        playTrackForPhase('menu');
      },
    });
  }

  function openArenaShopForActor(actor) {
    if (!actor || isMpGuest) return;
    clearInputQueues();
    syncPlayerToStore(actor, arenaSave);
    saveArenaSave(arenaSave);
    state.menu.shopContext = 'arena_in_level';
    audio.playSfx('menu_ok');
    openMenuScreen('workshop');
  }

  async function startSingleSkirmish(cfg) {
    isMpGuest = false;
    remoteInputs.clear();
    clearInputQueues();
    const bytes = await assets.loadMapBytes(`${cfg.mapName}.map`);
    const parsedMap = parseMapBinary(bytes, { sheets: assets.sheets });
    state.world = new PipyakiWorld(parsedMap, {
      isCampaign: false,
      mode: cfg.mode,
      scoreLimit: cfg.scoreLimit || 10,
      friendlyFire: settings.friendlyFire,
      weatherEnabled: settings.weather,
      bloodEnabled: settings.blood,
      nickname: settings.nickname,
      arenaSave,
      botCount: cfg.botCount,
      botDifficulty: cfg.botDifficulty,
      teamColor: settings.teamColor || 0,
      onSfx: (name) => audio.playSfx(name),
      onOpenShop: (actor) => openArenaShopForActor(actor),
    });
    state.progress = { knownWeapons: new Array(14).fill(true), knownItems: new Array(6).fill(true) };
    state.phase = 'world';
    playTrackForPhase(parsedMap.musicTrack === 1 ? 'game1' : 'game0');
  }

  async function startMultiplayerMatch(matchConfig) {
    remoteInputs.clear();
    clearInputQueues();
    lastGuestInputSig = '';
    lastGuestInputAt = 0;
    isMpGuest = mpClient.role === 'guest';
    const localId = mpClient.getLocalActorId();
    const bytes = await assets.loadMapBytes(`${matchConfig.mapName}.map`);
    const parsedMap = parseMapBinary(bytes, { sheets: assets.sheets });
    const humanRoster = (matchConfig.players || []).map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isLocal: p.id === localId,
    }));

    state.world = new PipyakiWorld(parsedMap, {
      isCampaign: false,
      mode: matchConfig.mode,
      scoreLimit: matchConfig.scoreLimit || 10,
      friendlyFire: Boolean(matchConfig.friendlyFire),
      weatherEnabled: settings.weather,
      bloodEnabled: settings.blood,
      nickname: mpClient.getMyPlayer()?.name || settings.nickname,
      arenaSave,
      botCount: matchConfig.botCount ?? 0,
      botDifficulty: matchConfig.botDifficulty ?? 1,
      humanRoster,
      onSfx: (name) => audio.playSfx(name),
      onOpenShop: (actor) => {
        // Allow solo Host (no remote humans) to use arena shop without stalling remote guests
        if (!isMpGuest && (matchConfig.players?.length || 0) <= 1) {
          openArenaShopForActor(actor);
        }
      },
    });
    state.progress = { knownWeapons: new Array(14).fill(true), knownItems: new Array(6).fill(true) };
    state.phase = 'world';
    playTrackForPhase(parsedMap.musicTrack === 1 ? 'game1' : 'game0');
  }

  function showArenaResultModal(world) {
    if (world.modal) return;
    if (!isMpGuest && world.player) {
      syncPlayerToStore(world.player, arenaSave);
      saveArenaSave(arenaSave);
    }
    let headline = 'Trận đấu kết thúc!';
    if (world.mode === 0) {
      const winner = world.actors.find((a) => a.id === world.winnerTeam);
      headline = winner ? `${winner.name} thắng Tử chiến!` : headline;
    } else {
      headline = world.winnerTeam === 0 ? 'Đội Xanh chiến thắng!' : 'Đội Đỏ chiến thắng!';
    }
    const rows = [...world.actors]
      .filter((a) => a.isPlayerOrBot)
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
      .map((a) => `${a.name}: ${a.kills}K / ${a.deaths}D`)
      .join('\n');

    openModal({
      badgeKind: 'big',
      badgeFrame: 3,
      align: 2,
      text: `\`2~${headline}\n\n\`0~${rows}`,
      footerLabel: mpClient.isRoomActive() ? 'Về phòng MP' : 'Menu',
      onConfirm() {
        closeModal();
        state.world = null;
        isMpGuest = false;
        openMenuScreen('root');
        playTrackForPhase('menu');
        if (mpClient.isRoomActive()) {
          if (mpClient.role === 'host') mpClient.returnToLobby();
          mpUi?.openLobby();
        }
      },
    });
  }

  // Quick Weapon Selector (# key) helpers (qb.java:567-708, 3944-3986)
  // Valid slots: 0..13 (weapons) + 14..18 (usable items); slot 19 (Easter Egg) is display-only (qb.java:3968)
  function updateQuickCursorTarget() {
    const startX = Math.round((VIEW_W - 160) / 2) + Math.floor((160 - 44 * 3) / 2) + 1;
    const startY = Math.round((VIEW_H - 160) / 2) + Math.floor((160 - 44 * 3) / 2) + 1;
    const slot = (state.menu.quickSelected ?? 0) % 9;
    state.menu.quickCurPos = {
      x: startX + (slot % 3) * 42,
      y: startY + Math.floor(slot / 3) * 42,
    };
  }

  function openQuickSelect() {
    if (!state.world || state.world.finished) return;
    clearInputQueues();
    state.phase = 'menu';
    state.menu.mode = 'quick_select';
    state.menu.screenId = 'quick_select';
    state.menu.modal = null;
    const p = state.world.player;
    if (p && state.progress) {
      if (Array.isArray(state.progress.knownWeapons)) {
        for (let i = 0; i < 14; i++) {
          if ((p.weapons[i] ?? 0) !== 0) state.progress.knownWeapons[i] = true;
        }
      }
      if (Array.isArray(state.progress.knownItems)) {
        for (let i = 0; i < 6; i++) {
          if ((p.items[i] ?? 0) > 0) state.progress.knownItems[i] = true;
        }
      }
    }
    const curId = Math.max(0, Math.min(19, p?.primaryWeapon ?? 0));
    state.menu.quickPage = Math.floor(curId / 9);
    state.menu.quickSelected = curId;
    updateQuickCursorTarget();
  }

  function handleQuickSelectCmd(cmd) {
    let sel = state.menu.quickSelected ?? 0;
    let page = Math.floor(sel / 9);
    const localSlot = sel % 9;
    const col = localSlot % 3;
    const row = Math.floor(localSlot / 3);

    if (cmd === 'left') {
      if (col > 0) {
        sel -= 1;
      } else {
        // Cross cleanly to previous page right column (or last valid slot on page 2)
        const prevPage = (page + 2) % 3;
        sel = Math.min(19, prevPage * 9 + row * 3 + 2);
      }
    } else if (cmd === 'right') {
      if (col < 2 && sel + 1 < 20) {
        sel += 1;
      } else {
        // Cross cleanly to next page left column
        const nextPage = (page + 1) % 3;
        sel = Math.min(19, nextPage * 9 + row * 3);
        if (nextPage === 2) sel = 18;
      }
    } else if (cmd === 'up') {
      if (page === 2) {
        sel = sel === 18 ? 19 : 18;
      } else {
        sel = row === 0 ? page * 9 + 6 + col : sel - 3;
      }
    } else if (cmd === 'down') {
      if (page === 2) {
        sel = sel === 18 ? 19 : 18;
      } else {
        sel = row === 2 ? page * 9 + col : sel + 3;
      }
    } else if (cmd === 'page') {
      page = (page + 1) % 3;
      sel = page * 9;
    } else if (cmd === 'primary') {
      const p = state.world?.player;
      if (!p) {
        state.phase = 'world';
        return;
      }
      if (sel < 14) {
        if ((p.weapons[sel] ?? 0) !== 0) {
          p.primaryWeapon = sel;
          if (state.world.isCampaign) {
            campaignSave.primary = sel;
            saveCampaignSave(campaignSave);
          }
          if (isMpGuest) mpClient.sendInput({ selectPrimary: sel });
          audio.playSfx('menu_ok');
          state.phase = 'world';
        } else {
          audio.playSfx('denied');
        }
      } else if (sel >= 14 && sel < 19) {
        const itemIdx = sel - 14;
        const count = p.items[itemIdx] ?? 0;
        // Port of gb.java:1053: Banana (itemIdx === 0) cannot be eaten when already at full HP
        if (count <= 0 || (itemIdx === 0 && p.hp >= p.maxHp)) {
          audio.playSfx('denied');
        } else {
          queuedCmds.push({ type: 'useItem', itemIdx });
          audio.playSfx('pickup');
          state.phase = 'world';
        }
      } else {
        // Port of qb.java:3968: Easter Egg (itemIdx === 5 / sel === 19) is passive extra life
        audio.playSfx('denied');
      }
      return;
    } else if (cmd === 'secondary') {
      const p = state.world?.player;
      if (!p) {
        state.phase = 'world';
        return;
      }
      // Port of qb.java:3947-3981: cannot assign Easter Egg (19) or empty (count === 0) slot as secondary
      if (sel >= 19) {
        audio.playSfx('denied');
        return;
      }
      const count = sel < 14 ? (p.weapons[sel] ?? 0) : (p.items[sel - 14] ?? 0);
      if (count === 0) {
        audio.playSfx('denied');
        return;
      }
      p.secondaryWeapon = sel;
      if (state.world.isCampaign) {
        campaignSave.secondary = sel;
        saveCampaignSave(campaignSave);
      }
      if (isMpGuest) mpClient.sendInput({ selectSecondary: sel });
      audio.playSfx('menu_ok');
      state.phase = 'world';
      return;
    } else if (cmd === 'close') {
      state.phase = 'world';
      return;
    }
    sel = Math.max(0, Math.min(19, sel));
    state.menu.quickPage = Math.floor(sel / 9);
    state.menu.quickSelected = sel;
    updateQuickCursorTarget();
    audio.playSfx('menu_move');
  }

  // Input Event Wiring
  function mapKeyDirection(code) {
    if (code === 'ArrowDown' || code === 'KeyS' || code === 'Numpad2') return 0;
    if (code === 'ArrowLeft' || code === 'KeyA' || code === 'Numpad4') return 1;
    if (code === 'ArrowUp' || code === 'KeyW' || code === 'Numpad8') return 2;
    if (code === 'ArrowRight' || code === 'KeyD' || code === 'Numpad6') return 3;
    return -1;
  }

  function pushHeldDir(code, dir) {
    const idx = heldDirStack.findIndex((e) => e.code === code);
    if (idx !== -1) heldDirStack.splice(idx, 1);
    heldDirStack.push({ code, dir });
  }

  function removeHeldDir(code) {
    const idx = heldDirStack.findIndex((e) => e.code === code);
    if (idx !== -1) heldDirStack.splice(idx, 1);
  }

  function shouldIgnoreTarget(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  }

  window.addEventListener('keydown', (e) => {
    if (mpUi?.isOpen?.()) {
      if (e.code === 'Escape') {
        e.preventDefault();
        mpUi.closeLobby();
      }
      return;
    }
    if (shouldIgnoreTarget(e)) return;
    audio.unlock();

    const code = e.code;
    const key = e.key;
    const isGameKey =
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Tab', 'Backspace', 'Escape', 'PageUp', 'PageDown'].includes(code) ||
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Numpad0', 'Numpad2', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad8', 'NumpadMultiply'].includes(code) ||
      key === '*' || key === '#';
    if (isGameKey) e.preventDefault();

    const activeModal = state.phase === 'world' ? state.world?.modal : state.menu.modal;
    if (e.repeat) {
      if (state.phase === 'menu' || activeModal) {
        // Allow held scrolling inside modals & menu navigation
      } else {
        return;
      }
    }

    heldKeys.add(code);
    const heldDir = mapKeyDirection(code);
    if (heldDir !== -1 && !e.repeat) {
      pushHeldDir(code, heldDir);
    }

    // Intro keys
    if (state.phase === 'intro') {
      if (!state.intro.soundAnswered) {
        if (code === 'KeyE' || code === 'Escape' || code === 'Digit0' || code === 'KeyN') {
          settings.musicOn = false;
          settings.sfxOn = false;
          saveSettings(settings);
          applyAudioSettings();
          state.intro.soundAnswered = true;
          state.intro.leaving = true;
        } else if (code === 'Enter' || code === 'Space' || code === 'KeyQ' || code === 'Digit5' || code === 'Digit1' || code === 'KeyY') {
          settings.musicOn = true;
          settings.sfxOn = true;
          if (!settings.musicVol) settings.musicVol = 50;
          if (!settings.sfxVol) settings.sfxVol = 70;
          saveSettings(settings);
          applyAudioSettings();
          state.intro.soundAnswered = true;
          playTrackForPhase('menu');
        }
      } else if (code === 'Enter' || code === 'Space' || code === 'Escape' || code === 'KeyE') {
        state.intro.leaving = true;
      }
      return;
    }

    // Active modal anywhere (Menu or World)
    if (activeModal) {
      if (code === 'ArrowUp' || code === 'KeyW') activeModal.scrollY = Math.max(0, activeModal.scrollY - 18);
      else if (code === 'ArrowDown' || code === 'KeyS') activeModal.scrollY = Math.min(activeModal.maxScroll || 0, activeModal.scrollY + 18);
      else if (code === 'PageUp') activeModal.scrollY = Math.max(0, activeModal.scrollY - 72);
      else if (code === 'PageDown') activeModal.scrollY = Math.min(activeModal.maxScroll || 0, activeModal.scrollY + 72);
      else if (!e.repeat && (code === 'Enter' || code === 'Space' || code === 'KeyQ' || code === 'Digit5')) activeModal.onConfirm?.();
      else if (!e.repeat && (code === 'Escape' || code === 'KeyE' || code === 'Backspace')) activeModal.onCancel?.();
      return;
    }

    // Quick Weapon Grid (#)
    if (state.phase === 'menu' && state.menu.mode === 'quick_select') {
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'Numpad4') handleQuickSelectCmd('left');
      else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Numpad6') handleQuickSelectCmd('right');
      else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Numpad8') handleQuickSelectCmd('up');
      else if (code === 'ArrowDown' || code === 'KeyS' || code === 'Numpad2') handleQuickSelectCmd('down');
      else if (!e.repeat && (key === '#' || code === 'Tab' || code === 'Digit3')) handleQuickSelectCmd('page');
      else if (!e.repeat && (code === 'Enter' || code === 'Space' || code === 'Digit5' || code === 'Numpad5' || code === 'KeyQ')) handleQuickSelectCmd('primary');
      else if (!e.repeat && (key === '*' || code === 'KeyF' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'NumpadMultiply')) handleQuickSelectCmd('secondary');
      else if (!e.repeat && (code === 'Escape' || code === 'KeyE' || code === 'Backspace')) handleQuickSelectCmd('close');
      return;
    }

    // Menu / Workshop / Credits / Pause
    if (state.phase === 'menu') {
      if (state.menu.mode === 'credits') {
        if (code === 'ArrowDown' || code === 'KeyS') { state.menu.creditsY -= 12; return; }
        if (code === 'ArrowUp' || code === 'KeyW') { state.menu.creditsY = Math.min(VIEW_H - 30, state.menu.creditsY + 12); return; }
        if (!e.repeat && (code === 'Escape' || code === 'KeyE' || code === 'Enter' || code === 'Space' || code === 'Backspace')) handleMenuBack();
        return;
      }
      const id = state.menu.selectedId;
      const node = state.menu.nodes.find((n) => n.id === id);
      if (node?.cyclable && (code === 'ArrowLeft' || code === 'KeyA' || code === 'Numpad4')) { handleMenuCycle(-1); return; }
      if (node?.cyclable && (code === 'ArrowRight' || code === 'KeyD' || code === 'Numpad6')) { handleMenuCycle(1); return; }

      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'Numpad4') moveMenuSelection(-1, 0);
      else if (code === 'ArrowRight' || code === 'KeyD' || code === 'Numpad6') moveMenuSelection(1, 0);
      else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Numpad8') moveMenuSelection(0, -1);
      else if (code === 'ArrowDown' || code === 'KeyS' || code === 'Numpad2') moveMenuSelection(0, 1);
      else if (!e.repeat && (code === 'Enter' || code === 'Space' || code === 'Digit5' || code === 'Numpad5' || code === 'KeyQ')) handleMenuConfirm();
      else if (!e.repeat && (code === 'Escape' || code === 'KeyE' || code === 'Backspace')) handleMenuBack();
      return;
    }

    // Gameplay inputs
    if (state.phase === 'world' && state.world) {
      if (state.world.specialCutscene && state.world.isCampaign) {
        if (['Enter', 'Space', 'Digit5', 'Numpad5', 'Digit0', 'Numpad0', 'KeyC', 'Escape', 'KeyQ', 'KeyE', 'Backspace'].includes(code)) {
          queuedCmds.push({ type: 'skipCutscene' });
        }
        return;
      }
      if (heldDir !== -1 && !e.repeat) {
        const now = performance.now();
        const prev = lastTapTime.get(heldDir) || 0;
        if (now - prev < 260) {
          pendingDashDir = heldDir;
          lastTapTime.delete(heldDir);
        } else {
          lastTapTime.set(heldDir, now);
        }
      }
      if (code === 'Enter' || code === 'Space' || code === 'Digit5' || code === 'Numpad5') {
        queuedCmds.push({ type: 'firePrimary' });
      } else if (key === '*' || code === 'KeyF' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'NumpadMultiply') {
        queuedCmds.push({ type: 'fireSecondary' });
      } else if (code === 'Digit0' || code === 'Numpad0' || code === 'KeyC') {
        queuedCmds.push({ type: 'interact' });
      } else if (key === '#' || code === 'Tab' || code === 'Digit3') {
        openQuickSelect();
      } else if (code === 'Digit9') {
        state.world.showLeaderboard = !state.world.showLeaderboard;
      } else if (code === 'KeyE' || code === 'Escape' || code === 'KeyQ' || code === 'Backspace') {
        openMenuScreen('pause');
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.code);
    removeHeldDir(e.code);
  });

  window.addEventListener('blur', clearInputQueues);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInputQueues();
      audio.pause();
    } else {
      audio.resume();
    }
  });

  window.addEventListener('beforeunload', () => {
    if (mpClient.isRoomActive()) mpClient.leaveRoom();
  });

  // Mouse wheel scrolling for active modals & credits
  canvas.addEventListener('wheel', (e) => {
    const activeModal = state.phase === 'world' ? state.world?.modal : state.menu.modal;
    if (activeModal && (activeModal.maxScroll || 0) > 0) {
      e.preventDefault();
      activeModal.scrollY = Math.max(0, Math.min(activeModal.maxScroll, activeModal.scrollY + Math.sign(e.deltaY) * 24));
    } else if (state.phase === 'menu' && state.menu.mode === 'credits') {
      e.preventDefault();
      state.menu.creditsY = Math.max(-(state.menu.creditsHeight || 240), Math.min(VIEW_H - 30, state.menu.creditsY - Math.sign(e.deltaY) * 20));
    }
  }, { passive: false });

  // Prevent context menu on canvas so right-click can assign secondary weapon in Quick Select
  canvas.addEventListener('contextmenu', (e) => {
    if (state.phase === 'menu' && state.menu.mode === 'quick_select') {
      e.preventDefault();
    }
  });

  // Canvas Pointer / Touch handler (maps viewport client coords cleanly to 240x320 logical coords)
  canvas.addEventListener('pointerdown', (e) => {
    if (mpUi?.isOpen?.()) return;
    audio.unlock();
    const rect = canvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const ly = ((e.clientY - rect.top) / rect.height) * VIEW_H;

    if (state.phase === 'intro') {
      if (!state.intro.soundAnswered) {
        if (lx > VIEW_W - 70 && ly > VIEW_H - 44) {
          settings.musicOn = false;
          settings.sfxOn = false;
          saveSettings(settings);
          applyAudioSettings();
          state.intro.soundAnswered = true;
          state.intro.leaving = true;
        } else {
          settings.musicOn = true;
          settings.sfxOn = true;
          if (!settings.musicVol) settings.musicVol = 50;
          if (!settings.sfxVol) settings.sfxVol = 70;
          saveSettings(settings);
          applyAudioSettings();
          state.intro.soundAnswered = true;
          playTrackForPhase('menu');
        }
      } else {
        state.intro.leaving = true;
      }
      return;
    }

    const activeModal = state.phase === 'world' ? state.world?.modal : state.menu.modal;
    if (activeModal) {
      if (ly > VIEW_H - 34) {
        if (lx < 52) { activeModal.onConfirm?.(); return; }
        if (lx > VIEW_W - 52) { activeModal.onCancel?.(); return; }
        if ((activeModal.maxScroll || 0) > 0) {
          if (lx < VIEW_W / 2) activeModal.scrollY = Math.max(0, activeModal.scrollY - 36);
          else activeModal.scrollY = Math.min(activeModal.maxScroll, activeModal.scrollY + 36);
          return;
        }
      }
      activeModal.onConfirm?.();
      return;
    }

    if (state.phase === 'menu') {
      if (state.menu.mode === 'credits') {
        handleMenuBack();
        return;
      }
      if (state.menu.mode === 'quick_select') {
        if (lx < 40 && ly > VIEW_H - 34) { handleQuickSelectCmd('primary'); return; }
        if (lx > VIEW_W - 40 && ly > VIEW_H - 34) { handleQuickSelectCmd('close'); return; }
        const boxW = 160;
        const boxH = 160;
        const bx = Math.round((VIEW_W - boxW) / 2);
        const by = Math.round((VIEW_H - boxH) / 2);
        // Click page indicator dots at bottom of fragswin box to flip pages
        if (lx >= bx && lx <= bx + boxW && ly >= by + boxH - 22 && ly <= by + boxH + 4) {
          handleQuickSelectCmd('page');
          return;
        }
        const startX = bx + Math.floor((boxW - 44 * 3) / 2) + 1;
        const startY = by + Math.floor((boxH - 44 * 3) / 2) + 1;
        const col = Math.floor((lx - startX) / 42);
        const row = Math.floor((ly - startY) / 42);
        if (col >= 0 && col < 3 && row >= 0 && row < 3) {
          const hitId = (state.menu.quickPage || 0) * 9 + row * 3 + col;
          if (hitId < 20) {
            const assignSec = e.button === 2 || e.shiftKey;
            if (assignSec) {
              state.menu.quickSelected = hitId;
              updateQuickCursorTarget();
              handleQuickSelectCmd('secondary');
            } else if (state.menu.quickSelected === hitId) {
              handleQuickSelectCmd('primary');
            } else {
              state.menu.quickSelected = hitId;
              updateQuickCursorTarget();
              audio.playSfx('menu_move');
            }
          }
        }
        return;
      }

      if (ly > VIEW_H - 34) {
        if (lx < 48) { handleMenuConfirm(); return; }
        if (lx > VIEW_W - 48 && state.menu.canGoBack) { handleMenuBack(); return; }
      }

      // Click left/right cycle arrows next to currently selected cyclable node (rc.java:262-286)
      const selNode = state.menu.nodes.find((n) => n.id === state.menu.selectedId);
      if (selNode?.visible && selNode.cyclable) {
        const scx = selNode.fx + state.menu.camX;
        const scy = selNode.fy + state.menu.camY;
        if (Math.abs(ly - scy) <= 24) {
          if (lx >= scx - 64 && lx < scx - 28) { handleMenuCycle(-1); return; }
          if (lx > scx + 28 && lx <= scx + 64) { handleMenuCycle(1); return; }
        }
      }

      for (const node of state.menu.nodes) {
        if (!node.visible) continue;
        const cx = node.fx + state.menu.camX;
        const cy = node.fy + state.menu.camY;
        if (Math.abs(lx - cx) <= 30 && Math.abs(ly - cy) <= 30) {
          if (state.menu.selectedId === node.id) handleMenuConfirm();
          else {
            state.menu.selectedId = node.id;
            audio.playSfx('menu_move');
          }
          return;
        }
      }
      return;
    }

    if (state.phase === 'world' && state.world) {
      if (state.world.specialCutscene && state.world.isCampaign) {
        queuedCmds.push({ type: 'skipCutscene' });
        return;
      }
      if (ly > VIEW_H - 34) {
        if (lx < 28) openMenuScreen('pause');
        else if (lx > VIEW_W - 48) openQuickSelect();
        else queuedCmds.push({ type: 'firePrimary' });
      } else if (lx > VIEW_W - 48 && ly > VIEW_H - 54) {
        queuedCmds.push({ type: 'fireSecondary' });
      } else if (lx >= 56 && lx <= VIEW_W - 56 && ly >= VIEW_H - 46) {
        queuedCmds.push({ type: 'interact' });
      }
    }
  });

  // Wire Floating Toolbar Controls
  btnSound?.addEventListener('click', () => {
    audio.unlock();
    const next = !(settings.musicOn || settings.sfxOn);
    settings.musicOn = next;
    settings.sfxOn = next;
    if (next && !settings.musicVol) settings.musicVol = 50;
    if (next && !settings.sfxVol) settings.sfxVol = 70;
    saveSettings(settings);
    applyAudioSettings();
  });

  btnLang?.addEventListener('click', () => {
    settings.lang = settings.lang === 'en' ? 'vi' : 'en';
    saveSettings(settings);
    syncToolbarText();
    if (mpClient.isRoomActive()) mpClient.emitLobby();
  });

  btnFullscreen?.addEventListener('click', () => {
    const el = document.getElementById('viewport-stage');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el?.requestFullscreen?.().catch(() => {});
  });

  btnMpLobby?.addEventListener('click', () => {
    mpUi?.openLobby();
  });

  // Fixed-Timestep 25 Hz (40ms) Simulation Tick
  function stepIntro() {
    const intro = state.intro;
    intro.tick++;
    intro.w -= 0.8;
    for (const item of intro.items) {
      if (item.type === 3) {
        item.animTick = (item.animTick || 0) + 1;
        item.y += 0.6;
        item.x += Math.sin(intro.tick * 0.1 + item.variant) * 0.7;
        if (item.y > VIEW_H) { item.y = -20; item.x = Math.random() * VIEW_W; }
      } else if (item.type === 4) {
        item.animTick = (item.animTick || 0) + 1;
      }
    }

    if (intro.leaving) {
      intro.x -= 280;
      if (intro.x < -2800) {
        openMenuScreen('root');
        if (settings.musicOn) playTrackForPhase('menu');
      }
      return;
    }

    if (intro.Q < 240) intro.Q += 2;
    if (intro.phase === 1 && intro.tick > 18) intro.phase = 2;
    if (intro.phase >= 2) {
      let allLanded = true;
      for (const L of intro.letters) {
        if (L.landed) continue;
        allLanded = false;
        L.vy = Math.min(480, L.vy + 75);
        L.y += L.vy;
        if (L.y >= L.targetY) {
          L.y = L.targetY;
          if (Math.abs(L.vy) > 120) L.vy = -Math.floor(L.vy * 0.35);
          else { L.vy = 0; L.landed = true; }
        }
      }
      if (intro.phase === 2 && allLanded) intro.phase = 3;
    }
    if (intro.phase >= 3) {
      intro.U = (intro.U + 1) % 27;
      if (intro.S > 96) intro.S -= 3.5;
      else if (intro.phase < 7) intro.phase = 7;
    }
    if (intro.phase >= 7) {
      intro.bloodFrame = Math.min(8, intro.bloodFrame + 1);
      if (intro.soundAnswered && intro.tick > 210) intro.leaving = true;
    }
  }

  function stepMenu() {
    const m = state.menu;
    if (m.coinDeltaTimer > 0) m.coinDeltaTimer--;
    if (m.mode === 'credits') {
      m.creditsY -= 1.2;
      if (m.creditsY < -(m.creditsHeight || 240)) m.creditsY = VIEW_H - 30;
      return;
    }
    const sel = m.nodes.find((n) => n.id === m.selectedId);
    if (sel) {
      m.targetCamX = Math.round(VIEW_W / 2 - sel.fx);
      m.targetCamY = Math.round((VIEW_H - 28) / 2 - sel.fy);
      m.camX += (m.targetCamX - m.camX) * 0.28;
      m.camY += (m.targetCamY - m.camY) * 0.28;
    }
  }

  function readLocalInputPacket() {
    // Most-recently-pressed direction wins immediately (prevents heldKeys Set order lockup on turn/reversal)
    const moveDir = heldDirStack.length > 0 ? heldDirStack[heldDirStack.length - 1].dir : -1;
    let firePrimary = false;
    let fireSecondary = false;
    let interact = false;
    let skipCutscene = false;
    let useItem = -1;
    for (const cmd of queuedCmds) {
      if (cmd.type === 'firePrimary') firePrimary = true;
      else if (cmd.type === 'fireSecondary') fireSecondary = true;
      else if (cmd.type === 'interact') interact = true;
      else if (cmd.type === 'skipCutscene') skipCutscene = true;
      else if (cmd.type === 'useItem') useItem = cmd.itemIdx;
    }
    queuedCmds.length = 0;
    const dashDir = pendingDashDir;
    pendingDashDir = -1;
    const pkt = { moveDir, firePrimary, fireSecondary, interact, skipCutscene, dashDir };
    if (useItem !== -1) pkt.useItem = useItem;
    return pkt;
  }

  function onStepSimulation() {
    state.tick++;
    if (!loaded || state.phase === 'loading') return;
    if (state.phase === 'intro') {
      stepIntro();
    } else if (state.phase === 'menu') {
      stepMenu();
    } else if (state.phase === 'world' && state.world) {
      const world = state.world;
      const localInput = readLocalInputPacket();
      if (isMpGuest) {
        const hasEdge = localInput.firePrimary || localInput.fireSecondary || localInput.interact || localInput.dashDir !== -1 || localInput.useItem !== undefined;
        const sig = `${localInput.moveDir}:${hasEdge ? 1 : 0}`;
        const now = performance.now();
        if (hasEdge || sig !== lastGuestInputSig || (localInput.moveDir !== -1 && now - lastGuestInputAt >= 240)) {
          lastGuestInputSig = sig;
          lastGuestInputAt = now;
          mpClient.sendInput(localInput);
        }
        if (world.finished && !world.modal) showArenaResultModal(world);
        return;
      }
      world.step(localInput, remoteInputs);
      clearRemoteInputEdges();
      if (mpClient.isRoomActive() && mpClient.role === 'host') {
        mpClient.sendSnapshot(world.exportNetSnapshot());
      }
      if (!world.isCampaign && world.finished && !world.modal) {
        showArenaResultModal(world);
      }
    }
  }

  const midpG = new MidpGraphics(ctx, VIEW_W, VIEW_H);

  function renderFrame(targetCtx) {
    midpG.ctx = targetCtx;
    midpG.reset();
    if (!loaded || state.phase === 'loading') {
      midpG.setColor(9, 14, 8);
      midpG.fillRect(0, 0, VIEW_W, VIEW_H);
      midpG.setColor(60, 95, 42);
      midpG.drawRectMIDP(40, 152, 160, 14);
      midpG.setColor(156, 255, 123);
      midpG.fillRect(42, 154, Math.round(156 * loadProgress), 10);
      return;
    }
    if (state.phase === 'intro') {
      renderIntro(midpG, state, assets, font);
    } else if (state.phase === 'menu') {
      renderMenu(midpG, state, assets, font);
    } else if (state.phase === 'world') {
      renderWorld(midpG, state, assets, font);
    }
  }

  // Mount 25 Hz fixed simulation + 60 FPS visual loop (Port of ab.java:320-385 FRAME_TIME=40ms)
  mountPhaserRuntime({
    canvas,
    width: VIEW_W,
    height: VIEW_H,
    tickMs: 40,
    onStepSimulation,
    onFrameInterpolate() {
      return true;
    },
    onRenderFrame: renderFrame,
  });

  // Stream assets and start game
  assets = await loadPipyakiAssets((p) => {
    loadProgress = p;
  });
  font.init({
    fontImg: assets.fontImg,
    fontTxt: assets.fontTxt,
    fontCfg: assets.fontCfg,
    icons: assets.fontIcons,
    digitsStrip: assets.sheets.menuDigits,
    bigDigitsStrip: assets.sheets.numbersBig,
    langTxt: assets.langTxt,
    workshopTxt: assets.workshopTxt,
    helpTxt: assets.helpTxt,
  });
  audio.setMidiBuffers(assets.midiBuffers);
  loaded = true;

  mpUi = bindMultiplayerLobby({
    client: mpClient,
    getLang: () => settings.lang,
    getMapsList: () => assets.mapsList,
    getDefaultNickname: () => settings.nickname || 'Pipyaka',
    onNicknameChange(name) {
      settings.nickname = name;
      saveSettings(settings);
    },
  });
  applyAudioSettings();

  // Check URL deep-links (?mp=PKxxxx or ?screen=menu|shop|skirmish|map0..map24)
  const params = new URLSearchParams(window.location.search || '');
  const screenParam = params.get('screen');
  if (mpUi.autoJoinFromUrl()) {
    openMenuScreen('root');
  } else if (screenParam === 'menu') {
    openMenuScreen('root');
  } else if (screenParam === 'shop') {
    state.menu.shopContext = 'menu';
    openMenuScreen('workshop');
  } else if (screenParam === 'skirmish') {
    openMenuScreen('multiplayer');
  } else if (screenParam && /^map(\d+)$/.test(screenParam)) {
    const idx = parseInt(screenParam.slice(3), 10);
    if (idx >= 0 && idx < TOTAL_CAMPAIGN_LEVELS) {
      launchCampaignLevel(idx);
    } else {
      openMenuScreen('root');
    }
  } else {
    state.phase = 'intro';
  }
}

main().catch((err) => {
  console.error('Pipyaki Pro boot failed:', err);
});
