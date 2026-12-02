import { useEffect, useState } from 'react';
import {
  Lock,
  UploadCloud,
  Trash2,
  Package,
  ShoppingCart,
  DollarSign,
  Download,
  LogOut,
  Loader2,
  Star,
  Pencil,
  Type,
  X,
  Check,
  CreditCard,
} from 'lucide-react';
import { CATEGORIES, formatBytes } from '../i18n';

export default function AdminDashboard({
  lang,
  t,
  products,
  settings,
  onRefreshProducts,
  onRefreshSettings,
}) {
  const [token, setToken] = useState(() => localStorage.getItem('vaultdrop_admin_token') || '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [stats, setStats] = useState(null);

  // Storefront settings form state
  const [siteForm, setSiteForm] = useState(settings || {});
  const [savingSite, setSavingSite] = useState(false);
  const [siteSaved, setSiteSaved] = useState(false);

  // Upload form state
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [category, setCategory] = useState('design');
  const [price, setPrice] = useState('15');
  const [featured, setFeatured] = useState(false);
  const [file, setFile] = useState(null);
  const [cover, setCover] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  // Edit product modal state
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editFile, setEditFile] = useState(null);
  const [editCover, setEditCover] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setSiteForm(settings || {});
  }, [settings]);

  async function fetchStats(authToken) {
    const [statsRes, settingsRes] = await Promise.all([
      fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${authToken}` } }),
      fetch('/api/admin/settings', { headers: { Authorization: `Bearer ${authToken}` } }),
    ]);
    if (statsRes.status === 401) {
      localStorage.removeItem('vaultdrop_admin_token');
      setToken('');
      return;
    }
    if (statsRes.ok) {
      setStats(await statsRes.json());
    }
    if (settingsRes.ok) {
      setSiteForm(await settingsRes.json());
    }
  }

  async function handleOrderAction(orderId, action) {
    const res = await fetch(`/api/admin/orders/${orderId}/${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await fetchStats(token);
    }
  }

  useEffect(() => {
    if (token) fetchStats(token);
  }, [token]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoginError(t.invalidPass);
      return;
    }
    localStorage.setItem('vaultdrop_admin_token', data.token);
    setToken(data.token);
    setPassword('');
  }

  function handleLogout() {
    localStorage.removeItem('vaultdrop_admin_token');
    setToken('');
    setStats(null);
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSite(true);
    setSiteSaved(false);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(siteForm),
      });
      if (res.ok) {
        await onRefreshSettings();
        setSiteSaved(true);
        setTimeout(() => setSiteSaved(false), 3000);
      }
    } finally {
      setSavingSite(false);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setUploadMsg('');
    try {
      const fd = new FormData();
      fd.append('title_ar', titleAr);
      fd.append('title_en', titleEn);
      fd.append('description_ar', descAr);
      fd.append('description_en', descEn);
      fd.append('category', category);
      fd.append('price', price);
      fd.append('featured', featured ? '1' : '0');
      fd.append('file', file);
      if (cover) fd.append('cover', cover);

      const res = await fetch('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setTitleAr('');
      setTitleEn('');
      setDescAr('');
      setDescEn('');
      setPrice('15');
      setFeatured(false);
      setFile(null);
      setCover(null);
      e.target.reset();
      setUploadMsg('OK');
      await Promise.all([onRefreshProducts(), fetchStats(token)]);
    } catch (err) {
      setUploadMsg(err.message);
    } finally {
      setUploading(false);
    }
  }

  function openEditModal(product) {
    setEditing(product);
    setEditForm({
      title_ar: product.title_ar,
      title_en: product.title_en,
      description_ar: product.description_ar,
      description_en: product.description_en,
      category: product.category,
      price: String(product.price),
      featured: product.featured === 1,
    });
    setEditFile(null);
    setEditCover(null);
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    try {
      const fd = new FormData();
      fd.append('title_ar', editForm.title_ar || '');
      fd.append('title_en', editForm.title_en || '');
      fd.append('description_ar', editForm.description_ar || '');
      fd.append('description_en', editForm.description_en || '');
      fd.append('category', editForm.category || 'other');
      fd.append('price', editForm.price || '0');
      fd.append('featured', editForm.featured ? '1' : '0');
      if (editFile) fd.append('file', editFile);
      if (editCover) fd.append('cover', editCover);

      const res = await fetch(`/api/admin/products/${editing.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      if (res.ok) {
        setEditing(null);
        await Promise.all([onRefreshProducts(), fetchStats(token)]);
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm(t.deleteConfirm)) return;
    const res = await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await Promise.all([onRefreshProducts(), fetchStats(token)]);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto my-16 max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 shadow-2xl">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-2xl font-bold text-white">{t.adminTitle}</h2>
        <p className="mt-1 text-xs text-zinc-400">{t.adminPassHint}</p>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-300">
              {t.adminPassLabel}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-white outline-none focus:border-indigo-500"
            />
          </div>
          {loginError && <p className="text-sm text-red-400">{loginError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white transition hover:bg-indigo-500"
          >
            {t.loginBtn}
          </button>
        </form>
      </div>
    );
  }

  const statCards = [
    { label: t.statProducts, value: stats?.product_count ?? products.length, icon: Package, color: 'text-indigo-400' },
    { label: t.statOrders, value: stats?.order_count ?? 0, icon: ShoppingCart, color: 'text-cyan-400' },
    { label: t.statRevenue, value: `$${Number(stats?.total_revenue ?? 0).toFixed(2)}`, icon: DollarSign, color: 'text-emerald-400' },
    { label: t.statDownloads, value: stats?.total_downloads ?? 0, icon: Download, color: 'text-amber-400' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold text-white">{t.adminTitle}</h1>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.logoutBtn}</span>
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => (
          <div key={s.label} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-400">{s.label}</span>
              <s.icon className={`h-5 w-5 ${s.color}`} />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-white">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Storefront Texts Settings */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <Type className="h-5 w-5 text-cyan-400" />
          <h2 className="text-lg font-bold text-white">{t.storefrontSettings}</h2>
        </div>

        <form onSubmit={handleSaveSettings} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.brandName}</label>
            <input
              type="text"
              value={siteForm.brand_name || ''}
              onChange={(e) => setSiteForm({ ...siteForm, brand_name: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.taglineAr}</label>
            <input
              type="text"
              value={siteForm.tagline_ar || ''}
              onChange={(e) => setSiteForm({ ...siteForm, tagline_ar: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.taglineEn}</label>
            <input
              type="text"
              value={siteForm.tagline_en || ''}
              onChange={(e) => setSiteForm({ ...siteForm, tagline_en: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroBadgeAr}</label>
            <input
              type="text"
              value={siteForm.hero_badge_ar || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_badge_ar: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroBadgeEn}</label>
            <input
              type="text"
              value={siteForm.hero_badge_en || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_badge_en: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroTitleAr}</label>
            <input
              type="text"
              value={siteForm.hero_title_ar || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_title_ar: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroTitleEn}</label>
            <input
              type="text"
              value={siteForm.hero_title_en || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_title_en: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroSubtitleAr}</label>
            <textarea
              rows={2}
              value={siteForm.hero_subtitle_ar || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_subtitle_ar: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.heroSubtitleEn}</label>
            <textarea
              rows={2}
              value={siteForm.hero_subtitle_en || ''}
              onChange={(e) => setSiteForm({ ...siteForm, hero_subtitle_en: e.target.value })}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-4 md:col-span-2">
            <button
              type="submit"
              disabled={savingSite}
              className="flex items-center gap-2 rounded-xl bg-cyan-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-cyan-500 disabled:opacity-60"
            >
              {savingSite && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t.saveSettings}</span>
            </button>
            {siteSaved && (
              <span className="flex items-center gap-1 text-sm font-medium text-emerald-400">
                <Check className="h-4 w-4" />
                {t.saved}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Payment Methods Settings */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <CreditCard className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-bold text-white">{t.paymentSettingsTitle}</h2>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-5">
          {/* Stripe */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <input
                type="checkbox"
                checked={siteForm.stripe_enabled === '1'}
                onChange={(e) => setSiteForm({ ...siteForm, stripe_enabled: e.target.checked ? '1' : '0' })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
              />
              <span>{t.enableStripe}</span>
            </label>
            {siteForm.stripe_enabled === '1' && (
              <div>
                <label className="mb-1 block text-xs text-zinc-400">{t.stripeSecret}</label>
                <input
                  type="password"
                  value={siteForm.stripe_secret_key || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, stripe_secret_key: e.target.value })}
                  placeholder="sk_live_... / sk_test_..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>
            )}
          </div>

          {/* PayPal */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <input
                type="checkbox"
                checked={siteForm.paypal_enabled === '1'}
                onChange={(e) => setSiteForm({ ...siteForm, paypal_enabled: e.target.checked ? '1' : '0' })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
              />
              <span>{t.enablePaypal}</span>
            </label>
            {siteForm.paypal_enabled === '1' && (
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.paypalClientId}</label>
                  <input
                    type="text"
                    value={siteForm.paypal_client_id || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, paypal_client_id: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.paypalSecret}</label>
                  <input
                    type="password"
                    value={siteForm.paypal_secret || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, paypal_secret: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-300 md:col-span-2">
                  <input
                    type="checkbox"
                    checked={siteForm.paypal_sandbox !== '0'}
                    onChange={(e) => setSiteForm({ ...siteForm, paypal_sandbox: e.target.checked ? '1' : '0' })}
                    className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
                  />
                  <span>{t.paypalSandbox}</span>
                </label>
              </div>
            )}
          </div>

          {/* Bank of Palestine */}
          <div className="rounded-xl border border-rose-500/30 bg-zinc-950/60 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <input
                type="checkbox"
                checked={siteForm.bop_enabled !== '0'}
                onChange={(e) => setSiteForm({ ...siteForm, bop_enabled: e.target.checked ? '1' : '0' })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-rose-600"
              />
              <span>{t.enableBop}</span>
            </label>
            {siteForm.bop_enabled !== '0' && (
              <div className="grid gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.bopAccountName}</label>
                  <input
                    type="text"
                    value={siteForm.bop_account_name || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, bop_account_name: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.bopAccountNumber}</label>
                  <input
                    type="text"
                    value={siteForm.bop_account_number || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, bop_account_number: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.bopIban}</label>
                  <input
                    type="text"
                    value={siteForm.bop_iban || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, bop_iban: e.target.value })}
                    placeholder="PS..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-rose-500"
                  />
                </div>
                <div className="md:col-span-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">{t.bopInstrAr}</label>
                    <textarea
                      rows={2}
                      value={siteForm.bop_instructions_ar || ''}
                      onChange={(e) => setSiteForm({ ...siteForm, bop_instructions_ar: e.target.value })}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">{t.bopInstrEn}</label>
                    <textarea
                      rows={2}
                      value={siteForm.bop_instructions_en || ''}
                      onChange={(e) => setSiteForm({ ...siteForm, bop_instructions_en: e.target.value })}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-rose-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Manual Transfer */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <input
                type="checkbox"
                checked={siteForm.manual_enabled !== '0'}
                onChange={(e) => setSiteForm({ ...siteForm, manual_enabled: e.target.checked ? '1' : '0' })}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
              />
              <span>{t.enableManual}</span>
            </label>
            {siteForm.manual_enabled !== '0' && (
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.manualTitleAr}</label>
                  <input
                    type="text"
                    value={siteForm.manual_title_ar || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, manual_title_ar: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.manualTitleEn}</label>
                  <input
                    type="text"
                    value={siteForm.manual_title_en || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, manual_title_en: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.manualInstrAr}</label>
                  <textarea
                    rows={2}
                    value={siteForm.manual_instructions_ar || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, manual_instructions_ar: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">{t.manualInstrEn}</label>
                  <textarea
                    rows={2}
                    value={siteForm.manual_instructions_en || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, manual_instructions_en: e.target.value })}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <button
              type="submit"
              disabled={savingSite}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-60"
            >
              {savingSite && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t.savePaymentSettings}</span>
            </button>
            {siteSaved && (
              <span className="flex items-center gap-1 text-sm font-medium text-emerald-400">
                <Check className="h-4 w-4" />
                {t.saved}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Upload Form */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="mb-5 flex items-center gap-2.5">
          <UploadCloud className="h-5 w-5 text-indigo-400" />
          <h2 className="text-lg font-bold text-white">{t.addNewProduct}</h2>
        </div>

        <form onSubmit={handleUpload} className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.titleAr}</label>
            <input
              type="text"
              required
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.titleEn}</label>
            <input
              type="text"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.descAr}</label>
            <textarea
              rows={2}
              value={descAr}
              onChange={(e) => setDescAr(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.descEn}</label>
            <textarea
              rows={2}
              value={descEn}
              onChange={(e) => setDescEn(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.category}</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            >
              {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ar' ? c.ar : c.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.priceUsd}</label>
            <input
              type="number"
              step="0.5"
              min="0"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.digitalFile}</label>
            <input
              type="file"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 file:me-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t.coverImage}</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCover(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 file:me-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-zinc-200"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <input
              id="featuredCheck"
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 text-indigo-600"
            />
            <label htmlFor="featuredCheck" className="text-sm text-zinc-300">
              {t.featuredCheck}
            </label>
          </div>

          <div className="flex items-center gap-4 md:col-span-2">
            <button
              type="submit"
              disabled={uploading}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{uploading ? t.uploading : t.uploadPublish}</span>
            </button>
            {uploadMsg === 'OK' && (
              <span className="text-sm font-medium text-emerald-400">✓</span>
            )}
            {uploadMsg && uploadMsg !== 'OK' && (
              <span className="text-sm text-red-400">{uploadMsg}</span>
            )}
          </div>
        </form>
      </section>

      {/* Products Table */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <h2 className="mb-4 text-lg font-bold text-white">{t.productsList}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-zinc-800 text-xs text-zinc-400">
              <tr>
                <th className="py-3 text-start">{lang === 'ar' ? t.titleAr : t.titleEn}</th>
                <th className="py-3 text-start">{t.category}</th>
                <th className="py-3 text-start">{t.priceUsd}</th>
                <th className="py-3 text-start">{t.downloads}</th>
                <th className="py-3 text-end">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-zinc-900/80">
                  <td className="py-3 font-medium text-white">
                    <div className="flex items-center gap-2">
                      {p.featured === 1 && <Star className="h-3.5 w-3.5 text-amber-400" />}
                      <span>{lang === 'ar' ? p.title_ar : p.title_en}</span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                        {p.file_ext} • {formatBytes(p.file_size)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 text-zinc-400">{p.category}</td>
                  <td className="py-3 font-semibold text-indigo-300">${Number(p.price).toFixed(2)}</td>
                  <td className="py-3 text-zinc-400">{p.downloads}</td>
                  <td className="py-3 text-end">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(p)}
                        title={t.edit}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-indigo-500/15 hover:text-indigo-300"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        title={t.remove}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Orders */}
      {stats?.orders?.length > 0 && (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
          <h2 className="mb-4 text-lg font-bold text-white">{t.recentOrders}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-zinc-800 text-xs text-zinc-400">
                <tr>
                  <th className="py-3 text-start">{t.orderCode}</th>
                  <th className="py-3 text-start">{t.customer}</th>
                  <th className="py-3 text-start">{t.paymentMethod}</th>
                  <th className="py-3 text-start">{t.total}</th>
                  <th className="py-3 text-end">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {stats.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 font-mono font-bold text-indigo-300">
                      <div>{o.order_code}</div>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold ${
                          o.status === 'paid'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : o.status === 'rejected'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {o.status === 'paid'
                          ? t.statusPaid
                          : o.status === 'rejected'
                          ? t.statusRejected
                          : t.statusPending}
                      </span>
                    </td>
                    <td className="py-3 text-zinc-200">
                      <div>{o.customer_name}</div>
                      <div className="text-xs text-zinc-500">{o.customer_email}</div>
                    </td>
                    <td className="py-3 text-xs text-zinc-300">
                      <div className="uppercase font-semibold">{o.payment_method}</div>
                      {o.payment_ref && <div className="text-zinc-400">{o.payment_ref}</div>}
                    </td>
                    <td className="py-3 font-semibold text-emerald-400">${Number(o.total).toFixed(2)}</td>
                    <td className="py-3 text-end">
                      {o.status === 'pending_payment' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOrderAction(o.id, 'approve')}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-500"
                          >
                            {t.approvePayment}
                          </button>
                          <button
                            onClick={() => handleOrderAction(o.id, 'reject')}
                            className="rounded-lg border border-red-500/40 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/10"
                          >
                            {t.rejectPayment}
                          </button>
                        </div>
                      ) : o.status === 'paid' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/?order_code=${o.order_code}`;
                              navigator.clipboard?.writeText(url);
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                          >
                            {t.copyOrderLink}
                          </button>
                          <a
                            href={`mailto:${encodeURIComponent(o.customer_email)}?subject=${encodeURIComponent(`Your Order ${o.order_code} is Ready`)}&body=${encodeURIComponent(`Hello ${o.customer_name},\n\nYour payment has been confirmed! Download your files here:\n${window.location.origin}/?order_code=${o.order_code}\n\nOrder Code: ${o.order_code}`)}`}
                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-indigo-500"
                          >
                            {t.sendEmailToBuyer}
                          </a>
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-500">{o.created_at}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-xl font-bold text-white">{t.editProduct}</h3>
              <button
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.titleAr}</label>
                <input
                  type="text"
                  required
                  value={editForm.title_ar || ''}
                  onChange={(e) => setEditForm({ ...editForm, title_ar: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.titleEn}</label>
                <input
                  type="text"
                  value={editForm.title_en || ''}
                  onChange={(e) => setEditForm({ ...editForm, title_en: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.descAr}</label>
                <textarea
                  rows={2}
                  value={editForm.description_ar || ''}
                  onChange={(e) => setEditForm({ ...editForm, description_ar: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.descEn}</label>
                <textarea
                  rows={2}
                  value={editForm.description_en || ''}
                  onChange={(e) => setEditForm({ ...editForm, description_en: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.category}</label>
                <select
                  value={editForm.category || 'other'}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                >
                  {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ar' ? c.ar : c.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.priceUsd}</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  required
                  value={editForm.price || '0'}
                  onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.replaceFileHint}</label>
                <input
                  type="file"
                  onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 file:me-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t.replaceCoverHint}</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEditCover(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300 file:me-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-zinc-200"
                />
              </div>

              <div className="flex items-center gap-2 md:col-span-2">
                <input
                  id="editFeaturedCheck"
                  type="checkbox"
                  checked={!!editForm.featured}
                  onChange={(e) => setEditForm({ ...editForm, featured: e.target.checked })}
                  className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-indigo-600"
                />
                <label htmlFor="editFeaturedCheck" className="text-sm text-zinc-300">
                  {t.featuredCheck}
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 md:col-span-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
                >
                  {t.close}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{savingEdit ? t.saving : t.saveChanges}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
