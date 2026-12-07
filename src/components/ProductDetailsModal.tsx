import { useRef, useState } from 'react';
import { Branch, Product, Tenant } from '../types';
import { assignProductToBranch, getBranchDisplayName } from '../utils/productBranchAssignment';
import { buildProductQrPayload, generateUniqueQrCodeId } from '../utils/productIdentifiers';
import { ProductPhotoThumbnail, useProductPhotoGallery } from './ProductPhotoThumbnail';
import {
  ProductQrCodeSvg,
  ProductBarcodeSvg,
  downloadSvgAsPng,
} from './ProductCodeGraphic';
import {
  Barcode,
  Building2,
  Download,
  Edit3,
  Package,
  Printer,
  QrCode,
  RefreshCw,
  Tag,
  Truck,
  X,
} from 'lucide-react';

interface ProductDetailsModalProps {
  tenant: Tenant;
  branches?: Branch[];
  product: Product;
  allProducts: Product[];
  onClose: () => void;
  onEdit: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onOpenLabelPrinter: (product: Product, mode: 'qr' | 'barcode' | 'combined') => void;
  onPreviewPhotos: (product: Product, index: number) => void;
}

export function ProductDetailsModal({
  tenant,
  branches = [],
  product,
  allProducts,
  onClose,
  onEdit,
  onUpdateProduct,
  onOpenLabelPrinter,
  onPreviewPhotos,
}: ProductDetailsModalProps) {
  const qrSvgRef = useRef<SVGSVGElement | null>(null);
  const barcodeSvgRef = useRef<SVGSVGElement | null>(null);
  const [regeneratedBanner, setRegeneratedBanner] = useState(false);

  const photos = product.photos || [];
  const urlMap = useProductPhotoGallery(photos);

  const currencySymbol =
    tenant.currency === 'TZS' ? 'TSh ' : tenant.currency === 'KES' ? 'KES ' : `${tenant.currency} `;

  const qrPayload = buildProductQrPayload(product);
  const marginPercent =
    product.price > 0
      ? Math.round(((product.price - product.costPrice) / product.price) * 100)
      : 0;

  const handleRegenerateQr = () => {
    const nextQrId = generateUniqueQrCodeId(product.id, allProducts, product.id);
    onUpdateProduct({
      ...product,
      qrCodeId: nextQrId,
      updatedAt: new Date().toISOString(),
    });
    setRegeneratedBanner(true);
    setTimeout(() => setRegeneratedBanner(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Product details for ${product.name}`}
    >
      <div className="bg-white dark:bg-slate-900 max-w-4xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProductPhotoThumbnail
              product={product}
              sizeClass="w-12 h-12"
              onClick={photos.length > 0 ? () => onPreviewPhotos(product, 0) : undefined}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                  {product.name}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-[#0d6b43] dark:text-emerald-400 text-[11px] font-bold">
                  {product.category}
                </span>
              </div>
              <div className="text-xs text-slate-500 font-mono flex items-center gap-3 mt-0.5">
                <span>ID: {product.id}</span>
                <span>SKU: {product.sku}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(product)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Metrics + Info */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500 font-semibold">Selling Price</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {currencySymbol}{product.price.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500 font-semibold">Purchase Cost</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {currencySymbol}{product.costPrice.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500 font-semibold">Available Stock</div>
              <div className="text-lg font-bold text-[#0d6b43] dark:text-emerald-400 tabular-nums mt-0.5">
                {product.stock} {product.unit}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500 font-semibold">Gross Margin</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {marginPercent}%
              </div>
            </div>
          </div>

          {/* Description & Supplier */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#0d6b43]" /> Product Description
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {product.description || 'No description provided for this product.'}
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
              <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#0d6b43]" /> Supplier &amp; Branch Assignment
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {product.supplier || 'General Wholesale Supplier'}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                Safety Alert Threshold: {product.minStockAlert} {product.unit}
              </div>
              <div className="pt-1 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-[#0d6b43]" />
                  <span>Assigned Branch</span>
                </div>
                {branches.length > 0 ? (
                  <select
                    aria-label="Reassign product branch"
                    value={product.branchId}
                    onChange={(e) => {
                      const assigned = assignProductToBranch(product, e.target.value, branches);
                      if (assigned.ok) {
                        onUpdateProduct(assigned.product);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {getBranchDisplayName(product.branchId, branches)}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Uploaded Photo Gallery */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>Uploaded Product Photos ({photos.length})</span>
              {photos.length > 0 && (
                <span className="text-[11px] font-normal text-slate-500">Click any photo for full preview</span>
              )}
            </div>
            {photos.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => onPreviewPhotos(product, idx)}
                    className="relative h-24 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 group cursor-pointer"
                  >
                    {urlMap[photo.id] ? (
                      <img
                        src={urlMap[photo.id]}
                        alt={`${product.name} photo ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Package className="w-5 h-5" />
                      </div>
                    )}
                    {photo.isPrimary && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#0d6b43] text-white text-[9px] font-bold">
                        Main
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 text-center">
                No uploaded photos yet. Click &ldquo;Edit&rdquo; above to upload JPG, PNG, or WEBP product photos.
              </div>
            )}
          </div>

          {/* QR Code & Barcode Side by Side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* QR Code Panel */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#0d6b43]" /> Product QR Code
                </div>
                <span className="text-[11px] font-mono text-slate-500">{product.qrCodeId}</span>
              </div>

              {regeneratedBanner && (
                <div role="status" className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-[#0d6b43] dark:text-emerald-300 text-xs font-semibold">
                  New unique QR code generated and saved.
                </div>
              )}

              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col items-center text-center space-y-2">
                <ProductQrCodeSvg value={qrPayload} size={136} svgRefExternal={qrSvgRef} />
                <div className="text-xs font-bold text-slate-900 leading-tight">{product.name}</div>
                <div className="text-[11px] font-mono text-slate-500">SKU: {product.sku}</div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (qrSvgRef.current) {
                      downloadSvgAsPng(
                        qrSvgRef.current,
                        `${product.sku}-qrcode.png`,
                        3,
                        [product.name, `SKU: ${product.sku}`]
                      );
                    }
                  }}
                  className="flex-1 whitespace-nowrap px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLabelPrinter(product, 'qr')}
                  className="flex-1 whitespace-nowrap px-3 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" /> Print QR
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateQr}
                  className="whitespace-nowrap px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-amber-100 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" /> Regenerate
                </button>
              </div>
            </div>

            {/* Barcode Panel */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Barcode className="w-4 h-4 text-[#0d6b43]" /> Product Barcode ({product.barcodeFormat || 'EAN13'})
                </div>
                <span className="text-[11px] font-mono text-slate-500">{product.barcode}</span>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-col items-center text-center space-y-2">
                <div className="text-xs font-bold text-slate-900 leading-tight">{product.name}</div>
                <ProductBarcodeSvg
                  value={product.barcode || ''}
                  format={product.barcodeFormat || 'EAN13'}
                  height={62}
                  width={1.7}
                  svgRefExternal={barcodeSvgRef}
                />
                <div className="w-full flex items-center justify-between text-[11px] font-mono text-slate-600 px-2 pt-1 border-t border-slate-100">
                  <span>SKU: {product.sku}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {currencySymbol}{product.price.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (barcodeSvgRef.current) {
                      downloadSvgAsPng(
                        barcodeSvgRef.current,
                        `${product.sku}-barcode.png`,
                        3,
                        [`SKU: ${product.sku}  |  ${currencySymbol}${product.price.toLocaleString()}`],
                        [product.name]
                      );
                    }
                  }}
                  className="flex-1 whitespace-nowrap px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" /> Download
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLabelPrinter(product, 'barcode')}
                  className="flex-1 whitespace-nowrap px-3 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" /> Print Barcode
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLabelPrinter(product, 'combined')}
                  className="whitespace-nowrap px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                >
                  Combined Label
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
