const { chromium } = require('playwright');

// =========================================================================
// DANH SACH GOC 10 PHONG & BANG GIA COMBO 2H CUA 3 CHI NHANH
// Quy uoc ngay JS (getUTCDay): 0 = CN, 1 = T2, ..., 5 = T6, 6 = T7
// =========================================================================
const BRANCHES = [
  {
    name: 'Mỹ Tho - LVP Luxury Wabi Sabi',
    keywords: ['mỹ tho - lvp luxury wabi sabi', 'lvp luxury wabi sabi', 'wabi sabi', '78/14'],
    weekendDays: [0, 6], // Thu 7, Chu Nhat
    price2h: { weekday: 299000, weekend: 329000 },
    rooms: [
      { name: 'Phòng 101', pattern: '(?:phòng\\s*|p\\.?\\s*)101(?!\\d|\\.|,|\\/)|(?:^|[\\s\\-·•(])101(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 201', pattern: '(?:phòng\\s*|p\\.?\\s*)201(?!\\d|\\.|,|\\/)|(?:^|[\\s\\-·•(])201(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 202', pattern: '(?:phòng\\s*|p\\.?\\s*)202(?!\\d|\\.|,|\\/)|(?:^|[\\s\\-·•(])202(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 301', pattern: '(?:phòng\\s*|p\\.?\\s*)301(?!\\d|\\.|,|\\/)|(?:^|[\\s\\-·•(])301(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 302', pattern: '(?:phòng\\s*|p\\.?\\s*)302(?!\\d|\\.|,|\\/)|(?:^|[\\s\\-·•(])302(?=$|[\\s\\-·•,.)])' }
    ]
  },
  {
    name: 'Mỹ Tho - LVP Nature',
    keywords: ['mỹ tho - lvp nature', 'lvp nature', 'nature', '211/1/10'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 259000, weekend: 279000 },
    rooms: [
      { name: 'Flower', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?flower(?=$|[\\s\\-·•,.)])' },
      { name: 'Sky', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?sky(?=$|[\\s\\-·•,.)])' }
    ]
  },
  {
    name: 'Mỹ Tho - Mỹ Phong',
    keywords: ['mỹ tho - mỹ phong', 'mỹ phong', 'my phong', '401/210'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 279000, weekend: 279000 },
    rooms: [
      { name: 'Phòng Lá', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?lá(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng Mộc', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?mộc(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng Nắng', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?nắng(?=$|[\\s\\-·•,.)])' }
    ]
  }
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

async function clickResolvedTarget(page, target) {
  if (!target) return null;
  if (target.type === 'select') return target.label;
  if (target.alreadyActive) return `Dang chon san: ${target.label}`;
  await page.mouse.click(target.x, target.y);
  return target.label;
}

async function selectBranchOnPage(page, branch) {
  const target = await page.evaluate((b) => {
    const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
    const kws = b.keywords.map(norm);

    for (const sel of document.querySelectorAll('select')) {
      if (sel.closest('footer, header, nav')) continue;
      const opt = [...sel.options].find(o => {
        const nt = norm(o.text);
        return !nt.includes('tat ca') && kws.some(k => nt.includes(k));
      });
      if (opt) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return { type: 'select', label: `select: ${opt.text.trim()}` };
      }
    }

    const els = [...document.querySelectorAll('button, [role="button"], label, a, li, div')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return false;
      const t = (el.innerText || '').trim();
      if (!t || t.length > 220) return false;
      const nt = norm(t);
      if (nt.includes('tat ca chi nhanh')) return false;
      return kws.some(k => nt.includes(k));
    });

    if (!els.length) return null;
    els.sort((a, bEl) => {
      const isInteractive = (el) => ['BUTTON', 'LABEL', 'A'].includes(el.tagName) || el.getAttribute('role') === 'button' || (el.className || '').toString().includes('cursor-pointer');
      const ia = isInteractive(a) ? 0 : 1;
      const ib = isInteractive(bEl) ? 0 : 1;
      if (ia !== ib) return ia - ib;
      return a.innerText.length - bEl.innerText.length;
    });

    const chosen = els[0];
    chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = chosen.getBoundingClientRect();
    return {
      type: 'click',
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: chosen.innerText.replace(/\s+/g, ' ').substring(0, 90)
    };
  }, branch);

  return clickResolvedTarget(page, target);
}

async function select2hDuration(page) {
  const target = await page.evaluate(() => {
    const is2h = (t) => /(?:^|\b)(?:combo\s*|gói\s*)?2\s*(?:giờ|gio|h)\b/i.test(t) && !/12\s*(?:giờ|gio|h)|22\s*(?:giờ|gio|h)/i.test(t);

    for (const sel of document.querySelectorAll('select')) {
      if (sel.closest('footer, header, nav')) continue;
      const opt = [...sel.options].find(o => is2h(o.text.trim()));
      if (opt) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return { type: 'select', label: `select: ${opt.text.trim()}` };
      }
    }

    const els = [...document.querySelectorAll('button, [role="button"], label, div')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return false;
      const t = (el.innerText || '').trim();
      return t.length > 0 && t.length <= 60 && is2h(t);
    });

    if (!els.length) return null;
    els.sort((a, b) => a.innerText.length - b.innerText.length);
    const chosen = els[0];
    chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = chosen.getBoundingClientRect();
    return {
      type: 'click',
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: chosen.innerText.replace(/\s+/g, ' ').substring(0, 60)
    };
  });

  return clickResolvedTarget(page, target);
}

async function selectExactTimeSlot(page, lockedSlot) {
  const result = await page.evaluate((slot) => {
    const isDisabledEl = (el) => {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
      const cls = (el.className || '').toString().toLowerCase();
      if (/disabled|cursor-not-allowed|line-through|pointer-events-none/.test(cls)) return true;
      const style = window.getComputedStyle(el);
      if (style.pointerEvents === 'none' || parseFloat(style.opacity || '1') < 0.65) return true;
      return false;
    };

    const slotRegex =
