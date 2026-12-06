import { useEffect, useState } from 'react';
import { Product, ProductPhotoRef } from '../types';
import { getProductPhotoUrl } from '../services/productMediaDb';
import { Maximize2, Package } from 'lucide-react';

export function getPrimaryPhotoRef(product: Pick<Product, 'photos'>): ProductPhotoRef | undefined {
  if (!product.photos || product.photos.length === 0) return undefined;
  return product.photos.find((p) => p.isPrimary) || product.photos[0];
}

export function useProductPhotoUrl(photoId?: string, publicUrl?: string): string | null {
  const [url, setUrl] = useState<string | null>(publicUrl || null);

  useEffect(() => {
    let cancelled = false;
    if (!photoId) {
      setUrl(publicUrl || null);
      return;
    }
    getProductPhotoUrl(photoId, publicUrl)
      .then((resolved) => {
        if (!cancelled) setUrl(resolved);
      })
      .catch(() => {
        if (!cancelled) setUrl(publicUrl || null);
      });
    return () => {
      cancelled = true;
    };
  }, [photoId, publicUrl]);

  return url;
}

export function useProductPhotoGallery(photos?: ProductPhotoRef[]): Record<string, string> {
  const [urlMap, setUrlMap] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    if (!photos || photos.length === 0) {
      setUrlMap({});
      return;
    }

    Promise.all(
      photos.map(async (p) => {
        const resolved = await getProductPhotoUrl(p.id, p.publicUrl);
        return [p.id, resolved] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const [id, url] of entries) {
          if (url) next[id] = url;
        }
        setUrlMap(next);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [photos]);

  return urlMap;
}

interface ProductPhotoThumbnailProps {
  product: Pick<Product, 'name' | 'photos'>;
  photoRef?: ProductPhotoRef;
  sizeClass?: string;
  onClick?: (e: React.MouseEvent) => void;
  showCountBadge?: boolean;
  showZoomHint?: boolean;
}

export function ProductPhotoThumbnail({
  product,
  photoRef,
  sizeClass = 'w-11 h-11',
  onClick,
  showCountBadge = false,
  showZoomHint = true,
}: ProductPhotoThumbnailProps) {
  const targetPhoto = photoRef || getPrimaryPhotoRef(product);
  const resolvedUrl = useProductPhotoUrl(targetPhoto?.id, targetPhoto?.publicUrl);
  const photoCount = product.photos?.length || 0;

  if (!targetPhoto || !resolvedUrl) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 shrink-0 select-none`}
        title={product.name}
      >
        <Package className="w-4 h-4 text-slate-400" />
      </div>
    );
  }

  const content = (
    <div className={`relative ${sizeClass} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 group`}>
      <img
        src={resolvedUrl}
        alt={product.name}
        className="w-full h-full object-cover transition duration-200 group-hover:scale-105"
      />
      {showCountBadge && photoCount > 1 && (
        <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-slate-900/80 text-white text-[9px] font-bold leading-tight tabular-nums">
          +{photoCount - 1}
        </span>
      )}
      {onClick && showZoomHint && (
        <span className="absolute inset-0 bg-slate-950/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
          <Maximize2 className="w-3.5 h-3.5" />
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`View photo for ${product.name}`}
        className="cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0d6b43] rounded-xl shrink-0"
      >
        {content}
      </button>
    );
  }

  return content;
}
