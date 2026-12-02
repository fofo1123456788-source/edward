import { useCallback, useEffect, useState } from 'react';
import { X, Search, Download, Lock, Clock, AlertCircle, Loader2 } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function OrderLookupModal({ open, onClose, lang, t, initialCode = '', savedOrders = [] }) {
  const [code, setCode] = useState(initialCode);
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchOrder = useCallback(
    async (targetCode) => {
      if (!targetCode?.trim()) return;
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(targetCode.trim())}`);
        if (!res.ok) throw new Error(t.orderNotFound);
        setOrder(await res.json());
      } catch (err) {
        setOrder(null);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [t.orderNotFound]
  );

  useEffect(() => {
    if (open && initialCode) {
      setCode(initialCode);
      fetchOrder(initialCode);
    }
  }, [open, initialCode, fetchOrder]);

  // Auto-poll pending orders every 3s so buyer sees live unlock
  useEffect(() => {
    if (!open || !order?.order_code || order.status !== 'pending_payment') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(order.order_code)}`);
        if (res.ok) {
          const updated = await res.json();
          if (updated.status !== order.status) {
            setOrder(updated);
          }
        }
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [open, order]);

  if (!open) return null;

  function handleLookup(e) {
    e.preventDefault();
    fetchOrder(code);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">{t.lookupTitle}</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm text-zinc-400">{t.lookupDesc}</p>

        {savedOrders.length > 0 && (
          <div className="mb-4">
            <p className="mb-2 text-xs font-medium text-zinc-400">{t.recentSavedOrders}</p>
            <div className="flex flex-wrap gap-2">
              {savedOrders.map((o) => (
                <button
                  key={o.order_code}
                  type="button"
                  onClick={() => {
                    setCode(o.order_code);
                    fetchOrder(o.order_code);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs font-semibold text-indigo-300 transition hover:border-indigo-500/50 hover:bg-zinc-800"
                >
                  {o.order_code}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleLookup} className="flex gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t.lookupPlaceholder}
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 font-mono text-sm text-white uppercase outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            <Search className="h-4 w-4" />
            <span>{t.lookupBtn}</span>
          </button>
        </form>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        {order && (
          <div className="mt-5 space-y-2.5 border-t border-zinc-800 pt-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>{order.customer_name}</span>
              <span className="font-mono font-bold text-zinc-200">{order.order_code}</span>
            </div>

            {order.status === 'pending_payment' && (
              <div className="space-y-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{t.pendingDesc}</span>
                </div>
                <div className="flex items-center gap-1.5 text-amber-300/80">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{t.autoCheckingPayment}</span>
                </div>
              </div>
            )}

            {order.status === 'rejected' && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{t.rejectedMsg}</span>
              </div>
            )}

            {order.items.map((item) => (
              <div
                key={item.product_id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {lang === 'ar' ? item.title_ar : item.title_en}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {item.file_name} • {formatBytes(item.file_size)}
                  </p>
                </div>
                {order.status === 'paid' && item.download_token ? (
                  <a
                    href={`/api/download/${item.download_token}`}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.downloadFile}</span>
                  </a>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-400">
                    <Lock className="h-3 w-3" />
                    <span>{order.status === 'rejected' ? t.statusRejected : t.statusPending}</span>
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
