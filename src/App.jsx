import { useCallback, useEffect, useState } from 'react';
import { Search, Sparkles, SlidersHorizontal } from 'lucide-react';
import { CATEGORIES, translations } from './i18n';
import Navbar from './components/Navbar';
import ProductCard from './components/ProductCard';
import CartDrawer from './components/CartDrawer';
import CheckoutModal from './components/CheckoutModal';
import OrderLookupModal from './components/OrderLookupModal';
import AdminDashboard from './components/AdminDashboard';

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('vaultdrop_lang') || 'ar');
  const [view, setView] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('admin') === '1' || window.location.pathname === '/admin' ? 'admin' : 'store';
  });
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState({});
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vaultdrop_cart') || '[]');
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [externalOrder, setExternalOrder] = useState(null);
  const [lookupOpen, setLookupOpen] = useState(() => Boolean(new URLSearchParams(window.location.search).get('order_code')));
  const [initialLookupCode] = useState(() => new URLSearchParams(window.location.search).get('order_code') || '');
  const [savedOrders, setSavedOrders] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vaultdrop_my_orders') || '[]');
    } catch {
      return [];
    }
  });

  const t = translations[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('vaultdrop_lang', lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('vaultdrop_cart', JSON.stringify(cart));
  }, [cart]);

  const fetchProducts = useCallback(async () => {
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (query.trim()) params.set('q', query.trim());
    if (sort !== 'newest') params.set('sort', sort);
    const res = await fetch(`/api/products?${params.toString()}`);
    if (res.ok) {
      setProducts(await res.json());
    }
  }, [category, query, sort]);

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/settings');
    if (res.ok) {
      setSettings(await res.json());
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stripeSession = params.get('stripe_session');
    const stripeOrder = params.get('order');
    const paypalOrder = params.get('paypal_order');

    if (stripeSession && stripeOrder) {
      fetch('/api/payments/stripe/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: stripeSession, order_code: stripeOrder }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setCart([]);
            setExternalOrder(data);
            setCheckoutOpen(true);
            fetchProducts();
          }
          window.history.replaceState({}, '', '/');
        });
    } else if (paypalOrder) {
      fetch('/api/payments/paypal/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_code: paypalOrder }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setCart([]);
            setExternalOrder(data);
            setCheckoutOpen(true);
            fetchProducts();
          }
          window.history.replaceState({}, '', '/');
        });
    }
  }, [fetchProducts]);

  function addToCart(product) {
    setCart((prev) => (prev.some((i) => i.id === product.id) ? prev : [...prev, product]));
  }

  function removeFromCart(id) {
    setCart((prev) => prev.filter((i) => i.id !== id));
  }

  function handleOrderComplete(orderData) {
    setCart([]);
    if (orderData?.order_code) {
      setSavedOrders((prev) => {
        const next = [
          { order_code: orderData.order_code, total: orderData.total },
          ...prev.filter((o) => o.order_code !== orderData.order_code),
        ].slice(0, 10);
        localStorage.setItem('vaultdrop_my_orders', JSON.stringify(next));
        return next;
      });
    }
    fetchProducts();
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <Navbar
        t={t}
        lang={lang}
        settings={settings}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
        view={view}
        onChangeView={setView}
        cartCount={cart.length}
        onOpenCart={() => setCartOpen(true)}
        onOpenLookup={() => setLookupOpen(true)}
      />

      {view === 'admin' ? (
        <AdminDashboard
          lang={lang}
          t={t}
          products={products}
          settings={settings}
          onRefreshProducts={fetchProducts}
          onRefreshSettings={fetchSettings}
        />
      ) : (
        <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6">
          {/* Hero */}
          <section className="relative mb-12 overflow-hidden rounded-3xl border border-zinc-800/80 bg-gradient-to-br from-indigo-950/60 via-zinc-900 to-zinc-950 p-8 sm:p-12">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                {(lang === 'ar' ? settings.hero_badge_ar : settings.hero_badge_en) || t.heroBadge}
              </span>
              <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
                {(lang === 'ar' ? settings.hero_title_ar : settings.hero_title_en) || t.heroTitle}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
                {(lang === 'ar' ? settings.hero_subtitle_ar : settings.hero_subtitle_en) || t.heroSubtitle}
              </p>
            </div>
          </section>

          {/* Filters & Search */}
          <section className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    category === cat.id
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                      : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                  }`}
                >
                  {lang === 'ar' ? cat.ar : cat.en}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1 sm:w-72">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 py-2.5 pe-4 ps-10 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="relative flex items-center">
                <SlidersHorizontal className="pointer-events-none absolute start-3 h-4 w-4 text-zinc-500" />
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/80 py-2.5 pe-4 ps-9 text-sm text-zinc-200 outline-none focus:border-indigo-500"
                >
                  <option value="newest">{t.sortNewest}</option>
                  <option value="popular">{t.sortPopular}</option>
                  <option value="price_asc">{t.sortPriceAsc}</option>
                  <option value="price_desc">{t.sortPriceDesc}</option>
                </select>
              </div>
            </div>
          </section>

          {/* Products Grid */}
          {products.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 py-16 text-center text-zinc-400">
              {t.noProducts}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  lang={lang}
                  t={t}
                  inCart={cart.some((i) => i.id === product.id)}
                  onAddToCart={addToCart}
                />
              ))}
            </div>
          )}
        </main>
      )}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        lang={lang}
        t={t}
        onRemove={removeFromCart}
        onCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => {
          setCheckoutOpen(false);
          setExternalOrder(null);
        }}
        items={cart}
        lang={lang}
        t={t}
        settings={settings}
        externalOrder={externalOrder}
        onOrderComplete={handleOrderComplete}
      />

      <OrderLookupModal
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        lang={lang}
        t={t}
        initialCode={initialLookupCode}
        savedOrders={savedOrders}
      />
    </div>
  );
}
