import { useRef, useState } from 'react';
import { BarcodeFormat, Branch, Language, Order, Product, ProductPhotoRef, StockHistoryEntry, Tenant } from '../../types';
import { translations } from '../../i18n/translations';
import { validateProductDraft } from '../../utils/settingsValidation';
import { getBranchDisplayName, resolveProductBranchId } from '../../utils/productBranchAssignment';
import {
  buildProductQrPayload,
  findProductByScannedCode,
  generateUniqueBarcode,
  generateUniqueQrCodeId,
  generateUniqueSku,
  validateUniqueProductIdentifiers,
} from '../../utils/productIdentifiers';
import { useUsbBarcodeScanner } from '../../hooks/useUsbBarcodeScanner';
import { ProductPhotoThumbnail } from '../ProductPhotoThumbnail';
import { ProductPhotoUploader } from '../ProductPhotoUploader';
import { ProductPhotoViewerModal } from '../ProductPhotoViewerModal';
import { ProductBarcodeSvg, ProductQrCodeSvg, downloadSvgAsPng } from '../ProductCodeGraphic';
import { ProductDetailsModal } from '../ProductDetailsModal';
import { LabelMode, LabelPrintingModal } from '../LabelPrintingModal';
import { ProductScannerModal } from '../ProductScannerModal';
import { CsvImportModal, triggerCsvFileDownload } from '../CsvImportModal';
import { MinStockConfigModal } from '../MinStockConfigModal';
import { ProductStockTrendChart } from '../ProductStockTrendChart';
import { generateInventoryCsvTemplate } from '../../utils/inventoryCsv';
import {
  AlertTriangle,
  Barcode,
  Building2,
  Camera,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Package,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';

interface InventoryModuleProps {
  tenant: Tenant;
  branches?: Branch[];
  products: Product[];
  orders?: Order[];
  stockHistory?: StockHistoryEntry[];
  currentBranchId: string;
  language: Language;
  onSaveProduct: (product: Product) => void;
  onBulkSaveProducts?: (products: Product[]) => void;
  onDeleteProduct: (productId: string) => void;
}

const TEN_CATEGORIES = [
  'Food & Groceries',
  'Beverages & Drinks',
  'Electronics & Gadgets',
  'Fashion & Apparel',
  'Hardware & Tools',
  'Health & Pharmacy',
  'Beauty & Cosmetics',
  'Office Supplies',
  'Home & Kitchen',
  'Agriculture & Farm',
];

const COMMON_UNITS = ['Piece', 'Kg', 'Pack', 'Bag', 'Bottle', 'Carton', 'Box', 'Litre'];

const SUPPLIER_SUGGESTIONS = [
  'Kilimanjaro Agro Millers Ltd',
  'Coastal Beverage Bottlers',
  'East Africa Wholesale Distributors',
  'Dar Trade Supply Co.',
];

export function InventoryModule({
  tenant,
  branches = [],
  products,
  orders = [],
  stockHistory = [],
  currentBranchId,
  language,
  onSaveProduct,
  onBulkSaveProducts,
  onDeleteProduct,
}: InventoryModuleProps) {
  const t = translations[language];

  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [draftProductId, setDraftProductId] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(TEN_CATEGORIES[0]);
  const [branchId, setBranchId] = useState(() =>
    resolveProductBranchId({
      currentBranchFilter: currentBranchId,
      branches,
      fallbackBranchId: products[0]?.branchId,
    })
  );
  const [description, setDescription] = useState('');
  const [supplier, setSupplier] = useState('');
  const [price, setPrice] = useState(0);
  const [costPrice, setCostPrice] = useState(0);
  const [stock, setStock] = useState(0);
  const [minStockAlert, setMinStockAlert] = useState(5);
  const [unit, setUnit] = useState('Piece');
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>('EAN13');
  const [barcode, setBarcode] = useState('');
  const [qrCodeId, setQrCodeId] = useState('');
  const [photos, setPhotos] = useState<ProductPhotoRef[]>([]);
  const [formError, setFormError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  // Sub-modals
  const [detailsProductId, setDetailsProductId] = useState<string | null>(null);
  const [photoViewerState, setPhotoViewerState] = useState<{
    productName: string;
    sku?: string;
    photos: ProductPhotoRef[];
    initialIndex: number;
  } | null>(null);
  const [labelPrinterState, setLabelPrinterState] = useState<{
    productId?: string;
    mode: LabelMode;
  } | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [isMinStockConfigOpen, setIsMinStockConfigOpen] = useState(false);
  const [selectedTrendProductId, setSelectedTrendProductId] = useState<string>('');

  const formQrSvgRef = useRef<SVGSVGElement | null>(null);
  const formBarcodeSvgRef = useRef<SVGSVGElement | null>(null);

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : `${tenant.currency} `;

  const branchProducts = products.filter((p) => {
    const matchBranch = currentBranchId === 'all' || p.branchId === currentBranchId;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.qrCodeId || '').toLowerCase().includes(q) ||
      (p.supplier || '').toLowerCase().includes(q);
    return matchBranch && matchSearch;
  });

  const activeDetailsProduct = detailsProductId
    ? products.find((p) => p.id === detailsProductId) || null
    : null;

  // Support USB hardware scanner right in Inventory list when no modal is blocking
  useUsbBarcodeScanner({
    enabled:
      !isModalOpen &&
      !isScannerOpen &&
      !isCsvImportOpen &&
      !isMinStockConfigOpen &&
      !labelPrinterState &&
      !photoViewerState,
    onScan: (code) => {
      const found = findProductByScannedCode(code, products);
      if (found) {
        setDetailsProductId(found.id);
      } else {
        setBannerMessage(`No inventory product matched scanned code "${code}".`);
        setTimeout(() => setBannerMessage(''), 3500);
      }
    },
  });

  const openAddModal = () => {
    const newId = `prod-${Date.now()}`;
    setEditingProduct(null);
    setDraftProductId(newId);
    setName('');
    setSku(generateUniqueSku('PRD', products));
    setCategory(TEN_CATEGORIES[0]);
    setBranchId(
      resolveProductBranchId({
        currentBranchFilter: currentBranchId,
        branches,
        fallbackBranchId: products[0]?.branchId,
      })
    );
    setDescription('');
    setSupplier('');
    setPrice(1000);
    setCostPrice(800);
    setStock(50);
    setMinStockAlert(10);
    setUnit('Piece');
    setBarcodeFormat('EAN13');
    setBarcode(generateUniqueBarcode('EAN13', products, newId));
    setQrCodeId(generateUniqueQrCodeId(newId, products, newId));
    setPhotos([]);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setDetailsProductId(null);
    setEditingProduct(p);
    setDraftProductId(p.id);
    setName(p.name);
    setSku(p.sku);
    setCategory(p.category);
    setBranchId(
      resolveProductBranchId({
        selectedBranchId: p.branchId,
        currentBranchFilter: currentBranchId,
        branches,
        fallbackBranchId: p.branchId,
      })
    );
    setDescription(p.description || '');
    setSupplier(p.supplier || '');
    setPrice(p.price);
    setCostPrice(p.costPrice);
    setStock(p.stock);
    setMinStockAlert(p.minStockAlert);
    setUnit(p.unit);
    const fmt: BarcodeFormat = p.barcodeFormat || 'EAN13';
    setBarcodeFormat(fmt);
    setBarcode(p.barcode || generateUniqueBarcode(fmt, products, p.id, p.sku));
    setQrCodeId(p.qrCodeId || generateUniqueQrCodeId(p.id, products, p.id));
    setPhotos(p.photos || []);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleBarcodeFormatChange = (nextFmt: BarcodeFormat) => {
    setBarcodeFormat(nextFmt);
    setBarcode(generateUniqueBarcode(nextFmt, products, draftProductId, sku || name));
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const basicCheck = validateProductDraft({
      name,
      sku,
      price: Number(price),
      costPrice: Number(costPrice),
      stock: Number(stock),
      minStockAlert: Number(minStockAlert),
    });
    if (!basicCheck.ok) {
      setFormError(basicCheck.error || 'Please check required product fields.');
      return;
    }

    const idCheck = validateUniqueProductIdentifiers(
      {
        id: draftProductId,
        sku,
        barcode,
        barcodeFormat,
        qrCodeId,
      },
      products,
      editingProduct?.id
    );
    if (!idCheck.ok) {
      setFormError(idCheck.error || 'Duplicate SKU, barcode, or QR identifier detected.');
      return;
    }

    const resolvedBranchId = resolveProductBranchId({
      selectedBranchId: branchId,
      currentBranchFilter: currentBranchId,
      branches,
      fallbackBranchId: editingProduct?.branchId || products[0]?.branchId,
    });

    const product: Product = {
      id: editingProduct ? editingProduct.id : draftProductId,
      tenantId: tenant.id,
      branchId: resolvedBranchId,
      name: name.trim(),
      sku: sku.trim().toUpperCase(),
      category: category.trim() || TEN_CATEGORIES[0],
      description: description.trim() || undefined,
      supplier: supplier.trim() || undefined,
      price: Number(price),
      costPrice: Number(costPrice),
      stock: Number(stock),
      minStockAlert: Number(minStockAlert),
      unit: unit.trim() || 'Piece',
      barcode: barcode.trim(),
      barcodeFormat,
      qrCodeId: qrCodeId.trim(),
      photos,
      updatedAt: new Date().toISOString(),
    };

    onSaveProduct(product);
    setFormError('');
    setIsModalOpen(false);
    const assignedBranchName = getBranchDisplayName(resolvedBranchId, branches);
    setBannerMessage(
      editingProduct
        ? `${product.name} updated and assigned to ${assignedBranchName}.`
        : `${product.name} added to ${assignedBranchName} with QR & ${barcodeFormat} barcode.`
    );
    setTimeout(() => setBannerMessage(''), 4000);
  };

  const categoryOptions = Array.from(new Set([...TEN_CATEGORIES, ...(category ? [category] : [])]));

  const draftQrPayload = buildProductQrPayload({
    id: draftProductId || 'NEW',
    qrCodeId: qrCodeId || 'MCP-QR-NEW',
    sku: sku || 'SKU',
    name: name || 'Product',
  });

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
              <Package className="w-5 h-5 mr-2 text-[#0d6b43]" /> {t.inventory}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
              Manage products, real uploaded photos, auto-generated QR &amp; Code 128 / EAN-13 barcodes, and label printing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#0d6b43]" /> Scan Code
            </button>

            <button
              type="button"
              onClick={() => setLabelPrinterState({ mode: 'combined' })}
              className="px-3.5 py-2 rounded-2xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" /> Print Labels
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="bg-[#0d6b43] hover:bg-[#094e31] text-white px-4 py-2 rounded-2xl font-bold text-xs sm:text-sm flex items-center shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 mr-1.5" /> {t.addProduct}
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="relative flex-1 md:max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, SKU, barcode, QR..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0d6b43] text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const csv = generateInventoryCsvTemplate(products);
                triggerCsvFileDownload(csv, 'milecarepos-inventory-template.csv');
                setBannerMessage('Downloaded CSV import template (milecarepos-inventory-template.csv).');
                setTimeout(() => setBannerMessage(''), 4000);
              }}
              className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0d6b43]" /> Download Template
            </button>

            <button
              type="button"
              onClick={() => setIsCsvImportOpen(true)}
              className="px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#0d6b43]" /> Import CSV
            </button>

            <button
              type="button"
              onClick={() => setIsMinStockConfigOpen(true)}
              className="px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" /> Min Stock Levels
            </button>
          </div>
        </div>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-[#0d6b43] dark:text-emerald-300 flex items-center justify-between"
        >
          <span>{bannerMessage}</span>
          <button type="button" onClick={() => setBannerMessage('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[11px]">
              <tr>
                <th className="px-3.5 py-3.5">Product Photo &amp; Details</th>
                <th className="px-2.5 py-3.5">SKU &amp; Codes</th>
                <th className="px-2.5 py-3.5">{t.category} &amp; Branch</th>
                <th className="px-2.5 py-3.5">Price / Cost</th>
                <th className="px-2.5 py-3.5">{t.stock} / Min</th>
                <th className="px-2.5 py-3.5">{t.status}</th>
                <th className="px-3.5 py-3.5 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {branchProducts.map((product) => {
                const isLow = product.stock <= product.minStockAlert;
                const hasPhotos = Boolean(product.photos && product.photos.length > 0);
                const branchLabel = getBranchDisplayName(product.branchId, branches);
                return (
                  <tr
                    key={product.id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition"
                  >
                    <td className="px-3.5 py-3.5">
                      <div className="flex items-center space-x-2.5">
                        <ProductPhotoThumbnail
                          product={product}
                          sizeClass="w-10 h-10"
                          showCountBadge
                          onClick={
                            hasPhotos
                              ? () =>
                                  setPhotoViewerState({
                                    productName: product.name,
                                    sku: product.sku,
                                    photos: product.photos || [],
                                    initialIndex: 0,
                                  })
                              : undefined
                          }
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailsProductId(product.id)}
                            className="font-bold text-slate-900 dark:text-white hover:text-[#0d6b43] dark:hover:text-emerald-400 text-left cursor-pointer leading-snug"
                          >
                            {product.name}
                          </button>
                          <div className="text-[11px] text-slate-500 truncate max-w-[165px]">
                            {product.supplier || 'Standard Supplier'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-2.5 py-3.5 font-mono text-xs space-y-0.5 whitespace-nowrap">
                      <div className="font-bold text-slate-800 dark:text-slate-200">{product.sku}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Barcode className="w-3 h-3 text-[#0d6b43] shrink-0" />
                        {product.barcode}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <QrCode className="w-3 h-3 text-[#0d6b43] shrink-0" />
                        {product.qrCodeId}
                      </div>
                    </td>

                    <td className="px-2.5 py-3.5 space-y-1.5">
                      <span className="inline-block px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/50 text-[#0d6b43] dark:text-emerald-400 rounded-lg text-xs font-semibold whitespace-nowrap">
                        {product.category}
                      </span>
                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1 whitespace-nowrap">
                        <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{branchLabel}</span>
                      </div>
                    </td>

                    <td className="px-2.5 py-3.5 tabular-nums whitespace-nowrap">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {currencySymbol}{product.price.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Cost: {currencySymbol}{product.costPrice.toLocaleString()}
                      </div>
                    </td>

                    <td className="px-2.5 py-3.5 tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {product.stock} {product.unit}
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsMinStockConfigOpen(true)}
                        title={`Configure minimum stock level for ${product.name}`}
                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-[#0d6b43] dark:hover:text-emerald-400 underline decoration-dotted cursor-pointer whitespace-nowrap"
                      >
                        Min: {product.minStockAlert} {product.unit}
                      </button>
                    </td>

                    <td className="px-2.5 py-3.5 whitespace-nowrap">
                      {isLow ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400 whitespace-nowrap">
                          <AlertTriangle className="w-3 h-3 mr-1" /> Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-[#0d6b43] dark:bg-emerald-950/50 dark:text-emerald-400 whitespace-nowrap">
                          Healthy
                        </span>
                      )}
                    </td>

                    <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="View 30-Day Stock Trend"
                          aria-label={`View 30-day stock trend for ${product.name}`}
                          onClick={() => {
                            setSelectedTrendProductId(product.id);
                            const el = document.getElementById('inventory-stock-trends-section');
                            if (el) {
                              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-[#0d6b43] dark:text-emerald-400 transition cursor-pointer"
                        >
                          <TrendingUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="View Details, QR & Barcode"
                          aria-label={`View details for ${product.name}`}
                          onClick={() => setDetailsProductId(product.id)}
                          className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-[#0d6b43] dark:text-emerald-400 transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Print Label"
                          aria-label={`Print label for ${product.name}`}
                          onClick={() =>
                            setLabelPrinterState({ productId: product.id, mode: 'combined' })
                          }
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Edit Product"
                          aria-label={`Edit ${product.name}`}
                          onClick={() => openEditModal(product)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Delete Product"
                          aria-label={`Delete ${product.name}`}
                          onClick={() => onDeleteProduct(product.id)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {branchProducts.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-400">
                    No products found. Click &ldquo;+ Add Product&rdquo; or &ldquo;Import CSV&rdquo; to add items.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 30-Day Historical Stock Level Trends Chart (Recharts) */}
      <ProductStockTrendChart
        products={branchProducts.length > 0 ? branchProducts : products}
        selectedProductId={selectedTrendProductId}
        onSelectProduct={setSelectedTrendProductId}
        stockHistory={stockHistory}
        orders={orders}
      />

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Product' : t.addProduct}
        >
          <div className="bg-white dark:bg-slate-900 max-w-4xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white my-auto max-h-[93vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">
                  {editingProduct ? `Edit Product — ${editingProduct.name}` : t.addProduct}
                </h3>
                <p className="text-xs text-slate-500">
                  Product ID: <span className="font-mono">{draftProductId}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="p-6 overflow-y-auto space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              {/* Row 1: Name & SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Organic Arabica Coffee 500g"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setFormError('');
                    }}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Product SKU *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={sku}
                      onChange={(e) => {
                        setSku(e.target.value.toUpperCase());
                        setFormError('');
                      }}
                      className="flex-1 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => setSku(generateUniqueSku(name || 'SKU', products, editingProduct?.id))}
                      title="Auto-generate unique SKU"
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 hover:bg-slate-200 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Auto
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Category, Assigned Branch, Unit, Supplier */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Product Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="product-branch-select"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Assigned Branch *
                  </label>
                  <select
                    id="product-branch-select"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    {branches.length > 0 ? (
                      branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))
                    ) : (
                      <option value={branchId}>{getBranchDisplayName(branchId, branches)}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Unit of Measurement
                  </label>
                  <input
                    type="text"
                    list="milecarepos-unit-list"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Piece, Kg, Pack..."
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                  <datalist id="milecarepos-unit-list">
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Supplier
                  </label>
                  <input
                    type="text"
                    list="milecarepos-supplier-list"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="Supplier company name"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  />
                  <datalist id="milecarepos-supplier-list">
                    {SUPPLIER_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Row 3: Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Product Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional product specifications, packaging details, or notes..."
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                />
              </div>

              {/* Row 4: Pricing & Stock */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Purchase Price ({tenant.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Selling Price ({tenant.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Available Quantity
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="product-min-stock-level"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Minimum Stock Level
                  </label>
                  <input
                    id="product-min-stock-level"
                    type="number"
                    min={0}
                    required
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Row 5: Real Product Photo Upload System */}
              <ProductPhotoUploader
                productId={draftProductId}
                tenantId={tenant.id}
                photos={photos}
                onChange={setPhotos}
                onPreviewPhoto={(idx) =>
                  setPhotoViewerState({
                    productName: name || 'New Product',
                    sku,
                    photos,
                    initialIndex: idx,
                  })
                }
              />

              {/* Row 6: Auto-Generated QR Code & Barcode Side by Side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Auto QR Code */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-[#0d6b43]" /> Auto-Generated QR Code
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setQrCodeId(generateUniqueQrCodeId(draftProductId, products, editingProduct?.id))
                        }
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-100 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Regenerate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (formQrSvgRef.current) {
                            downloadSvgAsPng(
                              formQrSvgRef.current,
                              `${sku || 'product'}-qr.png`,
                              3,
                              [name || 'Product', `SKU: ${sku}`]
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> PNG
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl p-3 border border-slate-200 flex items-center gap-3 text-slate-900">
                    <ProductQrCodeSvg value={draftQrPayload} size={84} svgRefExternal={formQrSvgRef} />
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-bold truncate">{name || 'Product Name'}</div>
                      <div className="text-[11px] font-mono text-slate-600">SKU: {sku || '---'}</div>
                      <div className="text-[10px] font-mono text-slate-400 break-all">{qrCodeId}</div>
                    </div>
                  </div>
                </div>

                {/* Auto Barcode */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <Barcode className="w-4 h-4 text-[#0d6b43]" /> Auto-Generated Barcode
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleBarcodeFormatChange('EAN13')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          barcodeFormat === 'EAN13'
                            ? 'bg-[#0d6b43] text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        EAN-13
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBarcodeFormatChange('CODE128')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          barcodeFormat === 'CODE128'
                            ? 'bg-[#0d6b43] text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Code 128
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (formBarcodeSvgRef.current) {
                            downloadSvgAsPng(
                              formBarcodeSvgRef.current,
                              `${sku || 'product'}-barcode.png`,
                              3,
                              [`SKU: ${sku} | ${currencySymbol}${Number(price).toLocaleString()}`],
                              [name || 'Product']
                            );
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> PNG
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={barcode}
                      onChange={(e) => {
                        setBarcode(e.target.value);
                        setFormError('');
                      }}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBarcode(
                          generateUniqueBarcode(barcodeFormat, products, editingProduct?.id, sku || name)
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-100 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> New
                    </button>
                  </div>

                  <div className="bg-white rounded-xl p-2.5 border border-slate-200 flex flex-col items-center">
                    <ProductBarcodeSvg
                      value={barcode}
                      format={barcodeFormat}
                      height={42}
                      width={1.35}
                      fontSize={10}
                      className="border-none px-0 py-0"
                      svgRefExternal={formBarcodeSvgRef}
                    />
                    <div className="text-[10px] font-mono text-slate-600 mt-0.5 tabular-nums">
                      {name || 'Product'} &bull; {sku} &bull; {currencySymbol}{Number(price).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white text-sm font-medium cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-sm font-bold shadow transition cursor-pointer active:scale-95"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Details Modal */}
      {activeDetailsProduct && (
        <ProductDetailsModal
          tenant={tenant}
          branches={branches}
          product={activeDetailsProduct}
          allProducts={products}
          onClose={() => setDetailsProductId(null)}
          onEdit={(prod) => openEditModal(prod)}
          onUpdateProduct={onSaveProduct}
          onOpenLabelPrinter={(prod, mode) => {
            setDetailsProductId(null);
            setLabelPrinterState({ productId: prod.id, mode });
          }}
          onPreviewPhotos={(prod, idx) =>
            setPhotoViewerState({
              productName: prod.name,
              sku: prod.sku,
              photos: prod.photos || [],
              initialIndex: idx,
            })
          }
        />
      )}

      {/* Label Printing Studio Modal */}
      {labelPrinterState && (
        <LabelPrintingModal
          tenant={tenant}
          products={products}
          initialProductId={labelPrinterState.productId}
          initialMode={labelPrinterState.mode}
          onClose={() => setLabelPrinterState(null)}
        />
      )}

      {/* Camera / USB Code Scanner Modal */}
      {isScannerOpen && (
        <ProductScannerModal
          tenant={tenant}
          products={products}
          mode="inventory"
          onClose={() => setIsScannerOpen(false)}
          onSelectProduct={(prod) => {
            setDetailsProductId(prod.id);
          }}
          onPreviewPhoto={(prod) =>
            setPhotoViewerState({
              productName: prod.name,
              sku: prod.sku,
              photos: prod.photos || [],
              initialIndex: 0,
            })
          }
        />
      )}

      {/* Large Photo Lightbox Viewer */}
      {photoViewerState && photoViewerState.photos.length > 0 && (
        <ProductPhotoViewerModal
          productName={photoViewerState.productName}
          sku={photoViewerState.sku}
          photos={photoViewerState.photos}
          initialIndex={photoViewerState.initialIndex}
          onClose={() => setPhotoViewerState(null)}
        />
      )}

      {/* Bulk CSV Import Modal */}
      {isCsvImportOpen && (
        <CsvImportModal
          tenant={tenant}
          branches={branches}
          products={products}
          currentBranchId={currentBranchId}
          language={language}
          onClose={() => setIsCsvImportOpen(false)}
          onImportProducts={(batch, summary) => {
            if (onBulkSaveProducts) {
              onBulkSaveProducts(batch);
            } else {
              batch.forEach((item) => onSaveProduct(item));
            }
            setIsCsvImportOpen(false);
            setBannerMessage(
              `CSV import complete: ${summary.created} created, ${summary.updated} updated.`
            );
            setTimeout(() => setBannerMessage(''), 4500);
          }}
        />
      )}

      {/* Minimum Stock Levels Configuration Modal */}
      {isMinStockConfigOpen && (
        <MinStockConfigModal
          products={branchProducts.length > 0 ? branchProducts : products}
          language={language}
          onClose={() => setIsMinStockConfigOpen(false)}
          onSaveThresholds={(updatedProducts) => {
            if (onBulkSaveProducts) {
              onBulkSaveProducts(updatedProducts);
            } else {
              updatedProducts.forEach((item) => onSaveProduct(item));
            }
            setIsMinStockConfigOpen(false);
            setBannerMessage(
              `Updated minimum stock level thresholds for ${updatedProducts.length} product${
                updatedProducts.length === 1 ? '' : 's'
              }.`
            );
            setTimeout(() => setBannerMessage(''), 4500);
          }}
        />
      )}
    </div>
  );
}
