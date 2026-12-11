import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  Share2,
  ShieldAlert,
  Smartphone,
  ChevronDown,
  ChevronUp,
  BadgeCheck,
} from 'lucide-react';
import {
  type ValidatedUPIPayment,
  SUPPORTED_UPI_APPS,
  formatInrDisplay,
} from '../../lib/upi';
import {
  type QRLogoSettings,
  drawLogoOnCanvas,
  generateHighResPNGWithLogo,
  injectLogoIntoSVG,
} from '../../lib/qrLogo';
import { QRLogoCustomizer } from '../qr/QRLogoCustomizer';
import { useToast } from '../../context/ToastContext';

interface UPIPaymentQRCardProps {
  payment: ValidatedUPIPayment;
  logoSettings: QRLogoSettings;
  onLogoSettingsChange: (settings: QRLogoSettings) => void;
  onReset: () => void;
  isOutOfSync?: boolean;
}

export const UPIPaymentQRCard: React.FC<UPIPaymentQRCardProps> = ({
  payment,
  logoSettings,
  onLogoSettingsChange,
  onReset,
  isOutOfSync = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { showToast } = useToast();

  const [renderError, setRenderError] = useState<string | null>(null);
  const [copiedUpiId, setCopiedUpiId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showBrandingPanel, setShowBrandingPanel] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !payment.upiUri) return;

    let isMounted = true;

    QRCode.toCanvas(
      canvas,
      payment.upiUri,
      {
        width: 240,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
        errorCorrectionLevel: 'H',
      },
      async (err) => {
        if (!isMounted) return;
        if (err) {
          console.error('Failed to generate UPI QR Code:', err);
          setRenderError('Unable to render QR code for the provided payment details.');
          return;
        }
        setRenderError(null);
        if (logoSettings.enabled && canvasRef.current) {
          await drawLogoOnCanvas(canvasRef.current, logoSettings);
        }
      }
    );

    return () => {
      isMounted = false;
    };
  }, [payment.upiUri, logoSettings]);

  const safeFileSlug = payment.receiverName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'upi-payment';

  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const handleCopyUpiId = async () => {
    const ok = await copyToClipboard(payment.upiId);
    if (ok) {
      setCopiedUpiId(true);
      showToast('UPI ID copied to clipboard!', 'success');
      setTimeout(() => setCopiedUpiId(false), 2000);
    } else {
      showToast('Could not copy UPI ID.', 'error');
    }
  };

  const handleCopyPaymentLink = async () => {
    const ok = await copyToClipboard(payment.upiUri);
    if (ok) {
      setCopiedLink(true);
      showToast('UPI payment link copied to clipboard!', 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      showToast('Could not copy payment link.', 'error');
    }
  };

  const handleDownloadPNG = async () => {
    try {
      const dataUrl = await generateHighResPNGWithLogo(
        payment.upiUri,
        {
          width: 1024,
          margin: 2,
          darkColor: '#0f172a',
          lightColor: '#ffffff',
        },
        logoSettings
      );

      const link = document.createElement('a');
      link.download = `upi-qr-${safeFileSlug}-${payment.amountFormatted}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast('Downloaded high-resolution PNG QR code!', 'success');
    } catch (err) {
      console.error('UPI PNG download error:', err);
      showToast('Failed to download PNG.', 'error');
    }
  };

  const handleDownloadSVG = async () => {
    try {
      let svgString = await QRCode.toString(payment.upiUri, {
        type: 'svg',
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
        errorCorrectionLevel: 'H',
      });

      if (logoSettings.enabled) {
        svgString = injectLogoIntoSVG(svgString, logoSettings);
      }

      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `upi-qr-${safeFileSlug}-${payment.amountFormatted}.svg`;
      link.href = blobUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);

      showToast('Downloaded vector SVG QR code!', 'success');
    } catch (err) {
      console.error('UPI SVG download error:', err);
      showToast('Failed to download SVG.', 'error');
    }
  };

  const handleSharePaymentLink = async () => {
    const shareTitle = `Pay ${formatInrDisplay(payment.amountNumeric)} to ${payment.receiverName}`;
    const shareText = [
      `UPI Payment Request for ${formatInrDisplay(payment.amountNumeric)}`,
      `Payee: ${payment.receiverName} (${payment.upiId})`,
      payment.note ? `Note: ${payment.note}` : null,
      `UPI Link: ${payment.upiUri}`,
    ]
      .filter(Boolean)
      .join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        // Many browsers reject custom schemes like upi:// in navigator.share({ url }),
        // so share the link in text first (or fallback if rejected).
        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    const ok = await copyToClipboard(payment.upiUri);
    if (ok) {
      setCopiedLink(true);
      showToast('Web Share unavailable — UPI payment link copied instead!', 'info');
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      showToast('Sharing is not supported on this browser.', 'error');
    }
  };

  const handleShareQRImage = async () => {
    setIsSharingImage(true);
    try {
      const highResDataUrl = await generateHighResPNGWithLogo(
        payment.upiUri,
        {
          width: 1024,
          margin: 2,
          darkColor: '#0f172a',
          lightColor: '#ffffff',
        },
        logoSettings
      );

      const response = await fetch(highResDataUrl);
      const blob = await response.blob();
      const file = new File([blob], `upi-qr-${safeFileSlug}.png`, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `UPI QR - ${payment.receiverName}`,
          text: `Scan to pay ${formatInrDisplay(payment.amountNumeric)} to ${payment.receiverName} (${payment.upiId})`,
        });
        return;
      }

      // Fallback: copy UPI payment link as requested
      const ok = await copyToClipboard(payment.upiUri);
      if (ok) {
        setCopiedLink(true);
        showToast('QR image sharing unsupported here — UPI payment link copied instead!', 'info');
        setTimeout(() => setCopiedLink(false), 2500);
      } else {
        showToast('Image sharing is not supported on this browser. Use Download PNG instead.', 'info');
      }
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        const ok = await copyToClipboard(payment.upiUri);
        if (ok) {
          showToast('Could not share QR image — UPI payment link copied instead!', 'info');
        } else {
          showToast('Unable to share QR image.', 'error');
        }
      }
    } finally {
      setIsSharingImage(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5 animate-in fade-in zoom-in-95 duration-300">
      {/* Out-of-sync banner if form changed after generation */}
      {isOutOfSync && (
        <div className="no-print px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center justify-between gap-2">
          <span>Form details changed. Click &ldquo;Regenerate Payment QR&rdquo; to update this code.</span>
        </div>
      )}

      {/* Printable Fintech Payment Preview Card */}
      <div
        id="upi-printable-card"
        className="rounded-3xl bg-white border border-slate-200 shadow-lg overflow-hidden print:shadow-none print:border-slate-300"
      >
        {/* Top Green Fintech Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center font-bold text-sm border border-white/20">
              ₹
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-100">
                UPI Payment Request
              </p>
              <h3 className="text-sm sm:text-base font-bold font-heading leading-tight">
                {payment.receiverName}
              </h3>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider text-emerald-100 block font-semibold">
              Amount ({payment.currency})
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-heading tracking-tight">
              {formatInrDisplay(payment.amountNumeric)}
            </span>
          </div>
        </div>

        {/* Center QR Canvas & Payment Info Preview */}
        <div className="p-6 flex flex-col items-center text-center bg-gradient-to-b from-slate-50/70 to-white">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm transition-transform hover:scale-[1.01]">
            {renderError ? (
              <div className="w-60 h-60 flex items-center justify-center text-rose-500 text-xs p-4">
                {renderError}
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                aria-label={`UPI Payment QR code for ${payment.receiverName}`}
                className="rounded-lg block"
              />
            )}
          </div>

          <p className="mt-3 text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <BadgeCheck className="w-4 h-4 text-emerald-600" />
            Scan with any UPI app to pay {formatInrDisplay(payment.amountNumeric)}
          </p>

          {/* Supported Apps Badges */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
            {SUPPORTED_UPI_APPS.map((app) => (
              <span
                key={app.name}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200"
              >
                {app.name}
              </span>
            ))}
          </div>

          {/* Payment Summary Table */}
          <div className="mt-5 w-full rounded-2xl bg-slate-50 border border-slate-200 divide-y divide-slate-200/80 text-left text-xs">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium">Receiver</span>
              <span className="font-semibold text-slate-900 text-right truncate">
                {payment.receiverName}
              </span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium shrink-0">UPI ID</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-semibold text-slate-900 truncate select-all">
                  {payment.upiId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  title="Copy UPI ID"
                  className="no-print inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-[11px] font-semibold transition-colors shrink-0"
                >
                  {copiedUpiId ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-500 font-medium">Amount</span>
              <span className="font-bold text-emerald-700">
                {formatInrDisplay(payment.amountNumeric)} ({payment.currency})
              </span>
            </div>

            {payment.note && (
              <div className="px-4 py-2.5 flex items-start justify-between gap-3">
                <span className="text-slate-500 font-medium shrink-0">Payment Note</span>
                <span className="text-slate-800 font-medium text-right break-words">
                  {payment.note}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Formatted UPI Payment Link Box */}
      <div className="no-print p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            Shareable UPI Payment Link
          </label>
          <a
            href={payment.upiUri}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Open in UPI App</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono">
          <span className="text-slate-700 truncate flex-1 select-all">{payment.upiUri}</span>
          <button
            type="button"
            onClick={handleCopyPaymentLink}
            title="Copy UPI Payment Link"
            className="p-1.5 rounded-lg bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 transition-colors shrink-0"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Section 3: QR Code Actions */}
      <div className="no-print grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleDownloadPNG}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm shadow-emerald-600/20 transition-all hover:-translate-y-0.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download QR (PNG)</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadSVG}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-all hover:-translate-y-0.5"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          <span>Download QR (SVG)</span>
        </button>

        <button
          type="button"
          onClick={handleCopyPaymentLink}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-all"
        >
          {copiedLink ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-slate-500" />
          )}
          <span>{copiedLink ? 'Link Copied!' : 'Copy UPI Link'}</span>
        </button>

        <button
          type="button"
          onClick={handleSharePaymentLink}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-all"
        >
          <Share2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Share Payment Link</span>
        </button>

        <button
          type="button"
          onClick={handleShareQRImage}
          disabled={isSharingImage}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-all disabled:opacity-50"
        >
          <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
          <span>{isSharingImage ? 'Preparing...' : 'Share QR Image'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-all"
        >
          <Printer className="w-3.5 h-3.5 text-slate-500" />
          <span>Print QR Card</span>
        </button>
      </div>

      {/* Reset / Create New QR */}
      <button
        type="button"
        onClick={onReset}
        className="no-print w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>Reset / Create New QR</span>
      </button>

      {/* Optional QR Center Branding Customizer */}
      <div className="no-print">
        <button
          type="button"
          onClick={() => setShowBrandingPanel((prev) => !prev)}
          className="w-full py-2.5 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-between transition-colors shadow-2xs"
        >
          <span className="flex items-center gap-2">
            <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
            Customize QR Center Logo / Branding
          </span>
          {showBrandingPanel ? (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {showBrandingPanel && (
          <div className="mt-2.5">
            <QRLogoCustomizer
              settings={logoSettings}
              onChange={onLogoSettingsChange}
            />
          </div>
        )}
      </div>

      {/* Security & Verification Disclaimer */}
      <div className="no-print p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2.5 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-slate-800">Payment Request Only: </span>
          Scanning this QR or opening the link only prefills payment details in the payer&apos;s UPI app. Always verify payment receipt in your own bank or UPI app—this tool never stores UPI data or confirms transactions.
        </div>
      </div>
    </div>
  );
};
