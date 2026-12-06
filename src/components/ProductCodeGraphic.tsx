import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { BarcodeFormat } from '../types';

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadSvgAsPng(
  svgElement: SVGSVGElement,
  filename: string,
  scale = 3,
  footerLines?: string[],
  headerLines?: string[]
) {
  const serializer = new XMLSerializer();
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;

  const box = svgElement.getBoundingClientRect();
  const svgW = Math.max(200, Math.round(Number(cloned.getAttribute('width')) || box.width || 240));
  const svgH = Math.max(80, Math.round(Number(cloned.getAttribute('height')) || box.height || 120));
  cloned.setAttribute('width', String(svgW));
  cloned.setAttribute('height', String(svgH));

  const svgStr = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to render graphic for download.'));
    img.src = svgUrl;
  });

  const pad = 20;
  const headerH = headerLines && headerLines.length > 0 ? headerLines.length * 18 + 8 : 0;
  const footerH = footerLines && footerLines.length > 0 ? footerLines.length * 18 + 8 : 0;
  const totalW = svgW + pad * 2;
  const totalH = svgH + pad * 2 + headerH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, totalW, totalH);

    if (headerLines && headerLines.length > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      headerLines.forEach((line, idx) => {
        ctx.font = idx === 0 ? 'bold 13px sans-serif' : '11px monospace';
        ctx.fillText(line, totalW / 2, pad + 12 + idx * 17);
      });
    }

    ctx.drawImage(img, pad, pad + headerH, svgW, svgH);

    if (footerLines && footerLines.length > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      footerLines.forEach((line, idx) => {
        ctx.font = idx === 0 ? 'bold 12px sans-serif' : '11px monospace';
        ctx.fillText(line, totalW / 2, pad + headerH + svgH + 16 + idx * 17);
      });
    }

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (pngBlob) {
      triggerBlobDownload(pngBlob, filename.endsWith('.png') ? filename : `${filename}.png`);
    }
  }
  URL.revokeObjectURL(svgUrl);
}

interface ProductQrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  svgRefExternal?: React.RefObject<SVGSVGElement | null>;
}

export function ProductQrCodeSvg({
  value,
  size = 132,
  className = '',
  svgRefExternal,
}: ProductQrCodeSvgProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const internalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value || 'MILECAREPOS', {
      type: 'svg',
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((markup) => {
        if (!cancelled) setSvgMarkup(markup);
      })
      .catch(() => {
        if (!cancelled) setSvgMarkup('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  useEffect(() => {
    if (svgRefExternal && internalRef.current) {
      const svgEl = internalRef.current.querySelector('svg');
      if (svgEl) {
        (svgRefExternal as React.MutableRefObject<SVGSVGElement | null>).current = svgEl;
      }
    }
  }, [svgMarkup, svgRefExternal]);

  return (
    <div
      ref={internalRef}
      style={{ width: size, height: size }}
      className={`bg-white p-1 rounded-lg border border-slate-200 inline-flex items-center justify-center shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

interface ProductBarcodeSvgProps {
  value: string;
  format?: BarcodeFormat;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
  svgRefExternal?: React.RefObject<SVGSVGElement | null>;
}

export function ProductBarcodeSvg({
  value,
  format = 'EAN13',
  height = 48,
  width = 1.6,
  fontSize = 12,
  className = '',
  svgRefExternal,
}: ProductBarcodeSvgProps) {
  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const targetSvg = localSvgRef.current;
    if (!targetSvg) return;
    if (svgRefExternal) {
      (svgRefExternal as React.MutableRefObject<SVGSVGElement | null>).current = targetSvg;
    }

    const trimmed = (value || '').trim();
    if (!trimmed) {
      setRenderError('Enter barcode value');
      return;
    }

    try {
      JsBarcode(targetSvg, trimmed, {
        format: format === 'EAN13' ? 'EAN13' : 'CODE128',
        lineColor: '#0f172a',
        background: '#ffffff',
        width,
        height,
        displayValue: true,
        fontSize,
        fontOptions: 'bold',
        margin: 4,
      });
      setRenderError(null);
    } catch {
      setRenderError(
        format === 'EAN13'
          ? 'EAN-13 requires 13 valid numeric digits'
          : 'Invalid Code 128 characters'
      );
    }
  }, [value, format, height, width, fontSize, svgRefExternal]);

  if (renderError) {
    return (
      <div className={`px-3 py-4 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 text-center ${className}`}>
        {renderError}
        <svg ref={localSvgRef} className="hidden" />
      </div>
    );
  }

  return (
    <div className={`bg-white px-2 py-1 rounded-lg border border-slate-200 inline-flex items-center justify-center max-w-full overflow-hidden ${className}`}>
      <svg ref={localSvgRef} className="max-w-full h-auto" />
    </div>
  );
}
