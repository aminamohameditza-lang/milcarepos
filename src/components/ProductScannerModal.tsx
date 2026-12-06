import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Product, Tenant } from '../types';
import { findProductByScannedCode } from '../utils/productIdentifiers';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import { ProductPhotoThumbnail } from './ProductPhotoThumbnail';
import {
  Barcode,
  Camera,
  CheckCircle2,
  Package,
  QrCode,
  Search,
  Usb,
  X,
} from 'lucide-react';

export type ScannerContextMode = 'pos' | 'inventory' | 'purchase';

interface ProductScannerModalProps {
  tenant: Tenant;
  products: Product[];
  mode: ScannerContextMode;
  title?: string;
  actionLabel?: string;
  onClose: () => void;
  onSelectProduct: (product: Product, quantity?: number) => void;
  onPreviewPhoto?: (product: Product) => void;
}

export function ProductScannerModal({
  tenant,
  products,
  mode,
  title,
  actionLabel,
  onClose,
  onSelectProduct,
  onPreviewPhoto,
}: ProductScannerModalProps) {
  const [manualCode, setManualCode] = useState('');
  const [matchedProduct, setMatchedProduct] = useState<Product | null>(null);
  const [scanError, setScanError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [autoAdd, setAutoAdd] = useState(mode === 'pos');
  const [cameraStatus, setCameraStatus] = useState<'initializing' | 'active' | 'unavailable'>('initializing');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerId = useRef(`mcp-scanner-${Math.random().toString(36).slice(2, 8)}`).current;

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : `${tenant.currency} `;

  const handleCodeDetected = (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    const found = findProductByScannedCode(trimmed, products);
    if (!found) {
      setMatchedProduct(null);
      setScanError(`No product found matching code "${trimmed}".`);
      return;
    }

    setScanError('');
    setMatchedProduct(found);
    setQuantity(1);
    if (autoAdd && mode !== 'inventory') {
      onSelectProduct(found, 1);
    }
  };

  // USB Hardware Barcode Scanner Support
  useUsbBarcodeScanner({
    enabled: true,
    onScan: handleCodeDetected,
  });

  useEffect(() => {
    let mounted = true;
    const html5QrCode = new Html5Qrcode(readerId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 150 } },
        (decodedText) => {
          if (mounted) handleCodeDetected(decodedText);
        },
        () => undefined
      )
      .then(() => {
        if (mounted) setCameraStatus('active');
      })
      .catch(() => {
        if (mounted) setCameraStatus('unavailable');
      });

    return () => {
      mounted = false;
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => undefined);
      }
    };
  }, [readerId]);

  const resolvedTitle =
    title ||
    (mode === 'pos'
      ? 'Scan Product to Add to Sale'
      : mode === 'purchase'
      ? 'Scan Product for Purchase / Stock-In'
      : 'Scan QR Code or Barcode');

  const resolvedActionLabel =
    actionLabel ||
    (mode === 'pos'
      ? 'Add to Cart'
      : mode === 'purchase'
      ? 'Add to Purchase Order'
      : 'Open Product / Adjust Stock');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
    >
      <div className="bg-white dark:bg-slate-900 max-w-2xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#0d6b43] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">{resolvedTitle}</h3>
              <p className="text-xs text-emerald-100 flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Usb className="w-3 h-3" /> USB Scanner Ready
                </span>
                <span>&bull; Camera &amp; Manual Lookup</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Camera Viewfinder */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border-2 border-dashed border-[#0d6b43]/70 h-52 flex items-center justify-center">
            <div id={readerId} className="w-full h-full" />
            {cameraStatus !== 'active' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 bg-slate-950/85 text-slate-300 space-y-1.5 pointer-events-none">
                <QrCode className="w-8 h-8 text-emerald-400" />
                <div className="text-xs font-bold text-white">
                  {cameraStatus === 'initializing'
                    ? 'Starting device camera...'
                    : 'USB Hardware Scanner & Manual Code Entry Ready'}
                </div>
                <div className="text-[11px] text-slate-400 max-w-sm">
                  Point a USB barcode scanner at any product label, or enter a Barcode, QR ID, or SKU below.
                </div>
              </div>
            )}
          </div>

          {/* Manual / USB Focused Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Barcode className="w-4 h-4 text-[#0d6b43]" /> Scan or Enter Barcode / QR Code / SKU
              </label>
              {mode !== 'inventory' && (
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoAdd}
                    onChange={(e) => setAutoAdd(e.target.checked)}
                    className="rounded accent-[#0d6b43]"
                  />
                  Auto-add on scan
                </label>
              )}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && manualCode.trim()) {
                      e.preventDefault();
                      handleCodeDetected(manualCode);
                      setManualCode('');
                    }
                  }}
                  placeholder="Scan barcode, QR payload, or type SKU..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (manualCode.trim()) {
                    handleCodeDetected(manualCode);
                    setManualCode('');
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold cursor-pointer"
              >
                Identify
              </button>
            </div>
          </div>

          {/* Quick Sample Scan Shortcuts */}
          {products.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                Quick Simulate Scan:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {products.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleCodeDetected(p.barcode || p.qrCodeId || p.sku)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    {p.name} ({p.barcode || p.sku})
                  </button>
                ))}
              </div>
            </div>
          )}

          {scanError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {scanError}
            </div>
          )}

          {/* Identified Product Display */}
          {matchedProduct && (
            <div
              data-testid="scanned-product-result"
              className="p-4 rounded-2xl border-2 border-[#0d6b43] bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ProductPhotoThumbnail
                  product={matchedProduct}
                  sizeClass="w-16 h-16"
                  onClick={
                    onPreviewPhoto && matchedProduct.photos?.length
                      ? () => onPreviewPhoto(matchedProduct)
                      : undefined
                  }
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-[#0d6b43] dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Product Identified
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {matchedProduct.name}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    SKU: {matchedProduct.sku} &bull; Barcode: {matchedProduct.barcode}
                  </div>
                  <div className="flex items-center gap-3 text-xs pt-0.5 tabular-nums">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Price: {currencySymbol}{matchedProduct.price.toLocaleString()}
                    </span>
                    <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <Package className="w-3.5 h-3.5 text-[#0d6b43]" />
                      Stock: {matchedProduct.stock} {matchedProduct.unit}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {mode !== 'inventory' && !autoAdd && (
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-16 px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-center tabular-nums"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelectProduct(matchedProduct, quantity);
                    if (mode === 'inventory') {
                      onClose();
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold shadow cursor-pointer"
                >
                  {autoAdd && mode !== 'inventory' ? 'Add +1 More' : resolvedActionLabel}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
