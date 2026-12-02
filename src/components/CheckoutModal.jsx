import { useEffect, useState } from 'react';
import { X, CheckCircle2, Download, Loader2, Clock, CreditCard, Landmark, Lock, Building2, Copy, Check } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function CheckoutModal({
  open,
  onClose,
  items,
  lang,
  t,
  settings,
  externalOrder,
  onOrderComplete,
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [method, setMethod] = useState('manual');
  const [paymentRef, setPaymentRef] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [orderResult, setOrderResult] = useState(null);
  const [copiedField, setCopiedField] = useState('');

  const stripeEnabled = Boolean(settings?.stripe_ready);
  const paypalEnabled = Boolean(settings?.paypal_ready);
  const bopEnabled = settings?.bop_enabled !== '0';
  const manualEnabled = settings?.manual_enabled !== '0';

  useEffect(() => {
    if (externalOrder) {
      setOrderResult(externalOrder);
    }
  }, [externalOrder]);

  // Auto-poll pending orders every 3s so buyer unlocks downloads live when admin approves
  useEffect(() => {
    if (!open || !orderResult?.order_code || orderResult.status !== 'pending_payment') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderResult.order_code)}`);
        if (res.ok) {
          const updated = await res.json();
          if (updated.status !== orderResult.status) {
            setOrderResult(updated);
          }
        }
      } catch {
        // ignore transient network errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [open, orderResult]);

  useEffect(() => {
    if (stripeEnabled) setMethod('stripe');
    else if (paypalEnabled) setMethod('paypal');
    else if (bopEnabled) setMethod('bank_of_palestine');
    else setMethod('manual');
  }, [stripeEnabled, paypalEnabled, bopEnabled, manualEnabled, open]);

  function copyText(key, value) {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1800);
  }

  if (!open) return null;

  const total = items.reduce((sum, item) => sum + Number(item.price), 0);
  const isFree = total <= 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: name,
          customer_email: email,
          product_ids: items.map((i) => i.id),
          payment_method: isFree ? 'free' : method,
          payment_ref: paymentRef,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Checkout failed');

      if (data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }

      setOrderResult(data);
      onOrderComplete(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setOrderResult(null);
    setError('');
    setPaymentRef('');
    onClose();
  }

  const manualTitle = (lang === 'ar' ? settings?.manual_title_ar : settings?.manual_title_en) || 'Bank / Wallet Transfer';
  const manualInstr = (lang === 'ar' ? settings?.manual_instructions_ar : settings?.manual_instructions_en) || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">
            {orderResult
              ? orderResult.status === 'paid'
                ? t.orderSuccessTitle
                : t.pendingTitle
              : t.checkoutTitle}
          </h2>
          <button
            onClick={handleClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {orderResult ? (
          <div className="space-y-4">
            {orderResult.status === 'paid' ? (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-sm text-emerald-200">{t.orderSuccessDesc}</p>
                  <p className="mt-1.5 inline-block rounded-lg bg-zinc-900 px-3 py-1 font-mono text-base font-bold text-white">
                    {orderResult.order_code}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
                <div>
                  <p className="text-sm text-amber-200">{t.pendingDesc}</p>
                  <p className="mt-1.5 inline-block rounded-lg bg-zinc-900 px-3 py-1 font-mono text-base font-bold text-white">
                    {orderResult.order_code}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-300/80">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{t.autoCheckingPayment}</span>
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {(orderResult.items || []).map((item) => (
                <div
                  key={item.product_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {lang === 'ar' ? item.title_ar : item.title_en}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {item.file_name} • {formatBytes(item.file_size)}
                    </p>
                  </div>
                  {orderResult.status === 'paid' && item.download_token ? (
                    <a
                      href={`/api/download/${item.download_token}`}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
                    >
                      <Download className="h-4 w-4" />
                      <span>{t.downloadFile}</span>
                    </a>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-400">
                      <Lock className="h-3.5 w-3.5" />
                      <span>{t.statusPending}</span>
                    </span>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={handleClose}
              className="mt-2 w-full rounded-xl border border-zinc-800 bg-zinc-900 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              {t.close}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <div className="flex items-center justify-between text-sm text-zinc-400">
                <span>{items.length}x</span>
                <span className="text-lg font-extrabold text-white">${total.toFixed(2)}</span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">{t.fullName}</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-zinc-300">{t.email}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </div>

            {!isFree && (
              <div className="space-y-2.5">
                <label className="block text-sm font-medium text-zinc-300">{t.paymentMethod}</label>
                <div className="grid gap-2">
                  {stripeEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod('stripe')}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-start text-sm font-semibold transition ${
                        method === 'stripe'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <CreditCard className="h-4 w-4 text-indigo-400" />
                      <span>{t.payWithStripe}</span>
                    </button>
                  )}

                  {paypalEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod('paypal')}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-start text-sm font-semibold transition ${
                        method === 'paypal'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <CreditCard className="h-4 w-4 text-cyan-400" />
                      <span>{t.payWithPaypal}</span>
                    </button>
                  )}

                  {bopEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod('bank_of_palestine')}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-start text-sm font-semibold transition ${
                        method === 'bank_of_palestine'
                          ? 'border-rose-500 bg-rose-500/15 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <Building2 className="h-4 w-4 text-rose-400" />
                      <span>{t.payWithBop}</span>
                    </button>
                  )}

                  {manualEnabled && (
                    <button
                      type="button"
                      onClick={() => setMethod('manual')}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-start text-sm font-semibold transition ${
                        method === 'manual'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <Landmark className="h-4 w-4 text-emerald-400" />
                      <span>{manualTitle}</span>
                    </button>
                  )}
                </div>

                {method === 'bank_of_palestine' && bopEnabled && (
                  <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-950/20 p-3.5">
                    {(lang === 'ar' ? settings?.bop_instructions_ar : settings?.bop_instructions_en) && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                        {lang === 'ar' ? settings.bop_instructions_ar : settings.bop_instructions_en}
                      </p>
                    )}

                    <div className="space-y-2 text-xs">
                      {settings?.bop_account_name && (
                        <div className="flex items-center justify-between rounded-lg bg-zinc-900/80 px-3 py-2">
                          <span className="text-zinc-400">{t.bopAccountName}:</span>
                          <span className="font-semibold text-white">{settings.bop_account_name}</span>
                        </div>
                      )}
                      {settings?.bop_account_number && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/80 px-3 py-2">
                          <span className="text-zinc-400">{t.bopAccountNumber}:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-white">{settings.bop_account_number}</span>
                            <button
                              type="button"
                              onClick={() => copyText('acc', settings.bop_account_number)}
                              className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
                            >
                              {copiedField === 'acc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                      )}
                      {settings?.bop_iban && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-900/80 px-3 py-2">
                          <span className="text-zinc-400">IBAN:</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-white">{settings.bop_iban}</span>
                            <button
                              type="button"
                              onClick={() => copyText('iban', settings.bop_iban)}
                              className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 hover:text-white"
                            >
                              {copiedField === 'iban' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        {t.transferRefLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder={t.transferRefPlaceholder}
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                )}

                {method === 'manual' && manualEnabled && (
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3.5">
                    {manualInstr && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                        {manualInstr}
                      </p>
                    )}
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-400">
                        {t.transferRefLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder={t.transferRefPlaceholder}
                        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 font-bold text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? t.processing : t.payNow}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
