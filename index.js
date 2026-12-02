import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, ROOT_DIR, FILES_DIR, COVERS_DIR } from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.createHash('sha256').update(`vault-${ADMIN_PASSWORD}`).digest('hex');

app.use(cors());
app.use(express.json());
app.use('/uploads/covers', express.static(COVERS_DIR, { dotfiles: 'allow' }));

const storage = multer.diskStorage({
  destination: (_req, file, cb) => {
    cb(null, file.fieldname === 'cover' ? COVERS_DIR : FILES_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 },
});

function createAdminToken() {
  const payload = Buffer.from(JSON.stringify({ role: 'admin', iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

// Public: List products
app.get('/api/products', (req, res) => {
  const { category, q, sort } = req.query;
  const clauses = [];
  const params = [];

  if (category && category !== 'all') {
    clauses.push('category = ?');
    params.push(category);
  }

  if (q && String(q).trim()) {
    const term = `%${String(q).trim()}%`;
    clauses.push('(title_ar LIKE ? OR title_en LIKE ? OR description_ar LIKE ? OR description_en LIKE ? OR file_ext LIKE ?)');
    params.push(term, term, term, term, term);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  let orderBy = 'ORDER BY featured DESC, id DESC';
  if (sort === 'price_asc') orderBy = 'ORDER BY price ASC';
  else if (sort === 'price_desc') orderBy = 'ORDER BY price DESC';
  else if (sort === 'popular') orderBy = 'ORDER BY downloads DESC, id DESC';

  const rows = db.prepare(`
    SELECT id, title_ar, title_en, description_ar, description_en,
           category, price, file_name, file_size, file_ext,
           cover_image, featured, downloads, created_at
    FROM products ${where} ${orderBy}
  `).all(...params);

  res.json(rows);
});

function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

function getOrderWithItems(order) {
  const items = db.prepare(`
    SELECT oi.product_id, oi.price, oi.download_token, oi.download_count,
           p.title_ar, p.title_en, p.file_name, p.file_ext, p.file_size
    FROM order_items oi
    JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
  `).all(order.id);

  const isPaid = order.status === 'paid';
  return {
    ...order,
    items: items.map((it) => ({
      ...it,
      download_token: isPaid ? it.download_token : null,
    })),
  };
}

// Public: Create order (with payment protection)
app.post('/api/orders', async (req, res) => {
  const {
    customer_name,
    customer_email,
    product_ids,
    payment_method = 'manual',
    payment_ref = '',
  } = req.body || {};

  if (!customer_name?.trim() || !customer_email?.trim() || !Array.isArray(product_ids) || product_ids.length === 0) {
    return res.status(400).json({ error: 'Customer details and at least one product are required.' });
  }

  const uniqueIds = [...new Set(product_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  if (uniqueIds.length === 0) {
    return res.status(400).json({ error: 'Invalid product IDs.' });
  }

  const placeholders = uniqueIds.map(() => '?').join(',');
  const products = db.prepare(`SELECT id, title_ar, title_en, price, file_name, file_ext, file_size FROM products WHERE id IN (${placeholders})`).all(...uniqueIds);

  if (products.length === 0) {
    return res.status(404).json({ error: 'No matching products found.' });
  }

  const total = products.reduce((sum, p) => sum + Number(p.price), 0);
  const orderCode = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const settings = getSettingsMap();
  const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;

  // Free orders unlock immediately
  if (total <= 0) {
    const orderResult = db.prepare(
      'INSERT INTO orders (order_code, customer_name, customer_email, total, status, payment_method) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(orderCode, customer_name.trim(), customer_email.trim(), 0, 'paid', 'free');
    const orderId = Number(orderResult.lastInsertRowid);
    const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, price, download_token) VALUES (?, ?, ?, ?)');
    for (const p of products) {
      insertItem.run(orderId, p.id, p.price, crypto.randomBytes(20).toString('hex'));
    }
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    return res.status(201).json(getOrderWithItems(order));
  }

  // Paid orders start as pending_payment and NEVER expose download_token until paid
  if (payment_method === 'stripe') {
    const stripeKey = settings.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '';
    if (settings.stripe_enabled !== '1' || !stripeKey) {
      return res.status(400).json({ error: 'Stripe is not configured by the store owner.' });
    }

    const params = new URLSearchParams();
    params.append('mode', 'payment');
    params.append('customer_email', customer_email.trim());
    params.append('success_url', `${origin}/?stripe_session={CHECKOUT_SESSION_ID}&order=${orderCode}`);
    params.append('cancel_url', `${origin}/?payment_cancelled=1`);
    products.forEach((p, idx) => {
      params.append(`line_items[${idx}][price_data][currency]`, 'usd');
      params.append(`line_items[${idx}][price_data][product_data][name]`, p.title_en || p.title_ar);
      params.append(`line_items[${idx}][price_data][unit_amount]`, String(Math.round(Number(p.price) * 100)));
      params.append(`line_items[${idx}][quantity]`, '1');
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const session = await stripeRes.json();
    if (!stripeRes.ok || !session.url) {
      return res.status(400).json({ error: session.error?.message || 'Failed to create Stripe session.' });
    }

    const orderResult = db.prepare(
      'INSERT INTO orders (order_code, customer_name, customer_email, total, status, payment_method, external_session_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(orderCode, customer_name.trim(), customer_email.trim(), total, 'pending_payment', 'stripe', session.id);
    const orderId = Number(orderResult.lastInsertRowid);
    const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, price, download_token) VALUES (?, ?, ?, ?)');
    for (const p of products) {
      insertItem.run(orderId, p.id, p.price, crypto.randomBytes(20).toString('hex'));
    }

    return res.status(201).json({ order_code: orderCode, status: 'pending_payment', checkout_url: session.url });
  }

  if (payment_method === 'paypal') {
    const clientId = settings.paypal_client_id || process.env.PAYPAL_CLIENT_ID || '';
    const secret = settings.paypal_secret || process.env.PAYPAL_SECRET || '';
    if (settings.paypal_enabled !== '1' || !clientId || !secret) {
      return res.status(400).json({ error: 'PayPal is not configured by the store owner.' });
    }
    const base = settings.paypal_sandbox === '0' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
    const authRes = await fetch(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const authData = await authRes.json();
    if (!authRes.ok || !authData.access_token) {
      return res.status(400).json({ error: 'PayPal authentication failed.' });
    }

    const ppRes = await fetch(`${base}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: orderCode,
            amount: { currency_code: 'USD', value: total.toFixed(2) },
          },
        ],
        application_context: {
          return_url: `${origin}/?paypal_order=${orderCode}`,
          cancel_url: `${origin}/?payment_cancelled=1`,
        },
      }),
    });
    const ppOrder = await ppRes.json();
    const approveLink = ppOrder.links?.find((l) => l.rel === 'approve')?.href;
    if (!ppRes.ok || !approveLink) {
      return res.status(400).json({ error: 'Failed to create PayPal order.' });
    }

    const orderResult = db.prepare(
      'INSERT INTO orders (order_code, customer_name, customer_email, total, status, payment_method, external_session_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(orderCode, customer_name.trim(), customer_email.trim(), total, 'pending_payment', 'paypal', ppOrder.id);
    const orderId = Number(orderResult.lastInsertRowid);
    const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, price, download_token) VALUES (?, ?, ?, ?)');
    for (const p of products) {
      insertItem.run(orderId, p.id, p.price, crypto.randomBytes(20).toString('hex'));
    }

    return res.status(201).json({ order_code: orderCode, status: 'pending_payment', checkout_url: approveLink });
  }

  // Manual / Bank of Palestine transfer: requires payment_ref, stays locked until admin approves
  if (!String(payment_ref).trim()) {
    return res.status(400).json({ error: 'Transfer reference or sender note is required.' });
  }

  const finalMethod = payment_method === 'bank_of_palestine' ? 'bank_of_palestine' : 'manual';
  const orderResult = db.prepare(
    'INSERT INTO orders (order_code, customer_name, customer_email, total, status, payment_method, payment_ref) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(orderCode, customer_name.trim(), customer_email.trim(), total, 'pending_payment', finalMethod, String(payment_ref).trim());
  const orderId = Number(orderResult.lastInsertRowid);

  const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, price, download_token) VALUES (?, ?, ?, ?)');
  for (const p of products) {
    insertItem.run(orderId, p.id, p.price, crypto.randomBytes(20).toString('hex'));
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  res.status(201).json(getOrderWithItems(order));
});

// Public: Verify Stripe Checkout Session
app.post('/api/payments/stripe/verify', async (req, res) => {
  const { session_id, order_code } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ? AND external_session_id = ?').get(order_code, session_id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  if (order.status === 'paid') {
    return res.json(getOrderWithItems(order));
  }

  const settings = getSettingsMap();
  const stripeKey = settings.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '';
  const stripeRes = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(session_id)}`, {
    headers: { Authorization: `Bearer ${stripeKey}` },
  });
  const session = await stripeRes.json();
  if (!stripeRes.ok || session.payment_status !== 'paid') {
    return res.status(402).json({ error: 'Payment not completed yet.' });
  }

  db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.id);
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json(getOrderWithItems(updated));
});

// Public: Capture PayPal Order
app.post('/api/payments/paypal/capture', async (req, res) => {
  const { order_code } = req.body || {};
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(order_code);
  if (!order || !order.external_session_id) return res.status(404).json({ error: 'Order not found.' });

  if (order.status === 'paid') {
    return res.json(getOrderWithItems(order));
  }

  const settings = getSettingsMap();
  const clientId = settings.paypal_client_id || process.env.PAYPAL_CLIENT_ID || '';
  const secret = settings.paypal_secret || process.env.PAYPAL_SECRET || '';
  const base = settings.paypal_sandbox === '0' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

  const authRes = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const authData = await authRes.json();
  if (!authRes.ok || !authData.access_token) {
    return res.status(400).json({ error: 'PayPal authentication failed.' });
  }

  const capRes = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(order.external_session_id)}/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authData.access_token}`,
      'Content-Type': 'application/json',
    },
  });
  const capData = await capRes.json();
  if (!capRes.ok || capData.status !== 'COMPLETED') {
    return res.status(402).json({ error: 'PayPal payment not completed.' });
  }

  db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.id);
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  res.json(getOrderWithItems(updated));
});

// Public: Lookup order by code (only exposes download tokens if paid)
app.get('/api/orders/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const order = db.prepare('SELECT id, order_code, customer_name, customer_email, total, status, payment_method, payment_ref, created_at FROM orders WHERE order_code = ?').get(code);
  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  res.json(getOrderWithItems(order));
});

// Public: Secure file download via order item token (STRICTLY requires status === 'paid')
app.get('/api/download/:token', (req, res) => {
  const row = db.prepare(`
    SELECT oi.id AS item_id, oi.product_id, o.status AS order_status, p.file_name, p.file_path
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN products p ON p.id = oi.product_id
    WHERE oi.download_token = ?
  `).get(req.params.token);

  if (!row) {
    return res.status(404).json({ error: 'Invalid download link.' });
  }

  if (row.order_status !== 'paid') {
    return res.status(403).json({ error: 'Payment required before downloading this file.' });
  }

  const fullPath = path.join(FILES_DIR, row.file_path);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File missing on server.' });
  }

  db.prepare('UPDATE order_items SET download_count = download_count + 1 WHERE id = ?').run(row.item_id);
  db.prepare('UPDATE products SET downloads = downloads + 1 WHERE id = ?').run(row.product_id);

  res.download(fullPath, row.file_name, { dotfiles: 'allow' });
});

// Admin: Login
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Invalid password' });
  }
  res.json({ token: createAdminToken() });
});

// Admin: Dashboard stats & orders
app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM products) AS product_count,
      (SELECT COUNT(*) FROM orders) AS order_count,
      (SELECT COALESCE(SUM(total), 0) FROM orders WHERE status = 'paid') AS total_revenue,
      (SELECT COALESCE(SUM(downloads), 0) FROM products) AS total_downloads
  `).get();

  const orders = db.prepare(`
    SELECT o.id, o.order_code, o.customer_name, o.customer_email, o.total, o.status,
           o.payment_method, o.payment_ref, o.created_at,
           COUNT(oi.id) AS item_count
    FROM orders o
    LEFT JOIN order_items oi ON oi.order_id = o.id
    GROUP BY o.id
    ORDER BY o.id DESC
    LIMIT 50
  `).all();

  res.json({ ...totals, orders });
});

// Admin: Approve or Reject manual payment order
app.post('/api/admin/orders/:id/approve', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Order not found' });
  db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(id);
  res.json({ ok: true, status: 'paid' });
});

app.post('/api/admin/orders/:id/reject', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM orders WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Order not found' });
  db.prepare("UPDATE orders SET status = 'rejected' WHERE id = ?").run(id);
  res.json({ ok: true, status: 'rejected' });
});

// Admin: Create product with file upload
app.post(
  '/api/admin/products',
  requireAdmin,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  (req, res) => {
    const digitalFile = req.files?.file?.[0];
    const coverFile = req.files?.cover?.[0];

    if (!digitalFile) {
      if (coverFile) safeUnlink(coverFile.path);
      return res.status(400).json({ error: 'A digital product file is required.' });
    }

    const {
      title_ar = '',
      title_en = '',
      description_ar = '',
      description_en = '',
      category = 'other',
      price = '0',
      featured = '0',
    } = req.body;

    if (!title_ar.trim() && !title_en.trim()) {
      safeUnlink(digitalFile.path);
      if (coverFile) safeUnlink(coverFile.path);
      return res.status(400).json({ error: 'Product title is required.' });
    }

    const finalTitleAr = title_ar.trim() || title_en.trim();
    const finalTitleEn = title_en.trim() || title_ar.trim();
    const finalDescAr = description_ar.trim() || description_en.trim() || 'ملف رقمي جاهز للتحميل الفوري.';
    const finalDescEn = description_en.trim() || description_ar.trim() || 'Digital file ready for instant download.';
    const ext = path.extname(digitalFile.originalname).replace('.', '').toUpperCase() || 'FILE';
    const coverUrl = coverFile ? `/uploads/covers/${coverFile.filename}` : '';

    const result = db.prepare(`
      INSERT INTO products (
        title_ar, title_en, description_ar, description_en,
        category, price, file_name, file_path, file_size, file_ext, cover_image, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      finalTitleAr,
      finalTitleEn,
      finalDescAr,
      finalDescEn,
      category,
      Math.max(0, Number(price) || 0),
      digitalFile.originalname,
      digitalFile.filename,
      digitalFile.size,
      ext,
      coverUrl,
      featured === '1' || featured === 'true' ? 1 : 0
    );

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  }
);

// Public: Storefront & public payment method info (never exposes secret keys)
app.get('/api/settings', (_req, res) => {
  const map = getSettingsMap();
  const { stripe_secret_key, paypal_secret, ...safe } = map;
  res.json({
    ...safe,
    stripe_ready: map.stripe_enabled === '1' && Boolean(stripe_secret_key || process.env.STRIPE_SECRET_KEY),
    paypal_ready: map.paypal_enabled === '1' && Boolean(map.paypal_client_id && (paypal_secret || process.env.PAYPAL_SECRET)),
  });
});

// Admin: Get full settings (masks secret keys)
app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  const map = getSettingsMap();
  res.json({
    ...map,
    stripe_secret_key: map.stripe_secret_key ? '••••••••' : '',
    paypal_secret: map.paypal_secret ? '••••••••' : '',
  });
});

// Admin: Update storefront & payment settings
app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const body = req.body || {};
  const allowedKeys = [
    'brand_name',
    'tagline_ar',
    'tagline_en',
    'hero_badge_ar',
    'hero_badge_en',
    'hero_title_ar',
    'hero_title_en',
    'hero_subtitle_ar',
    'hero_subtitle_en',
    'stripe_enabled',
    'stripe_secret_key',
    'paypal_enabled',
    'paypal_client_id',
    'paypal_secret',
    'paypal_sandbox',
    'manual_enabled',
    'manual_title_ar',
    'manual_title_en',
    'manual_instructions_ar',
    'manual_instructions_en',
    'bop_enabled',
    'bop_account_name',
    'bop_account_number',
    'bop_iban',
    'bop_instructions_ar',
    'bop_instructions_en',
  ];
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const key of allowedKeys) {
    if (typeof body[key] === 'string') {
      if ((key === 'stripe_secret_key' || key === 'paypal_secret') && body[key].includes('••')) {
        continue;
      }
      stmt.run(key, body[key].trim());
    }
  }
  const map = getSettingsMap();
  res.json({
    ...map,
    stripe_secret_key: map.stripe_secret_key ? '••••••••' : '',
    paypal_secret: map.paypal_secret ? '••••••••' : '',
  });
});

// Admin: Update product metadata & optional file/cover replacement
app.put(
  '/api/admin/products/:id',
  requireAdmin,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) {
      if (req.files?.file?.[0]) safeUnlink(req.files.file[0].path);
      if (req.files?.cover?.[0]) safeUnlink(req.files.cover[0].path);
      return res.status(404).json({ error: 'Product not found' });
    }

    const {
      title_ar = existing.title_ar,
      title_en = existing.title_en,
      description_ar = existing.description_ar,
      description_en = existing.description_en,
      category = existing.category,
      price = existing.price,
      featured = existing.featured,
    } = req.body || {};

    const newFile = req.files?.file?.[0];
    const newCover = req.files?.cover?.[0];

    let fileName = existing.file_name;
    let filePath = existing.file_path;
    let fileSize = existing.file_size;
    let fileExt = existing.file_ext;

    if (newFile) {
      safeUnlink(path.join(FILES_DIR, existing.file_path));
      fileName = newFile.originalname;
      filePath = newFile.filename;
      fileSize = newFile.size;
      fileExt = path.extname(newFile.originalname).replace('.', '').toUpperCase() || 'FILE';
    }

    let coverUrl = existing.cover_image;
    if (newCover) {
      if (existing.cover_image) safeUnlink(path.join(COVERS_DIR, path.basename(existing.cover_image)));
      coverUrl = `/uploads/covers/${newCover.filename}`;
    }

    const isFeatured = featured === true || featured === '1' || featured === 'true' || featured === 1 ? 1 : 0;

    db.prepare(`
      UPDATE products
      SET title_ar = ?, title_en = ?, description_ar = ?, description_en = ?,
          category = ?, price = ?, featured = ?,
          file_name = ?, file_path = ?, file_size = ?, file_ext = ?, cover_image = ?
      WHERE id = ?
    `).run(
      String(title_ar).trim() || existing.title_ar,
      String(title_en).trim() || existing.title_en,
      String(description_ar).trim() || existing.description_ar,
      String(description_en).trim() || existing.description_en,
      category,
      Math.max(0, Number(price) || 0),
      isFeatured,
      fileName,
      filePath,
      fileSize,
      fileExt,
      coverUrl,
      id
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json(updated);
  }
);

// Admin: Delete product
app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });

  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  safeUnlink(path.join(FILES_DIR, existing.file_path));
  if (existing.cover_image) {
    const coverFile = path.basename(existing.cover_image);
    safeUnlink(path.join(COVERS_DIR, coverFile));
  }
  res.json({ deleted: true });
});

// Serve built frontend in production
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { dotfiles: 'allow' }));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'), { dotfiles: 'allow' });
  });
}

app.listen(PORT, () => {
  console.log(`Digital Shop API running on http://localhost:${PORT}`);
});
