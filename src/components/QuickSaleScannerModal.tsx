import { useState, useEffect, useRef } from 'react';
import { Tenant, Product, CartItem, Order, Customer, Language } from '../types';
import { translations } from '../i18n/translations';
import { findProductByScannedCode } from '../utils/productIdentifiers';
import { useUsbBarcodeScanner } from '../hooks/useUsbBarcodeScanner';
import { ProductPhotoThumbnail } from './ProductPhotoThumbnail';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  Camera, 
  X, 
  Barcode, 
  ShoppingCart, 
  Plus, 
  Minus, 
  Trash2, 
  CheckCircle2, 
  Smartphone, 
  CreditCard, 
  Banknote, 
  Printer
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface QuickSaleScannerModalProps {
  tenant: Tenant;
  products: Product[];
  customers: Customer[];
  currentBranchId: string;
  language: Language;
  onClose: () => void;
  onSaveOrder: (order: Order) => void;
  onPrintReceipt: (order: Order) => void;
}

export function QuickSaleScannerModal({
  tenant,
  products,
  customers,
  currentBranchId,
  language,
  onClose,
  onSaveOrder,
  onPrintReceipt,
}: QuickSaleScannerModalProps) {
  const t = translations[language];

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'mobile_money' | 'bank_transfer'>('mobile_money');
  const [scanningActive, setScanningActive] = useState(true);
  const [scannedNotification, setScannedNotification] = useState<string | null>(null);
  const [lastScannedProduct, setLastScannedProduct] = useState<Product | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [manualInput, setManualInput] = useState('');

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  // Branch products
  const branchProducts = products.filter(p => p.branchId === currentBranchId || !p.branchId);

  useEffect(() => {
    let html5QrCode: Html5Qrcode | null = null;

    if (scanningActive && !completedOrder) {
      try {
        html5QrCode = new Html5Qrcode("reader");
        scannerRef.current = html5QrCode;

        html5QrCode.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 150 } },
          (decodedText) => {
            handleScannedCode(decodedText);
          },
          () => {
            // Scanning frame error or no qr found yet
          }
        ).catch(err => {
          console.warn("Camera start warning:", err);
        });
      } catch (e) {
        console.warn("Scanner initialization error:", e);
      }
    }

    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [scanningActive, completedOrder]);

  const handleScannedCode = (code: string) => {
    const found = findProductByScannedCode(code, branchProducts);
    if (found) {
      addToCart(found);
      setLastScannedProduct(found);
      setScannedNotification(`Scanned: ${found.name} (Stock: ${found.stock} ${found.unit})`);
      setTimeout(() => setScannedNotification(null), 2800);
    } else {
      setScannedNotification(`Product not found for code: ${code}`);
      setTimeout(() => setScannedNotification(null), 2500);
    }
  };

  useUsbBarcodeScanner({
    enabled: !completedOrder,
    onScan: handleScannedCode,
  });

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id);
      if (existing) {
        return prev.map(item => 
          item.product.id === product.id 
            ? { ...item, quantity: Math.min(product.stock, item.quantity + 1) }
            : item
        );
      }
      return [...prev, { product, quantity: 1, discount: 0 }];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.product.id === productId) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) return null;
        return { ...item, quantity: Math.min(item.product.stock, newQty) };
      }
      return item;
    }).filter(Boolean) as CartItem[]);
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.product.id !== productId));
  };

  const subtotal = cart.reduce((sum, item) => sum + (item.product.price * item.quantity), 0);
  const tax = (subtotal * tenant.taxRate) / 100;
  const total = subtotal + tax;

  const handleCompleteSale = () => {
    if (cart.length === 0) return;

    if (scannerRef.current && scannerRef.current.isScanning) {
      scannerRef.current.stop().catch(() => {});
    }

    const customer = customers.find(c => c.id === selectedCustomerId);

    const newOrder: Order = {
      id: `QS-${Math.floor(100000 + Math.random() * 900000)}`,
      tenantId: tenant.id,
      branchId: currentBranchId,
      customerId: customer?.id,
      customerName: customer?.name || 'Quick Sale Walk-in',
      items: cart.map(item => ({
        productId: item.product.id,
        productName: item.product.name,
        quantity: item.quantity,
        unitPrice: item.product.price,
        total: item.product.price * item.quantity,
      })),
      subtotal,
      tax,
      discount: 0,
      total,
      paymentMethod,
      paymentStatus: 'paid',
      cashierName: 'AMINA MOHAMEDI',
      createdAt: new Date().toISOString(),
    };

    onSaveOrder(newOrder);
    setCompletedOrder(newOrder);
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 max-w-4xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Top Header */}
        <div className="bg-[#0d6b43] text-white p-4 sm:p-5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
              <Camera className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold">Quick Sale Camera Barcode & QR Scanner</h2>
              <p className="text-xs text-emerald-100">Scan product barcodes continuously or use manual search below</p>
            </div>
          </div>
          <button 
            onClick={() => {
              if (scannerRef.current && scannerRef.current.isScanning) {
                scannerRef.current.stop().catch(() => {});
              }
              onClose();
            }}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition text-white"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {completedOrder ? (
          /* Success Receipt View */
          <div className="p-8 text-center space-y-6 my-auto">
            <div className="w-16 h-16 bg-emerald-100 text-[#0d6b43] rounded-full flex items-center justify-center mx-auto shadow-lg">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div>
              <h3 className="text-2xl font-black">Quick Sale Completed Successfully!</h3>
              <p className="text-sm text-slate-400">Order ID: {completedOrder.id}</p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl max-w-sm mx-auto space-y-2 text-sm text-left">
              <div className="flex justify-between">
                <span className="text-slate-400">Customer:</span>
                <span className="font-semibold">{completedOrder.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Payment:</span>
                <span className="font-semibold uppercase">{completedOrder.paymentMethod.replace('_', ' ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Total:</span>
                <span className="font-bold text-[#0d6b43]">{currencySymbol}{completedOrder.total.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex justify-center space-x-3">
              <button
                onClick={() => onPrintReceipt(completedOrder)}
                className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-6 py-3 rounded-2xl font-bold text-sm flex items-center shadow-lg transition"
              >
                <Printer className="w-4 h-4 mr-2" /> Print Receipt
              </button>
              <button
                onClick={onClose}
                className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white px-6 py-3 rounded-2xl font-bold text-sm"
              >
                Close Scanner
              </button>
            </div>
          </div>
        ) : (
          /* Scanner & Cart Grid */
          <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-y-auto">
            
            {/* Left: Camera Viewfinder & Manual Input */}
            <div className="lg:col-span-6 p-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase text-slate-400 flex items-center">
                    <Barcode className="w-4 h-4 mr-1 text-[#0d6b43]" /> Live Rear Camera Scanner
                  </span>
                  {scannedNotification && (
                    <span className="text-xs bg-emerald-100 text-[#0d6b43] px-2.5 py-0.5 rounded-full font-bold animate-bounce">
                      {scannedNotification}
                    </span>
                  )}
                </div>

                {/* Camera Viewfinder container */}
                <div id="reader" className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden bg-slate-950 border-2 border-dashed border-[#0d6b43] flex items-center justify-center relative">
                  {!scanningActive && (
                    <div className="text-center text-slate-400 p-4">
                      Camera paused. Click below to resume.
                    </div>
                  )}
                </div>
              </div>

              {/* Instant Test Scan Buttons for Preview Testing */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold text-slate-400 uppercase">1-Click Quick Test Scans:</div>
                <div className="flex flex-wrap gap-2">
                  {branchProducts.slice(0, 4).map(p => (
                    <button
                      key={p.id}
                      onClick={() => handleScannedCode(p.barcode || p.sku)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-[#0d6b43] dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800 transition cursor-pointer"
                    >
                      Scan {p.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Manual Barcode / SKU Input Backup */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-semibold text-slate-500">Manual Barcode / SKU Search</label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="Enter barcode or SKU..."
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && manualInput) {
                        handleScannedCode(manualInput);
                        setManualInput('');
                      }
                    }}
                    className="flex-1 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                  <button
                    onClick={() => {
                      if (manualInput) {
                        handleScannedCode(manualInput);
                        setManualInput('');
                      }
                    }}
                    className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 rounded-xl font-bold text-sm"
                  >
                    Add
                  </button>
                </div>
              </div>

            </div>

            {/* Right: Quick Sale Cart & Checkout */}
            <div className="lg:col-span-6 p-5 flex flex-col justify-between space-y-4 bg-slate-50/50 dark:bg-slate-900/50">
              
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
                  <h3 className="font-bold text-base flex items-center">
                    <ShoppingCart className="w-5 h-5 mr-2 text-[#0d6b43]" /> Quick Sale Cart
                  </h3>
                  <span className="text-xs font-bold px-2.5 py-1 bg-emerald-100 text-[#0d6b43] rounded-full">
                    {cart.reduce((sum, item) => sum + item.quantity, 0)} items
                  </span>
                </div>

                {/* Customer Selector */}
                <div className="mb-3">
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <option value="">Walk-in Quick Customer</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                    ))}
                  </select>
                </div>

                {/* Last Scanned Preview */}
                {lastScannedProduct && (
                  <div className="mb-3 p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3">
                    <ProductPhotoThumbnail product={lastScannedProduct} sizeClass="w-10 h-10" showZoomHint={false} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{lastScannedProduct.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {lastScannedProduct.sku} &bull; Stock: {lastScannedProduct.stock} {lastScannedProduct.unit}
                      </div>
                    </div>
                  </div>
                )}

                {/* Cart Items */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 mb-3">
                  {cart.map(item => (
                    <div key={item.product.id} className="flex items-center justify-between p-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm gap-2">
                      <ProductPhotoThumbnail product={item.product} sizeClass="w-9 h-9" showZoomHint={false} />
                      <div className="flex-1 min-w-0 mr-2">
                        <div className="font-bold text-sm truncate">{item.product.name}</div>
                        <div className="text-xs text-[#0d6b43] font-semibold tabular-nums">
                          {currencySymbol}{item.product.price.toLocaleString()} each
                        </div>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => updateQuantity(item.product.id, -1)}
                          className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-xs font-bold"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-sm font-bold w-5 text-center">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.product.id, 1)}
                          className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-xs font-bold"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => removeFromCart(item.product.id)}
                          className="w-6 h-6 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center ml-1"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {cart.length === 0 && (
                    <div className="text-center py-10 text-slate-400 text-sm">
                      Scan product barcodes or QR codes using the camera, USB scanner, or 1-click test buttons.
                    </div>
                  )}
                </div>

                {/* Payment Methods */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-500">Payment Method</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'mobile_money', label: 'M-Pesa / Tigo', icon: Smartphone },
                      { id: 'cash', label: 'Cash', icon: Banknote },
                      { id: 'card', label: 'Card / Bank', icon: CreditCard }
                    ].map(pm => {
                      const Icon = pm.icon;
                      const isSelected = paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          onClick={() => setPaymentMethod(pm.id as any)}
                          className={`p-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center space-y-1 transition cursor-pointer ${
                            isSelected 
                              ? 'border-[#0d6b43] bg-emerald-50 dark:bg-emerald-950/40 text-[#0d6b43] dark:text-emerald-300' 
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="truncate">{pm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Totals & Complete Sale Button */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Subtotal</span>
                  <span className="font-semibold">{currencySymbol}{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Tax ({tenant.taxRate}%)</span>
                  <span className="font-semibold">{currencySymbol}{tax.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm font-black pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>Grand Total</span>
                  <span className="text-[#0d6b43] dark:text-emerald-400 text-base">{currencySymbol}{total.toLocaleString()}</span>
                </div>

                <button
                  onClick={handleCompleteSale}
                  disabled={cart.length === 0}
                  className={`w-full py-3.5 rounded-2xl font-bold text-white shadow-xl transition cursor-pointer ${
                    cart.length > 0 
                      ? 'bg-[#0d6b43] hover:bg-[#094e31] shadow-[#0d6b43]/30' 
                      : 'bg-slate-300 dark:bg-slate-800 cursor-not-allowed'
                  }`}
                >
                  Complete Quick Sale
                </button>
              </div>

            </div>

          </div>
        )}

      </div>
    </div>
  );
}
