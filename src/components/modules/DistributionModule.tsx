import { useState } from 'react';
import { Tenant, Language, Product } from '../../types';
import { translations } from '../../i18n/translations';
import { findProductByScannedCode } from '../../utils/productIdentifiers';
import { useUsbBarcodeScanner } from '../../hooks/useUsbBarcodeScanner';
import { ProductPhotoThumbnail } from '../ProductPhotoThumbnail';
import { ProductScannerModal } from '../ProductScannerModal';
import {
  Truck,
  Plus,
  MapPin,
  Phone,
  Users,
  Mail,
  Building,
  Camera,
  PackagePlus,
  Trash2,
  CheckCircle2,
  Barcode,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface DistributionModuleProps {
  tenant: Tenant;
  language: Language;
  products?: Product[];
  onSaveProduct?: (product: Product) => void;
}

interface Shipment {
  id: string;
  destination: string;
  driverName: string;
  phone: string;
  status: 'dispatched' | 'in_transit' | 'delivered';
  itemsSummary: string;
  amount: number;
}

interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  suppliedCategory: string;
  outstandingOrders: number;
}

interface PurchaseLine {
  product: Product;
  quantity: number;
  unitCost: number;
}

export function DistributionModule({
  tenant,
  language,
  products = [],
  onSaveProduct,
}: DistributionModuleProps) {
  const t = translations[language];

  const [activeSubTab, setActiveSubTab] = useState<'shipments' | 'suppliers' | 'purchases'>('shipments');

  const [shipments, setShipments] = useState<Shipment[]>([
    { id: 'SHP-501', destination: 'Mbezi Beach Store #2', driverName: 'Hassan Mohamed', phone: '+255 713 888 999', status: 'in_transit', itemsSummary: 'Mchele (20 bags), Sukari (10 bags)', amount: 330000 },
    { id: 'SHP-502', destination: 'Kariakoo Wholesale Hub', driverName: 'Emmanuel Joseph', phone: '+255 714 555 666', status: 'delivered', itemsSummary: 'Cooking oil (15 cartons)', amount: 277500 }
  ]);

  const [suppliers, setSuppliers] = useState<Supplier[]>([
    { id: 'SUP-01', name: 'Kilimanjaro Agro Millers Ltd', contactPerson: 'Baraka Mussa', phone: '+255 754 111 222', email: 'supply@kilimanjaroagro.co.tz', address: 'Industrial Area, Plot 45, Arusha', suppliedCategory: 'Food & Groceries', outstandingOrders: 3 },
    { id: 'SUP-02', name: 'Coastal Beverage Bottlers', contactPerson: 'Aisha Juma', phone: '+255 715 333 444', email: 'orders@coastalbeverages.co.tz', address: 'Nyerere Road, Dar es Salaam', suppliedCategory: 'Beverages & Drinks', outstandingOrders: 1 }
  ]);

  // Purchase / Stock-In state
  const [purchaseSupplier, setPurchaseSupplier] = useState(suppliers[0].name);
  const [purchaseScanCode, setPurchaseScanCode] = useState('');
  const [purchaseLines, setPurchaseLines] = useState<PurchaseLine[]>([]);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [isPurchaseScannerOpen, setIsPurchaseScannerOpen] = useState(false);

  const [isShipmentModalOpen, setIsShipmentModalOpen] = useState(false);
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);

  // Shipment form
  const [destination, setDestination] = useState('');
  const [driverName, setDriverName] = useState('');
  const [phone, setPhone] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [amount, setAmount] = useState(100000);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supCategory, setSupCategory] = useState('Food & Groceries');

  const currencySymbol = tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const addPurchaseLine = (prod: Product, qty = 1) => {
    setPurchaseLines((prev) => {
      const existing = prev.find((l) => l.product.id === prod.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === prod.id ? { ...l, quantity: l.quantity + qty } : l
        );
      }
      return [...prev, { product: prod, quantity: qty, unitCost: prod.costPrice }];
    });
    setPurchaseNotice(`Added ${prod.name} to purchase receiving list`);
    setTimeout(() => setPurchaseNotice(null), 2500);
  };

  const handlePurchaseCodeScan = (code: string) => {
    const found = findProductByScannedCode(code, products);
    if (!found) {
      setPurchaseNotice(`No product matched barcode/QR "${code}"`);
      setTimeout(() => setPurchaseNotice(null), 2500);
      return;
    }
    addPurchaseLine(found, 1);
  };

  useUsbBarcodeScanner({
    enabled: activeSubTab === 'purchases' && !isPurchaseScannerOpen,
    onScan: handlePurchaseCodeScan,
  });

  const handleReceivePurchaseStock = () => {
    if (!onSaveProduct || purchaseLines.length === 0) return;
    let totalUnits = 0;
    for (const line of purchaseLines) {
      const latest = products.find((p) => p.id === line.product.id) || line.product;
      onSaveProduct({
        ...latest,
        stock: latest.stock + line.quantity,
        costPrice: line.unitCost,
        supplier: purchaseSupplier || latest.supplier,
        updatedAt: new Date().toISOString(),
      });
      totalUnits += line.quantity;
    }
    confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
    setPurchaseNotice(
      `Received ${totalUnits} units from ${purchaseSupplier} into live inventory!`
    );
    setPurchaseLines([]);
    setTimeout(() => setPurchaseNotice(null), 4000);
  };

  const handleShipmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination || !driverName) return;

    const newShipment: Shipment = {
      id: `SHP-${Math.floor(100 + Math.random() * 900)}`,
      destination,
      driverName,
      phone: phone || '+255 700 111 222',
      status: 'dispatched',
      itemsSummary: itemsSummary || 'Standard stock transfer',
      amount: Number(amount)
    };

    setShipments([newShipment, ...shipments]);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    setIsShipmentModalOpen(false);
    setDestination('');
    setDriverName('');
    setPhone('');
    setItemsSummary('');
  };

  const handleSupplierSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName || !supContact) return;

    const newSup: Supplier = {
      id: `SUP-${Math.floor(10 + Math.random() * 90)}`,
      name: supName,
      contactPerson: supContact,
      phone: supPhone || '+255 700 000 000',
      email: supEmail || 'info@supplier.com',
      address: supAddress || 'Dar es Salaam, Tanzania',
      suppliedCategory: supCategory,
      outstandingOrders: 0
    };

    setSuppliers([newSup, ...suppliers]);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
    setIsSupplierModalOpen(false);
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupEmail('');
    setSupAddress('');
  };

  const updateStatus = (id: string, status: 'dispatched' | 'in_transit' | 'delivered') => {
    setShipments(shipments.map(s => s.id === id ? { ...s, status } : s));
  };

  const purchaseTotal = purchaseLines.reduce(
    (sum, line) => sum + line.quantity * line.unitCost,
    0
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <Truck className="w-5 h-5 mr-2 text-[#0d6b43]" /> Distribution, Purchases &amp; Suppliers
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Manage logistics, scan barcodes/QR to receive supplier stock purchases, and coordinate vendors.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          {activeSubTab === 'shipments' ? (
            <button
              onClick={() => setIsShipmentModalOpen(true)}
              className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1.5" /> Dispatch Shipment
            </button>
          ) : activeSubTab === 'suppliers' ? (
            <button
              onClick={() => setIsSupplierModalOpen(true)}
              className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Supplier Vendor
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsPurchaseScannerOpen(true)}
              className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
            >
              <Camera className="w-4 h-4 mr-1.5" /> Scan Barcode / QR
            </button>
          )}
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveSubTab('shipments')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition cursor-pointer ${
            activeSubTab === 'shipments'
              ? 'bg-[#0d6b43] text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Shipments &amp; Logistics ({shipments.length})
        </button>
        <button
          onClick={() => setActiveSubTab('purchases')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'purchases'
              ? 'bg-[#0d6b43] text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <PackagePlus className="w-4 h-4" /> Purchases &amp; Stock-In ({purchaseLines.length})
        </button>
        <button
          onClick={() => setActiveSubTab('suppliers')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition cursor-pointer ${
            activeSubTab === 'suppliers'
              ? 'bg-[#0d6b43] text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Suppliers &amp; Vendors ({suppliers.length})
        </button>
      </div>

      {activeSubTab === 'shipments' ? (
        /* Shipments Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shipments.map(s => (
            <div key={s.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-mono font-bold text-slate-400">{s.id}</span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                    s.status === 'delivered'
                      ? 'bg-emerald-50 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-400'
                      : s.status === 'in_transit'
                      ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
                      : 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                  }`}>
                    {s.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="flex items-center space-x-2 font-bold text-base text-slate-900 dark:text-white mb-2">
                  <MapPin className="w-4 h-4 text-[#0d6b43]" />
                  <span>{s.destination}</span>
                </div>

                <p className="text-xs text-slate-500 mb-3">{s.itemsSummary}</p>

                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl space-y-1 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Driver:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{s.driverName}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Phone:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{s.phone}</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <span className="font-black text-sm text-[#0d6b43] dark:text-emerald-400 tabular-nums">
                  COD: {currencySymbol}{s.amount.toLocaleString()}
                </span>
                <div className="flex space-x-2">
                  {s.status !== 'delivered' && (
                    <button
                      onClick={() => updateStatus(s.id, 'delivered')}
                      className="bg-emerald-50 text-[#0d6b43] hover:bg-emerald-100 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : activeSubTab === 'purchases' ? (
        /* Purchase Order & Barcode/QR Stock-In Workspace */
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Receiving Supplier
              </label>
              <select
                value={purchaseSupplier}
                onChange={(e) => setPurchaseSupplier(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.name}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1.5">
                <Barcode className="w-3.5 h-3.5 text-[#0d6b43]" />
                Scan Product Barcode / QR Code (USB or Manual)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={purchaseScanCode}
                  onChange={(e) => setPurchaseScanCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && purchaseScanCode.trim()) {
                      e.preventDefault();
                      handlePurchaseCodeScan(purchaseScanCode);
                      setPurchaseScanCode('');
                    }
                  }}
                  placeholder="Scan barcode, QR payload, or enter SKU..."
                  className="flex-1 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (purchaseScanCode.trim()) {
                      handlePurchaseCodeScan(purchaseScanCode);
                      setPurchaseScanCode('');
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold cursor-pointer"
                >
                  Add Item
                </button>
              </div>
            </div>
          </div>

          {purchaseNotice && (
            <div role="status" className="px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-[#0d6b43] dark:text-emerald-300">
              {purchaseNotice}
            </div>
          )}

          {/* Quick Pick Products */}
          {products.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase text-slate-400">Quick Add Product:</span>
              {products.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addPurchaseLine(p, 5)}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  +5 {p.name}
                </button>
              ))}
            </div>
          )}

          {/* Receiving List Table */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-[11px] uppercase">
                <tr>
                  <th className="p-3.5">Product</th>
                  <th className="p-3.5">Current Stock</th>
                  <th className="p-3.5">Receiving Qty</th>
                  <th className="p-3.5">Unit Cost ({tenant.currency})</th>
                  <th className="p-3.5">Line Total</th>
                  <th className="p-3.5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchaseLines.map((line) => (
                  <tr key={line.product.id}>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <ProductPhotoThumbnail product={line.product} sizeClass="w-9 h-9" showZoomHint={false} />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{line.product.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {line.product.sku} &bull; {line.product.barcode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 tabular-nums text-slate-500">
                      {line.product.stock} {line.product.unit}
                    </td>
                    <td className="p-3.5">
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value));
                          setPurchaseLines((prev) =>
                            prev.map((l) =>
                              l.product.id === line.product.id ? { ...l, quantity: qty } : l
                            )
                          );
                        }}
                        className="w-20 p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums"
                      />
                    </td>
                    <td className="p-3.5">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={line.unitCost}
                        onChange={(e) => {
                          const cost = Math.max(0, Number(e.target.value));
                          setPurchaseLines((prev) =>
                            prev.map((l) =>
                              l.product.id === line.product.id ? { ...l, unitCost: cost } : l
                            )
                          );
                        }}
                        className="w-28 p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums"
                      />
                    </td>
                    <td className="p-3.5 font-bold tabular-nums">
                      {currencySymbol}{(line.quantity * line.unitCost).toLocaleString()}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPurchaseLines((prev) =>
                            prev.filter((l) => l.product.id !== line.product.id)
                          )
                        }
                        className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}

                {purchaseLines.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-slate-400 text-sm">
                      Scan a product barcode/QR code or click &ldquo;Scan Barcode / QR&rdquo; above to add stock to this purchase receipt.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="text-sm font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              Purchase Total: <span className="text-lg text-[#0d6b43] dark:text-emerald-400">{currencySymbol}{purchaseTotal.toLocaleString()}</span>
            </div>
            <button
              type="button"
              disabled={purchaseLines.length === 0 || !onSaveProduct}
              onClick={handleReceivePurchaseStock}
              className="px-5 py-3 rounded-2xl bg-[#0d6b43] hover:bg-[#094e31] disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2 shadow cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" /> Receive Stock to Inventory
            </button>
          </div>
        </div>
      ) : (
        /* Suppliers Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map(sup => (
            <div key={sup.id} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-lg text-xs font-bold uppercase">
                    {sup.suppliedCategory}
                  </span>
                  <span className="text-xs font-bold text-slate-400">{sup.id}</span>
                </div>

                <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-2">{sup.name}</h3>

                <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center">
                    <Users className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> Contact: {sup.contactPerson}
                  </div>
                  <div className="flex items-center">
                    <Phone className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> {sup.phone}
                  </div>
                  <div className="flex items-center">
                    <Mail className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> {sup.email}
                  </div>
                  <div className="flex items-center">
                    <Building className="w-3.5 h-3.5 mr-2 text-[#0d6b43]" /> Address: {sup.address}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs">
                <span className="text-slate-400">Outstanding POs:</span>
                <span className="font-bold text-[#0d6b43] dark:text-emerald-400">{sup.outstandingOrders} Orders</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Purchase Scanner Modal */}
      {isPurchaseScannerOpen && (
        <ProductScannerModal
          tenant={tenant}
          products={products}
          mode="purchase"
          onClose={() => setIsPurchaseScannerOpen(false)}
          onSelectProduct={(prod, qty = 1) => addPurchaseLine(prod, qty)}
        />
      )}

      {/* Dispatch Shipment Modal */}
      {isShipmentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Dispatch New Shipment</h3>

            <form onSubmit={handleShipmentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Destination Branch / Client</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mbezi Branch Store"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Driver Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Hassan Mohamed"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Phone Number</label>
                  <input
                    type="text"
                    required
                    placeholder="+255 713 000 000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Items Summary</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5x Mchele, 2x Sukari"
                  value={itemsSummary}
                  onChange={(e) => setItemsSummary(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">COD Amount ({tenant.currency})</label>
                <input
                  type="number"
                  required
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsShipmentModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow"
                >
                  Dispatch Shipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Supplier Modal */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
            <h3 className="text-xl font-bold">Add Supplier Vendor</h3>

            <form onSubmit={handleSupplierSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Supplier / Company Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Serengeti Millers Ltd"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Contact Person</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Baraka Mussa"
                  value={supContact}
                  onChange={(e) => setSupContact(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    placeholder="+255 700 000 000"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Category</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Food & Groceries"
                    value={supCategory}
                    onChange={(e) => setSupCategory(e.target.value)}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="supply@serenamillers.co.tz"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Physical Address</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Industrial Area, Plot 12, Dar es Salaam"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
