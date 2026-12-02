import { X, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function CartDrawer({ open, onClose, items, lang, t, onRemove, onCheckout }) {
  if (!open) return null;

  const total = items.reduce((sum, item) => sum + Number(item.price), 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-s border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-white">{t.cartTitle}</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 text-zinc-500">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <p className="font-semibold text-zinc-200">{t.cartEmpty}</p>
              <p className="mt-1 text-sm text-zinc-500">{t.cartEmptyDesc}</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">
                      {lang === 'ar' ? item.title_ar : item.title_en}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {item.file_ext} • {formatBytes(item.file_size)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-indigo-300">
                      ${Number(item.price).toFixed(2)}
                    </span>
                    <button
                      onClick={() => onRemove(item.id)}
                      className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                      title={t.remove}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-zinc-800 bg-zinc-900/40 p-5">
            <div className="mb-4 flex items-center justify-between text-base">
              <span className="text-zinc-400">{t.total}</span>
              <span className="text-2xl font-extrabold text-white">${total.toFixed(2)}</span>
            </div>
            <button
              onClick={onCheckout}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              <span>{t.checkoutBtn}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
