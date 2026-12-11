/**
 * Port of wb.java, x.java, qb.java, gb.java, tb.java, fb.java, q.java, j.java, s.java, o.java, w.java, hb.java, l.java
 * 1:1 Pipyaki Pro J2ME Rendering Pipeline (240x320 logical canvas).
 */

import {
  ITEM_ICON_CODES,
  ITEM_PRICES,
  L_ATTACH_OFFSETS,
  OBSTACLE_OFFSETS,
  SKILL_COSTS,
  SKILL_MAX_LEVELS,
  SKILL_SPRITE_ICO,
  WEAPON_ICON_CODES,
  WEAPON_PRICES,
} from './pipyaki-loader.js';
import {
  TRANS_NONE,
  TRANS_ROT180,
  TRANS_ROT270,
  TRANS_ROT90,
} from './midp-graphics.js';

export const VIEW_W = 240;
export const VIEW_H = 320;

// Port of gb.java:4-5 — Exact 10 radial volume dot offsets around menu/icons.png frame 17
const VOL_DOT_X = [16, 9, 3, 0, 0, 4, 10, 17, 24, 28];
const VOL_DOT_Y = [29, 28, 24, 18, 10, 4, 0, 0, 3, 9];

/**
 * Draw 9-patch translucent frame (fragswin.png 60x60 = 3x3 cells of 20x20).
 * Port of qb.java:581-649 & fb.java:920-998.
 */
export function drawFragswinBox(g, fragStrip, x, y, cols, rows) {
  if (!fragStrip) return;
  const cw = fragStrip.d; // 20
  const ch = fragStrip.e; // 20
  fragStrip.c = TRANS_NONE;
  let py = Math.round(y);
  for (let r = 1; r <= rows; r++) {
    let px = Math.round(x);
    const ty = r === 1 ? 0 : r === rows ? 2 : 1;
    for (let c = 1; c <= cols; c++) {
      const tx = c === 1 ? 0 : c === cols ? 2 : 1;
      fragStrip.b = ty * 3 + tx;
      fragStrip.setPos(px, py);
      fragStrip.draw(g);
      px += cw;
    }
    py += ch;
  }
}

/**
 * Draw crisp horizontal gradient/shadow separator bar under softkey / shop footer (qb.b line separator).
 */
export function drawMenuFooterBar(g, sheets, yTop) {
  const line = sheets.menuLine?.a;
  g.setAlphaColor(0, 0, 0, 0.94);
  g.fillRect(0, yTop, VIEW_W, VIEW_H - yTop);
  if (line) {
    g.drawImage(line, 0, yTop, 0);
  } else {
    g.setColor(110, 145, 95);
    g.drawLine(0, yTop, VIEW_W - 1, yTop);
  }
}

/**
 * Draw LSK / RSK button icon from sscrbuttons.png (20x20, 3 frames: 0=OK/Yes, 1=Back/No, 2=Pause).
 */
export function drawSoftkey(g, sheets, isRight, frameIdx, hovered = false) {
  const s = sheets.sscrbuttons;
  if (!s) return;
  const x = isRight ? VIEW_W - 2 - s.d : 2;
  const y = VIEW_H - 2 - s.e;
  if (hovered) {
    g.setAlphaColor(255, 216, 77, 0.25);
    g.fillRect(x - 1, y - 1, s.d + 2, s.e + 2);
  }
  s.c = TRANS_NONE;
  s.b = frameIdx;
  s.setPos(x, y);
  s.draw(g);
}

/**
 * Draw a sprite strip using additive 'screen' blend so black-backdrop J2ME sprites blend cleanly.
 */
function drawStripScreen(g, strip, frame, x, y) {
  if (!strip) return;
  const prevComp = g.ctx.globalCompositeOperation;
  g.ctx.globalCompositeOperation = 'screen';
  strip.c = TRANS_NONE;
  strip.b = frame;
  strip.setPos(x, y);
  strip.draw(g);
  g.ctx.globalCompositeOperation = prevComp;
}

/**
 * Soft stepped pixel oval ground shadow fallback when fx/shadows/*.png are stripped in JAR (q.java:4482-4505).
 */
function drawGroundShadow(g, cx, cy, rx, ry, alpha = 0.28) {
  const irx = Math.max(3, Math.round(rx));
  const iry = Math.max(2, Math.round(ry));
  g.setAlphaColor(0, 0, 0, alpha);
  for (let dy = -iry; dy <= iry; dy++) {
    const t = dy / (iry + 0.5);
    const hw = Math.round(irx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (hw > 0) {
      g.fillRect(cx - hw, cy + dy, hw * 2, 1);
    }
  }
}

/**
 * Port of wb.b(Graphics) (wb.java:284-447) + x.b(Graphics) (x.java:113-138).
 * Draws parallax hills, clouds, windblown leaf, star balloons, dropping letters, house & logo + music prompt.
 */
export function renderIntro(g, state, assets, font) {
  const { sheets, wordLetters } = assets;
  const intro = state.intro;
  const skyH = intro.y; // 213
  const camY = Math.round(intro.x / 10);
  const Q = Math.min(240, intro.Q);

  // Port of wb.java:291-300 — animated sky dusk/dawn color gradient over pure black foreground
  const r1 = Math.floor(160 + (80 * Q) / 240);
  const g1 = Math.floor(240 - (220 * Q) / 240);
  const b1 = Math.floor(60 - (60 * Q) / 240);
  const r2 = Math.floor(30 + (30 * Q) / 240);
  const g2 = Math.floor(60 - (60 * Q) / 240);

  g.setColor(0, 0, 0);
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sky horizon fill + vertical banded gradient matching wb.java:306-315 (below skyH+camY stays pure black!)
  if (skyH + camY > 0) {
    for (let step = 0; step < skyH; step += 2) {
      const rr = Math.floor(r1 - ((r1 - r2) * step) / skyH);
      const gg = Math.floor(g1 - ((g1 - g2) * step) / skyH);
      const bb = Math.floor(b1 - (b1 * step) / skyH);
      g.setColor(rr, gg, bb);
      g.fillRect(0, skyH + camY - step - 2, VIEW_W, 2);
    }
  }

  // Small clouds (type 2), big clouds (type 1), hills (type 0), leaves (type 3), star (type 4) (wb.java:317-362)
  const cloudS = [sheets.cloudS1?.a, sheets.cloudS2?.a, sheets.cloudS3?.a];
  const cloudB = [sheets.cloudB1?.a, sheets.cloudB2?.a, sheets.cloudB3?.a];
  const hills = [sheets.hills1?.a, sheets.hills2?.a, sheets.hills3?.a, sheets.hills4?.a, sheets.hills5?.a];

  for (const pass of [2, 1, 0, 3, 4]) {
    for (const item of intro.items) {
      if (item.type !== pass) continue;
      const sx = Math.round(item.x + intro.w * (item.parallax || 1));
      const sy = Math.round(item.y + camY);
      if (pass === 2 && cloudS[item.variant]) {
        g.drawImage(cloudS[item.variant], sx, sy, 0);
      } else if (pass === 1 && cloudB[item.variant]) {
        g.drawImage(cloudB[item.variant], sx, sy, 0);
      } else if (pass === 0 && hills[item.variant]) {
        g.drawImage(hills[item.variant], sx, sy - hills[item.variant].height, 0);
      } else if (pass === 3) {
        const leaf = item.variant === 0 ? sheets.leaf1 : sheets.leaf2;
        if (leaf) {
          leaf.c = TRANS_NONE;
          leaf.b = Math.floor((item.animTick || 0) / 3) % leaf.h;
          leaf.setPos(sx, sy);
          leaf.draw(g);
        }
      } else if (pass === 4 && sheets.star) {
        // Port of x.java:134-136 — star balloons silhouette rendered solidly
        const starY = item.y >= 180 ? sy - sheets.star.a.height : sy;
        g.drawImage(sheets.star.a, sx, starY, 0);
      }
    }
  }

  // Sliding hills5 black silhouette strip anchored cleanly atop pure black ground (hills5.png 180x15)
  const h5 = sheets.hills5?.a;
  if (h5 && skyH + camY > -15) {
    const ox = ((Math.round(intro.w * 1.4) % h5.width) + h5.width) % h5.width - h5.width;
    for (let x = ox; x < VIEW_W; x += h5.width) {
      g.drawImage(h5, x, skyH + camY - h5.height, 0);
    }
  }

  // Port of wb.java:366-374 — bombaka_house_v1 tumbling silhouette (63x63, frames 0..8)
  if (intro.phase > 2 && sheets.bombakaHouseV1) {
    const bh = sheets.bombakaHouseV1;
    bh.c = TRANS_NONE;
    bh.b = Math.min(8, Math.max(0, Math.floor(intro.U / 3)));
    bh.setPos(Math.round(intro.S), Math.round(intro.T + camY));
    bh.draw(g);
  }

  // Port of wb.java:375-383 — dropping title word letters (w1..w32)
  if (intro.phase >= 2) {
    for (let i = 0; i < intro.letters.length; i++) {
      const L = intro.letters[i];
      if (!L.visible) continue;
      const img = wordLetters[i];
      if (img) {
        g.drawImage(img, Math.round(L.x), Math.round(L.y / 100 + camY), 0);
      }
    }
  }

  // Port of wb.java:439-446 — pro_blood_short blood emblem centered on screen (phase >= 7)
  if ((intro.phase >= 7 || intro.leaving) && sheets.proBloodShort) {
    const pb = sheets.proBloodShort;
    pb.c = TRANS_NONE;
    pb.b = Math.min(4, Math.max(0, Math.floor((intro.bloodFrame || 0) / 2)));
    pb.setPos(Math.round((VIEW_W - pb.d) / 2), Math.round((VIEW_H - pb.e) / 2));
    pb.draw(g);
  }

  // Port of wb.java:384-429 — Sound ON/OFF prompt OR Skip button on black lower third (screen-blended)
  if (!intro.leaving && intro.phase > 0) {
    const skipStrip = sheets.introSkip;
    if (!intro.soundAnswered) {
      drawMenuFooterBar(g, sheets, VIEW_H - 36);
      font.drawText(g, font.tMain(10) + '?', VIEW_W / 2, VIEW_H - 25, -1, 2, 0);
      if (skipStrip) {
        // frames 0..2: check+music(on), 3..5: music+cross(off)
        drawStripScreen(g, skipStrip, 0, 2, VIEW_H - 2 - skipStrip.e);
        drawStripScreen(g, skipStrip, 3, VIEW_W - 2 - skipStrip.d, VIEW_H - 2 - skipStrip.e);
      } else {
        drawSoftkey(g, sheets, false, 0);
        drawSoftkey(g, sheets, true, 1);
      }
    } else if (skipStrip) {
      drawStripScreen(g, skipStrip, 6, VIEW_W - 2 - skipStrip.d, VIEW_H - 2 - skipStrip.e);
    }
  }
}

/**
 * Port of qb.b(Graphics) & gb.b(Graphics, camX, camY) (qb.java:560-1101, gb.java:265-977).
 * Draws hierarchical zoom-pan menus, Shop/Workshop, Settings toggles, Credits scroll, and Rb==34 Quick Weapon Selector.
 */
export function renderMenu(g, state, assets, font) {
  const { sheets } = assets;
  const menu = state.menu;

  // Modal scrolling text box inside menu (tb.java)
  if (menu.modal) {
    renderModalBox(g, menu.modal, assets, font);
    return;
  }

  // Port of qb.java:567-708 — Quick Weapon & Equipment 3x3 Selector Overlay (Rb == 34)
  if (menu.mode === 'quick_select') {
    if (state.world) {
      renderWorld(g, state, assets, font, true);
    }
    const cols = 8;
    const rows = 8;
    const boxW = cols * 20;
    const boxH = rows * 20;
    const bx = Math.round((VIEW_W - boxW) / 2);
    const by = Math.round((VIEW_H - boxH) / 2);
    drawFragswinBox(g, sheets.fragswin, bx, by, cols, rows);

    const wep = sheets.menuWeapons;
    const ps = sheets.weaponsPs;
    const p = state.world?.player;
    const startX = bx + Math.floor((boxW - 44 * 3) / 2) + 1;
    const startY = by + Math.floor((boxH - 44 * 3) / 2) + 1;
    const page = menu.quickPage || 0;
    const pageStart = page * 9;

    // Animated selection cursor V.b = 0 (qb.java:660-664)
    if (wep && menu.quickCurPos) {
      wep.c = TRANS_NONE;
      wep.b = 0;
      wep.setPos(Math.round(menu.quickCurPos.x), Math.round(menu.quickCurPos.y));
      wep.draw(g);
    }

    for (let slot = 0; slot < 9; slot++) {
      const id = pageStart + slot; // 0..19 (0..13 weapons, 14..19 items)
      if (id >= 20) break;
      const gx = startX + (slot % 3) * 42;
      const gy = startY + Math.floor(slot / 3) * 42;
      const count = id < 14 ? (p?.weapons[id] ?? 0) : (p?.items[id - 14] ?? 0);
      const known = id < 14
        ? (count !== 0 || state.progress.knownWeapons[id])
        : (count !== 0 || state.progress.knownItems[id - 14]);
      if (wep) {
        wep.c = TRANS_NONE;
        wep.b = known ? id + 2 : 1; // gb.java:375, 986-1023: frame 1 is '?' locked
        wep.setPos(gx, gy);
        wep.draw(g);
      }
      if (p && ps) {
        ps.c = TRANS_NONE;
        if (id < 14 && p.primaryWeapon === id) {
          ps.b = 0; // Primary 'P'
          ps.setPos(gx, gy);
          ps.draw(g);
        } else if (p.secondaryWeapon === id) {
          ps.b = 1; // Secondary 'S'
          ps.setPos(gx, gy);
          ps.draw(g);
        }
      }
      if (count !== 0) {
        if (count === -1 && sheets.menuInf) {
          g.drawImage(sheets.menuInf.a, gx + 39 - sheets.menuInf.a.width, gy + 30, 0);
        } else {
          font.drawSmallDigits(g, String(count), gx + 39, gy + 30, 1);
        }
      }
    }

    // Page indicator dots (qb.java:692-708)
    if (sheets.menuPages) {
      const totalPages = 3;
      let px = bx + Math.floor((boxW - sheets.menuPages.d * totalPages - (totalPages - 1)) / 2);
      const py = Math.min(VIEW_H - sheets.menuPages.e - 1, by + boxH - sheets.menuPages.e - 10);
      sheets.menuPages.c = TRANS_NONE;
      for (let i = 0; i < totalPages; i++) {
        sheets.menuPages.b = i === page ? 0 : 1;
        sheets.menuPages.setPos(px, py);
        sheets.menuPages.draw(g);
        px += sheets.menuPages.d + 1;
      }
    }

    // Tooltip bar for selected quick weapon/item (hide real title if locked '?')
    const selId = menu.quickSelected ?? 0;
    const selCount = selId < 14 ? (p?.weapons[selId] ?? 0) : (p?.items[selId - 14] ?? 0);
    const selKnown = selId < 14
      ? (selCount !== 0 || state.progress.knownWeapons[selId])
      : (selCount !== 0 || state.progress.knownItems[selId - 14]);
    const tipText = selKnown ? getWeaponOrItemTitle(selId, font) : '???';
    drawMenuFooterBar(g, sheets, VIEW_H - 24);
    font.drawText(g, tipText, VIEW_W / 2, VIEW_H - 16, VIEW_W - 48, 2, selKnown ? 2 : 1);
    drawSoftkey(g, sheets, false, 0);
    drawSoftkey(g, sheets, true, 1);
    return;
  }

  // Port of qb.java:710-711 — Pure black menu backdrop so glowing halos & arrows blend seamlessly
  g.setColor(0, 0, 0);
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // Port of qb.java:713-717 — Scrolling Credits (Rb == 15)
  if (menu.mode === 'credits') {
    const h = font.drawText(g, getCreditsText(), VIEW_W / 2, menu.creditsY, VIEW_W - 8, 2, 0);
    menu.creditsHeight = h;
    drawMenuFooterBar(g, sheets, VIEW_H - 24);
    font.drawText(g, font.tMain(16) || 'Thoát', VIEW_W / 2, VIEW_H - 16, -1, 2, 1);
    drawSoftkey(g, sheets, true, 1);
    return;
  }

  // Render hierarchical menu nodes (gb.java:265-977)
  const nodes = menu.nodes || [];
  const bgStrip = sheets.menuBtnBg;   // 60x60 (2 frames: 0=unselected, 1=selected)
  const icoStrip = sheets.menuIcons;  // 34x34
  const wepStrip = sheets.menuWeapons;// 44x44
  const arrStrip = sheets.menuArrows; // 26x26 (0=left, 1=down, 2=right, 3=up)
  const lockSigns = sheets.menuSigns; // 12x12

  for (const node of nodes) {
    if (!node.visible) continue;
    const cx = Math.round(node.fx + menu.camX);
    const cy = Math.round(node.fy + menu.camY);
    const bw = bgStrip ? bgStrip.d : 60;
    const bh = bgStrip ? bgStrip.e : 60;
    const bx = cx - (bw >> 1);
    const by = cy - (bh >> 1);
    if (bx + bw < -10 || bx > VIEW_W + 10 || by + bh < -10 || by > VIEW_H + 10) continue;

    const isSel = node.id === menu.selectedId;
    if (bgStrip) {
      if (isSel) {
        drawStripScreen(g, bgStrip, 1, bx, by);
      } else {
        bgStrip.c = TRANS_NONE;
        bgStrip.b = 0;
        bgStrip.setPos(bx, by);
        bgStrip.draw(g);
      }
    }

    // Directional cycle arrows on active option nodes (gb.java:428-439, 1503-1505: frame 0=left, 2=right)
    if (isSel && node.cyclable && arrStrip) {
      const bounce = Math.round(Math.sin((state.tick || 0) * 0.35) * 2);
      const axOff = (bw >> 1) + 2 + bounce;
      drawStripScreen(g, arrStrip, 0, cx - axOff - arrStrip.d, cy - (arrStrip.e >> 1));
      drawStripScreen(g, arrStrip, 2, cx + axOff, cy - (arrStrip.e >> 1));
    }

    // Node inner icon: weapon/item/skill strip vs menuIcons
    if (node.kind === 'weapon' || node.kind === 'item') {
      if (wepStrip) {
        const wIdx = node.itemId;
        const unlocked = node.known !== false;
        wepStrip.c = TRANS_NONE;
        wepStrip.b = unlocked ? wIdx + 2 : 1;
        wepStrip.setPos(bx + Math.floor((bw - wepStrip.d) / 2), by + Math.floor((bh - wepStrip.e) / 2));
        wepStrip.draw(g);
        if (node.count !== undefined && node.count !== 0) {
          if (node.count === -1 && sheets.menuInf) {
            g.drawImage(sheets.menuInf.a, bx + bw - 6 - sheets.menuInf.a.width, by + bh - 14, 0);
          } else {
            font.drawSmallDigits(g, String(node.count), bx + bw - 6, by + bh - 14, 1);
          }
        }
      }
    } else if (node.kind === 'skill') {
      if (wepStrip) {
        const sk = node.itemId;
        wepStrip.c = TRANS_NONE;
        wepStrip.b = Math.max(0, (SKILL_SPRITE_ICO[sk] ?? 5) - 3); // gb.java:851-855
        wepStrip.setPos(bx + Math.floor((bw - wepStrip.d) / 2), by + Math.floor((bh - wepStrip.e) / 2));
        wepStrip.draw(g);
      }
      if (sheets.skillsShevron) {
        sheets.skillsShevron.c = TRANS_NONE;
        sheets.skillsShevron.b = isSel ? 0 : 1;
        sheets.skillsShevron.setPos(bx + 32, by + 36);
        sheets.skillsShevron.draw(g);
      }
      const lvl = node.level ?? 0;
      const maxL = SKILL_MAX_LEVELS[node.itemId] ?? 1;
      font.drawText(g, `${lvl}/${maxL}`, bx + bw - 2, cy - Math.floor(font.height / 2), -1, 0, isSel ? 2 : 1);
    } else if (icoStrip && node.iconFrame >= 0) {
      const ix = bx + Math.floor((bw - icoStrip.d) / 2);
      const iy = by + Math.floor((bh - icoStrip.e) / 2);
      icoStrip.c = TRANS_NONE;
      icoStrip.b = node.iconFrame;
      icoStrip.setPos(ix, iy);
      icoStrip.draw(g);

      // Settings & MP badges matching gb.java:779-840, 903-921
      if (node.badge === 'bot_diff' && sheets.iconsBot) {
        sheets.iconsBot.c = TRANS_NONE;
        sheets.iconsBot.b = Math.max(0, Math.min(sheets.iconsBot.h - 1, node.value || 0));
        sheets.iconsBot.setPos(ix + 14, iy + 14);
        sheets.iconsBot.draw(g);
      } else if (node.badge === 'vol' && (sheets.iconsVolOff || sheets.iconsVolDot)) {
        const v = Math.max(0, Math.min(10, node.value || 0));
        if (v === 0 && sheets.iconsVolOff) {
          g.drawImage(sheets.iconsVolOff.a, ix + 21, iy + 17, 0);
        } else if (sheets.iconsVolDot) {
          for (let d = 0; d < v; d++) {
            g.drawImage(sheets.iconsVolDot.a, ix + VOL_DOT_X[d], iy + VOL_DOT_Y[d], 0);
          }
        }
      } else if (node.badge === 'tips_off' && !node.value && sheets.iconsTipOff) {
        g.drawImage(sheets.iconsTipOff.a, ix + 10, iy + 7, 0);
      } else if (node.badge === 'ff_on' && node.value && sheets.iconsFf) {
        g.drawImage(sheets.iconsFf.a, ix + 18, iy + 8, 0);
      } else if (node.badge === 'level_num') {
        font.drawText(g, String(node.value), cx - 1, cy - 5, -1, 2, isSel ? 0 : 1);
      } else if (node.badge === 'bots_num') {
        font.drawText(g, String(node.value), cx + 6, cy, -1, 2, isSel ? 0 : 1);
      }
    }

    if (node.disabled && lockSigns && node.kind !== 'weapon' && node.kind !== 'item' && node.kind !== 'skill') {
      lockSigns.c = TRANS_NONE;
      lockSigns.b = 1;
      lockSigns.setPos(bx, by);
      lockSigns.draw(g);
    }

    // Node label (gb.java:941-973) — clamp horizontal edge labels cleanly inside 240px viewport
    if (node.label) {
      const tone = isSel && !node.disabled ? 0 : 1;
      if (node.vertical) {
        font.drawText(g, node.label, bx + bw - 5, cy - Math.floor(font.height / 2), -1, 0, tone);
      } else {
        let lx = cx + 2;
        if (cx >= 16 && cx <= VIEW_W - 16) {
          const lw = font.measureWidth(node.label);
          const half = Math.floor(lw / 2);
          if (lx + half > VIEW_W - 3) lx = VIEW_W - 3 - half;
          if (lx - half < 3) lx = 3 + half;
        }
        font.drawText(g, node.label, lx, by + bh + 2, -1, 2, tone);
      }
    }
  }

  // Shop/Workshop Bottom Header & Price Readout (qb.java:1018-1076)
  if (menu.mode === 'workshop') {
    const sel = nodes.find((n) => n.id === menu.selectedId);
    drawMenuFooterBar(g, sheets, VIEW_H - 38);
    const coins = menu.shopCoins ?? 0;
    font.drawText(g, `^41~${coins}`, 26, VIEW_H - 33, 100, 0, 2);
    if (menu.coinDeltaTimer > 0 && menu.lastCoinSpent > 0) {
      font.drawText(g, `^41~-${menu.lastCoinSpent}`, 26, VIEW_H - 50, -1, 0, 1);
    }
    if (sel) {
      const isLocked = (sel.kind === 'weapon' || sel.kind === 'item') && sel.known === false;
      let priceStr = '';
      if (!isLocked) {
        if (sel.kind === 'weapon') {
          priceStr = `5${WEAPON_ICON_CODES[sel.itemId]} = ${WEAPON_PRICES[sel.itemId]}^41~`;
        } else if (sel.kind === 'item') {
          const itemIdx = sel.itemId - 14;
          priceStr = `1${ITEM_ICON_CODES[itemIdx]} = ${ITEM_PRICES[itemIdx]}^41~`;
        } else if (sel.kind === 'skill') {
          priceStr = `${SKILL_COSTS[sel.itemId]}^41~`;
        }
      }
      if (priceStr) {
        font.drawText(g, priceStr, VIEW_W - 6, VIEW_H - 33, -1, 1, 0);
      }
      const descTitle = isLocked ? '???' : (sel.title || sel.label || '');
      if (descTitle) {
        font.drawText(g, descTitle, VIEW_W / 2, VIEW_H - 16, VIEW_W - 50, 2, 1);
      }
    }
    drawSoftkey(g, sheets, false, 0); // Enter/Inspect/Buy
    drawSoftkey(g, sheets, true, 1);  // Play/Back
    return;
  }

  // Standard Menu Bottom Hint + Softkeys (qb.java:1080-1093)
  const sel = nodes.find((n) => n.id === menu.selectedId);
  const hint = sel?.hint || font.tMain(3) || 'Chọn mục';
  drawMenuFooterBar(g, sheets, VIEW_H - 24);
  font.drawText(g, hint, VIEW_W / 2, VIEW_H - 16, VIEW_W - 48, 2, 1);
  if (menu.canGoBack) {
    drawSoftkey(g, sheets, false, 0);
    drawSoftkey(g, sheets, true, 1);
  } else {
    drawSoftkey(g, sheets, false, 0);
  }
}

/**
 * Port of tb.java:150-224 — Scrolling Story Briefing / Victory / Defeat / Workshop Item Info / Help Modal.
 */
export function renderModalBox(g, modal, assets, font) {
  const { sheets } = assets;
  g.setColor(0, 0, 0);
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // Top Header badge (bigIcons or pipyaka or weapon/skill icon)
  let topY = 10;
  if (modal.badgeKind === 'weapon' && sheets.menuWeapons) {
    sheets.menuWeapons.c = TRANS_NONE;
    sheets.menuWeapons.b = modal.badgeFrame ?? 0;
    sheets.menuWeapons.setPos(Math.round((VIEW_W - sheets.menuWeapons.d) / 2), topY);
    sheets.menuWeapons.draw(g);
    topY += sheets.menuWeapons.e + 8;
  } else if (modal.badgeKind === 'pipyaka' && sheets.pipyaka) {
    sheets.pipyaka.c = TRANS_NONE;
    sheets.pipyaka.b = 0;
    sheets.pipyaka.setPos(Math.round((VIEW_W - sheets.pipyaka.d) / 2), topY);
    sheets.pipyaka.draw(g);
    topY += sheets.pipyaka.e + 8;
  } else if (sheets.bigIcons) {
    sheets.bigIcons.c = TRANS_NONE;
    sheets.bigIcons.b = modal.badgeFrame ?? 0; // 0=info/story, 1=lose, 2=pause, 3=win, 4=shop
    sheets.bigIcons.setPos(Math.round((VIEW_W - sheets.bigIcons.d) / 2), topY);
    sheets.bigIcons.draw(g);
    topY += sheets.bigIcons.e + 8;
  }

  const clipH = VIEW_H - topY - 28;
  const textBody = modal.lines ? modal.lines.join('\n') : (modal.text || '');
  g.setClip(6, topY, VIEW_W - 14, clipH);
  const totalH = font.drawText(
    g,
    textBody,
    modal.align === 2 ? VIEW_W / 2 : 10,
    topY - (modal.scrollY || 0),
    VIEW_W - 22,
    modal.align ?? 0,
    0
  );
  g.setClip(0, 0, VIEW_W, VIEW_H);
  modal.maxScroll = Math.max(0, totalH - clipH + 8);

  // Authentic J2ME right-edge vertical scrollbar (tb.java:194-195)
  if (modal.maxScroll > 0 && totalH > 0) {
    const thumbH = Math.max(12, Math.floor((clipH * clipH) / totalH));
    const scrollRatio = Math.max(0, Math.min(1, (modal.scrollY || 0) / modal.maxScroll));
    const thumbY = topY + Math.floor((clipH - thumbH) * scrollRatio);
    g.setColor(48, 48, 48);
    g.fillRect(VIEW_W - 3, topY, 2, clipH);
    g.setColor(160, 160, 160);
    g.fillRect(VIEW_W - 3, thumbY, 2, thumbH);
  }

  drawMenuFooterBar(g, sheets, VIEW_H - 24);
  if (modal.maxScroll > 0 && sheets.smallArrows) {
    sheets.smallArrows.c = TRANS_NONE;
    sheets.smallArrows.b = 0;
    sheets.smallArrows.setPos(VIEW_W / 2 - 6, VIEW_H - 16);
    sheets.smallArrows.draw(g);
    sheets.smallArrows.b = 1;
    sheets.smallArrows.setPos(VIEW_W / 2 + 2, VIEW_H - 16);
    sheets.smallArrows.draw(g);
  } else {
    font.drawText(g, modal.footerLabel || 'OK / Tiếp tục', VIEW_W / 2, VIEW_H - 16, VIEW_W - 48, 2, 1);
  }
  drawSoftkey(g, sheets, false, 0);
  if (modal.showCancel) {
    drawSoftkey(g, sheets, true, 1);
  }
}

/**
 * Port of fb.b(Graphics) (fb.java:5200-8951) — Layered 1:1 World, Entities, VFX, Offscreen Arrows & HUD.
 */
export function renderWorld(g, state, assets, font, asBackdrop = false) {
  const world = state.world;
  if (!world) return;
  const { sheets } = assets;

  if (world.modal && !asBackdrop) {
    renderModalBox(g, world.modal, assets, font);
    return;
  }

  const camX = Math.round(world.camX);
  const camY = Math.round(world.camY);

  g.setColor(0, 0, 0);
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // Tile viewport bounds
  const stX = Math.max(0, Math.floor(camX / 30));
  const stY = Math.max(0, Math.floor(camY / 30));
  const enX = Math.min(world.width, stX + Math.ceil(VIEW_W / 30) + 2);
  const enY = Math.min(world.height, stY + Math.ceil(VIEW_H / 30) + 2);

  // 1. Ground tiles (ground_grass.png)
  const gg = sheets.groundGrass;
  if (gg) {
    gg.c = TRANS_NONE;
    for (let y = stY; y < enY; y++) {
      for (let x = stX; x < enX; x++) {
        const t = world.tiles[x][y];
        if (t.b > 0) {
          gg.b = t.b - 1;
          gg.setPos(x * 30 - camX, y * 30 - camY);
          gg.draw(g);
        }
      }
    }
  }

  // 2. Persistent craters, blood pools & footprints (fb.Wd)
  for (const dec of world.decals) {
    const sx = Math.round(dec.x - camX);
    const sy = Math.round(dec.y - camY);
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    const strip = sheets[dec.sheet];
    if (strip) {
      strip.c = TRANS_NONE;
      strip.b = dec.frame | 0;
      strip.setPos(sx - (strip.d >> 1), sy - (strip.e >> 1));
      strip.draw(g);
    }
  }

  // 3. Team pods under alive visible actors (fx/team_pods.png 36x24, fb.java:5467-5510)
  const podStrip = sheets.teamPods;
  if (podStrip) {
    podStrip.c = TRANS_NONE;
    for (const actor of world.actors) {
      if (actor.dead || (world.cutsceneAutoPlay && actor === world.player) || (actor.invisTicks > 0 && actor !== world.player)) continue;
      if (actor.dashing && actor.dashInvuln) continue;
      if (actor.burrowTicks > 0) continue;
      const sx = Math.round(actor.px / 10 - camX);
      const sy = Math.round(actor.py / 10 - camY);
      if (sx < -24 || sx > VIEW_W + 24 || sy < -24 || sy > VIEW_H + 24) continue;
      podStrip.b = world.isCampaign
        ? Math.min(podStrip.h - 1, 9 + Math.max(0, actor.team))
        : (actor.team === 0 ? 7 : actor.team === 1 ? 2 : actor.team === 2 ? 4 : 5);
      podStrip.setPos(sx - (podStrip.d >> 1), sy - Math.floor(podStrip.e / 3) + 2);
      podStrip.draw(g);
    }
  }

  // 4. CTF Flag bases (fx/ctf_flag_base.png 40x40)
  if (world.mode === 2 && world.flagBases && sheets.ctfFlagBase) {
    sheets.ctfFlagBase.c = TRANS_NONE;
    for (const base of world.flagBases) {
      const bx = base.tx * 30 + 15 - camX;
      const by = base.ty * 30 + 15 - camY;
      sheets.ctfFlagBase.b = base.team;
      sheets.ctfFlagBase.setPos(bx - (sheets.ctfFlagBase.d >> 1), by - (sheets.ctfFlagBase.e >> 1));
      sheets.ctfFlagBase.draw(g);
    }
  }

  // 5. Pickup shadows (s.java:701-724 — soft oval fallback when shadow_medium.png stripped)
  for (const pk of world.pickups) {
    if (pk.removed || pk.hideShadow || pk.type === 1 || world.isPickupBlockedByObstacle?.(pk)) continue;
    const sx = Math.round(pk.x - camX);
    const sy = Math.round(pk.y - camY);
    if (sx < -24 || sx > VIEW_W + 24 || sy < -24 || sy > VIEW_H + 24) continue;
    drawGroundShadow(g, sx, sy + 8, 9, 4, 0.24);
  }

  // 6. Y-Sorted Tile Column/Row Render Loop (Xe..Xe+Ze with 3-tile margin for tall houses/trees)
  const mStX = Math.max(0, stX - 3);
  const mStY = Math.max(0, stY - 3);
  const mEnX = Math.min(world.width, enX + 3);
  const mEnY = Math.min(world.height, enY + 3);

  for (let y = mStY; y < mEnY; y++) {
    // 6a. Non-solid pickups (trampoline etc)
    for (const pk of world.pickups) {
      if (!pk.removed && !pk.raised && !world.isPickupBlockedByObstacle?.(pk) && pk.ty === y && pk.tx >= mStX && pk.tx < mEnX) {
        drawPickup(g, pk, camX, camY, sheets, state.tick);
      }
    }

    // 6b. Background props (lb.e)
    for (let x = mStX; x < mEnX; x++) {
      for (const propIdx of world.tiles[x][y].e) {
        drawProp(g, world.props[propIdx], camX, camY, sheets);
      }
    }

    // 6c. Ground bombs/traps (hb where !flying)
    for (const bomb of world.bombs) {
      if (!bomb.removed && !bomb.flying && bomb.ty === y && bomb.tx >= mStX && bomb.tx < mEnX) {
        drawBomb(g, bomb, camX, camY, sheets);
      }
    }

    // 6d. Alive Characters at row y
    for (const actor of world.actors) {
      if (!actor.dead && !(world.cutsceneAutoPlay && actor === world.player) && actor.ty === y && actor.tx >= mStX && actor.tx < mEnX) {
        drawActor(g, actor, world, camX, camY, sheets, state.tick);
      }
    }

    // 6e. Capsule spawners hatches (sb)
    for (const sp of world.spawners) {
      if (sp.hasCapsule && sp.ty === y && sp.tx >= mStX && sp.tx < mEnX && sheets.spiderCapsule) {
        sheets.spiderCapsule.c = TRANS_NONE;
        sheets.spiderCapsule.b = sp.capsuleFrame | 0;
        sheets.spiderCapsule.setPos(sp.tx * 30 - camX, sp.ty * 30 - camY);
        sheets.spiderCapsule.draw(g);
      }
    }

    // 6f. Raised pickups (coins, powerups, ammo boxes) — hidden while covered by solid obstacle/prop (s.java:445)
    for (const pk of world.pickups) {
      if (!pk.removed && pk.raised && !world.isPickupBlockedByObstacle?.(pk) && pk.ty === y && pk.tx >= mStX && pk.tx < mEnX) {
        drawPickup(g, pk, camX, camY, sheets, state.tick);
      }
    }

    // 6g. Explosion blast wave tiles (p)
    for (const exp of world.explosions) {
      if (!exp.removed && exp.ty === y && exp.tx >= mStX && exp.tx < mEnX) {
        drawExplosionTile(g, exp, camX, camY, sheets);
      }
    }

    // 6h. CTF Flags (carrying or dropped)
    if (world.mode === 2 && world.flags) {
      for (const flag of world.flags) {
        if (Math.floor(flag.y / 30) === y) {
          drawCtfFlag(g, flag, camX, camY, sheets, state.tick);
        }
      }
    }

    // 6i. Obstacles pass 1 (!tallFront) + Foreground props (lb.f) + Obstacles pass 2 (tallFront gates)
    for (let x = mStX; x < mEnX; x++) {
      const obs = world.tiles[x][y].d;
      if (obs && !obs.removed && !obs.tallFront) {
        drawObstacle(g, obs, camX, camY, sheets, state.tick);
      }
      for (const propIdx of world.tiles[x][y].f) {
        drawProp(g, world.props[propIdx], camX, camY, sheets);
      }
      if (obs && !obs.removed && obs.tallFront) {
        drawObstacle(g, obs, camX, camY, sheets, state.tick);
      }
    }
  }

  // 7. Top pass: Tree Crowns (faux-3D parallax!), House Roofs, Flying Bombs, Dying Actors, Sprite HP Pods, Particles & Floating Text
  for (let y = mStY; y < mEnY; y++) {
    for (let x = mStX; x < mEnX; x++) {
      const obs = world.tiles[x][y].d;
      if (!obs || obs.removed) continue;
      if (obs.hasRoof) {
        const roofStrip = obs.extra === 1 ? sheets.bombakaHouseTop : sheets.houseTop;
        if (roofStrip) {
          const [ox, oy] = OBSTACLE_OFFSETS[obs.type] || [0, 0];
          const liftY = obs.rocketLiftY || 0;
          roofStrip.c = TRANS_NONE;
          roofStrip.b = 0;
          roofStrip.setPos(obs.x + ox - camX, obs.y + oy + liftY - camY);
          roofStrip.draw(g);
        }
      }
      if (obs.hasCrown && sheets.treeCrowns) {
        // Port of fb.b(Graphics, j) (fb.java:759-835) — exact tree crown offset, frame & parallax depth
        const wIdx = obs.extra - 1;
        const isPalm = wIdx === 7 || wIdx === 8;
        const oxOff = wIdx === 7 ? -1 : 0;
        let oyOff = 12;
        if (obs.frame === 0) oyOff += 5;
        if (isPalm) {
          oyOff -= 12;
          if (obs.frame !== 0) oyOff -= 5;
        }
        if (wIdx === 0) oyOff += 5;

        const cx = obs.x + 15 + (obs.jx || 0) + oxOff;
        const cy = obs.y + 15 + (obs.jy || 0) - 60 + oyOff;
        const crown = sheets.treeCrowns;
        crown.c = TRANS_NONE;
        crown.b = isPalm ? 1 : 0;
        const parallaxDepth = wIdx < 7 ? 4 : 0;
        const halfW = VIEW_W >> 1;
        const halfH = VIEW_H >> 1;
        const pDx = parallaxDepth > 0 ? ((halfW - (cx - camX)) * parallaxDepth * 3) / halfW : 0;
        const pDy = parallaxDepth > 0 ? ((halfH - (cy - camY)) * parallaxDepth * 3) / halfH : 0;
        crown.setPos(Math.round(cx - pDx - crown.d / 2 - camX), Math.round(cy - pDy - crown.e / 2 - camY));
        crown.draw(g);
      }
    }
  }

  // Airborne projectiles (rockets, thrown cannon/pineapple/brick/sock bombs)
  for (const bomb of world.bombs) {
    if (!bomb.removed && bomb.flying) {
      drawBomb(g, bomb, camX, camY, sheets);
    }
  }

  // Dying character death animations + Authentic J2ME Sprite HP/Armor pods
  for (const actor of world.actors) {
    if (world.cutsceneAutoPlay && actor === world.player) continue;
    if (actor.dead && actor.deathTimer > 0) {
      drawActor(g, actor, world, camX, camY, sheets, state.tick);
    } else if (!actor.dead && actor.burrowTicks <= 0 && (!actor.invisTicks || actor === world.player)) {
      drawActorHpBar(g, actor, camX, camY, sheets);
    }
  }

  // Particles + Floating Text/Damage/Pickups (`w`)
  for (const pt of world.particles) {
    if (pt.removed) continue;
    const strip = sheets[pt.sheet];
    if (strip) {
      strip.c = TRANS_NONE;
      strip.b = pt.frame | 0;
      strip.setPos(Math.round(pt.x - camX - strip.d / 2), Math.round(pt.y - camY - strip.e / 2));
      strip.draw(g);
    }
  }
  for (const fx of world.floatingTexts) {
    const sx = Math.round(fx.x - camX);
    const sy = Math.round(fx.y - camY - fx.rise);
    font.drawText(g, fx.text, sx, sy, -1, 2, fx.tone || 2);
  }

  // Weather rain streaks (when weather enabled on storm themes) + lightning flash
  if (world.weatherEnabled && world.themeLevel >= 2) {
    g.setAlphaColor(195, 225, 255, 0.28);
    const phase = (state.tick || 0) * 7;
    for (let i = 0; i < 24; i++) {
      const rx = ((i * 53 + phase * 2) % (VIEW_W + 24)) - 12;
      const ry = ((i * 37 + phase * 5) % (VIEW_H + 24)) - 12;
      g.drawLine(rx, ry, rx - 3, ry + 8);
    }
  }
  if (world.lightningFlash > 0) {
    g.setAlphaColor(255, 255, 255, Math.min(0.85, world.lightningFlash * 0.4));
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // Context `[0]` interact cue (fb.java:7411-7470 menu/pointer_key.png) for chests, wells, switches & harvest props
  if (!asBackdrop && world.player && !world.player.dead && !world.cutsceneAutoPlay) {
    drawInteractCue(g, world, camX, camY, sheets, font, state.tick);
  }

  // Cutscene black bars (ab.x)
  if (world.letterbox > 0) {
    g.setColor(0, 0, 0);
    g.fillRect(0, 0, VIEW_W, world.letterbox);
    g.fillRect(0, VIEW_H - world.letterbox, VIEW_W, world.letterbox);
    if (!asBackdrop && world.specialCutscene && !world.finished) {
      font.drawText(g, '[Enter / 0 / Click] Bỏ qua', VIEW_W / 2, VIEW_H - 16, VIEW_W - 8, 2, 2);
    }
    return;
  }

  if (asBackdrop) return;

  // Damage border pulse (Pd.Pb)
  if (world.player && world.player.hurtFlash > 0) {
    g.setAlphaColor(255, 40, 40, Math.min(0.45, world.player.hurtFlash * 0.12));
    g.fillRect(0, 0, VIEW_W, 4);
    g.fillRect(0, VIEW_H - 4, VIEW_W, 4);
    g.fillRect(0, 0, 4, VIEW_H);
    g.fillRect(VIEW_W - 4, 0, 4, VIEW_H);
  }

  // Offscreen Directional Edge Indicators for Enemies / Objectives / CTF Flags (fb.java:7370-8293)
  drawOffscreenIndicators(g, world, camX, camY, sheets, state.tick);

  // Killfeed / Announcement Banner (h.b(Graphics))
  if (world.killfeed.length > 0) {
    let ky = 4;
    for (const entry of world.killfeed) {
      font.drawText(g, entry.text, VIEW_W / 2, ky, VIEW_W - 56, 2, 0);
      ky += font.height + 1;
    }
  }

  // HUD Bottom-Left: Coins + Eggs (clear of Pause softkey at x=2..22, y=298..318) & Bottom-Right: Equipped Primary/Secondary Weapon Count
  if (world.specialCutscene && !world.finished) {
    font.drawText(g, '[0] Bỏ qua cắt cảnh', VIEW_W / 2, VIEW_H - 38, VIEW_W - 12, 2, 2);
  }
  const p = world.player;
  const hudBottomY = VIEW_H - 18;
  if (p) {
    font.drawText(g, `^41~${p.coins}`, 26, hudBottomY, -1, 0, 2);
    font.drawText(g, `^43~${p.items[5] ?? 0}`, 4, hudBottomY - 19, -1, 0, 0);

    if (p.primaryWeapon >= 0 && p.primaryWeapon < 14) {
      const pCount = p.weapons[p.primaryWeapon] ?? 0;
      drawHudAmmoCount(g, font, sheets, WEAPON_ICON_CODES[p.primaryWeapon], pCount, VIEW_W - 4, hudBottomY, 0);
    }
    if (p.secondaryWeapon >= 0) {
      const sCount = p.secondaryWeapon < 14
        ? (p.weapons[p.secondaryWeapon] ?? 0)
        : (p.items[p.secondaryWeapon - 14] ?? 0);
      const sCode = p.secondaryWeapon < 14
        ? WEAPON_ICON_CODES[p.secondaryWeapon]
        : ITEM_ICON_CODES[p.secondaryWeapon - 14];
      drawHudAmmoCount(g, font, sheets, sCode, sCount, VIEW_W - 4, hudBottomY - 19, 1);
    }
  }

  // Top-Left CTF Scores (fb.java:8536-8605) or Top-Right Arena / Campaign Enemy Counter
  if (world.mode === 2 && !world.showLeaderboard) {
    const f0 = world.flags?.[0];
    const f1 = world.flags?.[1];
    const f0Taken = f0 && (f0.carrierId != null || Math.floor(f0.x / 30) !== f0.homeTx || Math.floor(f0.y / 30) !== f0.homeTy);
    const f1Taken = f1 && (f1.carrierId != null || Math.floor(f1.x / 30) !== f1.homeTx || Math.floor(f1.y / 30) !== f1.homeTy);
    font.drawText(g, `${f0Taken ? '^17~' : '^16~'}${world.teamScores[0] || 0}`, 4, 24, -1, 0, 0);
    font.drawText(g, `${f1Taken ? '^19~' : '^18~'}${world.teamScores[1] || 0}`, 4, 42, -1, 0, 0);
  }
  if (!world.isCampaign && !world.showLeaderboard && p) {
    font.drawText(g, `^9~${p.kills}`, VIEW_W - 4, 6, -1, 1, 0);
    font.drawText(g, `^39~${p.deaths}`, VIEW_W - 4, 22, -1, 1, 1);
    if (world.mode === 1) {
      font.drawText(g, `^20~${world.teamScores[p.team] || 0}`, VIEW_W - 4, 38, -1, 1, 2);
    }
  } else if (world.isCampaign) {
    const aliveEnemies = world.actors.filter((a) => !a.dead && a.team !== 0).length;
    const pendingEnemies = world.spawners.reduce((acc, s) => acc + Math.max(0, s.remaining), 0);
    const totalLeft = aliveEnemies + pendingEnemies;
    font.drawText(g, `^9~${totalLeft}`, VIEW_W - 4, 6, -1, 1, totalLeft === 0 ? 2 : 0);
  }

  // Leaderboard Overlay (fb.R, toggled with key `9` or when waiting to respawn)
  if (!world.isCampaign && world.showLeaderboard) {
    renderLeaderboard(g, world, sheets, font);
  }

  // Respawn countdown when MP player is dead
  if (!world.isCampaign && p && p.dead && p.respawnTimer > 0) {
    const secLeft = Math.ceil(p.respawnTimer / 25);
    font.drawBigDigits(g, String(secLeft), Math.floor(VIEW_W / 2) - 8, VIEW_H - 46);
  }

  // Softkey: Left = Pause (2)
  drawSoftkey(g, sheets, false, 2);
}

function drawHudAmmoCount(g, font, sheets, iconCode, count, rightX, y, tone) {
  if (count === -1 && sheets.menuInf) {
    const infW = sheets.menuInf.a.width;
    g.drawImage(sheets.menuInf.a, rightX - infW, y + 1, 0);
    font.drawText(g, iconCode, rightX - infW - 2, y, -1, 1, tone);
  } else {
    font.drawText(g, `${iconCode}${count}`, rightX, y, -1, 1, tone);
  }
}

function drawObstacle(g, obs, camX, camY, sheets, tick) {
  const sheetMap = {
    0: sheets.walls,
    1: sheets.woodWalls,
    2: sheets.gates,
    3: obs.extra === 1 ? sheets.bombakaHouseBottom : sheets.houseBottom,
    4: sheets.treeStubs,
    5: sheets.well,
    7: sheets.box,
  };
  const strip = sheetMap[obs.type];
  if (!strip) return;
  const [ox, oy] = OBSTACLE_OFFSETS[obs.type] || [0, 0];
  const liftY = obs.rocketLiftY || 0;

  // Port of j.java:282-286 — Escape rocket house exhaust sparks
  if (obs.type === 3 && (obs.rocketLaunching || liftY < 0) && sheets.rocketSparks) {
    const sp = sheets.rocketSparks;
    sp.c = TRANS_NONE;
    sp.b = Math.floor((tick || 0) / 2) % sp.h;
    const baseX = obs.x + ox - camX;
    const baseY = obs.y + oy + liftY - camY;
    for (const [ex, ey] of [[48, 150], [101, 148], [125, 111]]) {
      sp.setPos(baseX + ex - (sp.d >> 1), baseY + ey - (sp.e >> 1));
      sp.draw(g);
    }
  }

  strip.c = TRANS_NONE;
  strip.b = obs.frame | 0;
  strip.setPos(
    obs.x + (obs.jx || 0) + ox + (obs.shakeX || 0) - camX,
    obs.y + (obs.jy || 0) + oy + liftY + (obs.shakeY || 0) - camY
  );
  strip.draw(g);

  // Port of j.java:296-298 — Well bail bucket centered at (obs.x + 5, obs.y + 15)
  if (obs.type === 5 && sheets.wellBail) {
    const wb = sheets.wellBail;
    wb.c = TRANS_NONE;
    wb.b = Math.max(0, Math.min(wb.h - 1, obs.bailFrame | 0));
    wb.setPos(obs.x - camX + 5 - (wb.d >> 1), obs.y - camY + 15 - (wb.e >> 1));
    wb.draw(g);
  }
}

function drawProp(g, prop, camX, camY, sheets) {
  if (!prop) return;
  const map = {
    0: sheets.stones20,
    1: sheets.stones30,
    2: sheets.bushesBig,
    3: sheets.bushesBananas,
    4: sheets.telegaBricks,
    5: sheets.ridge,
  };
  const strip = map[prop.objType];
  if (!strip) return;
  strip.c = TRANS_NONE;
  strip.b = prop.objSub % Math.max(1, strip.h);
  strip.setPos(prop.px - (strip.d >> 1) - camX, prop.py - (strip.e >> 1) - camY);
  strip.draw(g);
}

function drawPickup(g, pk, camX, camY, sheets, tick) {
  const sx = Math.round(pk.x - camX);
  const sy = Math.round(pk.y - camY);
  let strip = sheets.coin;
  let frame = Math.floor(tick / 3) % 12;
  switch (pk.type) {
    case 1: strip = sheets.trampoline; frame = Math.floor(tick / 4) % (strip?.h || 8); break;
    case 2: strip = sheets.berserker; frame = Math.floor(tick / 3) % (strip?.h || 12); break;
    case 3: strip = sheets.invisible; frame = Math.floor(tick / 3) % (strip?.h || 12); break;
    case 4: strip = sheets.banana; frame = 0; break;
    case 5: strip = sheets.sockItem || sheets.sockWeapon; frame = 0; break;
    case 7: strip = sheets.brick; frame = 0; break;
    case 8: strip = sheets.rabberMelon; frame = Math.floor(tick / 4) % 3; break;
    case 9: strip = sheets.melonThr; frame = Math.floor(tick / 4) % 3; break;
    case 10: strip = sheets.carrot; frame = 0; break;
    case 11: strip = sheets.melon; frame = 2; break;
    case 12: strip = sheets.kaska; frame = Math.floor(tick / 3) % (strip?.h || 12); break;
    case 13: strip = sheets.ananas; frame = 0; break;
    case 14: strip = sheets.bomb; frame = 1; break;
    case 15: strip = sheets.mine; frame = 0; break;
    case 16: strip = sheets.bag; frame = Math.floor(tick / 5) % 2; break;
    case 17: strip = sheets.coin; frame = Math.floor(tick / 2) % 12; break;
    default: break;
  }
  if (!strip) return;
  const bob = pk.type === 1 ? 0 : Math.round(Math.sin(tick * 0.2 + pk.tx + pk.ty) * 1.2);
  strip.c = TRANS_NONE;
  strip.b = frame % Math.max(1, strip.h);
  strip.setPos(sx - (strip.d >> 1), sy - (strip.e >> 1) - (pk.type === 1 ? 0 : 2) + bob);
  strip.draw(g);
}

function drawCtfFlag(g, flag, camX, camY, sheets, tick) {
  const sx = Math.round(flag.x - camX);
  const sy = Math.round(flag.y - camY);
  if (sheets.ctfFlag) {
    sheets.ctfFlag.c = TRANS_NONE;
    sheets.ctfFlag.b = flag.team;
    const wave = Math.round(Math.sin((tick || 0) * 0.25) * 1);
    sheets.ctfFlag.setPos(sx - (sheets.ctfFlag.d >> 1), sy - (sheets.ctfFlag.e >> 1) - (flag.carrierId ? 18 : 6) + wave);
    sheets.ctfFlag.draw(g);
  }
}

function drawBomb(g, bomb, camX, camY, sheets) {
  // Port of hb.java:77-92 — environmental hazards (-1, -2, -3) have no visible sprite
  if (bomb.kind === -1 || bomb.kind === -2 || bomb.kind === -3) return;

  const sx = Math.round(bomb.px / 10 - camX);
  const sy = Math.round(bomb.py / 10 - camY);
  const z = Math.round(bomb.pz / 10);

  // Ground shadow for airborne / rolling weapons (u.java:262-293)
  if (!bomb.isTrap) {
    const scale = Math.max(0.4, 1 - z / 90);
    drawGroundShadow(g, sx, sy + 5, 8 * scale, 4 * scale, 0.26 * scale);
  }

  const map = {
    0: sheets.melon,
    1: sheets.melonHard,
    2: sheets.brick,
    3: sheets.melonThr,
    4: sheets.melonThrHard,
    5: sheets.rabberMelon,
    6: sheets.rabberMelonHard,
    7: sheets.ananas,
    8: sheets.ananasHard,
    9: bomb.stuck ? (sheets.sockItem || sheets.sockWeapon) : sheets.sockWeapon,
    10: sheets.bananaSkin,
    11: sheets.rake,
    12: sheets.bomb,
    13: sheets.mine,
    '-4': sheets.spittleGum,
    '-5': sheets.cannonCore,
    '-6': sheets.rocket,
  };
  const strip = map[String(bomb.kind)];
  if (!strip) return;

  const moving = (bomb.vx || 0) !== 0 || (bomb.vy || 0) !== 0;
  let frame = 0;
  let transform = TRANS_NONE;
  let dx = 0;
  let dy = 0;

  if (bomb.kind === 11) {
    // Port of hb.java:323, 777, 1718-1723 — Rake lies flat (frame 9), snaps up (10..13) when triggered, offset (+10, +5)
    dx = 10;
    dy = 5;
    if ((bomb.rearmCooldown || 0) > 0) {
      const snap = Math.min(3, Math.floor((12 - Math.min(12, bomb.rearmCooldown)) / 3));
      frame = 10 + snap;
    } else {
      frame = 9;
    }
  } else if (bomb.kind === 10) {
    // Port of hb.java:340 — Banana peel keeps one static random angle
    frame = (bomb.id || 0) % Math.max(1, strip.h);
  } else if (bomb.kind === 13) {
    frame = 0;
  } else if (bomb.kind === 0 || bomb.kind === 1) {
    // Port of hb.java:141, 152, 686 — Stationary melon rests at frame 2, rolls when kicked
    frame = moving ? Math.floor(bomb.frame / 2) % strip.h : 2;
  } else if (bomb.kind === 12) {
    // Port of hb.java:371 — Time bomb holds random angle when stationary, tumbles when kicked
    frame = moving ? Math.floor(bomb.frame / 2) % strip.h : (bomb.id || 0) % strip.h;
  } else if (bomb.kind === 9) {
    // Port of hb.java:355, 910 — Stinky sock spins while flying, rests when stuck
    frame = bomb.stuck ? (bomb.id || 0) % strip.h : Math.floor(bomb.frame / 2) % strip.h;
  } else if (bomb.kind === -6) {
    // Port of hb.java:123, 1566-1620 — Rocket points along travel vector (frame 0=up, 1=down, ROT90=right, ROT270=left)
    const vx = bomb.vx || 0;
    const vy = bomb.vy || 0;
    if (Math.abs(vx) >= Math.abs(vy)) {
      frame = 0;
      transform = vx >= 0 ? TRANS_ROT90 : TRANS_ROT270;
    } else {
      frame = vy > 0 ? 1 : 0;
      transform = TRANS_NONE;
    }
    if (sheets.rocketSparks) {
      const sp = sheets.rocketSparks;
      sp.c = TRANS_NONE;
      sp.b = Math.floor(bomb.frame / 2) % sp.h;
      const tailDx = Math.abs(vx) >= Math.abs(vy) ? (vx >= 0 ? -10 : 10) : 0;
      const tailDy = Math.abs(vx) >= Math.abs(vy) ? 0 : (vy > 0 ? -10 : 10);
      sp.setPos(sx + tailDx - (sp.d >> 1), sy - z + tailDy - (sp.e >> 1));
      sp.draw(g);
    }
  } else {
    frame = Math.floor(bomb.frame / 2) % Math.max(1, strip.h);
  }

  const outW = transform >= 4 ? strip.e : strip.d;
  const outH = transform >= 4 ? strip.d : strip.e;
  strip.c = transform;
  strip.b = Math.max(0, Math.min(strip.h - 1, frame));
  strip.setPos(sx + dx - (outW >> 1), sy + dy - z - (outH >> 1));
  strip.draw(g);
  strip.c = TRANS_NONE;

  // Port of hb.java:1696-1712 — Time bomb fuse spark
  if (bomb.kind === 12 && sheets.spark) {
    sheets.spark.c = TRANS_NONE;
    sheets.spark.b = Math.floor((bomb.fuse || 0) / 2) % sheets.spark.h;
    sheets.spark.setPos(sx - (sheets.spark.d >> 1) + 1, sy - z - 15 - (sheets.spark.e >> 1));
    sheets.spark.draw(g);
  }
}

function drawExplosionTile(g, exp, camX, camY, sheets) {
  const stripMap = {
    fire: sheets.explosionFire,
    melon: sheets.melonExplosion,
    melonHard: sheets.melonExplosionHard,
    ananas: sheets.ananasExploding,
    brick: sheets.brickExplosion,
    bomb: sheets.bombExplosion,
    gas: sheets.cloudGreenMedium,
  };
  const strip = stripMap[exp.style] || sheets.explosionFire;
  if (!strip) return;
  strip.c = TRANS_NONE;
  strip.b = Math.min(strip.h - 1, exp.frame | 0);
  strip.setPos(exp.tx * 30 + 15 - (strip.d >> 1) - camX, exp.ty * 30 + 15 - (strip.e >> 1) - camY);
  strip.draw(g);
}

/**
 * Port of l.java:33-104 (case 0) — 12-frame directional head/status overlay synced with 32-frame walk bobbing.
 */
function drawAttachOverlay(g, ovrStrip, baseFrame, sx, sy, z, attachIdx) {
  if (!ovrStrip) return;
  const spec = L_ATTACH_OFFSETS[attachIdx] || [0, 0, 0, 1];
  let dx = spec[0];
  let dy = spec[1];
  const useRawFrame = spec[2] === 1;
  let ovrFrame = baseFrame;

  if (!useRawFrame) {
    if (baseFrame >= 12 && baseFrame <= 16) {
      // Walking down (q.I[0])
      ovrFrame = 0;
      const step = baseFrame - 12;
      if (step === 2 || step === 3) dx -= 1;
    } else if (baseFrame >= 17 && baseFrame <= 21) {
      // Walking left (q.J[0])
      ovrFrame = 3;
      const step = baseFrame - 17;
      if (step === 2 || step === 3) dy -= 1;
      dx += 2;
    } else if (baseFrame >= 22 && baseFrame <= 26) {
      // Walking up (q.K[0])
      ovrFrame = 6;
      const step = baseFrame - 22;
      if (step === 2 || step === 3) dx -= 1;
      dy += 2;
    } else if (baseFrame >= 27 && baseFrame <= 31) {
      // Walking right (q.L[0])
      ovrFrame = 9;
      const step = baseFrame - 27;
      if (step === 0 || step === 1) dy -= 1;
      dx -= 2;
    }
  }

  ovrStrip.c = TRANS_NONE;
  ovrStrip.b = Math.max(0, Math.min(ovrStrip.h - 1, ovrFrame));
  ovrStrip.setPos(sx - (ovrStrip.d >> 1) + dx, sy - z - (ovrStrip.e >> 1) + dy);
  ovrStrip.draw(g);
}

function drawActor(g, actor, world, camX, camY, sheets, tick) {
  if (actor.burrowTicks > 0) return;
  if (actor.invisTicks > 0 && actor !== world.player) return;
  const sx = Math.round(actor.px / 10 - camX);
  const sy = Math.round(actor.py / 10 - camY);
  const z = Math.round(actor.pz / 10);

  // Ground shadow (q.java:4482-4505 — soft oval fallback scales with jump altitude z)
  const scale = actor.invisTicks > 0 ? 0.55 : Math.max(0.45, 1 - z / 100);
  const baseRx = actor.charType === 2 ? 20 : actor.charType === 3 ? 14 : 11;
  const baseRy = actor.charType === 2 ? 10 : actor.charType === 3 ? 7 : 5;
  drawGroundShadow(g, sx, sy + 7, baseRx * scale, baseRy * scale, actor.invisTicks > 0 ? 0.16 : 0.28 * scale);

  // Dying animation (q.java:1004-1035)
  if (actor.dead) {
    const deathStrip = actor.charType === 0
      ? sheets.pipyakaExplosion
      : actor.charType === 3
        ? sheets.ulityakaExplosion
        : actor.charType === 4
          ? sheets.cannonDeath
          : actor.charType === 9
            ? sheets.spiderExploding
            : sheets.bombakaFlow;
    if (deathStrip) {
      deathStrip.c = TRANS_NONE;
      deathStrip.b = Math.min(deathStrip.h - 1, Math.floor(actor.deathAnimIdx || 0));
      deathStrip.setPos(sx - (deathStrip.d >> 1), sy - z - (deathStrip.e >> 1));
      deathStrip.draw(g);
    }
    return;
  }

  // Spawning animation (q.java:170, 180, 4581)
  if (actor.spawning) {
    const spStrip = actor.charType === 0 ? sheets.egg : sheets.bombakaSpawn;
    if (spStrip) {
      const spIdx = actor.charType === 0
        ? Math.min(spStrip.h - 1, Math.floor(((actor.spawnFrame || 0) * spStrip.h) / 8))
        : Math.min(spStrip.h - 1, actor.spawnFrame | 0);
      spStrip.c = TRANS_NONE;
      spStrip.b = spIdx;
      spStrip.setPos(sx - (spStrip.d >> 1), sy - z - (spStrip.e >> 1));
      spStrip.draw(g);
    }
    return;
  }

  // Base character sprite & frame sequence (q.java:19-23, 4538-4578)
  const charMap = {
    0: sheets.pipyaka,
    1: sheets.bombaka,
    2: sheets.slonyaka || sheets.bombaka,
    3: sheets.ulityaka,
    4: sheets.cannon,
    5: sheets.bombaka,
    6: sheets.bombaka,
    7: sheets.bombaka,
    8: sheets.bombaka,
    9: sheets.spider,
  };
  const strip = charMap[actor.charType] || sheets.bombaka;
  let frame = 0;
  if (strip) {
    const dirBase = actor.dir === 0 ? 12 : actor.dir === 1 ? 17 : actor.dir === 2 ? 22 : 27;
    if (actor.charType === 9) {
      frame = actor.dashing ? 6 + (Math.floor(tick / 2) % 4) : Math.floor(tick / 2) % 6;
    } else if (actor.charType === 3) {
      const uBase = actor.dir === 0 ? 12 : actor.dir === 1 ? 16 : actor.dir === 2 ? 20 : 24;
      frame = actor.moving ? uBase + (Math.floor(tick / 2) % 4) : (actor.dir * 3);
    } else if (actor.charType === 4) {
      frame = Math.min(strip.h - 1, actor.dir * 3);
    } else {
      frame = actor.moving ? dirBase + (Math.floor(tick / 2) % 5) : (actor.dir * 3);
    }

    if (actor.invisTicks <= 0) {
      strip.c = TRANS_NONE;
      strip.b = Math.max(0, Math.min(strip.h - 1, frame));
      strip.setPos(sx - (strip.d >> 1), sy - z - (strip.e >> 1));
      strip.draw(g);

      // Port of q.java:3931-3950 — Idle eyes rolling animation when facing camera (dir === 0)
      if (!actor.moving && actor.dir === 0 && !actor.stunTicks) {
        if (actor.charType === 0 && sheets.pipyakaEyesRolling) {
          const cycle = (tick + (actor.id || 0) * 37) % 140;
          if (cycle < 16) {
            const er = sheets.pipyakaEyesRolling;
            er.c = TRANS_NONE;
            er.b = Math.floor(cycle / 2) % er.h;
            er.setPos(sx - (er.d >> 1), sy - z - (er.e >> 1) - 4);
            er.draw(g);
          }
        } else if (actor.charType === 1 && sheets.bombakaEyesRolling) {
          const cycle = (tick + (actor.id || 0) * 43) % 160;
          if (cycle < 12) {
            const er = sheets.bombakaEyesRolling;
            er.c = TRANS_NONE;
            er.b = Math.floor(cycle / 2) % er.h;
            er.setPos(sx - (er.d >> 1), sy - z - (er.e >> 1) - 1);
            er.draw(g);
          }
        }
      }

      // Port of q.java:4549-4569 — Pipyaka wounded bandaid/hurt overlay below 50% HP
      if (actor.charType === 0 && actor.maxHp > 0 && actor.hp < actor.maxHp / 2 && sheets.pipyakaHurt1) {
        drawAttachOverlay(g, sheets.pipyakaHurt1, frame, sx, sy, z, 9);
      }

      // Port of l.java:105-119 (case 1) & q.java:4739-4748 — 32-frame walk-synced enemy skins
      const drawFullSkin = (skinStrip) => {
        if (!skinStrip) return;
        skinStrip.c = TRANS_NONE;
        skinStrip.b = Math.max(0, Math.min(skinStrip.h - 1, frame));
        skinStrip.setPos(sx - (skinStrip.d >> 1), sy - z - (skinStrip.e >> 1));
        skinStrip.draw(g);
      };
      if (actor.charType === 5) drawFullSkin(sheets.skinKamikadze);
      if (actor.charType === 6) drawFullSkin(sheets.skinRocketman);
      if (actor.charType === 7 || actor.charType === 8) drawFullSkin(sheets.skinMiner);
    }

    // Port of q.java:4575-4577, 4753-4838 & fb.java:3772-3775 — Status head gear (drawn even while invisible for local player!)
    if (actor.invisTicks > 0 && actor === world.player && sheets.invisible) {
      drawAttachOverlay(g, sheets.invisible, frame, sx, sy, z, 1);
    } else if (actor.berserkTicks > 0 && sheets.berserker) {
      drawAttachOverlay(g, sheets.berserker, frame, sx, sy, z, 0);
    } else if (actor.kaskaTicks > 0 && sheets.kaska) {
      drawAttachOverlay(g, sheets.kaska, frame, sx, sy, z, 12);
    } else if (actor.poisonTicks > 0 && sheets.skinSockHelm) {
      drawAttachOverlay(g, sheets.skinSockHelm, frame, sx, sy, z, 8);
    }

    // Port of q.java:3226 — Orbiting stun stars above stunned character's head
    if (actor.stunTicks > 0 && sheets.starsWhite) {
      const st = sheets.starsWhite;
      st.c = TRANS_NONE;
      for (let sIdx = 0; sIdx < 3; sIdx++) {
        const ang = (tick * 0.25) + (sIdx * Math.PI * 2) / 3;
        const ox = Math.round(Math.cos(ang) * 11);
        const oy = Math.round(Math.sin(ang) * 4) - 16;
        st.b = (tick + sIdx * 7) % st.h;
        st.setPos(sx + ox - (st.d >> 1), sy - z + oy - (st.e >> 1));
        st.draw(g);
      }
    }
  }
}

/**
 * Port of q.a(Graphics) (q.java:4589-4725) — Authentic J2ME segmented capsule sprite HP bar.
 * Renders hp_pod_l + hp_pod_m + hp_pod_r + hp_scores (and extra blue row hp_scores_extra on Carrot overheal).
 */
function drawActorHpBar(g, actor, camX, camY, sheets) {
  if (actor.maxHp <= 0) return;
  const sx = Math.round(actor.px / 10 - camX);
  const sy = Math.round(actor.py / 10 - Math.round(actor.pz / 10) - camY - 24);
  if (sx < -30 || sx > VIEW_W + 30 || sy < -20 || sy > VIEW_H + 20) return;

  const podL = sheets.hpPodL;
  const podM = sheets.hpPodM;
  const podR = sheets.hpPodR;
  const scores = sheets.hpScores;
  const scoresExtra = sheets.hpScoresExtra;

  if (!podL || !podM || !podR || !scores) {
    // Graceful fallback only if sprites failed to load
    const ratio = Math.max(0, Math.min(1, actor.hp / actor.maxHp));
    const barW = 24;
    g.setColor(20, 20, 20);
    g.fillRect(sx - 13, sy - 1, barW + 2, 5);
    g.setColor(actor.team === 0 ? 95 : 255, actor.team === 0 ? 255 : 75, actor.team === 0 ? 95 : 75);
    g.fillRect(sx - 12, sy, Math.max(1, Math.round(barW * ratio)), 3);
    return;
  }

  // Port of q.java:1125-1142 — 30 HP per pip (2..6 pips; bosses > 180 HP scale across 6 pips)
  const pipCount = Math.max(2, Math.min(6, Math.ceil(actor.maxHp / 30)));
  const hpPerPip = actor.maxHp > 180 ? actor.maxHp / pipCount : Math.max(1, Math.min(30, actor.maxHp / pipCount));
  const extraHp = Math.max(0, actor.hp - actor.maxHp);
  const hasExtra = extraHp > 0 && Boolean(scoresExtra);
  const rowOff = hasExtra ? 5 : 0;

  const drawPodRow = (slots, centerY, scoreStrip, filledHp, perSlotHp) => {
    const midCount = Math.max(0, slots - 2);
    const midW = midCount * podM.d;
    podL.c = TRANS_NONE;
    podM.c = TRANS_NONE;
    podR.c = TRANS_NONE;
    scoreStrip.c = TRANS_NONE;

    const podY = centerY - (podL.e >> 1);
    const leftX = sx + 1 - (midW >> 1) - podL.d - 1;
    podL.b = 0;
    podL.setPos(leftX, podY);
    podL.draw(g);

    for (let m = 0; m < midCount; m++) {
      podM.b = 0;
      podM.setPos(sx + 1 - (midW >> 1) + m * podM.d, podY);
      podM.draw(g);
    }

    podR.b = 0;
    podR.setPos(sx + 1 + (midW >> 1), podY);
    podR.draw(g);

    // Pips centered inside pod tray (q.java:4674-4676: frame 0=full, frame 8=half)
    const startPipX = sx + 1 - Math.floor((slots * podM.d) / 2);
    const pipY = centerY - (scoreStrip.e >> 1);
    const clampedHp = Math.max(0, filledHp);
    for (let i = 0; i < slots; i++) {
      const rem = clampedHp - i * perSlotHp;
      if (rem <= 0) break;
      scoreStrip.b = rem >= perSlotHp ? 0 : 8;
      scoreStrip.setPos(startPipX + i * 6, pipY);
      scoreStrip.draw(g);
    }
  };

  drawPodRow(pipCount, sy - rowOff, scores, Math.min(actor.hp, actor.maxHp), hpPerPip);
  if (hasExtra) {
    drawPodRow(3, sy + rowOff, scoresExtra, extraHp, 30);
  }
}

function drawInteractCue(g, world, camX, camY, sheets, font, tick) {
  const p = world.player;
  const dx = p.dir === 1 ? -1 : p.dir === 3 ? 1 : 0;
  const dy = p.dir === 2 ? -1 : p.dir === 0 ? 1 : 0;
  const ftx = p.tx + dx;
  const fty = p.ty + dy;
  const frontObs = world.inBounds(ftx, fty) ? world.tiles[ftx][fty].d : null;
  const wellObs = world.findMultiTileObsAt?.(ftx, fty, (o) => o.isWell);
  const chestObs = world.findMultiTileObsAt?.(ftx, fty, (o) => o.type === 7);
  const hasShop = Boolean(chestObs);
  const hasWell = Boolean(wellObs && wellObs.wellReady && p.hp < p.maxHp);
  const hasTrigger = world.triggers.some(
    (tr) => !tr.fired && tr.active && tr.needInteract && (
      (ftx >= tr.tx && ftx < tr.tx + tr.w && fty >= tr.ty && fty < tr.ty + tr.h) ||
      (p.tx >= tr.tx && p.tx < tr.tx + tr.w && p.ty >= tr.ty && p.ty < tr.ty + tr.h)
    )
  );
  const hasHarvest = (!frontObs || frontObs.removed || frontObs.type === -1) && world.pickups.some(
    (pk) => !pk.removed && pk.tx === ftx && pk.ty === fty &&
      (pk.type === 4 || pk.type === 7 || pk.type === 10)
  );
  if (!hasShop && !hasWell && !hasTrigger && !hasHarvest) return;

  const ix = Math.round(ftx * 30 + 15 - camX);
  const iy = Math.round(fty * 30 - 6 - Math.round(Math.sin(tick * 0.35) * 2) - camY);
  if (sheets.menuPointerKey) {
    sheets.menuPointerKey.c = TRANS_NONE;
    sheets.menuPointerKey.b = Math.floor(tick / 6) % sheets.menuPointerKey.h;
    sheets.menuPointerKey.setPos(ix - (sheets.menuPointerKey.d >> 1), iy - sheets.menuPointerKey.e);
    sheets.menuPointerKey.draw(g);
  }
  const label = hasShop ? '[0] Cửa hàng' : hasWell ? '[0] Hồi máu' : hasHarvest ? '[0] Thu hoạch' : '[0] Kích hoạt';
  font.drawText(g, label, VIEW_W / 2, VIEW_H - 36, VIEW_W - 12, 2, 2);
}

/**
 * Port of fb.b(Graphics) (fb.java:7480-8073) — Draw 8-direction rotated char_arrows.png indicator on viewport edge.
 * Frames 0..9 point DOWN; frames 10..19 point TOP-LEFT; MIDP transforms orient them toward the offscreen target.
 */
function drawDirectionalArrow(g, arrows, ax, ay, colorIdx, inset = 0, avoidTopRightY = 26) {
  let frame = colorIdx;
  let transform = TRANS_NONE;
  let px = 0;
  let py = 0;

  if (ax < 0) {
    if (ay < 0) {
      // Top-Left corner
      frame = 10 + colorIdx;
      transform = TRANS_NONE;
      px = inset;
      py = inset;
    } else if (ay > VIEW_H) {
      // Bottom-Left corner
      frame = 10 + colorIdx;
      transform = TRANS_ROT270;
      px = inset;
      py = VIEW_H - arrows.e - inset;
    } else {
      // Left edge -> point LEFT
      frame = colorIdx;
      transform = TRANS_ROT90;
      px = inset;
      py = Math.max(2, Math.min(VIEW_H - arrows.e - 2, ay - (arrows.e >> 1)));
    }
  } else if (ax > VIEW_W) {
    if (ay < 0) {
      // Top-Right corner (keep clear of top-right enemy/score HUD)
      frame = 10 + colorIdx;
      transform = TRANS_ROT90;
      px = VIEW_W - arrows.d - inset;
      py = Math.max(avoidTopRightY, inset);
    } else if (ay > VIEW_H) {
      // Bottom-Right corner
      frame = 10 + colorIdx;
      transform = TRANS_ROT180;
      px = VIEW_W - arrows.d - inset;
      py = VIEW_H - arrows.e - inset;
    } else {
      // Right edge -> point RIGHT
      frame = colorIdx;
      transform = TRANS_ROT270;
      px = VIEW_W - arrows.d - inset;
      py = Math.max(avoidTopRightY, Math.min(VIEW_H - arrows.e - 2, ay - (arrows.e >> 1)));
    }
  } else if (ay < 0) {
    // Top edge -> point UP
    frame = colorIdx;
    transform = TRANS_ROT180;
    px = Math.max(2, Math.min(VIEW_W - arrows.d - 44, ax - (arrows.d >> 1)));
    py = inset;
  } else {
    // Bottom edge -> point DOWN
    frame = colorIdx;
    transform = TRANS_NONE;
    px = Math.max(2, Math.min(VIEW_W - arrows.d - 2, ax - (arrows.d >> 1)));
    py = VIEW_H - arrows.e - inset;
  }

  arrows.c = transform;
  arrows.b = frame;
  arrows.setPos(px, py);
  arrows.draw(g);
  arrows.c = TRANS_NONE;
}

function drawOffscreenIndicators(g, world, camX, camY, sheets, tick) {
  const arrows = sheets.charArrows;
  if (!arrows) return;

  // Objective marker (fb.java:7370-7755): target reticle + bouncing white arrow on-screen, or bouncing white arrow on edge
  if (world.objective) {
    const ox = Math.round(world.objective.x * 30 + 15 - camX);
    const oy = Math.round(world.objective.y * 30 + 15 - camY);
    const bounceWave = (tick || 0) % 8;
    const bounce = (bounceWave > 4 ? 8 - bounceWave : bounceWave) - 1;
    if (ox >= 0 && ox <= VIEW_W && oy >= 0 && oy <= VIEW_H) {
      if (sheets.menuTarget) {
        sheets.menuTarget.c = TRANS_NONE;
        sheets.menuTarget.b = Math.floor((tick || 0) / 4) % sheets.menuTarget.h;
        sheets.menuTarget.setPos(ox - (sheets.menuTarget.d >> 1), oy - (sheets.menuTarget.e >> 1));
        sheets.menuTarget.draw(g);
      }
      arrows.c = TRANS_NONE;
      arrows.b = 0; // white downward pointer
      const arrowY = oy - 24 + bounce;
      arrows.setPos(ox - (arrows.d >> 1), arrowY);
      arrows.draw(g);
      // Port of fb.java:7400-7470 — contextual key hint icon (pointer_key.png) for tutorial objectives (kind 1..3)
      const objKind = world.objective.kind | 0;
      if (sheets.menuPointerKey && (objKind === 1 || objKind === 2 || (objKind === 3 && world.player && world.player.tx === world.objective.x && world.player.ty === world.objective.y))) {
        const pk = sheets.menuPointerKey;
        pk.c = TRANS_NONE;
        pk.b = Math.max(0, Math.min(pk.h - 1, objKind - 1));
        pk.setPos(ox - (pk.d >> 1), arrowY - pk.e);
        pk.draw(g);
      }
    } else {
      drawDirectionalArrow(g, arrows, ox, oy, 0, Math.max(0, bounce), 26);
    }
  }

  // Offscreen actor indicators (fb.java:7774-8073)
  const avoidY = !world.isCampaign ? (world.mode === 1 ? 54 : 38) : 26;
  for (const a of world.actors) {
    if (a.dead || a === world.player || a.burrowTicks > 0 || (a.invisTicks > 0 && a.team !== world.player?.team)) continue;
    const ax = Math.round(a.px / 10 - camX);
    const ay = Math.round(a.py / 10 - camY);
    if (ax >= 0 && ax <= VIEW_W && ay >= 0 && ay <= VIEW_H) continue;
    const colorIdx = world.isCampaign
      ? (a.team === 0 ? 7 : 2)
      : (a.team === 0 ? 7 : a.team === 1 ? 2 : a.team === 2 ? 4 : 5);
    drawDirectionalArrow(g, arrows, ax, ay, colorIdx, 0, avoidY);
  }

  // Offscreen CTF flags (fb.java:8074-8293 — frames 20=blue, 21=red, no rotation)
  if (world.mode === 2 && world.flags) {
    arrows.c = TRANS_NONE;
    for (const f of world.flags) {
      const fx = Math.round(f.x - camX);
      const fy = Math.round(f.y - camY);
      if (fx >= 0 && fx <= VIEW_W && fy >= 0 && fy <= VIEW_H) continue;
      arrows.b = 20 + (f.team & 1);
      arrows.setPos(
        Math.max(2, Math.min(VIEW_W - arrows.d - 2, fx - (arrows.d >> 1))),
        Math.max(avoidY, Math.min(VIEW_H - arrows.e - 2, fy - (arrows.e >> 1)))
      );
      arrows.draw(g);
    }
  }
}

function renderLeaderboard(g, world, sheets, font) {
  const sorted = [...world.actors]
    .filter((a) => a.isPlayerOrBot)
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const rows = Math.min(8, Math.max(3, sorted.length + (world.isTeamMode ? 2 : 1)));
  const cols = 10;
  const bx = Math.round((VIEW_W - cols * 20) / 2);
  const by = Math.round((VIEW_H - rows * 20) / 2);
  drawFragswinBox(g, sheets.fragswin, bx, by, cols, rows);

  let cy = by + 10;
  if (world.isTeamMode) {
    font.drawText(g, `^7~${world.teamScores[0] || 0}`, bx + 12, cy, -1, 0, 0);
    font.drawText(g, `^2~${world.teamScores[1] || 0}`, bx + cols * 20 - 12, cy, -1, 1, 0);
    cy += 18;
  }
  for (const a of sorted) {
    const icon = `^${a.team === 0 ? 7 : 2}~ `;
    font.drawText(g, `${icon}${a.name || 'Bot'}`, bx + 12, cy, -1, 0, a === world.player ? 2 : 0);
    font.drawText(g, `${a.kills}/${a.deaths}`, bx + cols * 20 - 12, cy, -1, 1, 0);
    cy += 16;
  }
}

function getWeaponOrItemTitle(id, font) {
  const raw = font.workshopStrings[id + 1] || '';
  const firstLine = raw.split('\n')[0].trim();
  if (firstLine) return firstLine;
  const names = [
    'Dưa hấu xanh', 'Dưa hấu đỏ', 'Gạch ngói', 'Dưa xanh cao su', 'Dưa đỏ cao su',
    'Dưa lăn', 'Dưa lăn cải tiến', 'Dứa', 'Dứa rừng', 'Tất thối',
    'Vỏ chuối', 'Bừa cào', 'Bom', 'Bom bẫy',
    'Quả chuối', 'Mũ giác đấu', 'Mũ tàng hình', 'Mũ bảo vệ', 'Cà rốt', 'Trứng phục sinh',
  ];
  return names[id] || `#${id}`;
}

function getCreditsText() {
  return (
    'Pipyaki `2~PRO\n`0~version 1.1\n\n' +
    '`2~Directed by:\n`0~Pluschevsky Dmitry\nSlobodenyuk Sasha\n\n' +
    '`2~Produced by:\n`0~Pershakov Sergey\n\n' +
    '`2~Programmed by:\n`0~Rusyakin Vasily\nPershakov Sergey\nKarpushina Maria\n\n' +
    '`2~Art by:\n`0~Lyukshin Alexey\nOrlov Maxim\n\n' +
    '`2~Music by:\n`0~DJ Paul Mira\n\n' +
    '`2~Marketing by:\n`0~Kovalev Leonid\n\n' +
    '(c) 2010 DaSuppaStudios Ltd.\nWeb Port 1:1 Fidelity'
  );
}
