const { chromium } = require('playwright');

(async () => {
  const WEBHOOK_URL = process.env.WEBHOOK_URL;
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('https://cohaihomestaymytho.com/dat-phong', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000); // Đợi giao diện tải xong dữ liệu phòng

  // Lấy thời gian hiện tại theo giờ Việt Nam (UTC+7)
  const now = new Date(new Date().getTime() + 7 * 3600 * 1000);
  const thoiGian = now.toISOString().replace('T', ' ').substring(0, 16);
  const thang = thoiGian.substring(0, 7); // Ví dụ: 2026-11

  // Đọc thông tin các thẻ phòng trên trang
  const roomsData = await page.evaluate(() => {
    const results = [];
    // Tìm các khối chứa thông tin phòng trên trang đặt phòng
    const cards = document.querySelectorAll('[class*="room"], [class*="card"], .grid > div');
    
    cards.forEach(card => {
      const text = card.innerText || '';
      // Lọc các khối có chứa giá tiền (đ / VND)
      const priceMatch = text.match(/(\d{2,3}[.,]\d{3})\s*(đ|₫|VND)?/i);
      if (priceMatch) {
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        const tenPhong = lines[0] || 'Phòng không tên';
        const giaPhong = parseInt(priceMatch[1].replace(/[.,]/g, ''), 10);
        const isBusy = /bận|hết phòng|đã đặt|booked|unavailable/i.test(text);
        
        results.push({
          ten_phong: tenPhong,
          trang_thai: isBusy ? 'Bận' : 'Trống',
          gia_phong: giaPhong,
          doanh_thu: isBusy ? giaPhong : 0
        });
      }
    });

    // Loại bỏ các khối trùng lặp theo tên phòng
    const unique = [];
    const seen = new Set();
    for (const item of results) {
      if (!seen.has(item.ten_phong)) {
        seen.add(item.ten_phong);
        unique.push(item);
      }
    }
    return unique;
  });

  const records = roomsData.map(r => ({
    thoi_gian: thoiGian,
    thang: thang,
    ...r
  }));

  console.log('Kết quả quét:', records);

  if (records.length > 0 && WEBHOOK_URL) {
    await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records })
    });
  }

  await browser.close();
})();
