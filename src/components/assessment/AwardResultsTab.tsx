'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Award, Download, Globe, Lock, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AwardResultsTab({
  targetYear,
  stage1PassScore = 65,
  locked = false,
  onCloseRound,
}: {
  targetYear: string;
  stage1PassScore?: number;
  locked?: boolean;
  onCloseRound?: () => Promise<void>;
}) {
  const { toast, confirm } = useFeedback();
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [assessors, setAssessors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const authFetch = useCallback(async (url: string, method: 'GET' | 'POST' = 'GET', body?: Record<string, any>) => {
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
    return json;
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const json = await authFetch(`/api/award/assignments?year=${encodeURIComponent(targetYear)}`);
      setSubmissions((json.submissions || []).filter((s: any) => s.status === 'Submitted'));
      setReviews(json.reviews || []);
      setAssessors(json.assessors || []);
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'โหลดผลคะแนนไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [authFetch, targetYear, toast]);

  useEffect(() => { loadData(); }, [loadData]);

  const assessorNameMap = new Map(assessors.map((a) => [a.id, a.full_name]));

  const handleExportPublicDisclosure = () => {
    const passed = submissions.filter((s) => s.stage1_passed === true);
    if (passed.length === 0) {
      toast('ยังไม่มีศูนย์ที่ผ่านเกณฑ์ขั้นที่ 1 (65+ คะแนน) สำหรับประกาศสาธารณะ', 'error');
      return;
    }
    downloadCsv(
      `public_disclosure_award_${targetYear}.csv`,
      ['ลำดับ', 'รหัสศูนย์', 'ชื่อศูนย์ไกล่เกลี่ยฯ', 'ที่ตั้ง', 'คะแนนขั้นที่ 1 เฉลี่ย', 'สถานะยินยอมข้อ 2.2', 'หมายเหตุข้อร้องเรียน'],
      passed.map((s, idx) => [
        idx + 1,
        s.unit_code,
        s.center_name,
        formatThaiArea(s.subdistrict, s.district, s.province, false),
        s.stage1_avg_score ?? '',
        s.consents?.public_disclosure ? 'ยินยอมแล้ว' : 'รอตรวจคำยินยอม',
        s.complaint_note || '',
      ])
    );
    toast(`ส่งออกบัญชีรายชื่อเปิดเผยสาธารณะ (ข้อ 2.2) จำนวน ${passed.length.toLocaleString('th-TH')} ศูนย์แล้ว`);
  };

  const handleExportSummary = () => {
    downloadCsv(
      `award_summary_${targetYear}.csv`,
      ['รหัสศูนย์', 'ชื่อศูนย์ไกล่เกลี่ยฯ', 'จังหวัด', 'ช่องทางสมัคร', 'คะแนนประเมินตนเอง', 'คะแนนเฉลี่ยขั้นที่ 1', 'ผ่านขั้นที่ 1', 'คะแนนเฉลี่ยขั้นที่ 2 (Site Visit)', 'ระดับรางวัล'],
      submissions.map((s) => [
        s.unit_code,
        s.center_name,
        s.province || '',
        s.submission_channel === 'postal' ? 'ไปรษณีย์' : s.submission_channel === 'walkin' ? 'ยื่นด้วยตนเอง' : 'ออนไลน์',
        s.total_score ?? 0,
        s.stage1_avg_score ?? '',
        s.stage1_passed === true ? 'ผ่าน' : s.stage1_passed === false ? 'ไม่ผ่าน' : 'รอตรวจ',
        s.stage2_avg_score ?? '',
        s.final_award_tier || 'รอตรวจขั้นที่ 2',
      ])
    );
  };

  const handleReopen = async (assignmentId: string, assessorName: string) => {
    const ok = await confirm({
      title: 'ปลดล็อกผลคะแนนคณะอนุกรรมการ',
      message: `ต้องการส่งผลคะแนนของ "${assessorName}" กลับเป็นฉบับร่างเพื่อให้แก้ไขใหม่ใช่หรือไม่?`,
      confirmLabel: 'ปลดล็อกแก้ไข',
    });
    if (!ok) return;
    try {
      await authFetch('/api/award/assignments', 'POST', { action: 'reopen_review', assignment_id: assignmentId });
      toast('ปลดล็อกผลคะแนนเป็นฉบับร่างแล้ว');
      loadData();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'ปลดล็อกไม่สำเร็จ', 'error');
    }
  };

  const handleUpdateDisclosure = async (sub: any, approved: boolean, note: string) => {
    try {
      await authFetch('/api/award/assignments', 'POST', {
        action: 'update_disclosure',
        assessment_id: sub.id,
        public_disclosure_approved: approved,
        complaint_note: note,
      });
      toast('อัปเดตสถานะเปิดเผยสาธารณะข้อ 2.2 แล้ว');
      loadData();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', 'error');
    }
  };

  const passedS1 = submissions.filter((s) => s.stage1_passed === true).length;
  const excellentCnt = submissions.filter((s) => s.final_award_tier === 'รางวัลดีเด่น').length;
  const goodCnt = submissions.filter((s) => s.final_award_tier === 'รางวัลดี').length;
  const honorCnt = submissions.filter((s) => s.final_award_tier === 'รางวัลชมเชย').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-3 text-xs font-bold">
          <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-slate-800">ส่งใบสมัคร: {submissions.length.toLocaleString('th-TH')}</span>
          <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-blue-800">ผ่านขั้นที่ 1 ({stage1PassScore}+): {passedS1.toLocaleString('th-TH')}</span>
          <span className="rounded-xl bg-amber-50 px-3 py-1.5 text-amber-900">ดีเด่น: {excellentCnt} • ดี: {goodCnt} • ชมเชย: {honorCnt}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportPublicDisclosure} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100">
            <Globe className="h-4 w-4" /><span>ส่งออกรายชื่อเปิดเผยสาธารณะ (ข้อ 2.2)</span>
          </button>
          <button type="button" onClick={handleExportSummary} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700">
            <Download className="h-4 w-4" /><span>ส่งออกสรุปผล CSV</span>
          </button>
          {!locked && onCloseRound && (
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: `ปิดรอบและประกาศผลทางการปี ${targetYear}`,
                  message: `เมื่อปิดรอบแล้ว รอบประกวดปี ${targetYear} จะถูกล็อกเป็นประวัติย้อนหลัง ไม่สามารถแก้ไขเกณฑ์หรือคะแนนได้ (ผู้ดูแลระบบสามารถกดปลดล็อกได้ภายหลัง) ยืนยันปิดรอบหรือไม่?`,
                  confirmLabel: 'ยืนยันปิดรอบประกาศผล',
                });
                if (ok) await onCloseRound();
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" /><span>ปิดรอบและประกาศผลทางการ</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">กำลังโหลดสรุปผลคะแนน...</p>
      ) : submissions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ยังไม่มีใบสมัครที่ส่งเข้ามาในรอบปี {targetYear}</div>
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => {
            const subRevs = reviews.filter((r) => r.assessment_id === sub.id && r.status === 'submitted');
            const s1Revs = subRevs.filter((r) => r.stage === 'stage1_doc');
            const s2Revs = subRevs.filter((r) => r.stage === 'stage2_site_visit');
            const s1Scores = s1Revs.map((r) => Number(r.total_score) || 0);
            const s2Scores = s2Revs.map((r) => Number(r.total_score) || 0);
            const s1Gap = s1Scores.length >= 2 ? Math.max(...s1Scores) - Math.min(...s1Scores) : 0;
            const s2Gap = s2Scores.length >= 2 ? Math.max(...s2Scores) - Math.min(...s2Scores) : 0;

            return (
              <div key={sub.id} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-sm font-bold text-slate-900">[{sub.unit_code}] {sub.center_name}</p>
                    <p className="text-xs text-slate-500">{formatThaiArea(sub.subdistrict, sub.district, sub.province, true)} • ประเมินตนเอง {sub.total_score}/100</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    <span className={`rounded-full border px-2.5 py-0.5 ${sub.stage1_passed ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : sub.stage1_passed === false ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                      ขั้นที่ 1: {sub.stage1_avg_score !== null ? `${sub.stage1_avg_score}/100 (${s1Revs.length} ท่าน)` : 'รอตรวจ'}
                    </span>
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-indigo-800">
                      ขั้นที่ 2: {sub.stage2_avg_score !== null ? `${sub.stage2_avg_score}/100 (${s2Revs.length} ท่าน)` : 'รอ Site Visit'}
                    </span>
                    {sub.final_award_tier && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-white">
                        <Award className="h-3.5 w-3.5" />{sub.final_award_tier}
                      </span>
                    )}
                  </div>
                </div>

                {(s1Gap >= 15 || s2Gap >= 15) && (
                  <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>แจ้งเตือน: คะแนนระหว่างคณะอนุกรรมการแตกต่างกันเกิน 15 คะแนน (ขั้นที่ 1 ต่าง {s1Gap.toFixed(2)} / ขั้นที่ 2 ต่าง {s2Gap.toFixed(2)}) ควรทบทวนในการประชุม</span>
                  </div>
                )}

                {subRevs.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {subRevs.map((rev) => {
                      const name = assessorNameMap.get(rev.assessor_id) || 'อนุกรรมการ';
                      return (
                        <div key={rev.id} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                          <span className="font-semibold text-slate-800">{rev.stage === 'stage1_doc' ? 'ขั้น 1' : 'ขั้น 2'} • {name}:</span>
                          <strong className="text-blue-700">{rev.total_score}</strong>
                          {!locked && (
                            <button type="button" title="ปลดล็อกแก้ไข" onClick={() => handleReopen(rev.assignment_id, name)} className="text-amber-700 hover:text-amber-900">
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {sub.stage1_passed === true && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                    <label className="flex items-center gap-2 font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(sub.public_disclosure_approved)}
                        onChange={(e) => handleUpdateDisclosure(sub, e.target.checked, sub.complaint_note || '')}
                        className="h-4 w-4 rounded"
                      />
                      <span>ผ่านช่วงเปิดเผยรายชื่อสาธารณะ / ไม่มีข้อร้องเรียนขัดขวาง (ข้อ 2.2)</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
