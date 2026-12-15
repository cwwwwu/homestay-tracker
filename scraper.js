const { chromium } = require('playwright');

// =========================================================================
// DANH SACH GOC 10 PHONG & GIA DU PHONG (UU TIEN DOC GIA TRUC TIEP TREN WEB)
// Quy uoc ngay JS (getUTCDay): 0 = CN, 1 = T2, ..., 5 = T6, 6 = T7
// =========================================================================
const BRANCHES = [
  {
    name: 'Mỹ Tho - LVP Luxury Wabi Sabi',
    keywords: ['lvp luxury wabi sabi', 'wabi sabi', '78/14'],
    excludeKeywords: ['lvp nature', 'my phong'],
    weekendDays: [0, 6], // Thu 7, Chu Nhat
    price2h: { weekday: 299000, weekend: 349000 },
    priceOvernight: { weekday: 499000, weekend: 549000 },
    rooms: [
      { name: 'Phòng 101', pattern: '(?:phòng\\s*|p\\.?\\s*)101(?!\\d|\\.|,|\\/|k)|(?:^|[\\s\\-·•(])101(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 201', pattern: '(?:phòng\\s*|p\\.?\\s*)201(?!\\d|\\.|,|\\/|k)|(?:^|[\\s\\-·•(])201(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 202', pattern: '(?:phòng\\s*|p\\.?\\s*)202(?!\\d|\\.|,|\\/|k)|(?:^|[\\s\\-·•(])202(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 301', pattern: '(?:phòng\\s*|p\\.?\\s*)301(?!\\d|\\.|,|\\/|k)|(?:^|[\\s\\-·•(])301(?=$|[\\s\\-·•,.)])' },
      { name: 'Phòng 302', pattern: '(?:phòng\\s*|p\\.?\\s*)302(?!\\d|\\.|,|\\/|k)|(?:^|[\\s\\-·•(])302(?=$|[\\s\\-·•,.)])' }
    ]
  },
  {
    name: 'Mỹ Tho - LVP Nature',
    keywords: ['lvp nature', 'nature', '211/1/10'],
    excludeKeywords: ['wabi sabi', 'my phong'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 259000, weekend: 279000 },
    priceOvernight: { weekday: 399000, weekend: 449000 },
    rooms: [
      { name: 'Flower', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?flower(?=$|[\\s\\-·•,.)])' },
      { name: 'Sky', pattern: '(?:^|[\\s\\-·•(])(?:phòng\\s+)?sky(?=$|[\\s\\-·•,.)])' }
    ]
  },
  {
    name: 'Mỹ Tho - Mỹ Phong',
    keywords: ['mỹ phong', 'my phong', '401/210'],
    excludeKeywords: ['wabi sabi', 'lvp nature'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 279000, weekend: 279000 },
    priceOvernight: { weekday: 459000, weekend: 499000 },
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

function normTime(t) {
  const m = String(t || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? `${pad2(parseInt(m[1], 10))}:${m[2]}` : '';
}

async function selectPackage(page, isOvernight) {
  const target = await page.evaluate((overnight) => {
    const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
    const isMatch = (t) => {
      const nt = norm(t);
      return overnight ? /^qua\s*dem(?:\s|$)/.test(nt) : /^2\s*gio(?:\s|$)/.test(nt);
    };

    const els = [...document.querySelectorAll('button, [role="button"], label, div')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 30 || r.height < 25) return false;
      const t = (el.innerText || '').trim();
      return t.length > 0 && t.length <= 50 && isMatch(t);
    });

    if (!els.length) return null;
    els.sort((a, b) => {
      const ia = a.tagName === 'BUTTON' ? 0 : 1;
      const ib = b.tagName === 'BUTTON' ? 0 : 1;
      if (ia !== ib) return ia - ib;
      return a.innerText.length - b.innerText.length;
    });

    const chosen = els[0];
    chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = chosen.getBoundingClientRect();
    const rawText = chosen.innerText.replace(/\s+/g, ' ').trim();

    let livePrice = null;
    const mK = rawText.match(/(\d{2,4})\s*k\b/i);
    if (mK) livePrice = parseInt(mK[1], 10) * 1000;
    else {
      const mFull = rawText.match(/(\d{1,3}(?:[.,]\d{3})+)/);
      if (mFull) livePrice = parseInt(mFull[1].replace(/[.,]/g, ''), 10);
    }

    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: rawText,
      livePrice
    };
  }, isOvernight);

  if (!target) return null;
  await page.mouse.click(target.x, target.y);
  return target;
}

async function selectExactTimeSlot(page, lockedSlot, isOvernight) {
  const result = await page.evaluate(({ slot, overnight }) => {
    // Chi kiem tra trang thai khoa that cua trinh duyet (khong bat nham class Tailwind disabled:...)
    const isDisabledEl = (el) => {
      if (!el) return false;
      if (el.disabled === true || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return true;
      const st = window.getComputedStyle(el);
      if (st.pointerEvents === 'none' || st.cursor === 'not-allowed') return true;
      if (parseFloat(st.opacity || '1') < 0.65) return true;
      if ((st.textDecorationLine || '').includes('line-through')) return true;
      return false;
    };

    const allTimeBtns = [...document.querySelectorAll('button, [role="button"], label')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return false;
      const t = (el.innerText || '').trim();
      return t.length <= 20 && /^\d{1,2}:\d{2}$/.test(t);
    });

    if (!allTimeBtns.length) return { status: 'no_time_picker', available: [] };

    const slotRegex = new RegExp('^0?' + slot.replace(/^0/, '') + '$');
    let chosen = allTimeBtns.find(el => slotRegex.test((el.innerText || '').trim()));

    if (!chosen && overnight) {
      const eveningBtns = allTimeBtns.filter(el => {
        const m = (el.innerText || '').trim().match(/^(\d{1,2}):\d{2}$/);
        return m && parseInt(m[1], 10) >= 21;
      });
      chosen = eveningBtns.reverse().find(el => !isDisabledEl(el));
    }

    if (!chosen) {
      return {
        status: 'not_in_list',
        available: allTimeBtns.slice(0, 8).map(e => e.innerText.trim())
      };
    }

    if (isDisabledEl(chosen)) {
      return { status: 'disabled_busy', label: chosen.innerText.trim() };
    }

    chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = chosen.getBoundingClientRect();
    return {
      status: 'selected',
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      label: chosen.innerText.trim()
    };
  }, { slot: lockedSlot, overnight: isOvernight });

  if (result.status === 'selected') {
    await page.mouse.click(result.x, result.y);
  }
  return result;
}

// Doc lai GIO VAO thuc te tren web de phat hien khi web tu nhay sang khung gio muon hon
async function readActualSelectedTime(page) {
  return await page.evaluate(() => {
    const pad = (n) => String(n).padStart(2, '0');
    const normalizeT = (s) => {
      const m = String(s || '').trim().match(/^(\d{1,2}):(\d{2})$/);
      return m ? `${pad(parseInt(m[1], 10))}:${m[2]}` : '';
    };

    const bodyText = document.body.innerText || '';
    const mBar = bodyText.match(/giờ\s*vào[\s\n:]*(\d{1,2}:\d{2})/i);
    const barTime = mBar ? normalizeT(mBar[1]) : '';

    let activeBtnTime = '';
    const timeBtns = [...document.querySelectorAll('button, [role="button"], label')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return false;
      const t = (el.innerText || '').trim();
      return t.length <= 20 && /^\d{1,2}:\d{2}$/.test(t);
    });

    for (const btn of timeBtns) {
      if (btn.disabled === true || btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') continue;
      if (btn.getAttribute('aria-pressed') === 'true' || btn.getAttribute('aria-selected') === 'true') {
        activeBtnTime = normalizeT(btn.innerText);
        break;
      }
      const bg = window.getComputedStyle(btn).backgroundColor || '';
      const rgb = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
      if (rgb) {
        const alpha = rgb[4] !== undefined ? parseFloat(rgb[4]) : 1;
        const r = parseInt(rgb[1], 10);
        const g = parseInt(rgb[2], 10);
        const b = parseInt(rgb[3], 10);
        if (alpha > 0.5 && (r < 180 || g < 180 || b < 180)) {
          activeBtnTime = normalizeT(btn.innerText);
          break;
        }
      }
    }

    return {
      actualTime: barTime || activeBtnTime,
      barTime,
      activeBtnTime
    };
  });
}

async function readBranchCardAndClick(page, branch, shouldClick) {
  const info = await page.evaluate((b) => {
    const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
    const kws = b.keywords.map(norm);
    const exKws = b.excludeKeywords.map(norm);

    const candidates = [...document.querySelectorAll('button, [role="button"], label, a, li, div')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 35) return false;
      const t = (el.innerText || '').trim();
      if (!t || t.length > 260) return false;
      const nt = norm(t);
      if (nt.includes('tat ca chi nhanh')) return false;
      if (exKws.some(ek => nt.includes(ek))) return false;
      return kws.some(k => nt.includes(k));
    });

    if (!candidates.length) return null;

    candidates.sort((a, bEl) => {
      const na = norm(a.innerText);
      const nb = norm(bEl.innerText);
      const hasBadgeA = /\b(con\s*\d+|het)\b/.test(na) ? 0 : 1;
      const hasBadgeB = /\b(con\s*\d+|het)\b/.test(nb) ? 0 : 1;
      if (hasBadgeA !== hasBadgeB) return hasBadgeA - hasBadgeB;
      const isBtnA = a.tagName === 'BUTTON' ? 0 : 1;
      const isBtnB = bEl.tagName === 'BUTTON' ? 0 : 1;
      if (isBtnA !== isBtnB) return isBtnA - isBtnB;
      return a.innerText.length - bEl.innerText.length;
    });

    const chosen = candidates[0];
    chosen.scrollIntoView({ behavior: 'instant', block: 'center' });
    const rect = chosen.getBoundingClientRect();
    const rawText = chosen.innerText.replace(/\s+/g, ' ').trim();
    const nt = norm(rawText);

    let badgeFreeCount = null;
    const mCon = nt.match(/\bcon\s*(\d+)\b/);
    if (mCon) badgeFreeCount = parseInt(mCon[1], 10);
    else if (/\bhet\b/.test(nt)) badgeFreeCount = 0;

    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      rawText: rawText.substring(0, 120),
      badgeFreeCount
    };
  }, branch);

  if (info && shouldClick) {
    await page.mouse.click(info.x, info.y);
  }
  return info;
}

(async () => {
  const WEBHOOK_URL = (process.env.WEBHOOK_URL || '').trim();
  if (!WEBHOOK_URL) {
    console.error('LOI: Chua cai dat Secret WEBHOOK_URL.');
    process.exit(1);
  }

  const nowVN = new Date(Date.now() + 7 * 3600 * 1000);
  const ngay = nowVN.toISOString().substring(0, 10);
  const thang = ngay.substring(0, 7);
  const dayOfWeek = nowVN.getUTCDay();
  const curHour = nowVN.getUTCHours();
  const curMin = nowVN.getUTCMinutes();

  const targetHour = curHour < 23 ? curHour + 1 : 23;
  const lockedSlot = `${pad2(targetHour)}:00`;
  const thoiGian = `${ngay} ${lockedSlot}`;

  // Sau 21h chi quet Qua dem 2 lan (21h/23h hoac 22h/23h), tam nghi khung 00:00 - 06:59 den 07:00 sang moi quet lai
  if (targetHour < 7) {
    console.log(`Gio VN: ${ngay} ${pad2(curHour)}:${pad2(curMin)} (Moc ${lockedSlot}) -> Tam nghi khung 00:00-06:59, den 07:00 sang moi quet lai.`);
    process.exit(0);
  }

  const isOvernightMode = targetHour >= 21;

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

    console.log(`Gio VN hien tai: ${ngay} ${pad2(curHour)}:${pad2(curMin)} -> CHOT MOC DONG BO: ${thoiGian} (${isOvernightMode ? 'Goi Qua dem' : 'Goi 2 gio'})`);

    await page.goto('https://cohaihomestaymytho.com/dat-phong', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await page.waitForTimeout(4500);

    const initPkg = await selectPackage(page, isOvernightMode);
    console.log('Khoi tao goi:', initPkg ? initPkg.label : 'Khong thay nut goi');
    await page.waitForTimeout(1800);

    const initSlot = await selectExactTimeSlot(page, lockedSlot, isOvernightMode);
    console.log(`Khoi tao moc ${lockedSlot}:`, JSON.stringify(initSlot));
    await page.waitForTimeout(2500);

    const allRecords = [];
    let branchesFoundCount = 0;

    for (const branch of BRANCHES) {
      const isWeekend = branch.weekendDays.includes(dayOfWeek);
      const fallbackPrice = isOvernightMode
        ? (isWeekend ? branch.priceOvernight.weekend : branch.priceOvernight.weekday)
        : (isWeekend ? branch.price2h.weekend : branch.price2h.weekday);

      const branchInfo = await readBranchCardAndClick(page, branch, true);
      if (branchInfo) branchesFoundCount++;
      await page.waitForTimeout(2200);

      const pkgInfo = await selectPackage(page, isOvernightMode);
      await page.waitForTimeout(1200);
      const slotInfo = await selectExactTimeSlot(page, lockedSlot, isOvernightMode);
      await page.waitForTimeout(2200);

      const timeCheck = await readActualSelectedTime(page);
      const expectedSlot = slotInfo.label || lockedSlot;
      const didAutoJump = Boolean(
        timeCheck.actualTime &&
        normTime(timeCheck.actualTime) !== normTime(expectedSlot)
      );

      const refreshedBadge = await readBranchCardAndClick(page, branch, false);
      const badgeFree = (refreshedBadge && refreshedBadge.badgeFreeCount !== null)
        ? refreshedBadge.badgeFreeCount
        : (branchInfo ? branchInfo.badgeFreeCount : null);

      const unitPrice = (pkgInfo && pkgInfo.livePrice && pkgInfo.livePrice >= 150000)
        ? pkgInfo.livePrice
        : fallbackPrice;

      console.log(`\n=== ${branch.name} | Moc ${lockedSlot} | Gia: ${unitPrice}đ | Badge web: ${badgeFree === null ? 'Khong ro' : (badgeFree === 0 ? 'Hết' : 'Còn ' + badgeFree)} ===`);
      console.log('   Slot status:', JSON.stringify(slotInfo), '| Gio vao thuc te:', JSON.stringify(timeCheck));
      console.log('   The chi nhanh:', refreshedBadge ? refreshedBadge.rawText : (branchInfo ? branchInfo.rawText : 'KHONG THAY'));

      // Neu web bao Het, hoac khung gio muc tieu bi khoa/mat, hoac web tu nhay sang gio khac -> tat ca phong chi nhanh nay deu Ban
      const isSlotUnavailable =
        badgeFree === 0 ||
        slotInfo.status === 'disabled_busy' ||
        slotInfo.status === 'not_in_list' ||
        didAutoJump;

      if (isSlotUnavailable) {
        const reason = didAutoJump
          ? `Web tự nhảy sang ${timeCheck.actualTime} (khung ${lockedSlot} đã kín)`
          : (badgeFree === 0 ? 'Web báo Hết' : `Khung ${lockedSlot} không khả dụng (${slotInfo.status})`);

        branch.rooms.forEach(r => {
          console.log(`   -> ${r.name}: Bận (${reason})`);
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

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.55));
      await page.waitForTimeout(1800);

      const domCheck = await page.evaluate((b) => {
        let panelBottom = 350;
        const barEl = [...document.querySelectorAll('div, section, p, span')].find(el => {
          const t = (el.innerText || '').trim();
          return t.length < 120 && /giờ\s*ra\s*dự\s*kiến/i.test(t);
        });
        if (barEl) {
          panelBottom = barEl.getBoundingClientRect().bottom + window.scrollY;
        }

        const isDecorAddonCard = (txt) => /dịch\s*vụ\s*trang\s*trí|gói\s*trang\s*trí|gói\s*decor|decor\s*sinh\s*nhật|decor\s*lãng\s*mạn|thêm\s*dịch\s*vụ/i.test(txt);
        const isExplicitBusy = (txt) => /hết\s*phòng|đã\s*đặt|đang\s*bận|không\s*khả\s*dụng|kín\s*lịch|booked|unavailable/i.test(txt);

        const compiled = b.rooms.map(r => ({ name: r.name, regex: new RegExp(r.pattern, 'i') }));
        const freeNames = [];

        for (const room of compiled) {
          const otherRegexes = compiled.filter(o => o.name !== room.name).map(o => o.regex);

          const matches = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, button, [role="button"], a, span, p, div')].filter(el => {
            if (el.closest('footer, header, nav')) return false;
            const rect = el.getBoundingClientRect();
            const absTop = rect.top + window.scrollY;
            if (rect.width < 10 || rect.height < 10) return false;
            if (absTop < panelBottom - 10) return false;
            const t = (el.innerText || '').trim();
            if (!t || t.length > 160) return false;
            if (isDecorAddonCard(t)) return false;
            if (!room.regex.test(t)) return false;
            if (otherRegexes.some(rx => rx.test(t))) return false;
            return true;
          });

          if (!matches.length) continue;

          matches.sort((a, bEl) => a.innerText.length - bEl.innerText.length);
          let card = matches[0];
          let parent = card.parentElement;
          let depth = 0;
          while (parent && depth < 5) {
            if (parent.closest('footer, header, nav')) break;
            const pText = (parent.innerText || '').trim();
            if (pText.length > 700) break;
            if (otherRegexes.some(rx => rx.test(pText))) break;
            if (isDecorAddonCard(pText)) break;
            card = parent;
            parent = parent.parentElement;
            depth++;
          }

          const cardText = (card.innerText || '').replace(/\s+/g, ' ').trim();
          const actionBtn = [...card.querySelectorAll('button, a')].find(btn =>
            /chọn|đặt|tiếp|book/i.test((btn.innerText || '').trim())
          );
          const actionDisabled = actionBtn && (actionBtn.disabled === true || actionBtn.hasAttribute('disabled') || actionBtn.getAttribute('aria-disabled') === 'true');

          const isBusy = isExplicitBusy(cardText) || actionDisabled;
          if (!isBusy) freeNames.push(room.name);
        }

        return { freeNames };
      }, branch);

      console.log('   DOM khop phong trong:', domCheck.freeNames.join(', ') || '(Chua khop ten phong)');

      const finalFreeSet = new Set(domCheck.freeNames);

      if (badgeFree !== null) {
        if (finalFreeSet.size < badgeFree) {
          for (const r of branch.rooms) {
            if (finalFreeSet.size >= badgeFree) break;
            if (!finalFreeSet.has(r.name)) finalFreeSet.add(r.name);
          }
        }
        if (finalFreeSet.size > badgeFree) {
          const trimmed = [...finalFreeSet].slice(0, badgeFree);
          finalFreeSet.clear();
          trimmed.forEach(n => finalFreeSet.add(n));
        }
      }

      branch.rooms.forEach(r => {
        const isFree = finalFreeSet.has(r.name);
        const trangThai = isFree ? 'Trống' : 'Bận';
        console.log(`   -> ${r.name}: ${trangThai}`);
        allRecords.push({
          thoi_gian: thoiGian,
          thang,
          ten_phong: `[${branch.name}] ${r.name}`,
          trang_thai: trangThai,
          gia_phong: unitPrice,
          doanh_thu: isFree ? 0 : unitPrice
        });
      });
    }

    if (branchesFoundCount === 0) {
      throw new Error('Khong tim thay the chi nhanh nao tren /dat-phong -> Dung lai de tranh ghi du lieu sai.');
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