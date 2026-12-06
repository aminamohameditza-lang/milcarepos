import { useState } from 'react';
import { Tenant, Product, CartItem, Order, Customer, PromoCode, Language, ProductPhotoRef } from '../../types';
import { translations } from '../../i18n/translations';
import { validatePromoCodeForSubtotal } from '../../utils/discountApprovals';
import { findProductByScannedCode } from '../../utils/productIdentifiers';
import { useUsbBarcodeScanner } from '../../hooks/useUsbBarcodeScanner';
import { ProductPhotoThumbnail } from '../ProductPhotoThumbnail';
import { ProductPhotoViewerModal } from '../ProductPhotoViewerModal';
import { ProductScannerModal } from '../ProductScannerModal';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  CreditCard,
  Banknote,
  Smartphone,
  Printer,
  Tag,
  Camera,
  Usb,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface PosModuleProps {
  tenant: Tenant;
  products: Product[];
  customers: Customer[];
  promoCodes?: PromoCode[];
  currentBranchId: string;
  language: Language;
  onSaveOrder: (order: Order) => void;
  onPromoRedeemed?: (promo: PromoCode) => void;
  onPrintReceipt: (order: Order) => void;
}

export function PosModule({
  tenant,
  products,
  customers,
  promoCodes = [],
  currentBranchId,
  language,
  onSaveOrder,
  onPromoRedeemed,
  onPrintReceipt,
}: PosModuleProps) {
  const t = translations[language];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'mobile_money' | 'bank_transfer'>('cash');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [orderCompleted, setOrderCompleted] = useState<Order | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [photoViewerState, setPhotoViewerState] = useState<{
    productName: string;
    sku?: string;
    photos: ProductPhotoRef[];
  } | null>(null);

  const currencySymbol = tenant.currency === 'TZS' ? 'TZS ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const branchProducts = products.filter(
    (p) => p.branchId === currentBranchId || !p.branchId
  );

  // Filter products by branch & search (name, SKU, barcode, QR ID)
  const filteredProducts = branchProducts.filter((p) => {
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.qrCodeId || '').toLowerCase().includes(q);
    const matchCat = selectedCategory === 'all' || p.category === selectedCategory;
    return matchSearch && matchCat;
  });

  const categories = ['all', ...Array.from(new Set(branchProducts.map((p) => p.category)))];

  const addToCart = (product: Product, qtyToAdd = 1) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(product.stock, item.quantity + qtyToAdd) }
            : item
        );
      }
      return [...prev, { product, quantity: Math.min(product.stock, qtyToAdd), discount: 0 }];
    });
  };

  const handleScanCodeIntoCart = (code: string) => {
    const found = findProductByScannedCode(code, branchProducts);
    if (!found) {
      setScanNotice(`No product matched scanned code "${code}"`);
      setTimeout(() => setScanNotice(null), 2800);
      return;
    }
    if (found.stock <= 0) {
      setScanNotice(`${found.name} is out of stock.`);
      setTimeout(() => setScanNotice(null), 2800);
      return;
    }
    addToCart(found, 1);
    setScanNotice(`Added ${found.name} to cart (${found.sku})`);
    setTimeout(() => setScanNotice(null), 2500);
  };

  // USB Barcode Scanner integration during POS checkout
  useUsbBarcodeScanner({
    enabled: !isScannerOpen && !orderCompleted && !photoViewerState,
    onScan: handleScanCodeIntoCart,
  });

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return { ...item, quantity: Math.min(item.product.stock, newQty) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  // Calculations
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const promoCheck = appliedPromo
    ? validatePromoCodeForSubtotal(appliedPromo.code, subtotal, promoCodes)
    : null;
  const discountAmount = promoCheck?.valid ? promoCheck.discountAmount : 0;
  const taxableSubtotal = Math.max(0, subtotal - discountAmount);
  const tax = Math.round((taxableSubtotal * tenant.taxRate) / 100);
  const total = taxableSubtotal + tax;

  const handleApplyPromo = () => {
    const res = validatePromoCodeForSubtotal(promoInput, subtotal, promoCodes);
    if (!res.valid || !res.promo) {
      setAppliedPromo(null);
      setPromoFeedback(res.error || 'Invalid promo code');
      return;
    }
    setAppliedPromo(res.promo);
    setPromoFeedback(
      `Applied ${res.promo.code} (-${currencySymbol}${res.discountAmount.toLocaleString()})`
    );
  };

  const handleCheckout = () => {
    if (cart.length === 0) return;

    const customer = customers.find((c) => c.id === selectedCustomerId);

    const newOrder: Order = {
      id: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
      tenantId: tenant.id,
      branchId: currentBranchId,
      customerId: customer?.id,
      customerName: customer?.name || 'Walk-in Customer',
      items: cart.map((item) => ({
        productId: item.product.id,
        productName: item.product.name,
        quantity: item.quantity,
        unitPrice: item.product.price,
        total: item.product.price * item.quantity,
      })),
      subtotal,
      tax,
      discount: discountAmount,
      total,
      paymentMethod,
      paymentStatus: 'paid',
      cashierName: 'Baraka Juma (Active User)',
      createdAt: new Date().toISOString(),
    };

    onSaveOrder(newOrder);
    if (appliedPromo && promoCheck?.valid && onPromoRedeemed) {
      onPromoRedeemed(appliedPromo);
    }
    setOrderCompleted(newOrder);
    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
    setCart([]);
    setAppliedPromo(null);
    setPromoInput('');
    setPromoFeedback(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Product Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        {/* Search, Scan & Category Filter */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, SKU, barcode, or scan with USB scanner + Enter..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    const exact = findProductByScannedCode(searchQuery, branchProducts);
                    if (exact) {
                      e.preventDefault();
                      handleScanCodeIntoCart(searchQuery);
                      setSearchQuery('');
                    }
                  }
                }}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0d6b43] text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#0d6b43] dark:text-emerald-400 text-[11px] font-semibold">
                <Usb className="w-3.5 h-3.5" /> USB Ready
              </span>
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" /> Scan Barcode / QR
              </button>
            </div>
          </div>

          {scanNotice && (
            <div
              role="status"
              className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-[#0d6b43] dark:text-emerald-300"
            >
              {scanNotice}
            </div>
          )}

          <div className="flex items-center space-x-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0d6b43] text-white shadow'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredProducts.map((product) => {
            const hasPhotos = Boolean(product.photos && product.photos.length > 0);
            return (
              <div
                key={product.id}
                onClick={() => product.stock > 0 && addToCart(product)}
                className={`bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-[#0d6b43] transition flex flex-col justify-between cursor-pointer ${
                  product.stock <= 0 ? 'opacity-50 cursor-not-allowed' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <ProductPhotoThumbnail
                      product={product}
                      sizeClass="w-14 h-14"
                      showCountBadge
                      onClick={
                        hasPhotos
                          ? (e) => {
                              e.stopPropagation();
                              setPhotoViewerState({
                                productName: product.name,
                                sku: product.sku,
                                photos: product.photos || [],
                              });
                            }
                          : undefined
                      }
                    />
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded tabular-nums ${
                        product.stock > product.minStockAlert
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                          : 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                      }`}
                    >
                      {product.stock} {product.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold uppercase inline-block mb-1">
                      {product.category}
                    </span>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-2 mb-0.5">
                      {product.name}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {product.sku} &bull; {product.barcode}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-bold text-[#0d6b43] dark:text-emerald-400 text-sm tabular-nums">
                    {currencySymbol}{product.price.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    aria-label={`Add ${product.name} to cart`}
                    className="w-7 h-7 rounded-lg bg-[#0d6b43] hover:bg-[#094e31] text-white flex items-center justify-center shadow"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

          {filteredProducts.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              No products found matching your filter.
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart & Checkout */}
      <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center">
              <ShoppingCart className="w-5 h-5 mr-2 text-[#0d6b43]" /> {t.cart}
            </h2>
            <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-full tabular-nums">
              {cart.reduce((sum, item) => sum + item.quantity, 0)} items
            </span>
          </div>

          {/* Customer Selection */}
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.customer}
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="">Walk-in Customer (General)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          {/* Cart Items List */}
          <div className="space-y-3 max-h-64 overflow-y-auto pr-1 mb-4">
            {cart.map((item) => (
              <div
                key={item.product.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 gap-2"
              >
                <ProductPhotoThumbnail product={item.product} sizeClass="w-10 h-10" showZoomHint={false} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                    {item.product.name}
                  </div>
                  <div className="text-xs text-[#0d6b43] dark:text-emerald-400 font-medium tabular-nums">
                    {currencySymbol}{item.product.price.toLocaleString()} each
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.product.id, -1)}
                    className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-white flex items-center justify-center text-xs cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-sm font-bold text-slate-900 dark:text-white w-5 text-center tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.product.id, 1)}
                    className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-white flex items-center justify-center text-xs cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.product.id)}
                    className="w-6 h-6 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center ml-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}

            {cart.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-sm">
                Cart is empty. Click products or scan a barcode/QR code to add items.
              </div>
            )}
          </div>

          {/* Payment Methods */}
          <div className="mb-4">
            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
              {t.payment}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'cash', label: t.cash, icon: Banknote },
                { id: 'mobile_money', label: t.mobileMoney, icon: Smartphone },
                { id: 'card', label: t.card, icon: CreditCard },
                { id: 'bank_transfer', label: t.bankTransfer, icon: CheckCircle2 },
              ].map((pm) => {
                const Icon = pm.icon;
                const isSelected = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id as any)}
                    className={`p-2.5 rounded-xl border text-xs font-medium flex items-center space-x-2 transition cursor-pointer ${
                      isSelected
                        ? 'border-[#0d6b43] bg-emerald-50/50 dark:bg-emerald-950/40 text-[#0d6b43] dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate">{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Promo Code & Totals */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2.5">
          {promoCodes.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (e.g. MILE10)"
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono uppercase focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {promoFeedback && (
                <div
                  className={`text-[11px] font-semibold ${
                    appliedPromo
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {promoFeedback}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>{t.subtotal}</span>
            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
              {currencySymbol}{subtotal.toLocaleString()}
            </span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-sm text-emerald-600 dark:text-emerald-400">
              <span>Promo ({appliedPromo?.code})</span>
              <span className="font-semibold tabular-nums">
                -{currencySymbol}{discountAmount.toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>
              {t.tax} ({tenant.taxRate}%)
            </span>
            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
              {currencySymbol}{tax.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-100 dark:border-slate-800">
            <span>{t.total}</span>
            <span className="text-[#0d6b43] dark:text-emerald-400 text-lg tabular-nums">
              {currencySymbol}{total.toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCheckout}
            disabled={cart.length === 0}
            className={`w-full mt-3 py-3 rounded-xl font-bold text-white shadow-lg transition cursor-pointer ${
              cart.length > 0
                ? 'bg-[#0d6b43] hover:bg-[#094e31] shadow-[#0d6b43]/30'
                : 'bg-slate-300 dark:bg-slate-800 cursor-not-allowed'
            }`}
          >
            {t.completeSale}
          </button>
        </div>
      </div>

      {/* Completed Order Receipt Modal */}
      {orderCompleted && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 bg-emerald-100 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold">{t.completeSale} Success!</h3>
              <p className="text-xs text-slate-400 font-mono">Order ID: {orderCompleted.id}</p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">{t.customer}:</span>
                <span className="font-semibold">{orderCompleted.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.payment}:</span>
                <span className="font-semibold uppercase">
                  {orderCompleted.paymentMethod.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{t.total}:</span>
                <span className="font-bold text-[#0d6b43] dark:text-emerald-400 tabular-nums">
                  {currencySymbol}{orderCompleted.total.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                type="button"
                onClick={() => {
                  onPrintReceipt(orderCompleted);
                  setOrderCompleted(null);
                }}
                className="flex-1 bg-[#0d6b43] hover:bg-[#094e31] text-white py-2.5 rounded-xl font-medium text-sm flex items-center justify-center shadow transition cursor-pointer"
              >
                <Printer className="w-4 h-4 mr-2" /> {t.printReceipt}
              </button>
              <button
                type="button"
                onClick={() => setOrderCompleted(null)}
                className="flex-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-white py-2.5 rounded-xl font-medium text-sm transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POS Barcode & QR Scanner Modal */}
      {isScannerOpen && (
        <ProductScannerModal
          tenant={tenant}
          products={branchProducts}
          mode="pos"
          onClose={() => setIsScannerOpen(false)}
          onSelectProduct={(prod, qty = 1) => {
            addToCart(prod, qty);
            setScanNotice(`Added ${qty}x ${prod.name} to cart`);
            setTimeout(() => setScanNotice(null), 2500);
          }}
          onPreviewPhoto={(prod) =>
            setPhotoViewerState({
              productName: prod.name,
              sku: prod.sku,
              photos: prod.photos || [],
            })
          }
        />
      )}

      {/* Large Photo Lightbox */}
      {photoViewerState && photoViewerState.photos.length > 0 && (
        <ProductPhotoViewerModal
          productName={photoViewerState.productName}
          sku={photoViewerState.sku}
          photos={photoViewerState.photos}
          onClose={() => setPhotoViewerState(null)}
        />
      )}
    </div>
  );
}
