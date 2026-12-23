'use client';

import React, { useState } from 'react';
import { Sparkles, Mic, MicOff, ChevronDown, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useSpeechDictation } from '@/hooks/useSpeechDictation';
import { useFeedback } from './ToastProvider';

interface SmartAiFillBoxProps {
  fields: { name: string; label: string; options?: string[] }[];
  onParsed: (data: Record<string, unknown>) => void;
  hintPlaceholder?: string;
}

/**
 * ผู้ช่วยกรอกข้อมูลอัจฉริยะแบบรวมจุดเดียว (พับเก็บได้ ไม่เกะกะสายตา):
 * รองรับทั้งการคัดลอกข้อความรายงานจากกลุ่ม LINE มาวาง หรือกดพูดด้วยเสียงบนมือถือ
 */
export function SmartAiFillBox({
  fields,
  onParsed,
  hintPlaceholder = 'วางข้อความรายงานจาก LINE หรือกดปุ่มไมค์แล้วพูดสรุปรายละเอียด ระบบจะแยกใส่ช่องด้านล่างให้อัตโนมัติ...',
}: SmartAiFillBoxProps) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const { toast } = useFeedback();

  const { isListening, isSupported, toggleListening } = useSpeechDictation({
    onTranscript: (chunk) => {
      setText((prev) => (prev ? `${prev} ${chunk}` : chunk));
    },
  });

  const handleAnalyze = async () => {
    if (!text.trim()) {
      toast('กรุณาวางข้อความหรือพูดรายละเอียดก่อนกดกรอกอัตโนมัติ', 'info');
      return;
    }
    setParsing(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/parse-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ story: text, fields }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ประมวลผลไม่สำเร็จ');
      if (json.data) {
        onParsed(json.data);
        setText('');
        setExpanded(false);
        toast('กรอกข้อมูลลงช่องอัตโนมัติแล้ว กรุณาตรวจสอบก่อนบันทึก');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์ข้อความได้';
      toast(msg, 'error');
    } finally {
      setParsing(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-indigo-900">
          <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <span>ตัวช่วยกรอกด่วนด้วย AI (วางข้อความจาก LINE หรือพูดด้วยเสียง)</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-indigo-600 transition-transform ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-indigo-100 px-4 pt-3 pb-4">
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={hintPlaceholder}
            className="w-full rounded-xl border border-indigo-200 bg-white p-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isSupported ? (
              <button
                type="button"
                onClick={toggleListening}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  isListening
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>หยุดฟังเสียง</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <span>พูดด้วยเสียง</span>
                  </>
                )}
              </button>
            ) : (
              <span className="text-xs text-slate-500">วางข้อความสรุปจาก LINE เพื่อแยกข้อมูลอัตโนมัติ</span>
            )}

            <button
              type="button"
              disabled={parsing}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
            >
              {parsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>กำลังแยกข้อมูล...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>กรอกลงฟอร์มอัตโนมัติ</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
