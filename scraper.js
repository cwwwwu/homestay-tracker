const { chromium } = require('playwright');

(async () => {
  const WEBHOOK_URL = (process.env.WEBHOOK_URL || '').trim();
  if (!WEBHOOK_URL) {
    console.error('LOI: Chua cai dat Secret WEBHOOK_URL trong GitHub Settings -> Secrets and variables -> Actions.');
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

    console.log('Dang mo trang https://cohaihomestaymytho.com/dat-phong ...');
    await page.goto('https://cohaihomestaymytho.com/dat-phong', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });

    // Doi JS render xong va cuon trang de kich hoat tai danh sach phong
    await page.waitForTimeout(5000);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    await page.waitForTimeout(2000);

    const pageTitle = await page.title();
    console.log('Tieu de trang:', pageTitle);

    // Lay thoi gian hien tai theo gio Viet Nam (UTC+7)
    const now = new Date(Date.now() + 7 * 3600 * 1000);
    const thoiGian = now.toISOString().replace('T', ' ').substring(0, 16);
    const thang = thoiGian.substring(0, 7);

    // Quet danh sach the phong
    const { uniqueRooms, bodyPreview } = await page.evaluate(() => {
      const results = [];
      const candidates = document.querySelectorAll('article, section > div, [class*="room"], [class*="card"], [class*="item"], .grid > div');

      candidates.forEach(el => {
        const text = (el.innerText || '').trim();
        // Bo qua khoi qua ngan hoac khoi boc toan trang
        if (text.length < 15 || text.length > 800) return;

        const priceMatch = text.match(/(\d{1,3}(?:[.,]\d{3})+)\s*(đ|₫|vnd)?/i);
        if (!priceMatch) return;

        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        const tenPhong = lines[0] || 'Phong khong ten';
        const giaPhong = parseInt(priceMatch[1].replace(/[.,]/g, ''), 10);
        const isBusy = /bận|hết phòng|đã đặt|booked|unavailable|full/i.test(text);

        if (giaPhong >= 50000) {
          results.push({
            ten_phong: tenPhong.substring(0, 80),
            trang_thai: isBusy ? 'Bận' : 'Trống',
            gia_phong: giaPhong,
            doanh_thu: isBusy ? giaPhong : 0
          });
        }
      });

      const uniqueRooms = [];
      const seen = new Set();
      for (const item of results) {
        const key = `${item.ten_phong}_${item.gia_phong}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniqueRooms.push(item);
        }
      }

      const bodyPreview = (document.body.innerText || '').replace(/\s+/g, ' ').substring(0, 600);
      return { uniqueRooms, bodyPreview };
    });

    console.log(`Tim thay ${uniqueRooms.length} phong.`);
    if (uniqueRooms.length === 0) {
      console.log('Noi dung trang nhin thay:', bodyPreview);
    }

    const records = uniqueRooms.length > 0
      ? uniqueRooms.map(r => ({ thoi_gian: thoiGian, thang, ...r }))
      : [{
          thoi_gian: thoiGian,
          thang,
          ten_phong: 'CHUA_DOC_DUOC_PHONG',
          trang_thai: 'Kiem_tra_log_GitHub',
          gia_phong: 0,
          doanh_thu: 0
        }];

    console.log('Dang gui du lieu ve Google Sheets...');
    const res = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({ records })
    });

    const resText = await res.text();
    console.log('Trang thai Google Sheets:', res.status, resText.substring(0, 200));

    if (!res.ok) {
      throw new Error(`Google Sheets tra ve loi HTTP ${res.status}`);
    }
    if (resText.includes('<!DOCTYPE html>') || resText.includes('ServiceLogin')) {
      throw new Error('Link WEBHOOK_URL dang bi chan quyen truy cap. Hay doi Apps Script sang quyen "Anyone" (Bat ky ai).');
    }

    console.log('HOAN THANH!');
  } catch (err) {
    console.error('LOI CHI TIET:', err.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
})();
