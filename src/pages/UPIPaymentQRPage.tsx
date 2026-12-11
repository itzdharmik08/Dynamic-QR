import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  FileText,
  IndianRupee,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import {
  type UPIPaymentDetails,
  type UPIValidationErrors,
  type ValidatedUPIPayment,
  PRESET_AMOUNTS,
  formatInrDisplay,
  sanitizeUpiText,
  validateAndBuildUpiPayment,
  validateUpiId,
} from '../lib/upi';
import { DEFAULT_UPI_LOGO_SETTINGS, type QRLogoSettings } from '../lib/qrLogo';
import { UPIPaymentQRCard } from '../components/upi/UPIPaymentQRCard';
import { useToast } from '../context/ToastContext';

const INITIAL_FORM: UPIPaymentDetails = {
  receiverName: '',
  upiId: '',
  amount: '',
  currency: 'INR',
  note: '',
};

export const UPIPaymentQRPage: React.FC = () => {
  const { showToast } = useToast();
  const previewSectionRef = useRef<HTMLDivElement | null>(null);

  const [form, setForm] = useState<UPIPaymentDetails>(INITIAL_FORM);
  const [errors, setErrors] = useState<UPIValidationErrors>({});
  const [generatedPayment, setGeneratedPayment] = useState<ValidatedUPIPayment | null>(null);
  const [logoSettings, setLogoSettings] = useState<QRLogoSettings>(DEFAULT_UPI_LOGO_SETTINGS);

  const handleFieldChange = (field: keyof UPIPaymentDetails, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field as keyof UPIValidationErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleAmountChange = (raw: string) => {
    // Allow empty, digits, and up to 2 decimal places
    if (raw === '' || /^\d*(?:\.\d{0,2})?$/.test(raw)) {
      handleFieldChange('amount', raw);
    }
  };

  const handlePresetSelect = (preset: number) => {
    handleFieldChange('amount', String(preset));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const result = validateAndBuildUpiPayment(form);
    if (!result.valid) {
      setErrors(result.errors);
      showToast('Please fix the highlighted payment details.', 'error');
      return;
    }

    setErrors({});
    setGeneratedPayment(result.data);
    showToast(
      generatedPayment ? 'UPI Payment QR updated!' : 'UPI Payment QR generated!',
      'success'
    );

    // Smoothly scroll preview into view on smaller screens
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setTimeout(() => {
        previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleReset = () => {
    setForm(INITIAL_FORM);
    setErrors({});
    setGeneratedPayment(null);
    setLogoSettings(DEFAULT_UPI_LOGO_SETTINGS);
    showToast('Payment form cleared.', 'info');
  };

  // Detect if user edited fields after generating so we can prompt regeneration
  const isOutOfSync = useMemo(() => {
    if (!generatedPayment) return false;
    const currentAmount = Number(form.amount);
    const amountMatches =
      Number.isFinite(currentAmount) &&
      currentAmount.toFixed(2) === generatedPayment.amountFormatted;

    return (
      sanitizeUpiText(form.receiverName, 80) !== generatedPayment.receiverName ||
      validateUpiId(form.upiId).sanitized !== generatedPayment.upiId ||
      !amountMatches ||
      sanitizeUpiText(form.note, 80) !== generatedPayment.note
    );
  }, [form, generatedPayment]);

  const previewAmountNumber = Number(form.amount);
  const hasValidPreviewAmount =
    form.amount.trim() !== '' &&
    Number.isFinite(previewAmountNumber) &&
    previewAmountNumber > 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8">
      {/* Page Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Link
              to="/"
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
              <IndianRupee className="w-3 h-3" />
              UPI Payment Tools
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-heading tracking-tight">
            Custom UPI Payment QR &amp; Link Generator
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Create an instant, amount-locked UPI QR code and shareable payment link for customers, friends, or clients.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-xs text-emerald-800 font-medium self-start sm:self-auto shrink-0">
          <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Zero data stored &bull; 100% client-side</span>
        </div>
      </div>

      {/* Main Two-Column Fintech Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Section A: Payment Details Form */}
        <section
          aria-labelledby="upi-form-heading"
          className="no-print lg:col-span-6 p-6 sm:p-7 rounded-3xl bg-white border border-slate-200 shadow-sm space-y-6"
        >
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2
                id="upi-form-heading"
                className="text-base sm:text-lg font-bold text-slate-900 font-heading"
              >
                Payment Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter receiver details and amount to generate your UPI QR.
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* 1. Receiver Name */}
            <div>
              <label
                htmlFor="upi-receiver-name"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Receiver Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="upi-receiver-name"
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={form.receiverName}
                  onChange={(e) => handleFieldChange('receiverName', e.target.value)}
                  placeholder="e.g. Aarav Sharma or Studio Craft"
                  aria-invalid={Boolean(errors.receiverName)}
                  className={`w-full pl-10 pr-4 py-3 rounded-xl bg-white border text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 transition-all shadow-2xs ${
                    errors.receiverName
                      ? 'border-rose-400 focus:ring-rose-500/30 focus:border-rose-500'
                      : 'border-slate-300 focus:ring-emerald-500/30 focus:border-emerald-600'
                  }`}
                />
              </div>
              {errors.receiverName ? (
                <p role="alert" className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.receiverName}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 mt-1">
                  Displayed to the payer inside their UPI app before confirming.
                </p>
              )}
            </div>

            {/* 2. UPI ID */}
            <div>
              <label
                htmlFor="upi-id"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                UPI ID <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="upi-id"
                  type="text"
                  required
                  maxLength={120}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={form.upiId}
                  onChange={(e) => handleFieldChange('upiId', e.target.value)}
                  placeholder="username@okaxis"
                  aria-invalid={Boolean(errors.upiId)}
                  className={`w-full pl-10 pr-4 py-3 rounded-xl bg-white border text-slate-900 placeholder-slate-400 text-sm font-mono focus:outline-none focus:ring-2 transition-all shadow-2xs ${
                    errors.upiId
                      ? 'border-rose-400 focus:ring-rose-500/30 focus:border-rose-500'
                      : 'border-slate-300 focus:ring-emerald-500/30 focus:border-emerald-600'
                  }`}
                />
              </div>
              {errors.upiId ? (
                <p role="alert" className="mt-1.5 text-xs text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errors.upiId}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 mt-1">
                  Example: <code className="font-mono text-slate-700">username@okaxis</code>, <code className="font-mono text-slate-700">name@ybl</code>, or <code className="font-mono text-slate-700">merchant@paytm</code>
                </p>
              )}
            </div>

            {/* 3. Amount + Currency */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="upi-amount"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Amount (₹) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="upi-amount"
                    type="text"
                    inputMode="decimal"
                    required
                    value={form.amount}
                    onChange={(e) => handleAmountChange(e.target.value)}
                    placeholder="500.00"
                    aria-invalid={Boolean(errors.amount)}
                    className={`w-full pl-10 pr-4 py-3 rounded-xl bg-white border text-slate-900 placeholder-slate-400 text-sm font-semibold focus:outline-none focus:ring-2 transition-all shadow-2xs ${
                      errors.amount
                        ? 'border-rose-400 focus:ring-rose-500/30 focus:border-rose-500'
                        : 'border-slate-300 focus:ring-emerald-500/30 focus:border-emerald-600'
                    }`}
                  />
                </div>
              </div>

              {/* 5. Currency (INR default selected) */}
              <div>
                <label
                  htmlFor="upi-currency"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
                >
                  Currency
                </label>
                <select
                  id="upi-currency"
                  value={form.currency}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      currency: e.target.value as 'INR',
                    }))
                  }
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-300 text-slate-900 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-all shadow-2xs"
                >
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
            </div>

            {errors.amount && (
              <p role="alert" className="-mt-3 text-xs text-rose-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.amount}</span>
              </p>
            )}

            {/* Quick Preset Amount Buttons */}
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Quick Amount Presets
              </span>
              <div className="flex flex-wrap gap-2">
                {PRESET_AMOUNTS.map((preset) => {
                  const isActive =
                    Number(form.amount) === preset && form.amount.trim() !== '';
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePresetSelect(preset)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs shadow-emerald-600/20'
                          : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border-slate-200 hover:border-emerald-200'
                      }`}
                    >
                      ₹{preset.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Payment Note (Optional) */}
            <div>
              <label
                htmlFor="upi-note"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5"
              >
                Payment Note <span className="text-slate-400 font-normal normal-case">(Optional)</span>
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="upi-note"
                  type="text"
                  maxLength={80}
                  value={form.note}
                  onChange={(e) => handleFieldChange('note', e.target.value)}
                  placeholder="e.g. Invoice #204, Design fee, Coffee"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 transition-all shadow-2xs"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Prefilled as the transaction remark in the payer&apos;s UPI app (max 80 chars).
              </p>
            </div>

            {/* Pre-generation Info Preview Strip */}
            {(form.receiverName.trim() || form.upiId.trim() || hasValidPreviewAmount) && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Payment Request Preview</span>
                </div>
                <p className="text-emerald-800 leading-relaxed">
                  Requesting{' '}
                  <strong className="font-bold">
                    {hasValidPreviewAmount ? formatInrDisplay(previewAmountNumber) : '₹—'}
                  </strong>{' '}
                  to{' '}
                  <strong className="font-semibold">
                    {form.receiverName.trim() || 'Receiver'}
                  </strong>{' '}
                  ({form.upiId.trim() || 'upi-id'})
                  {form.note.trim() ? ` for "${form.note.trim()}"` : ''}.
                </p>
              </div>
            )}

            {/* Primary Action Button */}
            <div className="pt-2">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-md shadow-emerald-600/20 transition-all hover:-translate-y-0.5 text-sm"
              >
                <QrCode className="w-4 h-4" />
                <span>
                  {generatedPayment ? 'Regenerate Payment QR' : 'Generate Payment QR'}
                </span>
              </button>
            </div>
          </form>

          {/* Security Notice inside Form Card */}
          <div className="pt-4 border-t border-slate-100 flex items-start gap-2.5 text-[11px] text-slate-500 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              We never ask for UPI PINs, OTPs, or bank passwords. All parameters are sanitized and encoded strictly into a standard <code className="font-mono text-slate-700">upi://pay</code> request.
            </span>
          </div>
        </section>

        {/* Section B: Generated Payment QR */}
        <section
          ref={previewSectionRef}
          aria-labelledby="upi-preview-heading"
          className="lg:col-span-6"
        >
          {generatedPayment ? (
            <UPIPaymentQRCard
              payment={generatedPayment}
              logoSettings={logoSettings}
              onLogoSettingsChange={setLogoSettings}
              onReset={handleReset}
              isOutOfSync={isOutOfSync}
            />
          ) : (
            <div className="no-print p-8 rounded-3xl bg-white border border-slate-200 shadow-sm text-center space-y-5">
              <div className="mx-auto w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-xs">
                <QrCode className="w-10 h-10" />
              </div>

              <div className="space-y-2 max-w-sm mx-auto">
                <h2
                  id="upi-preview-heading"
                  className="text-lg font-bold text-slate-900 font-heading"
                >
                  Your UPI Payment QR Will Appear Here
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  Fill in the receiver name, UPI ID, and amount on the left, then click{' '}
                  <strong className="text-emerald-700 font-semibold">Generate Payment QR</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-2">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Prefilled UPI Checkout</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Payers scan once and see the exact amount, name, and note inside Google Pay, PhonePe, Paytm, or BHIM.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Export &amp; Print Ready</span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Download high-res PNG or vector SVG, share via Web Share API, or print a clean payment standee.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
