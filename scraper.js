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
    rooms: ['Phòng 101', 'Phòng 201', 'Phòng 202', 'Phòng 301', 'Phòng 302']
  },
  {
    name: 'Mỹ Tho - LVP Nature',
    keywords: ['mỹ tho - lvp nature', 'lvp nature', 'nature', '211/1/10'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 259000, weekend: 279000 },
    rooms: ['Flower', 'Sky']
  },
  {
    name: 'Mỹ Tho - Mỹ Phong',
    keywords: ['mỹ tho - mỹ phong', 'mỹ phong', 'my phong', '401/210'],
    weekendDays: [0, 5, 6], // Thu 6, Thu 7, Chu Nhat
    price2h: { weekday: 279000, weekend: 279000 },
    rooms: ['Phòng Lá', 'Phòng Mộc', 'Phòng Nắng']
  }
];

function cleanLower(str) {
  return (str || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function normalizeNoTone(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isSameRoom(masterName, visibleName) {
  // 1. So khop co dau (chong nham "Lá" voi "là", "Mộc" voi "mọc"...)
  const mTone = cleanLower(masterName).replace(/^phòng\s+/, '');
  const vTone = cleanLower(visibleName).replace(/^phòng\s+/, '');
  if (mTone === vTone) return true;
  const toneRegex = new RegExp(`(?:^|[\\s\\-·•/()])${escapeRegex(mTone)}(?:$|[\\s\\-·•/()])`, 'i');
  if (toneRegex.test(vTone)) return true;

  // 2. So khop khong dau theo ranh gioi tu
  const mCore = normalizeNoTone(masterName).replace(/^phong\s+/, '');
  const vCore = normalizeNoTone(visibleName).replace(/^phong\s+/, '');
  if (mCore === vCore) return true;
  const coreRegex = new RegExp(`(?:^|[\\s\\-·•/()])${escapeRegex(mCore)}(?:$|[\\s\\-·•/()])`, 'i');
  if (coreRegex.test(vCore)) return true;

  // 3. So khop theo ma so phong 3 chu so (101, 201, 202, 301, 302)
  const mNum = mCore.match(/\b\d{3}\b/);
  const vNum = vCore.match(/\b\d{3}\b/);
  if (mNum && vNum && mNum[0] === vNum[0]) return true;

  return false;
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
    await page.waitForTimeout(4000);

    const allRecords = [];

    for (const branch of BRANCHES) {
      const isWeekend = branch.weekendDays.includes(dayOfWeek);
      const unitPrice = isWeekend ? branch.price2h.weekend : branch.price2h.weekday;

      console.log(`\n=== ${branch.name} | Gia 2h: ${unitPrice}đ (${isWeekend ? 'Cuoi tuan' : 'Ngay thuong'}) ===`);

      // BUOC 1: Bam chon chi nhanh (tranh bam nham "Tat ca chi nhanh" hoac header/footer)
      const clickedBranch = await page.evaluate((b) => {
        const norm = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
        const kws = b.keywords.map(norm);

        const els = [...document.querySelectorAll('button, [role="button"], label, a, div, li')].filter(el => {
          if (el.closest('footer, header, nav')) return false;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const t = (el.innerText || '').trim();
          if (!t || t.length > 220) return false;
          const nt = norm(t);
          if (nt.includes('tat ca chi nhanh')) return false;
          return kws.some(k => nt.includes(k));
        });

        if (!els.length) return null;

        // Uu tien nut khop chinh xac nhat, sau do toi phan tu gon nhat
        els.sort((a, bEl) => {
          const na = norm(a.innerText);
          const nb = norm(bEl.innerText);
          const exactA = kws.includes(na) ? 0 : 1;
          const exactB = kws.includes(nb) ? 0 : 1;
          if (exactA !== exactB) return exactA - exactB;
          return a.innerText.length - bEl.innerText.length;
        });

        els[0].scrollIntoView({ behavior: 'instant', block: 'center' });
        els[0].click();
        return els[0].innerText.replace(/\s+/g, ' ').substring(0, 90);
      }, branch);

      console.log('1. Chon chi nhanh:', clickedBranch || 'KHONG TIM THAY NUT CHI NHANH');
      await page.waitForTimeout(2000);

      // BUOC 2: Giu ngay mac dinh (hom nay) va chon khung goi "2 giờ" / "Combo 2h"
      const clickedDuration = await page.evaluate(() => {
        const els = [...document.querySelectorAll('button, [role="button"], label, div')].filter(el => {
          if (el.closest('footer, header, nav')) return false;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const t = (el.innerText || '').trim();
          return t.length <= 40 && /^(combo\s*)?2\s*(giờ|gio|h)\b/i.test(t);
        });
        if (!els.length) return null;
        els.sort((a, b) => a.innerText.length - b.innerText.length);
        els[0].click();
        return els[0].innerText.trim();
      });
      console.log('2. Chon khung goi:', clickedDuration || 'Mac dinh');
      await page.waitForTimeout(2000);

      // BUOC 3: Chon khung gio bat dau gan nhat dang kha dung
      const clickedTimeSlot = await page.evaluate(() => {
        const timeBtns = [...document.querySelectorAll('button, [role="button"], label')].filter(el => {
          if (el.closest('footer, header, nav')) return false;
          if (el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
          const cls = (el.className || '').toString().toLowerCase();
          if (/disabled|opacity-50|cursor-not-allowed|line-through/.test(cls)) return false;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return false;
          const t = (el.innerText || '').trim();
          return t.length <= 25 && /^\d{1,2}:\d{2}/.test(t);
        });

        if (timeBtns.length > 0) {
          const activeBtn = timeBtns.find(b => /active|selected|bg-amber|bg-orange|bg-green|bg-emerald|bg-primary/i.test(b.className || ''));
          if (activeBtn) return `Dang chon san: ${activeBtn.innerText.trim()}`;
          timeBtns[0].click();
          return `Da bam gio: ${timeBtns[0].innerText.trim()}`;
        }

        const selects = [...document.querySelectorAll('select')].filter(s =>
          [...s.options].some(o => /^\d{1,2}:\d{2}/.test(o.text.trim()))
        );
        if (selects.length > 0) {
          const sel = selects[0];
          const validOpt = [...sel.options].find(o => !o.disabled && /^\d{1,2}:\d{2}/.test(o.text.trim()));
          if (validOpt) {
            sel.value = validOpt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            return `Da chon select gio: ${validOpt.text.trim()}`;
          }
        }
        return 'Khong co nut chon gio rieng';
      });
      console.log('3. Gio dat:', clickedTimeSlot);
      await page.waitForTimeout(2500);

      // Cuon xuong khu vuc danh sach phong
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.7));
      await page.waitForTimeout(1500);

      // BUOC 4: Doc danh sach phong dang TRONG tren giao dien (bo 100% decor / trang tri)
      const visibleRooms = await page.evaluate(() => {
        const found = [];
        const seenCards = new Set();

        const isDecorText = (txt) => /decor|trang\s*trí|bóng\s*bay|hoa\s*tươi|nến\s*thơm|dịch\s*vụ\s*thêm|gói\s*thêm/i.test(txt);

        // Thu lay cac diem neo la link /phong/ hoac nut "Dat ngay"
        let anchors = [...document.querySelectorAll('a[href*="/phong/"], a[href*="/dat-phong/"][href*="/form"]')];
        const bookButtons = [...document.querySelectorAll('button, a')].filter(el =>
          !el.closest('footer, header, nav') && /^đặt\s*ngay$/i.test((el.innerText || '').trim())
        );
        anchors = [...anchors, ...bookButtons];

        anchors.forEach(a => {
          if (a.closest('footer, header, nav')) return;

          let card = a.parentElement;
          let depth = 0;
          while (card && depth < 6) {
            const cText = (card.innerText || '').trim();
            const bookCount = [...card.querySelectorAll('button, a')].filter(el =>
              /^đặt\s*ngay$/i.test((el.innerText || '').trim())
            ).length;
            const phongLinkCount = card.querySelectorAll('a[href*="/phong/"]').length;
            if (cText.length >= 10 && cText.length < 900 && bookCount <= 1 && phongLinkCount <= 2) break;
            card = card.parentElement;
            depth++;
          }
          if (!card || seenCards.has(card)) return;
          seenCards.add(card);

          const text = (card.innerText || '').trim();
          if (isDecorText(text)) return;

          let roomName = '';
          const h = card.querySelector('h2, h3, h4, h5');
          if (h) roomName = (h.innerText || '').trim();
          if (!roomName) {
            const titleLink = [...card.querySelectorAll('a[href*="/phong/"]')]
              .find(el => el.innerText.trim() && !/xem\s*phòng|đặt\s*ngay/i.test(el.innerText));
            if (titleLink) roomName = titleLink.innerText.trim();
          }
          if (!roomName) {
            const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
            roomName = lines.find(l =>
              !/^(trống|bận|xem phòng|đặt ngay|mỹ tho\s*[·\-]|\d+\s*ảnh|tối đa|\d{2,3}[.,]\d{3})/i.test(l)
            ) || '';
          }
          if (!roomName) {
            const img = card.querySelector('img[alt]');
            if (img && img.alt) roomName = img.alt.trim();
          }

          if (roomName && !isDecorText(roomName)) {
            const isMarkedBusy = /bận|hết phòng|đã đặt|booked|unavailable|không khả dụng/i.test(text);
            found.push({
              name: roomName.substring(0, 80),
              isMarkedBusy
            });
          }
        });

        const unique = [];
        const seen = new Set();
        for (const r of found) {
          const k = r.name.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            unique.push(r);
          }
        }
        return unique;
      });

      const availableVisible = visibleRooms.filter(r => !r.isMarkedBusy);
      console.log(`4. Hien thi ${availableVisible.length} phong TRONG:`, availableVisible.map(r => r.name).join(' | ') || '(Khong co phong trong)');

      // BUOC 5: Doi chieu tung phong trong danh sach goc cua chi nhanh
      branch.rooms.forEach(masterName => {
        const isAvailable = availableVisible.some(v => isSameRoom(masterName, v.name));
        const trangThai = isAvailable ? 'Trống' : 'Bận';
        console.log(`   -> ${masterName}: ${trangThai}`);
        allRecords.push({
          thoi_gian: thoiGian,
          thang,
          ten_phong: `[${branch.name}] ${masterName}`,
          trang_thai: trangThai,
          gia_phong: unitPrice,
          doanh_thu: isAvailable ? 0 : unitPrice
        });
      });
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
