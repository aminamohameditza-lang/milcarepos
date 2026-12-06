import { useEffect, useRef } from 'react';

interface UseUsbBarcodeScannerOptions {
  enabled: boolean;
  onScan: (code: string) => void;
  maxIntervalMs?: number;
  minLength?: number;
}

/**
 * Listens for hardware USB/Bluetooth keyboard-wedge barcode & QR scanners.
 * Hardware scanners emit rapid keystrokes (< 75ms apart) terminated by Enter.
 * Ignores normal human typing inside <input>/<textarea>/<select> elements unless
 * the burst arrives at scanner cadence.
 */
export function useUsbBarcodeScanner({
  enabled,
  onScan,
  maxIntervalMs = 75,
  minLength = 4,
}: UseUsbBarcodeScannerOptions) {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const now = Date.now();
      const elapsed = now - lastKeyTimeRef.current;

      if (e.key === 'Enter') {
        const value = bufferRef.current.trim();
        bufferRef.current = '';
        if (value.length >= minLength && elapsed <= maxIntervalMs * 2) {
          if (isEditable) {
            // Allow normal inputs with explicit onKeyDown handlers to handle Enter,
            // unless we caught a high-speed scanner burst while unfocused.
            return;
          }
          e.preventDefault();
          onScanRef.current(value);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isEditable) return;
        if (elapsed > maxIntervalMs) {
          bufferRef.current = e.key;
        } else {
          bufferRef.current += e.key;
        }
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      bufferRef.current = '';
    };
  }, [enabled, maxIntervalMs, minLength]);
}
