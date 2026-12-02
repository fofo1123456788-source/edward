import { ShoppingBag, ShieldCheck, Globe, SearchCheck, Sparkles } from 'lucide-react';

export default function Navbar({
  t,
  lang,
  settings,
  onToggleLang,
  view,
  onChangeView,
  cartCount,
  onOpenCart,
  onOpenLookup,
}) {
  const brandName = settings?.brand_name || t.brand;
  const tagline = (lang === 'ar' ? settings?.tagline_ar : settings?.tagline_en) || t.tagline;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <button
          onClick={() => onChangeView('store')}
          className="flex items-center gap-3 text-start transition hover:opacity-90"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-white">{brandName}</div>
            <div className="text-xs text-zinc-400">{tagline}</div>
          </div>
        </button>

        <nav className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => onChangeView('store')}
            className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
              view === 'store'
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            {t.navStore}
          </button>

          <button
            onClick={onOpenLookup}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
          >
            <SearchCheck className="h-4 w-4" />
            <span className="hidden sm:inline">{t.navOrders}</span>
          </button>

          {view === 'admin' && (
            <button
              onClick={() => onChangeView('admin')}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600/20 px-3 py-2 text-sm font-medium text-indigo-300 ring-1 ring-indigo-500/40"
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">{t.navAdmin}</span>
            </button>
          )}

          <button
            onClick={onToggleLang}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:text-white"
            title="Switch Language"
          >
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          <button
            onClick={onOpenCart}
            className="relative flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">{t.cart}</span>
            {cartCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-indigo-700">
                {cartCount}
              </span>
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
