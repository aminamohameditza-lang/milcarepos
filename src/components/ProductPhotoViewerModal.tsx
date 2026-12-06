import { useEffect, useState } from 'react';
import { ProductPhotoRef } from '../types';
import { formatFileSize } from '../services/productMediaDb';
import { useProductPhotoGallery } from './ProductPhotoThumbnail';
import { ChevronLeft, ChevronRight, X, Image as ImageIcon } from 'lucide-react';

interface ProductPhotoViewerModalProps {
  productName: string;
  sku?: string;
  photos: ProductPhotoRef[];
  initialIndex?: number;
  onClose: () => void;
}

export function ProductPhotoViewerModal({
  productName,
  sku,
  photos,
  initialIndex = 0,
  onClose,
}: ProductPhotoViewerModalProps) {
  const [activeIndex, setActiveIndex] = useState(
    Math.max(0, Math.min(initialIndex, photos.length - 1))
  );
  const urlMap = useProductPhotoGallery(photos);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((prev) => (prev + 1) % photos.length);
      }
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, photos.length]);

  const currentPhoto = photos[activeIndex];
  const currentUrl = currentPhoto ? urlMap[currentPhoto.id] : null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo preview for ${productName}`}
    >
      <div className="bg-white dark:bg-slate-900 max-w-3xl w-full rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{productName}</h3>
            <div className="text-xs text-slate-500 flex items-center gap-2">
              {sku && <span className="font-mono">SKU: {sku}</span>}
              {currentPhoto && (
                <span className="tabular-nums">
                  Photo {activeIndex + 1} of {photos.length} &bull; {currentPhoto.fileName} ({formatFileSize(currentPhoto.compressedSize)})
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo preview"
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative flex-1 bg-slate-950 flex items-center justify-center min-h-[320px] max-h-[62vh] p-4">
          {currentUrl ? (
            <img
              src={currentUrl}
              alt={`${productName} preview`}
              className="max-w-full max-h-[58vh] object-contain rounded-xl"
            />
          ) : (
            <div className="text-slate-400 flex flex-col items-center gap-2">
              <ImageIcon className="w-10 h-10" />
              <span className="text-xs">Loading full resolution photo...</span>
            </div>
          )}

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {photos.length > 1 && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 overflow-x-auto">
            {photos.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                  idx === activeIndex
                    ? 'border-[#0d6b43] ring-2 ring-[#0d6b43]/30'
                    : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                }`}
              >
                {urlMap[photo.id] ? (
                  <img
                    src={urlMap[photo.id]}
                    alt={photo.fileName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-200 dark:bg-slate-700" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
