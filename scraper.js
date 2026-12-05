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

async function clickResolvedTarget(page, target) {
  if (!target) return null;
  if (target.type === 'select') return target.label;
  if (target.alreadyActive) return `Dang chon san: ${target.label}`;
  await page.mouse.click(target.x, target.y);
  return target.label;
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

    // Ghi nhan API JSON (neu trang goi API lay phong trong) de tien chan doan
    const apiLogs = [];
    const ignoreHosts = ['google', 'facebook', 'tiktok', 'clarity', 'hotjar', 'sentry', 'cloudflare'];
    page.on('response', async (res) => {
      try {
        const url = res.url();
        const ct = (res.headers()['content-type'] || '').toLowerCase();
        if (ct.includes('application/json') && !ignoreHosts.some(h => url.includes(h))) {
          const txt = await res.text();
          if (apiLogs.length < 10) {
            apiLogs.push(`${res.status()} ${url} -> ${txt.replace(/\s+/g, ' ').substring(0, 180)}`);
          }
        }
      } catch (_) {}
    });

    // Lay thoi gian hien tai theo gio Viet Nam (UTC+7)
    const nowVN = new Date(Date.now() + 7 * 3600 * 1000);
    const thoiGian = nowVN.toISOString().replace('T', ' ').substring(0, 16);
    const thang = thoiGian.substring(0, 7);
    const dayOfWeek = nowVN.getUTCDay();

    console.log(`Bat dau quet 10 phong luc ${thoiGian} (dayOfWeek=${dayOfWeek})...`);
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

      console.log(`\n=== ${branch.name} | Gia 2h: ${unitPrice}đ (${isWeekend ? 'Cuoi tuan' : 'Ngay thuong'}) ===`);

      // BUOC 1: Chon chi nhanh (ho tro ca <select> lan nut/the bam bang chuot that)
      const branchTarget = await page.evaluate((b) => {
        const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
        const kws = b.keywords.map(norm);

        // Kiem tra <select> chi nhanh truoc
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

        // Tim nut / the chi nhanh kha dung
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

        // Uu tien button/label/role=button va do dai ngan nhat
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

      const clickedBranch = await clickResolvedTarget(page, branchTarget);
      if (clickedBranch) branchesClickedCount++;
      console.log('1. Chon chi nhanh:', clickedBranch || 'KHONG TIM THAY NUT CHI NHANH');
      await page.waitForTimeout(2200);

      // BUOC 2: Giu ngay mac dinh (hom nay) va chon khung "2 giờ" / "Combo 2h"
      const durationTarget = await page.evaluate(() => {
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

      const clickedDuration = await clickResolvedTarget(page, durationTarget);
      console.log('2. Chon khung goi:', clickedDuration || 'Mac dinh / Khong thay nut 2h');
      await page.waitForTimeout(2200);

      // BUOC 3: Chon khung gio bat dau gan nhat con trong
      const timeTarget = await page.evaluate(() => {
        const isDisabledEl = (el) => {
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
          const cls = (el.className || '').toString().toLowerCase();
          if (/disabled|cursor-not-allowed|line-through|pointer-events-none/.test(cls)) return true;
          const style = window.getComputedStyle(el);
          if (style.pointerEvents === 'none' || parseFloat(style.opacity || '1') < 0.65) return true;
          return false;
        };

        for (const sel of document.querySelectorAll('select')) {
          if (sel.closest('footer, header, nav')) continue;
          const validOpt = [...sel.options].find(o => !o.disabled && /\b\d{1,2}:\d{2}\b/.test(o.text.trim()));
          if (validOpt) {
            sel.value = validOpt.value;
            sel.dispatchEvent(new Event('input', { bubbles: true }));
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return { type: 'select', label: `select: ${validOpt.text.trim()}` };
          }
        }

        const timeBtns = [...document.querySelectorAll('button, [role="button"], label')].filter(el => {
          if (el.closest('footer, header, nav')) return false;
          if (isDisabledEl(el)) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 20 || r.height < 20) return false;
          const t = (el.innerText || '').trim();
          return t.length <= 35 && /^\d{1,2}:\d{2}/.test(t);
        });

        if (!timeBtns.length) return null;

        // Kiem tra co nut gio nao dang duoc chon san qua thuoc tinh chuan khong
        const checked = timeBtns.find(b =>
          b.getAttribute('aria-pressed') === 'true' ||
          b.getAttribute('aria-selected') === 'true' ||
          b.getAttribute('data-state') === 'checked' ||
          !!b.querySelector('input:checked')
        );
        if (checked) {
          return { type: 'click', alreadyActive: true, label: checked.innerText.replace(/\s+/g, ' ').trim() };
        }

        const chosen = timeBtns[0];
        chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
        const rect = chosen.getBoundingClientRect();
        return {
          type: 'click',
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          label: chosen.innerText.replace(/\s+/g, ' ').trim()
        };
      });

      const clickedTime = await clickResolvedTarget(page, timeTarget);
      console.log('3. Gio dat:', clickedTime || 'Khong co nut chon gio rieng');
      await page.waitForTimeout(2800);

      // Cuon xuong khu vuc danh sach phong de dam bao giao dien da render het
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.65));
      await page.waitForTimeout(1500);

      // BUOC 4: Quet TRUC TIEP ten tung phong cua chi nhanh nay tren giao dien (bo qua decor/header/footer)
      const scanResult = await page.evaluate((b) => {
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

        const compiled = b.rooms.map(r => ({
          name: r.name,
          regex: new RegExp(r.pattern, 'i')
        }));

        const statuses = {};

        for (const room of compiled) {
          const otherRegexes = compiled.filter(o => o.name !== room.name).map(o => o.regex);

          // Cach A: Kiem tra trong <select> chon phong (neu co)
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
            statuses[room.name] = foundInSelect;
            continue;
          }

          // Cach B: Tim phan tu hien thi ten phong trong DOM (loai bo header/footer/decor)
          const matches = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, button, [role="button"], label, a, span, p, div, li')].filter(el => {
            if (el.closest('footer, header, nav')) return false;
            const rect = el.getBoundingClientRect();
            if (rect.width < 10 || rect.height < 10) return false;
            const t = (el.innerText || '').trim();
            if (!t || t.length > 180) return false;
            if (isDecorText(t)) return false;
            if (!room.regex.test(t)) return false;
            // Khong lay khoi chung chua nhieu ten phong cung luc
            if (otherRegexes.some(rx => rx.test(t))) return false;
            return true;
          });

          if (!matches.length) {
            statuses[room.name] = { status: 'Bận', evidence: 'An khoi danh sach' };
            continue;
          }

          // Chon phan tu gon nhat chua ten phong, sau do leo len the card bao tron rieng 1 phong do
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

          statuses[room.name] = {
            status: busy ? 'Bận' : 'Trống',
            evidence: cardText.substring(0, 90)
          };
        }

        // Trich mot doan ngan noi dung chinh cua trang de chan doan neu thay tat ca deu Ban
        const mainEl = document.querySelector('main') || document.body;
        const pageSnippet = (mainEl.innerText || '').replace(/\s+/g, ' ').trim().substring(0, 600);

        return { statuses, pageSnippet };
      }, branch);

      let freeCount = 0;
      branch.rooms.forEach(r => {
        const info = scanResult.statuses[r.name] || { status: 'Bận', evidence: 'Khong ro' };
        const isFree = info.status === 'Trống';
        if (isFree) freeCount++;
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

      console.log(`4. Tong ket [${branch.name}]: ${freeCount}/${branch.rooms.length} phong TRONG.`);
      if (freeCount === 0) {
        console.log(`   [Chan doan DOM ${branch.name}]: ${scanResult.pageSnippet}`);
      }
    }

    if (apiLogs.length > 0) {
      console.log('\n=== API JSON PHAT HIEN DUOC ===');
      apiLogs.forEach(line => console.log('  ', line));
    }

    if (branchesClickedCount === 0) {
      throw new Error('Khong bam duoc bat ky nut chi nhanh nao tren /dat-phong -> Dung lai de tranh ghi du lieu Ban ao len Google Sheets.');
    }

    console.log(`\nTong cong ghi nhan ${allRecords.length}/10 phong. Dang gui ve Google Sheets...`);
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
