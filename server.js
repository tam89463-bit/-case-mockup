const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const phones = require('./phones.json');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `art_${Date.now()}${path.extname(file.originalname)}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

// --- Database Sederhana dengan File JSON ---
const ORDERS_FILE = path.join(__dirname, 'orders.json');
function getOrders() {
  if (fs.existsSync(ORDERS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));
    } catch (e) {
      return { orders: [] };
    }
  }
  return { orders: [] };
}
function saveOrders(data) {
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(data, null, 2));
}

// API
app.get('/api/phones', (req, res) => res.json(phones));

app.post('/api/upload', upload.single('artwork'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ ok: true, url: `/uploads/${req.file.filename}` });
});

app.post('/api/order', (req, res) => {
  const { phone_id, phone_name, customer_name, customer_phone, notes, preview_data } = req.body;

  if (!phone_id || !customer_phone || !customer_name) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const cleanPhone = customer_phone.replace(/\s+/g, '');
  if (!/^(0|\+213)[567]\d{8}$/.test(cleanPhone)) {
    return res.status(400).json({ error: 'رقم الهاتف غير صحيح' });
  }

  let previewPath = null;
  if (preview_data && preview_data.startsWith('data:image')) {
    const base64 = preview_data.split(',')[1];
    const filename = `preview_${Date.now()}.png`;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), Buffer.from(base64, 'base64'));
    previewPath = `/uploads/${filename}`;
  }

  const data = getOrders();
  const newOrder = {
    id: `ORD-${Date.now()}`,
    phone_id,
    phone_name,
    customer_name,
    customer_phone: cleanPhone,
    notes: notes || '',
    preview_url: previewPath,
    status: 'pending',
    created_at: new Date().toISOString()
  };
  data.orders.push(newOrder);
  saveOrders(data);

  res.json({ ok: true, order_id: newOrder.id, message: 'تم استلام طلبك بنجاح' });
});

app.get('/admin', (req, res) => {
  const pw = req.query.pw;
  if (pw !== (process.env.ADMIN_PASSWORD || 'admin123')) {
    return res.status(401).send('Unauthorized');
  }
  const data = getOrders();
  const orders = data.orders.slice().reverse();
  const rows = orders.map(o => `
    <div style="background:#1a1a1a;padding:16px;margin-bottom:12px;border-radius:12px;border:1px solid #333">
      <div style="color:#f39c12;font-weight:bold;margin-bottom:8px">${o.id}</div>
      <div style="color:#4ade80;margin-bottom:4px">👤 ${o.customer_name}</div>
      <div style="color:#60a5fa;margin-bottom:4px">📞 <a href="https://wa.me/${o.customer_phone.replace(/^0/, '213')}" style="color:#60a5fa">${o.customer_phone}</a></div>
      <div style="color:#aaa;margin-bottom:4px">📱 ${o.phone_name}</div>
      ${o.notes ? `<div style="color:#888;font-size:12px;margin-bottom:4px">📝 ${o.notes}</div>` : ''}
      ${o.preview_url ? `<a href="${o.preview_url}" target="_blank" style="color:#fbbf24;font-size:12px">🖼️ عرض المعاينة</a>` : ''}
      <div style="color:#666;font-size:11px;margin-top:8px">${new Date(o.created_at).toLocaleString('ar-DZ')}</div>
    </div>
  `).join('');
  res.send(`
    <html dir="rtl"><body style="background:#111;color:#eee;padding:16px;font-family:sans-serif;margin:0">
      <h1>📦 الطلبات (${orders.length})</h1>
      ${rows || '<p style="color:#666;text-align:center;padding:40px">لا توجد طلبات بعد.</p>'}
    </body></html>
  `);
});

app.listen(PORT, () => console.log(`Mockup :${PORT}`));
