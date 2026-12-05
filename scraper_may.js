const { chromium } = require('playwright');

// =========================================================================
// CAU HINH MAY HOMESTAY MY THO (3 PHONG & BANG GIA 3 MUC THEO THU)
// Thu 3 (dow=2): Uu dai | Thu 2,4,5 (dow=1,3,4): Thuong | Thu 6,7,CN (dow=5,6,0): Cuoi tuan
// =========================================================================
const ROOMS = [
  { name: 'Phòng Mây', pattern: 'phòng\\s*mây' },
  { name: 'Phòng Gấu', pattern: 'phòng\\s*gấu' },
  { name: 'Phòng Minion', pattern: 'phòng\\s*minion' }
];

const PRICE_TABLE = {
  tue:     { h2: 149000, quaDem: 359000 },
  normal:  { h2: 179000, quaDem: 449000 },
  weekend: { h2: 209000, quaDem: 519000 }
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getFallbackPrice(dow, isOvernight) {
  let tier = PRICE_TABLE.normal;
  if (dow === 2) tier = PRICE_TABLE.tue;
  else if (dow === 0 || dow === 5 || dow === 6) tier = PRICE_TABLE.weekend;
  return isOvernight ? tier.quaDem : tier.h2;
}

async function selectComboMay(page, isOvernight) {
  const target = await page.evaluate((overnight) => {
    const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
    const isMatch = (t) => {
      const nt = norm(t);
      if (!nt.includes('nhan phong')) return false;
      return overnight ? /\bqua\s*dem\b/.test(nt) : /\b2\s*gio\b/.test(nt);
    };

    const els = [...document.querySelectorAll('button, [role="button"], label, div')].filter(el => {
      if (el.closest('footer, header, nav')) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 40) return false;
      const t = (el.innerText || '').trim();
      return t.length > 0 && t.length <= 160 && isMatch(t);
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
    const mPrice = rawText.match(/(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|₫)?/i);
    if (mPrice) livePrice = parseInt(mPrice[1].replace(/[.,]/g, ''), 10);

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

async function selectExactTimeMay(page, lockedSlot) {
  const result = await page.evaluate((slot) => {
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
    const chosen = allTimeBtns.find(el => slotRegex.test((el.innerText || '').trim()));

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
  }, lockedSlot);

  if (result.status === 'selected') {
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

  // Dong bo cung moc gio chan voi Co Hai (UTC+7)
  const nowVN = new Date(Date.now() + 7 * 3600 * 1000);
  const ngay = nowVN.toISOString().substring(0, 10);
  const thang = ngay.substring(0, 7);
  const dayOfWeek = nowVN.getUTCDay();
  const curHour = nowVN.getUTCHours();
  const curMin = nowVN.getUTCMinutes();

  const targetHour = curHour < 23 ? curHour + 1 : 23;
  const lockedSlot = `${pad2(targetHour)}:00`;
  const thoiGian = `${ngay} ${lockedSlot}`;

  // May Homestay nhan phong tu 07:00 den 23:00 (khong co khung gio dat truoc 07:00)
  if (targetHour < 7) {
    console.log(`Gio VN hien tai ${ngay} ${pad2(curHour)}:${pad2(curMin)} (moc ${lockedSlot}) nam ngoai gio nhan phong 07:00-23:00 cua May Homestay -> Bo qua luot quet nay.`);
    process.exit(0);
  }

  const isOvernightMode = targetHour >= 21;
  console.log(`May Homestay | Gio VN: ${ngay} ${pad2(curHour)}:${pad2(curMin)} -> CHOT MOC: ${thoiGian} (${isOvernightMode ? 'Qua dem' : '2 gio'})`);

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
      viewport: { width: 1366, height: 1000 }
    });

    const page = await context.newPage();

    console.log('Dang mo trang https://mayhomestaymytho.com/dat-phong ...');
    await page.goto('https://mayhomestaymytho.com/dat-phong', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
    await page.waitForTimeout(4500);

    // BUOC 1: Chon combo (2 gio hoac Qua dem) va doc gia live
    const comboInfo = await selectComboMay(page, isOvernightMode);
    console.log('1. Chon combo:', comboInfo ? comboInfo.label : 'Mac dinh');
    await page.waitForTimeout(2000);

    // BUOC 2: Chon dung moc gio dong bo
    const slotInfo = await selectExactTimeMay(page, lockedSlot);
    console.log(`2. Chon moc ${lockedSlot}:`, JSON.stringify(slotInfo));
    await page.waitForTimeout(2800);

    // Doc gia live tu khung Tong tien ben phai (neu co)
    const sidebarPrice = await page.evaluate(() => {
      const m = (document.body.innerText || '').match(/Tổng\s*tiền\s*[:\n\s]*(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|₫)?/i);
      return m ? parseInt(m[1].replace(/[.,]/g, ''), 10) : null;
    });

    const unitPrice = (comboInfo && comboInfo.livePrice >= 100000)
      ? comboInfo.livePrice
      : (sidebarPrice && sidebarPrice >= 100000 ? sidebarPrice : getFallbackPrice(dayOfWeek, isOvernightMode));

    console.log(`3. Gia ap dung cho moc ${lockedSlot}: ${unitPrice}đ`);

    // Cuon xuong muc "4 Chon phong"
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.65));
    await page.waitForTimeout(1800);

    // BUOC 3: Doc truc tiep trang thai 3 phong trong muc "4 Chon phong"
    const scan = await page.evaluate((roomsCfg) => {
      const compiled = roomsCfg.map(r => ({ name: r.name, regex: new RegExp(r.pattern, 'i') }));
      const summaryMatch = (document.body.innerText || '').match(/(\d+)\s*\/\s*3\s*phòng\s*còn\s*trống[^\n]*/i);
      const summaryLine = summaryMatch ? summaryMatch[0].trim() : 'Khong thay dong tom tat';

      const statuses = {};

      for (const room of compiled) {
        const otherRegexes = compiled.filter(o => o.name !== room.name).map(o => o.regex);

        const matches = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, p, span, div')].filter(el => {
          if (el.closest('footer, header, nav')) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 10 || r.height < 10) return false;
          const t = (el.innerText || '').trim();
          if (!t || t.length > 60) return false;
          if (!room.regex.test(t)) return false;
          if (otherRegexes.some(rx => rx.test(t))) return false;
          return true;
        });

        if (!matches.length) {
          statuses[room.name] = { status: 'Bận', evidence: 'Khong thay the phong' };
          continue;
        }

        matches.sort((a, b) => a.innerText.length - b.innerText.length);
        let card = matches[0];
        let parent = card.parentElement;
        let depth = 0;
        while (parent && depth < 6) {
          if (parent.closest('footer, header, nav')) break;
          const pText = (parent.innerText || '').trim();
          if (pText.length > 600) break;
          if (otherRegexes.some(rx => rx.test(pText))) break;
          card = parent;
          if (/xem\s*phòng|chọn\s*phòng|xem\s*giờ\s*trống|đã\s*đặt/i.test(pText)) break;
          parent = parent.parentElement;
          depth++;
        }

        const cardText = (card.innerText || '').replace(/\s+/g, ' ').trim();
        const btns = [...card.querySelectorAll('button, a')];
        const selectBtn = btns.find(b => /^chọn\s*phòng$/i.test((b.innerText || '').trim()));
        const selectBtnDisabled = selectBtn && (selectBtn.disabled === true || selectBtn.hasAttribute('disabled') || selectBtn.getAttribute('aria-disabled') === 'true');

        const hasBookedCue = /đã\s*đặt|xem\s*giờ\s*trống|hết\s*phòng|không\s*khả\s*dụng|\bbận\b/i.test(cardText);
        const isFree = Boolean(selectBtn && !selectBtnDisabled && !hasBookedCue);

        statuses[room.name] = {
          status: isFree ? 'Trống' : 'Bận',
          evidence: cardText.substring(0, 100)
        };
      }

      return { summaryLine, statuses };
    }, ROOMS);

    console.log('4. Tom tat web:', scan.summaryLine);

    const allRecords = [];
    ROOMS.forEach(r => {
      const info = (slotInfo.status === 'disabled_busy')
        ? { status: 'Bận', evidence: `Khung ${lockedSlot} bi khoa` }
        : (scan.statuses[r.name] || { status: 'Bận', evidence: 'Khong ro' });

      const isFree = info.status === 'Trống';
      console.log(`   -> ${r.name}: ${info.status} (${info.evidence})`);

      allRecords.push({
        thoi_gian: thoiGian,
        thang,
        ten_phong: `[Mây Homestay] ${r.name}`,
        trang_thai: info.status,
        gia_phong: unitPrice,
        doanh_thu: isFree ? 0 : unitPrice
      });
    });

    console.log(`\nDang gui ${allRecords.length} dong cua May Homestay (moc ${thoiGian}) ve Google Sheets...`);
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({ target: 'may', records: allRecords })
    });

    const resText = await res.text();
    console.log('Trang thai Google Sheets:', res.status, resText.substring(0, 200));

    if (!res.ok || resText.includes('<!DOCTYPE html>')) {
      throw new Error(`Loi gui Google Sheets: HTTP ${res.status}`);
    }

    console.log('HOAN THANH MAY HOMESTAY!');
  } catch (err) {
    console.error('LOI CHI TIET MAY HOMESTAY:', err.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
})();
// === HET FILE SCRAPER_MAY.JS ===
