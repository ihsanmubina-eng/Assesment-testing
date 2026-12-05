'use client';

import { useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import { Maximize2 } from 'lucide-react';

interface FormulaImageProps {
  src: string;
  alt?: string;
  compact?: boolean;
}

/**
 * Komponen Gambar Rumus MTK — Wajib tampil paling atas kartu soal sebelum teks narasi.
 * Mendukung Tap-to-Zoom & Pinch-to-Zoom layar penuh di HP maupun Desktop.
 */
export function FormulaImage({
  src,
  alt = 'Ilustrasi rumus matematika',
  compact = false,
}: FormulaImageProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="group relative overflow-hidden rounded border border-light-outline bg-white">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Perbesar gambar rumus matematika"
          className="block w-full cursor-zoom-in text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-royal-blue"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            className={`mx-auto block w-full object-contain ${
              compact ? 'max-h-44 p-2' : 'max-h-64 p-3 sm:p-4'
            }`}
            draggable={false}
          />
          <span className="inline-flex items-center gap-1.5 border-t border-light-outline bg-light-surface px-3 py-1.5 text-[12px] font-medium text-slate-muted w-full justify-end group-hover:text-royal-blue transition-colors duration-state-change">
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Ketuk gambar untuk memperbesar rumus</span>
          </span>
        </button>
      </div>

      <Lightbox
        open={open}
        close={() => setOpen(false)}
        slides={[{ src, alt }]}
        plugins={[Zoom]}
        carousel={{ finite: true }}
        render={{
          buttonPrev: () => null,
          buttonNext: () => null,
        }}
        zoom={{
          maxZoomPixelRatio: 4,
          scrollToZoom: true,
        }}
        styles={{
          container: { backgroundColor: 'rgba(15, 23, 42, 0.92)' },
          slide: { padding: '24px' },
        }}
      />
    </>
  );
}
