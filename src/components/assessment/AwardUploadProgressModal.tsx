'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, CloudUpload, Database, Loader2, Trash2 } from 'lucide-react';

export interface AwardUploadTaskItem {
  id: string;
  itemLabel: string;
  fileName: string;
  kind: 'upload' | 'delete';
  progress: number; // 0 - 100
  status: 'queued' | 'running' | 'done' | 'error';
  errorMsg?: string;
}

export function AwardUploadProgressModal({
  open,
  modeLabel,
  tasks,
  dbState,
  onCloseError,
}: {
  open: boolean;
  modeLabel: string;
  tasks: AwardUploadTaskItem[];
  dbState: 'idle' | 'saving' | 'done' | 'error';
  onCloseError: () => void;
}) {
  if (!open) return null;

  const totalSteps = tasks.length + 1; // +1 สำหรับขั้นบันทึกลง Supabase
  const completedSteps =
    tasks.filter((t) => t.status === 'done').length + (dbState === 'done' ? 1 : 0);
  const overallPct = Math.min(
    100,
    Math.round(
      ((tasks.reduce((s, t) => s + t.progress, 0) + (dbState === 'done' ? 100 : dbState === 'saving' ? 60 : 0)) /
        (totalSteps * 100)) *
        100
    )
  );
  const hasError = tasks.some((t) => t.status === 'error') || dbState === 'error';
  const allDone = !hasError && dbState === 'done';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-3xl border border-white/75 bg-white/85 p-6 shadow-2xl ring-1 ring-slate-900/10 backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${
                allDone
                  ? 'bg-emerald-500 text-white'
                  : hasError
                    ? 'bg-rose-500 text-white'
                    : 'bg-linear-to-br from-blue-600 to-indigo-600 text-white'
              }`}
            >
              {allDone ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : hasError ? (
                <AlertTriangle className="h-6 w-6" />
              ) : (
                <CloudUpload className="h-6 w-6 animate-pulse" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {allDone
                  ? `${modeLabel}เสร็จสมบูรณ์`
                  : hasError
                    ? 'เกิดข้อผิดพลาดระหว่างอัปโหลด'
                    : `กำลัง${modeLabel}...`}
              </h2>
              <p className="text-xs text-slate-600">
                {allDone
                  ? 'อัปโหลดหลักฐานและบันทึกข้อมูลเรียบร้อยแล้ว'
                  : hasError
                    ? 'ไฟล์ที่อัปโหลดสำเร็จแล้วถูกเก็บไว้ให้เรียบร้อย สามารถกดบันทึกซ้ำเพื่อทำต่อได้'
                    : 'กรุณาอย่าปิดหน้าต่างระหว่างส่งหลักฐานเข้า Google Drive'}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-white/80 bg-white/90 px-3 py-1 text-xs font-extrabold text-blue-700 shadow-xs">
            {overallPct}%
          </span>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${
              allDone ? 'bg-emerald-500' : hasError ? 'bg-rose-500' : 'bg-linear-to-r from-blue-500 via-indigo-500 to-emerald-500'
            }`}
            style={{ width: `${overallPct}%` }}
          />
        </div>

        <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-2xl border border-white/80 bg-white/80 p-3 shadow-xs backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-lg bg-blue-50 px-2 py-0.5 font-extrabold text-blue-700">
                    ข้อ {task.itemLabel}
                  </span>
                  <span className="truncate font-semibold text-slate-800">
                    {task.kind === 'delete'
                      ? task.status === 'done'
                        ? 'ลบไฟล์เดิมเรียบร้อยแล้ว'
                        : 'กำลังดำเนินการลบไฟล์เดิม...'
                      : task.fileName}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 font-bold">
                  {task.status === 'done' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  {task.status === 'running' && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
                  {task.status === 'error' && <AlertTriangle className="h-4 w-4 text-rose-600" />}
                  {task.status === 'queued' && (
                    task.kind === 'delete' ? <Trash2 className="h-3.5 w-3.5 text-slate-400" /> : <CloudUpload className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span
                    className={
                      task.status === 'done'
                        ? 'text-emerald-700'
                        : task.status === 'error'
                          ? 'text-rose-700'
                          : 'text-slate-700'
                    }
                  >
                    {task.progress}%
                  </span>
                </div>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className={`h-full rounded-full transition-all duration-200 ease-out ${
                    task.status === 'done'
                      ? 'bg-emerald-500'
                      : task.status === 'error'
                        ? 'bg-rose-500'
                        : 'bg-linear-to-r from-blue-500 to-indigo-500'
                  }`}
                  style={{ width: `${task.progress}%` }}
                />
              </div>
              {task.errorMsg && (
                <p className="mt-1.5 text-[11px] font-semibold text-rose-700">{task.errorMsg}</p>
              )}
            </div>
          ))}

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/80 bg-white/80 px-3 py-2.5 text-xs shadow-xs">
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <Database className="h-4 w-4 text-indigo-600" />
              <span>บันทึกแบบประเมินลงฐานข้อมูลระบบ</span>
            </div>
            <span className="inline-flex items-center gap-1 font-bold">
              {dbState === 'saving' && <><Loader2 className="h-4 w-4 animate-spin text-blue-600" /><span className="text-blue-700">กำลังบันทึก...</span></>}
              {dbState === 'done' && <><CheckCircle2 className="h-4 w-4 text-emerald-600" /><span className="text-emerald-700">100%</span></>}
              {dbState === 'error' && <><AlertTriangle className="h-4 w-4 text-rose-600" /><span className="text-rose-700">ไม่สำเร็จ</span></>}
              {dbState === 'idle' && <span className="text-slate-400">รอคิว ({completedSteps}/{totalSteps})</span>}
            </span>
          </div>
        </div>

        {hasError && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={onCloseError}
              className="min-h-11 rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              ปิดหน้าต่างเพื่อลองบันทึกอีกครั้ง
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
