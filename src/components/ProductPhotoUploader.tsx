import { useRef, useState } from 'react';
import { ProductPhotoRef } from '../types';
import {
  uploadProductPhotoFile,
  deleteProductPhotoBlob,
  formatFileSize,
} from '../services/productMediaDb';
import { useProductPhotoGallery } from './ProductPhotoThumbnail';
import {
  Camera,
  Loader2,
  Maximize2,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  ImagePlus,
} from 'lucide-react';

interface ProductPhotoUploaderProps {
  productId: string;
  tenantId: string;
  photos: ProductPhotoRef[];
  onChange: (nextPhotos: ProductPhotoRef[]) => void;
  onPreviewPhoto: (index: number) => void;
}

export function ProductPhotoUploader({
  productId,
  tenantId,
  photos,
  onChange,
  onPreviewPhoto,
}: ProductPhotoUploaderProps) {
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const urlMap = useProductPhotoGallery(photos);

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadError('');
    setUploadProgress(5);

    const added: ProductPhotoRef[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadStatusText(`Optimizing & storing photo ${i + 1} of ${files.length}...`);
      try {
        const ref = await uploadProductPhotoFile(file, {
          productId,
          tenantId,
          isPrimary: photos.length === 0 && added.length === 0,
          onProgress: (p) => {
            const overall = Math.round(((i + p / 100) / files.length) * 100);
            setUploadProgress(overall);
          },
        });
        added.push(ref);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to upload ${file.name}`);
      }
    }

    if (added.length > 0) {
      onChange([...photos, ...added]);
    }
    if (errors.length > 0) {
      setUploadError(errors[0]);
    }
    setIsUploading(false);
    setUploadProgress(0);
    setUploadStatusText('');
  };

  const handleReplaceFile = async (file: File) => {
    if (!replacingId) return;
    setIsUploading(true);
    setUploadError('');
    setUploadStatusText(`Replacing ${file.name}...`);

    try {
      const targetIndex = photos.findIndex((p) => p.id === replacingId);
      const wasPrimary = targetIndex >= 0 ? Boolean(photos[targetIndex].isPrimary) : false;

      const newRef = await uploadProductPhotoFile(file, {
        productId,
        tenantId,
        isPrimary: wasPrimary,
        onProgress: setUploadProgress,
      });

      const oldId = replacingId;
      const nextList = photos.map((p) => (p.id === oldId ? newRef : p));
      onChange(nextList);
      deleteProductPhotoBlob(oldId).catch(() => undefined);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to replace photo.');
    } finally {
      setReplacingId(null);
      setIsUploading(false);
      setUploadProgress(0);
      setUploadStatusText('');
    }
  };

  const handleDeletePhoto = (photoId: string) => {
    const remaining = photos.filter((p) => p.id !== photoId);
    if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    onChange(remaining);
    deleteProductPhotoBlob(photoId).catch(() => undefined);
  };

  const handleSetPrimary = (photoId: string) => {
    onChange(
      photos.map((p) => ({
        ...p,
        isPrimary: p.id === photoId,
      }))
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-[#0d6b43]" />
            Product Photos (Saved to Local Storage DB)
          </label>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Select JPG, JPEG, PNG, or WEBP photos from your device. Automatically compressed for fast POS display.
          </p>
        </div>

        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          disabled={isUploading}
          className="px-3.5 py-2 rounded-xl bg-[#0d6b43] hover:bg-[#094e31] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-60"
        >
          {isUploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          Upload Product Photo
        </button>

        <input
          ref={addInputRef}
          type="file"
          data-testid="product-photo-file-input"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              processFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleReplaceFile(file);
            e.target.value = '';
          }}
        />
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            processFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => {
          if (!isUploading && photos.length === 0) {
            addInputRef.current?.click();
          }
        }}
        className={`rounded-xl border-2 border-dashed p-3 transition ${
          isDragging
            ? 'border-[#0d6b43] bg-emerald-50/70 dark:bg-emerald-950/30'
            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900/60'
        } ${photos.length === 0 ? 'cursor-pointer hover:border-[#0d6b43]' : ''}`}
      >
        {isUploading && (
          <div className="mb-3 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0d6b43] dark:text-emerald-300">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {uploadStatusText}
              </span>
              <span className="tabular-nums">{uploadProgress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-emerald-200 dark:bg-emerald-900 overflow-hidden">
              <div
                className="h-full bg-[#0d6b43] transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {uploadError && (
          <div role="alert" className="mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {uploadError}
          </div>
        )}

        {photos.length === 0 ? (
          <div className="py-5 text-center space-y-1.5">
            <ImagePlus className="w-7 h-7 mx-auto text-slate-400" />
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Drag & drop photos here or click &ldquo;Upload Product Photo&rdquo;
            </div>
            <div className="text-[11px] text-slate-400">
              Multiple JPG, PNG, or WEBP photos supported
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((photo, index) => {
              const previewUrl = urlMap[photo.id];
              return (
                <div
                  key={photo.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                >
                  <div className="relative h-24 bg-slate-100 dark:bg-slate-800 group">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={photo.fileName}
                        onClick={() => onPreviewPhoto(index)}
                        className="w-full h-full object-cover cursor-pointer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                      </div>
                    )}

                    {photo.isPrimary && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#0d6b43] text-white text-[10px] font-bold flex items-center gap-0.5">
                        <Star className="w-2.5 h-2.5 fill-current" /> Main
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onPreviewPhoto(index)}
                      title="Preview full photo"
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="p-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate" title={photo.fileName}>
                      {photo.fileName}
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {formatFileSize(photo.compressedSize)}
                      {photo.originalSize > photo.compressedSize && (
                        <span className="text-emerald-600 dark:text-emerald-400 ml-1">
                          (-{Math.round((1 - photo.compressedSize / photo.originalSize) * 100)}%)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {!photo.isPrimary ? (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(photo.id)}
                          className="text-[10px] font-semibold text-[#0d6b43] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Set Main
                        </button>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400">Primary</span>
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setReplacingId(photo.id);
                            replaceInputRef.current?.click();
                          }}
                          title="Replace photo"
                          className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo.id)}
                          title="Delete photo"
                          className="p-1 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
