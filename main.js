/* Idle Rampart — an idle/incremental RPG with tower defense aspects. */
"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

// ---------- Road ----------
const PATH = [
  { x: -30, y: 90 },
  { x: 480, y: 90 },
  { x: 480, y: 300 },
  { x: 160, y: 300 },
  { x: 160, y: 500 },
  { x: 560, y: 500 },
];
const KEEP = { x: 600, y: 500 };
const ROAD_W = 44;

function totalPathLength() {
  let len = 0;
  for (let i = 1; i < PATH.length; i++) {
    len += Math.hypot(PATH[i].x - PATH[i - 1].x, PATH[i].y - PATH[i - 1].y);
  }
  return len;
}
const PATH_LEN = totalPathLength();

function pointAt(dist) {
  let d = dist;
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1];
    const b = PATH[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= seg) {
      const t = d / seg;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    d -= seg;
  }
  return { ...PATH[PATH.length - 1] };
}

// Build pads: slots next to the road where towers can be placed.
const PADS = [
  { x: 380, y: 170 }, { x: 560, y: 170 }, { x: 380, y: 360 },
  { x: 250, y: 220 }, { x: 80, y: 380 }, { x: 250, y: 420 },
  { x: 560, y: 420 }, { x: 80, y: 580 }, { x: 320, y: 580 },
];

// ---------- Game state ----------
const TOWER_TYPES = {
  archer: {
    name: "Archer Tower", cost: 50, damage: 5, rate: 1.2, range: 110,
    color: "#22d3ee",
    desc: "Fast single-target shots.",
  },
  mage: {
    name: "Mage Tower", cost: 120, damage: 12, rate: 0.5, range: 130,
    splash: 40, color: "#a78bfa",
    desc: "Slow shots with splash damage.",
  },
};

let state = null;
// Tower type selected for building (tap a pad on the map to place it).
let selectedType = "archer";

function newGame() {
  return {
    gold: 80,
    totalGold: 0,
    wave: 1,
    hearts: 3,
    maxHearts: 3,
    mineLevel: 0,
    towers: [],
    monsters: [],
    waveTimer: 6,
    spawnedThisWave: 0,
    waveSize: 0,
    waveActive: false,
    lastTick: Date.now(),
    killedTotal: 0,
  };
}

function mineIncome() {
  return state.mineLevel * 2; // gold per second
}

function upgradeCost(type, level) {
  return Math.floor(TOWER_TYPES[type].cost * 0.8 * Math.pow(1.5, level));
}

function towerStats(t) {
  const base = TOWER_TYPES[t.type];
  return {
    damage: base.damage * Math.pow(1.5, t.level),
    rate: base.rate * Math.pow(1.1, t.level),
    range: base.range * Math.pow(1.08, t.level),
    splash: base.splash || 0,
  };
}

function monsterForWave(wave, boss) {
  const hp = 10 * Math.pow(1.18, wave) * (boss ? 10 : 1);
  return {
    dist: 0,
    hp,
    maxHp: hp,
    speed: Math.min(90, 30 + wave * 0.5) * (boss ? 0.6 : 1),
    boss,
    id: Math.random(),
  };
}

// ---------- Waves ----------
function startWave() {
  state.waveActive = true;
  state.spawnedThisWave = 0;
  state.waveSize = 5 + state.wave;
  state.waveTimer = 0;
}

function updateWave(dt) {
  if (!state.waveActive) {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) startWave();
    return;
  }
  // Spawn monsters over the first few seconds of the wave.
  const spawnWindow = Math.min(8, state.waveSize * 0.7);
  const elapsed = spawnWindow - Math.max(0, state.waveTimer);
  const shouldHaveSpawned = Math.floor((elapsed / spawnWindow) * state.waveSize);
  while (state.spawnedThisWave < Math.min(state.waveSize, shouldHaveSpawned)) {
    const boss = state.wave % 10 === 0 && state.spawnedThisWave === 0;
    state.monsters.push(monsterForWave(state.wave, boss));
    state.spawnedThisWave++;
  }
  state.waveTimer -= dt;

  // Move monsters; count leaks at the keep.
  for (const m of state.monsters) {
    m.dist += m.speed * dt;
    if (m.dist >= PATH_LEN) {
      m.dist = PATH_LEN + 1;
      state.hearts -= m.boss ? 2 : 1;
    }
  }
  state.monsters = state.monsters.filter((m) => m.dist <= PATH_LEN);

  // Idle-friendly fail state: lose the wave, keep everything else.
  if (state.hearts <= 0) {
    state.hearts = state.maxHearts;
    state.wave = Math.max(1, state.wave - 1);
    state.waveActive = false;
    state.waveTimer = 10;
    state.monsters = [];
    return;
  }

  // Wave clear
  if (state.spawnedThisWave >= state.waveSize && state.monsters.length === 0) {
    state.gold += 20 + 5 * state.wave;
    state.wave++;
    state.waveActive = false;
    state.waveTimer = 6;
  }
}

// ---------- Combat ----------
function updateTowers(dt) {
  for (const t of state.towers) {
    t.cooldown -= dt;
    const st = towerStats(t);
    if (t.cooldown > 0) continue;
    // Target the monster furthest along the path in range.
    let target = null;
    for (const m of state.monsters) {
      const p = pointAt(m.dist);
      if (Math.hypot(p.x - PADS[t.pad].x, p.y - PADS[t.pad].y) <= st.range) {
        if (!target || m.dist > target.dist) target = m;
      }
    }
    if (!target) continue;
    t.cooldown = 1 / st.rate;
    const hits = [target];
    if (st.splash) {
      const tp = pointAt(target.dist);
      for (const m of state.monsters) {
        if (m === target) continue;
        const mp = pointAt(m.dist);
        if (Math.hypot(mp.x - tp.x, mp.y - tp.y) <= st.splash) hits.push(m);
      }
    }
    for (const m of hits) {
      m.hp -= st.damage;
      if (m.hp <= 0 && !m.dead) {
        m.dead = true;
        state.killedTotal++;
        const reward = Math.floor((4 + state.wave) * (m.boss ? 10 : 1));
        state.gold += reward;
        state.totalGold += reward;
      }
    }
  }
  state.monsters = state.monsters.filter((m) => !m.dead);
}

// ---------- Map input: tap pads to build, tap towers to upgrade ----------
function canvasPoint(event) {
  // Convert a mouse/touch event to game coordinates, accounting for CSS scaling.
  const rect = canvas.getBoundingClientRect();
  const source = event.changedTouches ? event.changedTouches[0] : event;
  return {
    x: ((source.clientX - rect.left) / rect.width) * W,
    y: ((source.clientY - rect.top) / rect.height) * H,
  };
}

function handleMapTap(event) {
  const p = canvasPoint(event);
  // Tower on a pad? Try to upgrade it.
  const tower = state.towers.find((t) => {
    const pad = PADS[t.pad];
    return Math.hypot(pad.x - p.x, pad.y - p.y) <= 22;
  });
  if (tower) {
    buy("up:" + tower.id);
    return;
  }
  // Empty pad? Build the selected type.
  const used = new Set(state.towers.map((t) => t.pad));
  const padIndex = PADS.findIndex((pad, i) => !used.has(i) && Math.hypot(pad.x - p.x, pad.y - p.y) <= 26);
  if (padIndex !== -1) buy("buildAt:" + padIndex);
}

canvas.addEventListener("click", handleMapTap);

// ---------- UI (shop) ----------
const shop = document.getElementById("shop");

function renderShop() {
  const items = [];
  for (const [key, def] of Object.entries(TOWER_TYPES)) {
    items.push({
      key: "select:" + key,
      title: def.name + (selectedType === key ? " ✓" : ""),
      desc: `${def.desc} DMG ${def.damage} / ${def.rate.toFixed(1)}s / range ${def.range}px`,
      cost: def.cost,
      afford: state.gold >= def.cost,
      selected: selectedType === key,
      hint: "Select, then tap a pad",
    });
  }
  const mineCost = Math.floor(40 * Math.pow(1.35, state.mineLevel));
  items.push({
    key: "mine",
    title: `Gold Mine (Lv ${state.mineLevel})`,
    desc: `Idle income: ${mineIncome()} gold/sec (+2/sec per level).`,
    cost: mineCost,
    afford: state.gold >= mineCost,
  });
  for (const t of state.towers) {
    const def = TOWER_TYPES[t.type];
    const cost = upgradeCost(t.type, t.level);
    items.push({
      key: "up:" + t.id,
      title: `${def.name} Lv ${t.level + 1}`,
      desc: "Damage, fire rate and range all improve. You can also tap the tower on the map.",
      cost,
      afford: state.gold >= cost,
    });
  }

  shop.innerHTML = "";
  for (const item of items) {
    const div = document.createElement("div");
    div.className = "shop-item"
      + (item.afford ? "" : " disabled")
      + (item.selected ? " selected" : "");
    div.innerHTML = `<h3>${item.title}</h3><p>${item.desc}</p><p class="cost">Cost: ${item.cost} gold</p>`;
    div.onclick = () => buy(item.key);
    shop.appendChild(div);
  }
}

function buy(key) {
  if (key.startsWith("select:")) {
    selectedType = key.slice(7);
    renderShop();
    return;
  }
  if (key.startsWith("buildAt:")) {
    const pad = parseInt(key.slice(8), 10);
    const def = TOWER_TYPES[selectedType];
    if (state.gold < def.cost) return;
    state.gold -= def.cost;
    state.towers.push({ id: Math.random().toString(36).slice(2), pad, type: selectedType, level: 0, cooldown: 0 });
  } else if (key === "mine") {
    const cost = Math.floor(40 * Math.pow(1.35, state.mineLevel));
    if (state.gold < cost) return;
    state.gold -= cost;
    state.mineLevel++;
  } else if (key.startsWith("up:")) {
    const t = state.towers.find((x) => x.id === key.slice(3));
    if (!t) return;
    const cost = upgradeCost(t.type, t.level);
    if (state.gold < cost) return;
    state.gold -= cost;
    t.level++;
  }
  renderShop();
}

// ---------- Save / load ----------
const SAVE_KEY = "idle-rampart-save";

function save() {
  const { monsters, ...rest } = state;
  localStorage.setItem(SAVE_KEY, JSON.stringify(rest));
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    state = Object.assign(newGame(), data);
    state.monsters = [];
    state.waveActive = false;
    state.waveTimer = 5;
    // Offline gold (12h cap)
    const away = Math.max(0, (Date.now() - (data.lastTick || Date.now())) / 1000);
    const earned = Math.floor(Math.min(away, 12 * 3600) * mineIncome());
    if (earned > 0) state.gold += earned;
    state.offlineEarned = earned;
    state.lastTick = Date.now();
    return true;
  } catch {
    return false;
  }
}

// ---------- Rendering ----------
function draw() {
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, W, H);

  // Road
  ctx.strokeStyle = "#3f3f46";
  ctx.lineWidth = ROAD_W;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(PATH[0].x, PATH[0].y);
  for (const p of PATH.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.strokeStyle = "#52525b";
  ctx.setLineDash([14, 18]);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);

  // Keep
  ctx.fillStyle = "#7c2d12";
  ctx.fillRect(KEEP.x - 30, KEEP.y - 40, 60, 80);
  ctx.fillStyle = "#ea580c";
  ctx.fillRect(KEEP.x - 18, KEEP.y - 28, 36, 20);

  // Empty build pads (brighter when a tower type is selected)
  const used = new Set(state.towers.map((t) => t.pad));
  PADS.forEach((p, i) => {
    if (used.has(i)) return;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(34, 211, 238, 0.18)";
    ctx.fill();
    ctx.strokeStyle = "rgba(34, 211, 238, 0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(226, 232, 240, 0.7)";
    ctx.font = "bold 14px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+", p.x, p.y);
  });

  // Towers (number = upgrade level)
  for (const t of state.towers) {
    const p = PADS[t.pad];
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = TOWER_TYPES[t.type].color;
    ctx.fill();
    ctx.fillStyle = "#0b1026";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(t.level + 1), p.x, p.y);
  }

  // Monsters with HP bars
  for (const m of state.monsters) {
    const p = pointAt(m.dist);
    ctx.beginPath();
    ctx.arc(p.x, p.y, m.boss ? 16 : 9, 0, Math.PI * 2);
    ctx.fillStyle = m.boss ? "#f87171" : "#a8a29e";
    ctx.fill();
    const w = m.boss ? 36 : 22;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(p.x - w / 2, p.y - 18, w, 4);
    ctx.fillStyle = "#4ade80";
    ctx.fillRect(p.x - w / 2, p.y - 18, (w * m.hp) / m.maxHp, 4);
  }
}

// ---------- Main loop ----------
let shopTick = 0;

function loop(now) {
  const dt = Math.min((now - (state.lastFrame || now)) / 1000, 0.1);
  state.lastFrame = now;

  // Idle income
  const income = mineIncome() * dt;
  state.gold += income;
  state.totalGold += income;

  updateWave(dt);
  updateTowers(dt);
  draw();

  // HUD
  document.getElementById("gold-label").textContent = `Gold: ${Math.floor(state.gold)}`;
  document.getElementById("income-label").textContent = `+${mineIncome()}/s`;
  document.getElementById("wave-label").textContent = `Wave ${state.wave}`;
  document.getElementById("hearts-label").textContent =
    "♥".repeat(Math.max(0, state.hearts)) + "♡".repeat(Math.max(0, state.maxHearts - state.hearts));

  shopTick += dt;
  if (shopTick > 0.5) {
    shopTick = 0;
    renderShop();
  }

  requestAnimationFrame(loop);
}

function boot() {
  if (!load()) state = newGame();
  if (state.offlineEarned > 0) {
    setTimeout(() => alert(`Welcome back! Your mine earned ${state.offlineEarned} gold while you were away.`), 100);
  }
  renderShop();
  setInterval(save, 5000);
  window.addEventListener("beforeunload", save);
  requestAnimationFrame((ts) => {
    state.lastFrame = ts;
    requestAnimationFrame(loop);
  });
}

boot();
