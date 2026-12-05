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

    const slotRegex = new RegExp('^0?' + slot.replace(/^0/, '') + '\\b');

    for (const sel of document.querySelectorAll('select')) {
      if (sel.closest('footer, header, nav')) continue;
      const timeOpts = [...sel.options].filter(o => /^\d{1,2}:\d{2}/.test(o.text.trim()));
      if (!timeOpts.length) continue;

      const exactOpt = timeOpts.find(o => slotRegex.test(o.text.trim()));
      if (!exactOpt) return { status: 'missing_busy', totalSlots: timeOpts.length };
      if (exactOpt.disabled) return { status: 'disabled_busy', label: exactOpt.text.trim() };

      sel.value = exactOpt.value;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return { status: 'selected', type: 'select', label: `select: ${exactOpt.text.trim()}` };
    }

    const allTimeBtns = [...document.querySelectorAll('button, [role="button"], label')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return false;
      const t = (el.innerText || '').trim();
      return t.length <= 35 && /^\d{1,2}:\d{2}/.test(t);
    });

    if (!allTimeBtns.length) {
      return { status: 'no_time_picker' };
    }

    const exactBtn = allTimeBtns.find(el => slotRegex.test((el.innerText || '').trim()));
    if (!exactBtn) {
      return { status: 'missing_busy', totalSlots: allTimeBtns.length };
    }

    if (isDisabledEl(exactBtn)) {
      return { status: 'disabled_busy', label: exactBtn.innerText.replace(/\s+/g, ' ').trim() };
    }

    exactBtn.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = exactBtn.getBoundingClientRect();
    return {
      status: 'selected',
      type: 'click',
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: exactBtn.innerText.replace(/\s+/g, ' ').trim()
    };
  }, lockedSlot);

  if (result.status === 'selected' && result.type === 'click') {
    await page.mouse.click(result.x, result.y);
  }
  return result;
}

(async () => {
  const WEBHOOK_URL = (process.env.WEBHOOK_URL || '').trim();
  if (!WEBHOOK_URL) {
    console.error('LOI: Chua cai dat Secret WEBHOOK_URL.');
    process.exit(1);
  }

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
      viewport: { width: 1366, height: 900 }
    });

    const page = await context.newPage();

    // Tinh moc gio dong bo theo gio Viet Nam (UTC+7)
    // Tu dong chot gio chan ke tiep cho ca 3 chi nhanh (vi du 11:30 -> khoa chung moc 12:00)
    const nowVN = new Date(Date.now() + 7 * 3600 * 1000);
    const ngay = nowVN.toISOString().substring(0, 10);
    const thang = ngay.substring(0, 7);
    const dayOfWeek = nowVN.getUTCDay();
    const curHour = nowVN.getUTCHours();
    const curMin = nowVN.getUTCMinutes();

    const targetHour = curHour < 23 ? curHour + 1 : 23;
    const lockedSlot = `${pad2(targetHour)}:00`;
    const thoiGian = `${ngay} ${lockedSlot}`;

    console.log(`Gio VN hien tai: ${ngay} ${pad2(curHour)}:${pad2(curMin)} -> CHOT MOC DONG BO: ${thoiGian}`);

    await page.goto('https://cohaihomestaymytho.com/dat-phong', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await page.waitForTimeout(4500);

    const allRecords = [];
    let branchesClickedCount = 0;

    for (const branch of BRANCHES) {
      const isWeekend = branch.weekendDays.includes(dayOfWeek);
      const unitPrice = isWeekend ? branch.price2h.weekend : branch.price2h.weekday;

      console.log(`\n=== ${branch.name} | Moc ${lockedSlot} | Gia 2h: ${unitPrice}đ ===`);

      const clickedBranch = await selectBranchOnPage(page, branch);
      if (clickedBranch) branchesClickedCount++;
      console.log('1. Chon chi nhanh:', clickedBranch || 'KHONG TIM THAY');
      await page.waitForTimeout(2000);

      const clickedDuration = await select2hDuration(page);
      console.log('2. Chon khung goi:', clickedDuration || 'Mac dinh');
      await page.waitForTimeout(2000);

      const slotResult = await selectExactTimeSlot(page, lockedSlot);
      console.log(`3. Chon dung moc ${lockedSlot}:`, JSON.stringify(slotResult));

      if (slotResult.status === 'disabled_busy' || slotResult.status === 'missing_busy') {
        branch.rooms.forEach(r => {
          console.log(`   -> ${r.name}: Bận (Khung ${lockedSlot} da kin)`);
          allRecords.push({
            thoi_gian: thoiGian,
            thang,
            ten_phong: `[${branch.name}] ${r.name}`,
            trang_thai: 'Bận',
            gia_phong: unitPrice,
            doanh_thu: unitPrice
          });
        });
        continue;
      }

      await page.waitForTimeout(2800);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.65));
      await page.waitForTimeout(1500);

      const statuses = await page.evaluate((b) => {
        const isDecorText = (txt) => /decor|trang\s*trí|bóng\s*bay|hoa\s*tươi|nến\s*thơm|gói\s*thêm/i.test(txt);
        const isBusyText = (txt) => /hết\s*phòng|đã\s*đặt|đang\s*bận|không\s*khả\s*dụng|kín\s*lịch|booked|unavailable|\bbận\b/i.test(txt);
        const isElDisabled = (el) => {
          if (!el) return false;
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
          const cls = (el.className || '').toString().toLowerCase();
          if (/disabled|cursor-not-allowed|pointer-events-none|opacity-50|opacity-40/.test(cls)) return true;
          const st = window.getComputedStyle(el);
          if (st.pointerEvents === 'none' || parseFloat(st.opacity || '1') < 0.65) return true;
          return false;
        };

        const compiled = b.rooms.map(r => ({ name: r.name, regex: new RegExp(r.pattern, 'i') }));
        const out = {};

        for (const room of compiled) {
          const otherRegexes = compiled.filter(o => o.name !== room.name).map(o => o.regex);

          let foundInSelect = null;
          for (const sel of document.querySelectorAll('select')) {
            if (sel.closest('footer, header, nav')) continue;
            const opt = [...sel.options].find(o => room.regex.test(o.text.trim()) && !isDecorText(o.text));
            if (opt) {
              const busy = opt.disabled || isBusyText(opt.text);
              foundInSelect = { status: busy ? 'Bận' : 'Trống', evidence: `select: ${opt.text.trim()}` };
              break;
            }
          }
          if (foundInSelect) {
            out[room.name] = foundInSelect;
            continue;
          }

          const matches = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, button, [role="button"], label, a, span, p, div, li')].filter(el => {
            if (el.closest('footer, header, nav')) return false;
            const rect = el.getBoundingClientRect();
            if (rect.width < 10 || rect.height < 10) return false;
            const t = (el.innerText || '').trim();
            if (!t || t.length > 180) return false;
            if (isDecorText(t)) return false;
            if (!room.regex.test(t)) return false;
            if (otherRegexes.some(rx => rx.test(t))) return false;
            return true;
          });

          if (!matches.length) {
            out[room.name] = { status: 'Bận', evidence: 'An khoi danh sach' };
            continue;
          }

          matches.sort((a, bEl) => a.innerText.length - bEl.innerText.length);
          let card = matches[0];
          let parent = card.parentElement;
          let depth = 0;
          while (parent && depth < 5) {
            if (parent.closest('footer, header, nav')) break;
            const pText = (parent.innerText || '').trim();
            if (pText.length > 650) break;
            if (otherRegexes.some(rx => rx.test(pText))) break;
            if (isDecorText(pText)) break;
            card = parent;
            parent = parent.parentElement;
            depth++;
          }

          const cardText = (card.innerText || '').replace(/\s+/g, ' ').trim();
          const btnInside = card.querySelector('button, [role="button"], input[type="radio"], input[type="checkbox"]');
          const busy = isBusyText(cardText) || isElDisabled(card) || (btnInside && isElDisabled(btnInside));

          out[room.name] = {
            status: busy ? 'Bận' : 'Trống',
            evidence: cardText.substring(0, 90)
          };
        }
        return out;
      }, branch);

      branch.rooms.forEach(r => {
        const info = statuses[r.name] || { status: 'Bận', evidence: 'Khong ro' };
        const isFree = info.status === 'Trống';
        console.log(`   -> ${r.name}: ${info.status} (${info.evidence})`);

        allRecords.push({
          thoi_gian: thoiGian,
          thang,
          ten_phong: `[${branch.name}] ${r.name}`,
          trang_thai: info.status,
          gia_phong: unitPrice,
          doanh_thu: isFree ? 0 : unitPrice
        });
      });
    }

    if (branchesClickedCount === 0) {
      throw new Error('Khong bam duoc nut chi nhanh nao -> Dung lai de tranh ghi du lieu sai.');
    }

    console.log(`\nDang gui ${allRecords.length} dong (moc ${thoiGian}) ve Google Sheets...`);
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({ records: allRecords })
    });

    const resText = await res.text();
    console.log('Trang thai Google Sheets:', res.status, resText.substring(0, 200));

    if (!res.ok || resText.includes('<!DOCTYPE html>')) {
      throw new Error(`Loi gui Google Sheets: HTTP ${res.status}`);
    }

    console.log('HOAN THANH!');
  } catch (err) {
    console.error('LOI CHI TIET:', err.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
})();
// === HET FILE SCRAPER.JS ===
