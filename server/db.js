import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
const STORAGE_ROOT = process.env.STORAGE_DIR ? path.resolve(process.env.STORAGE_DIR) : ROOT_DIR;
export const DATA_DIR = path.join(STORAGE_ROOT, 'data');
export const FILES_DIR = path.join(STORAGE_ROOT, 'uploads', 'files');
export const COVERS_DIR = path.join(STORAGE_ROOT, 'uploads', 'covers');

for (const dir of [DATA_DIR, FILES_DIR, COVERS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new DatabaseSync(path.join(DATA_DIR, 'shop.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_ar TEXT NOT NULL,
    title_en TEXT NOT NULL,
    description_ar TEXT NOT NULL,
    description_en TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    file_ext TEXT NOT NULL DEFAULT '',
    cover_image TEXT DEFAULT '',
    featured INTEGER NOT NULL DEFAULT 0,
    downloads INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    price REAL NOT NULL,
    download_token TEXT NOT NULL UNIQUE,
    download_count INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Safe migrations for existing orders table
const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
if (!orderCols.includes('payment_method')) {
  db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'manual'");
}
if (!orderCols.includes('payment_ref')) {
  db.exec("ALTER TABLE orders ADD COLUMN payment_ref TEXT NOT NULL DEFAULT ''");
}
if (!orderCols.includes('external_session_id')) {
  db.exec("ALTER TABLE orders ADD COLUMN external_session_id TEXT NOT NULL DEFAULT ''");
}

function seedDefaultSettings() {
  const defaults = {
    brand_name: 'VaultDrop',
    tagline_ar: 'متجر الملفات الرقمية',
    tagline_en: 'Digital File Store',
    hero_badge_ar: 'تسليم فوري وآمن 100%',
    hero_badge_en: '100% Instant & Secure Delivery',
    hero_title_ar: 'ملفات رقمية احترافية جاهزة للتحميل فوراً',
    hero_title_en: 'Premium Digital Files Ready for Instant Download',
    hero_subtitle_ar: 'اكتشف قوالب التصميم، الكتب الإلكترونية، الأكواد البرمجية، والملفات الإبداعية عالية الجودة بضغطة زر.',
    hero_subtitle_en: 'Discover curated design kits, eBooks, starter codebases, and creator templates with immediate checkout.',
    stripe_enabled: '0',
    stripe_secret_key: '',
    paypal_enabled: '0',
    paypal_client_id: '',
    paypal_secret: '',
    paypal_sandbox: '1',
    manual_enabled: '1',
    manual_title_ar: 'تحويل بنكي / محفظة إلكترونية (CliQ / زين كاش)',
    manual_title_en: 'Bank Transfer / Digital Wallet',
    manual_instructions_ar: 'حوّل المبلغ إلى حسابنا ثم أدخل رقم مرجع التحويل أو اسم المرسل هنا ليتم تفعيل التحميل فور المراجعة.',
    manual_instructions_en: 'Transfer the total to our account, then enter your transfer reference here to unlock downloads once verified.',
    bop_enabled: '1',
    bop_account_name: '',
    bop_account_number: '',
    bop_iban: '',
    bop_instructions_ar: 'حوّل المبلغ عبر تطبيق بنكي (بنك فلسطين) أو PalPay، ثم أدخل رقم الحوالة أو اسمك الثلاثي لتأكيد الطلب.',
    bop_instructions_en: 'Transfer via Bank of Palestine (Banky) or PalPay, then enter your transfer reference or full name to verify.',
  };
  const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v);
  }
}

seedDefaultSettings();

function seedInitialProducts() {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (countRow.count > 0) return;

  const samples = [
    {
      title_ar: 'حزمة قوالب واجهات مستخدم داكنة',
      title_en: 'Dark UI Kit & Design System',
      description_ar: 'مجموعة متكاملة تضم أكثر من 40 مكون واجهة مستخدم جاهز للتعديل مع متغيرات الألوان والخطوط الحديثة.',
      description_en: 'Complete design system with 40+ customizable UI components, color tokens, and modern typography.',
      category: 'design',
      price: 19.0,
      file_name: 'dark-ui-kit-tokens.json',
      file_ext: 'JSON',
      featured: 1,
      content: JSON.stringify({
        name: 'Dark UI Kit & Design System',
        version: '2.0.0',
        colors: { background: '#09090b', surface: '#18181b', primary: '#6366f1', accent: '#22d3ee' },
        typography: { sans: 'Plus Jakarta Sans, Cairo', mono: 'JetBrains Mono' },
      }, null, 2),
    },
    {
      title_ar: 'الدليل العملي لإطلاق المشاريع الرقمية',
      title_en: 'Digital Product Launch Playbook',
      description_ar: 'كتاب إلكتروني شامل يشرح خطوة بخطوة كيفية تسعير وبيع المنتجات الرقمية وبناء جمهور مخلص.',
      description_en: 'Step-by-step eBook covering pricing, positioning, and scaling your digital file storefront.',
      category: 'ebooks',
      price: 12.0,
      file_name: 'digital-launch-playbook.md',
      file_ext: 'MD',
      featured: 1,
      content: '# Digital Product Launch Playbook\n\n1. Validate your niche\n2. Package high-value files\n3. Set clear pricing tiers\n4. Automate instant delivery.\n',
    },
    {
      title_ar: 'مجموعة أيقونات ورسومات فيكتور عصرية',
      title_en: 'Minimalist Vector Icon Pack',
      description_ar: 'أيقونات نظيفة قابلة للتكبير بدون فقدان الجودة، مثالية لتطبيقات الويب والموبايل والعروض التقديمية.',
      description_en: 'Crisp scalable vector icons tailored for web apps, mobile interfaces, and pitch decks.',
      category: 'design',
      price: 9.0,
      file_name: 'minimal-spark-icon.svg',
      file_ext: 'SVG',
      featured: 0,
      content: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="16" fill="#4f46e5"/><path d="M32 14l4.5 13.5L50 32l-13.5 4.5L32 50l-4.5-13.5L14 32l13.5-4.5L32 14z" fill="#fff"/></svg>',
    },
    {
      title_ar: 'قالب صفحة هبوط سريعة (HTML + CSS)',
      title_en: 'High-Converting SaaS Landing Template',
      description_ar: 'كود نظيف وسريع الاستجابة لصفحة هبوط جاهزة للنشر فوراً مع دعم كامل للوضع الليلي.',
      description_en: 'Clean, responsive landing page source code ready to deploy with built-in dark mode styling.',
      category: 'code',
      price: 24.0,
      file_name: 'saas-landing-starter.html',
      file_ext: 'HTML',
      featured: 1,
      content: '<!doctype html><html><head><meta charset="utf-8"><title>SaaS Starter</title></head><body style="font-family:sans-serif;background:#09090b;color:#fff;padding:4rem"><h1>Launch Faster</h1><p>Clean starter template included in your purchase.</p></body></html>',
    },
    {
      title_ar: 'جدول تنظيم المالية وإدارة الاشتراكات',
      title_en: 'Creator Finance & Revenue Tracker',
      description_ar: 'ملف منظم لمتابعة المبيعات الشهرية، المصروفات، وصافي الأرباح بصيغة CSV متوافقة مع Excel و Notion.',
      description_en: 'Structured CSV template to track monthly sales, expenses, and net profit in Excel or Notion.',
      category: 'templates',
      price: 7.5,
      file_name: 'creator-finance-tracker.csv',
      file_ext: 'CSV',
      featured: 0,
      content: 'Month,Product,Gross Sales,Fees,Net Profit\nJanuary,UI Kit,190,5.70,184.30\nFebruary,Playbook,144,4.32,139.68\n',
    },
    {
      title_ar: 'مجموعة مؤثرات صوتية للمونتاج والبودكاست',
      title_en: 'Podcast & Video Transition SFX Pack',
      description_ar: 'ملف إعدادات وتوثيق لمؤثرات الانتقال الصوتية النظيفة لصناع المحتوى واليوتيوبرز.',
      description_en: 'Curated transition audio cues and mastering presets for video editors and podcasters.',
      category: 'other',
      price: 15.0,
      file_name: 'sfx-mastering-guide.txt',
      file_ext: 'TXT',
      featured: 0,
      content: 'SFX Mastering Guide\n- Target Loudness: -14 LUFS\n- True Peak: -1.0 dBTP\n- Clean fade-in/out: 15ms\n',
    },
  ];

  const insert = db.prepare(`
    INSERT INTO products (
      title_ar, title_en, description_ar, description_en,
      category, price, file_name, file_path, file_size, file_ext, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of samples) {
    const diskName = `seed-${item.file_name}`;
    const fullPath = path.join(FILES_DIR, diskName);
    fs.writeFileSync(fullPath, item.content, 'utf8');
    const size = Buffer.byteLength(item.content, 'utf8');
    insert.run(
      item.title_ar,
      item.title_en,
      item.description_ar,
      item.description_en,
      item.category,
      item.price,
      item.file_name,
      diskName,
      size,
      item.file_ext,
      item.featured
    );
  }
}

seedInitialProducts();
