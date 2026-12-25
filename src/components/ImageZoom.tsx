"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export default function ImageZoom({
  src,
  srcSet,
  alt,
}: {
  src: string;
  srcSet?: string;
  alt: string;
}) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setScale(1);
    setPos({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(4, s * 1.25));
      if (e.key === "-") setScale((s) => Math.max(1, s / 1.25));
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, close]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setScale((s) => {
      const next = Math.min(4, Math.max(1, s * (e.deltaY < 0 ? 1.12 : 0.9)));
      if (next === 1) setPos({ x: 0, y: 0 });
      return next;
    });
  };

  return (
    <>
      <img
        src={src}
        srcSet={srcSet}
        sizes="(max-width: 1080px) 100vw, 62vw"
        alt={alt}
        onClick={() => setOpen(true)}
        decoding="async"
        fetchPriority="high"
      />
      <span className="detail__hover mono" style={{ pointerEvents: "none" }}>
        点击放大
      </span>

      {open && (
        <div className="lb" onClick={close} role="dialog" aria-modal="true" aria-label={alt}>
          <button className="lb__close" onClick={close} aria-label="关闭">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
          <img
            className="lb__img"
            src={src}
            srcSet={srcSet}
            alt={alt}
            style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})` }}
            onClick={(e) => e.stopPropagation()}
            onWheel={onWheel}
            onPointerDown={(e) => {
              if (scale <= 1) return;
              drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y };
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              setPos({
                x: drag.current.ox + (e.clientX - drag.current.x),
                y: drag.current.oy + (e.clientY - drag.current.y),
              });
            }}
            onPointerUp={() => (drag.current = null)}
          />
          <div className="lb__bar mono" onClick={(e) => e.stopPropagation()}>
            <span>滚轮缩放 · 拖拽平移 · Esc 关闭</span>
            <span style={{ color: "var(--paper)" }}>{Math.round(scale * 100)}%</span>
            <button className="btn btn--ghost" onClick={() => { setScale(1); setPos({ x: 0, y: 0 }); }}>
              重置
            </button>
          </div>
        </div>
      )}
    </>
  );
}
