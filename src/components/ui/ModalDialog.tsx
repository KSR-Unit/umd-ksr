'use client';

import React, { useEffect, useRef, useId } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}

/**
 * Native <dialog> Modal ตามมาตรฐาน modern-web-guidance:
 * - เปิดด้วย showModal() เพื่อให้เบราว์เซอร์จัดการ Top Layer, Esc และปุ่มย้อนกลับบนมือถืออัตโนมัติ
 * - ไม่ใส่ role="dialog" หรือ aria-modal ซ้ำซ้อน
 * - รองรับ fallback คลิกพื้นหลังด้วยพิกัด pointer สำหรับ Safari ที่ยังไม่รองรับ closedby="any"
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  footer,
  maxWidthClass = 'max-w-2xl',
  closeOnBackdrop = false,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.returnValue = '';
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...(closeOnBackdrop ? ({ closedby: 'any' } as Record<string, string>) : {})}
      onPointerDown={(e) => {
        if (closeOnBackdrop) pressedOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (closeOnBackdrop && pressedOutsideRef.current && isPointerOutside(e)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className={`m-auto w-[calc(100%-1.25rem)] ${maxWidthClass} rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-xs`}
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="text-lg font-bold text-slate-900">
              {title}
            </h1>
            {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="icon-button flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="shrink-0 rounded-b-2xl border-t border-slate-200 bg-white px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
