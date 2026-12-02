import { ShoppingBag, Check, Download, FileText, Sparkles } from 'lucide-react';
import { CATEGORIES, formatBytes } from '../i18n';

const GRADIENT_MAP = {
  design: 'from-fuchsia-600/30 via-indigo-600/20 to-zinc-900',
  ebooks: 'from-amber-500/30 via-orange-600/20 to-zinc-900',
  code: 'from-cyan-500/30 via-blue-600/20 to-zinc-900',
  templates: 'from-emerald-500/30 via-teal-600/20 to-zinc-900',
  other: 'from-violet-500/30 via-purple-600/20 to-zinc-900',
};

export default function ProductCard({ product, lang, t, inCart, onAddToCart }) {
  const title = lang === 'ar' ? product.title_ar : product.title_en;
  const desc = lang === 'ar' ? product.description_ar : product.description_en;
  const catObj = CATEGORIES.find((c) => c.id === product.category);
  const catLabel = catObj ? (lang === 'ar' ? catObj.ar : catObj.en) : product.category;
  const gradient = GRADIENT_MAP[product.category] || GRADIENT_MAP.other;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-zinc-900/60 transition duration-300 hover:-translate-y-1 hover:border-indigo-500/40 hover:shadow-2xl hover:shadow-indigo-950/30">
      <div className={`relative h-44 overflow-hidden bg-gradient-to-br ${gradient} p-5`}>
        {product.cover_image ? (
          <img
            src={product.cover_image}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur-md">
              <FileText className="h-7 w-7 text-white" />
            </div>
            <span className="rounded-md bg-black/40 px-2.5 py-0.5 text-xs font-bold tracking-wider text-zinc-200">
              .{product.file_ext || 'FILE'}
            </span>
          </div>
        )}

        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full border border-white/10 bg-zinc-950/75 px-3 py-1 text-xs font-medium text-zinc-200 backdrop-blur-md">
            {catLabel}
          </span>
          {product.featured === 1 && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/90 px-2.5 py-1 text-xs font-bold text-zinc-950">
              <Sparkles className="h-3 w-3" />
              {t.featured}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-1 text-lg font-bold text-white">{title}</h3>
        <p className="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-zinc-400">{desc}</p>

        <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3 text-xs text-zinc-400">
          <span className="font-mono">
            {product.file_ext} • {formatBytes(product.file_size)}
          </span>
          <span className="flex items-center gap-1">
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            {product.downloads} {t.downloads}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="text-xl font-extrabold text-white">
            {Number(product.price) === 0 ? t.free : `$${Number(product.price).toFixed(2)}`}
          </div>

          <button
            onClick={() => onAddToCart(product)}
            disabled={inCart}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              inCart
                ? 'cursor-default border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                : 'bg-indigo-600 text-white hover:bg-indigo-500 active:scale-95'
            }`}
          >
            {inCart ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
            <span>{inCart ? t.inCart : t.addToCart}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
