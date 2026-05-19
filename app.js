/* ═══════════════════════════════════════════════════════
   Digital Closet — app.js
   Vanilla JS · Local Storage · PWA
═══════════════════════════════════════════════════════ */

'use strict';

/* ─── STORAGE ─────────────────────────────────────────── */
const DB = {
  CLOTHES: 'dc_clothes',
  OUTFITS: 'dc_outfits',
  THEME:   'dc_theme',

  get(key)        { try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] } },
  set(key, val)   { localStorage.setItem(key, JSON.stringify(val)) },
  getOne(key)     { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } },
  setOne(key,val) { localStorage.setItem(key, JSON.stringify(val)) },

  getClothes()   { return this.get(this.CLOTHES) },
  saveClothes(v) { this.set(this.CLOTHES, v) },
  getOutfits()   { return this.get(this.OUTFITS) },
  saveOutfits(v) { this.set(this.OUTFITS, v) },
};

/* ─── STATE ───────────────────────────────────────────── */
const State = {
  clothes:       DB.getClothes(),
  outfits:       DB.getOutfits(),
  currentFilter: 'all',
  searchQuery:   '',
  activeTab:     'closet',
  lastOutfit:    null,   // {items:[...], date}
};

/* ─── CATEGORY CONFIG ─────────────────────────────────── */
const CATEGORIES = ['tops', 'pants', 'shoes', 'jackets', 'accessories'];
const CAT_LABELS  = { tops: 'Top', pants: 'Pants', shoes: 'Shoes', jackets: 'Jacket', accessories: 'Accessory' };

/* ─── UTILS ───────────────────────────────────────────── */
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' });

/* compress image to base64 */
function compressImage(file, maxW = 600, maxH = 800, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let w = img.width, h = img.height;
      if (w > maxW) { h = h * maxW / w; w = maxW; }
      if (h > maxH) { w = w * maxH / h; h = maxH; }
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = reject;
    img.src = url;
  });
}

/* ─── TOAST ───────────────────────────────────────────── */
function toast(msg, type = 'default', duration = 3000) {
  const tc = $('#toast-container');
  const el = document.createElement('div');
  el.className = `toast${type !== 'default' ? ' ' + type : ''}`;
  el.innerHTML = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    ${type === 'success' ? '<path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'
    : type === 'error'   ? '<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
    : '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4"/><path d="M8 5v4M8 10.5v.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'}
  </svg><span>${msg}</span>`;
  tc.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-exit');
    setTimeout(() => el.remove(), 350);
  }, duration);
}

/* ─── THEME ───────────────────────────────────────────── */
function initTheme() {
  const saved = DB.getOne(DB.THEME);
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  applyTheme(theme);
}
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  DB.setOne(DB.THEME, theme);
  const moon = $('#theme-icon-moon'), sun = $('#theme-icon-sun');
  if (theme === 'dark') { moon.style.display='none'; sun.style.display=''; }
  else                  { moon.style.display='';     sun.style.display='none'; }
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}

/* ─── TAB NAVIGATION ──────────────────────────────────── */
function initTabs() {
  $$('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}
function switchTab(name) {
  State.activeTab = name;
  $$('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === name);
    b.setAttribute('aria-selected', b.dataset.tab === name);
  });
  $$('.tab-panel').forEach(p => {
    const active = p.id === `tab-${name}`;
    p.classList.toggle('active', active);
    if (active) p.removeAttribute('hidden');
    else p.setAttribute('hidden', '');
  });
  // Refresh content when switching
  if (name === 'closet')  renderCloset();
  if (name === 'saved')   renderSaved();
  if (name === 'stats')   renderStats();
}

/* ─── ADD MODAL ───────────────────────────────────────── */
let pendingImage = null;

function openAddModal() {
  pendingImage = null;
  $('#item-name').value = '';
  $('#item-category').value = '';
  $('#item-color').value = '';
  $('#preview-img').style.display = 'none';
  $('#drop-zone-content').style.display = '';
  const modal = $('#add-modal');
  modal.removeAttribute('hidden');
  setTimeout(() => $('#item-name').focus(), 350);
}
function closeAddModal() {
  $('#add-modal').setAttribute('hidden', '');
  pendingImage = null;
}

function initModal() {
  $('#open-add-modal').addEventListener('click', openAddModal);
  $('#empty-add-btn').addEventListener('click', openAddModal);
  $('#outfit-add-btn')?.addEventListener('click', () => { openAddModal(); switchTab('closet'); });
  $('#close-add-modal').addEventListener('click', closeAddModal);
  $('#cancel-add').addEventListener('click', closeAddModal);

  $('#add-modal').addEventListener('click', e => {
    if (e.target === $('#add-modal')) closeAddModal();
  });

  // File input
  const fileInput  = $('#file-input');
  const dropZone   = $('#drop-zone');
  const previewImg = $('#preview-img');
  const dzContent  = $('#drop-zone-content');

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    await handleImageFile(file);
  });

  // Drag & Drop
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', async e => {
    e.preventDefault(); dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) await handleImageFile(file);
  });

  async function handleImageFile(file) {
    try {
      pendingImage = await compressImage(file);
      previewImg.src = pendingImage;
      previewImg.style.display = 'block';
      dzContent.style.display = 'none';
    } catch(err) {
      toast('Could not load image', 'error');
    }
  }

  // Save
  $('#save-item-btn').addEventListener('click', saveClothingItem);
}

async function saveClothingItem() {
  const name     = $('#item-name').value.trim();
  const category = $('#item-category').value;
  const color    = $('#item-color').value.trim();

  if (!name)       { toast('Please enter a name', 'error'); $('#item-name').focus(); return; }
  if (!category)   { toast('Please select a category', 'error'); return; }
  if (!pendingImage) { toast('Please add a photo', 'error'); return; }

  const item = { id: uid(), name, category, color, image: pendingImage, createdAt: Date.now(), favourite: false };
  State.clothes.unshift(item);
  DB.saveClothes(State.clothes);

  closeAddModal();
  toast(`${name} added to your closet!`, 'success');
  renderCloset();
  updateClosetCount();
}

/* ─── CLOSET RENDER ───────────────────────────────────── */
function updateClosetCount() {
  const n = State.clothes.length;
  $('#closet-count').textContent = `${n} piece${n !== 1 ? 's' : ''}`;
}

function getFilteredClothes() {
  let list = State.clothes;
  if (State.currentFilter !== 'all') list = list.filter(c => c.category === State.currentFilter);
  if (State.searchQuery) {
    const q = State.searchQuery.toLowerCase();
    list = list.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      (c.color && c.color.toLowerCase().includes(q))
    );
  }
  return list;
}

function renderCloset() {
  const grid = $('#clothing-grid');
  const empty = $('#closet-empty');
  const filtered = getFilteredClothes();

  updateClosetCount();

  if (!State.clothes.length) {
    grid.innerHTML = ''; empty.style.display = ''; return;
  }
  empty.style.display = 'none';

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-state__icon"><svg width="40" height="40" viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="18" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><text x="20" y="27" text-anchor="middle" font-size="18" fill="currentColor">🔍</text></svg></div><p class="empty-state__title">No results</p></div>`;
    return;
  }

  grid.innerHTML = filtered.map((item, i) => clothingCardHTML(item, i)).join('');

  // Attach events
  $$('.clothing-card__del', grid).forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); deleteItem(btn.dataset.id); });
  });
  $$('.clothing-card__fav', grid).forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); toggleFav(btn.dataset.id); });
  });
}

function clothingCardHTML(item, i) {
  const delay = Math.min(i * 0.04, 0.4);
  return `
  <article class="clothing-card" role="listitem" style="animation-delay:${delay}s">
    <div class="clothing-card__img-wrap">
      <img class="clothing-card__img" src="${item.image}" alt="${item.name}" loading="lazy" />
    </div>
    <div class="clothing-card__body">
      <p class="clothing-card__name">${item.name}</p>
      <p class="clothing-card__cat">${item.category}${item.color ? ' · ' + item.color : ''}</p>
    </div>
    <div class="clothing-card__foot">
      <button class="clothing-card__fav${item.favourite ? ' active' : ''}" data-id="${item.id}" aria-label="Favourite" title="Favourite">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="${item.favourite ? 'currentColor' : 'none'}">
          <path d="M8 13s-5-3-5-7a4 4 0 0 1 5-3.3A4 4 0 0 1 13 6c0 4-5 7-5 7z" stroke="currentColor" stroke-width="1.4"/>
        </svg>
      </button>
      <button class="clothing-card__del" data-id="${item.id}" aria-label="Delete">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4L4 12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
      </button>
    </div>
  </article>`;
}

function deleteItem(id) {
  const item = State.clothes.find(c => c.id === id);
  State.clothes = State.clothes.filter(c => c.id !== id);
  DB.saveClothes(State.clothes);
  renderCloset();
  toast(`${item?.name || 'Item'} removed`, 'default');
}

function toggleFav(id) {
  const item = State.clothes.find(c => c.id === id);
  if (item) { item.favourite = !item.favourite; DB.saveClothes(State.clothes); renderCloset(); }
}

/* ─── CATEGORY FILTER ─────────────────────────────────── */
function initFilters() {
  $$('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $$('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      State.currentFilter = chip.dataset.filter;
      renderCloset();
    });
  });
}

/* ─── SEARCH ──────────────────────────────────────────── */
function initSearch() {
  const input = $('#search-input');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      State.searchQuery = input.value.trim();
      renderCloset();
    }, 250);
  });
}

/* ─── OUTFIT GENERATION ───────────────────────────────── */
function initOutfitGenerator() {
  $('#generate-btn').addEventListener('click', generateOutfit);
  $('#regenerate-btn')?.addEventListener('click', generateOutfit);
  $('#save-outfit-btn')?.addEventListener('click', saveCurrentOutfit);
}

function generateOutfit() {
  const byCategory = {};
  CATEGORIES.forEach(cat => {
    byCategory[cat] = State.clothes.filter(c => c.category === cat);
  });

  const hasRequired = byCategory.tops.length && byCategory.pants.length && byCategory.shoes.length;
  if (!hasRequired) {
    $('#outfit-display').style.display = 'none';
    $('#outfit-empty-state').style.display = '';
    return;
  }
  $('#outfit-empty-state').style.display = 'none';

  const btn = $('#generate-btn');
  btn.classList.add('loading');
  btn.disabled = true;

  setTimeout(() => {
    btn.classList.remove('loading');
    btn.disabled = false;

    const items = [
      pick(byCategory.tops),
      pick(byCategory.pants),
      pick(byCategory.shoes),
    ];
    if (byCategory.jackets.length && Math.random() > 0.4)      items.push(pick(byCategory.jackets));
    if (byCategory.accessories.length && Math.random() > 0.5)  items.push(pick(byCategory.accessories));

    State.lastOutfit = { items, date: Date.now() };
    renderOutfitDisplay(items);

    const display = $('#outfit-display');
    display.style.display = '';
    display.style.animation = 'none';
    requestAnimationFrame(() => {
      display.style.animation = '';
      display.style.animation = 'fadeSlideUp .5s var(--easing) both';
    });
  }, 600);
}

function renderOutfitDisplay(items) {
  const grid = $('#outfit-grid');
  grid.innerHTML = items.map((item, i) => `
    <article class="outfit-card" style="animation-delay:${i * 0.07}s; position:relative">
      <div class="outfit-card__badge">${CAT_LABELS[item.category] || item.category}</div>
      <div class="outfit-card__img-wrap">
        <img class="outfit-card__img" src="${item.image}" alt="${item.name}" loading="lazy" />
      </div>
      <div class="outfit-card__label">
        <p class="outfit-card__name">${item.name}</p>
        <p class="outfit-card__cat">${item.color || item.category}</p>
      </div>
    </article>
  `).join('');
}

function saveCurrentOutfit() {
  if (!State.lastOutfit) return;
  State.outfits.unshift(State.lastOutfit);
  DB.saveOutfits(State.outfits);
  toast('Look saved! ♥', 'success');
  renderSaved();
}

/* ─── SAVED OUTFITS ───────────────────────────────────── */
function renderSaved() {
  const grid   = $('#saved-grid');
  const empty  = $('#saved-empty');
  const count  = $('#saved-count');
  const n      = State.outfits.length;

  count.textContent = `${n} look${n !== 1 ? 's' : ''}`;

  if (!n) { grid.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  grid.innerHTML = State.outfits.map((outfit, i) => savedOutfitHTML(outfit, i)).join('');
  $$('.saved-outfit-card__del', grid).forEach(btn => {
    btn.addEventListener('click', () => deleteSavedOutfit(+btn.dataset.i));
  });
}

function savedOutfitHTML(outfit, i) {
  const pieces = outfit.items.map(item => `
    <div class="saved-piece">
      <div class="saved-piece__img-wrap">
        <img class="saved-piece__img" src="${item.image}" alt="${item.name}" loading="lazy" />
      </div>
      <p class="saved-piece__name">${item.name}</p>
    </div>`).join('');

  return `
  <article class="saved-outfit-card" style="animation-delay:${i * 0.06}s">
    <div class="saved-outfit-card__header">
      <span class="saved-outfit-card__date">${fmt(outfit.date)}</span>
      <button class="saved-outfit-card__del" data-i="${i}" aria-label="Delete outfit">×</button>
    </div>
    <div class="saved-outfit-card__pieces">${pieces}</div>
  </article>`;
}

function deleteSavedOutfit(index) {
  State.outfits.splice(index, 1);
  DB.saveOutfits(State.outfits);
  renderSaved();
  toast('Look removed');
}

/* ─── STATS ───────────────────────────────────────────── */
function renderStats() {
  const clothes = State.clothes;
  const outfits = State.outfits;
  const favs    = clothes.filter(c => c.favourite).length;

  // Cards
  const statsGrid = $('#stats-grid');
  statsGrid.innerHTML = [
    { num: clothes.length,  label: 'Total pieces' },
    { num: outfits.length,  label: 'Saved looks'  },
    { num: favs,            label: 'Favourites'   },
    { num: CATEGORIES.filter(cat => clothes.some(c => c.category === cat)).length, label: 'Categories used' },
  ].map((s, i) => `
    <div class="stat-card" style="animation-delay:${i * 0.07}s">
      <p class="stat-card__num">${s.num}</p>
      <p class="stat-card__label">${s.label}</p>
    </div>`).join('');

  // Bar chart
  const max = Math.max(...CATEGORIES.map(cat => clothes.filter(c => c.category === cat).length), 1);
  const barsEl = $('#stats-bars');
  barsEl.innerHTML = CATEGORIES.map(cat => {
    const count = clothes.filter(c => c.category === cat).length;
    const pct   = Math.round(count / max * 100);
    return `
    <div class="stat-bar-row">
      <span class="stat-bar-label">${cat}</span>
      <div class="stat-bar-track">
        <div class="stat-bar-fill" style="width:${pct}%"></div>
      </div>
      <span class="stat-bar-count">${count}</span>
    </div>`;
  }).join('');
}

/* ─── PWA INSTALL ─────────────────────────────────────── */
let deferredPrompt = null;

function initPWA() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    // Show banner after small delay
    setTimeout(() => {
      const banner = $('#install-banner');
      if (banner) banner.classList.remove('hidden');
    }, 3000);
  });

  window.addEventListener('appinstalled', () => {
    $('#install-banner')?.classList.add('hidden');
    toast('App installed successfully!', 'success');
  });

  $('#install-btn')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') toast('Installing…', 'success');
    deferredPrompt = null;
    $('#install-banner').classList.add('hidden');
  });

  $('#install-dismiss')?.addEventListener('click', () => {
    $('#install-banner').classList.add('hidden');
  });
}

/* ─── SERVICE WORKER ──────────────────────────────────── */
function initSW() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }
}

/* ─── KEYBOARD & ACCESSIBILITY ────────────────────────── */
function initKeyboard() {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeAddModal();
  });
}

/* ─── CROSS-LINK BUTTONS ──────────────────────────────── */
function initCrossLinks() {
  $('#saved-generate-btn')?.addEventListener('click', () => switchTab('outfits'));
}

/* ─── INIT ────────────────────────────────────────────── */
function init() {
  initTheme();
  initTabs();
  initModal();
  initFilters();
  initSearch();
  initOutfitGenerator();
  initPWA();
  initSW();
  initKeyboard();
  initCrossLinks();

  // Theme toggle
  $('#theme-toggle').addEventListener('click', toggleTheme);

  // Initial render
  renderCloset();
  renderSaved();
  renderStats();
}

document.addEventListener('DOMContentLoaded', init);
