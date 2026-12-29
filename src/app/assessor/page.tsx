'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Award, LogOut } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { AssessorLoginCard } from '@/components/assessor/AssessorLoginCard';
import { AssessorCenterList, type AssessorAssignmentItem } from '@/components/assessor/AssessorCenterList';
import { AssessorReviewModal } from '@/components/assessor/AssessorReviewModal';
import type { AwardCriteriaSection, AwardEligibilityConfig } from '@/config/awardCriteria';
import type { AwardTierRule } from '@/config/awardStage2Criteria';

interface AssessorProfile {
  id: string;
  full_name: string;
  organization: string | null;
  round_year: string;
}

interface RoundConfig {
  year: string;
  eligibility: AwardEligibilityConfig;
  stage1Criteria: AwardCriteriaSection[];
  stage2Criteria: AwardCriteriaSection[];
  awardTiers: AwardTierRule[];
}

function AssessorPortalContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [assessor, setAssessor] = useState<AssessorProfile | null>(null);
  const [roundConfig, setRoundConfig] = useState<RoundConfig | null>(null);
  const [assignments, setAssignments] = useState<AssessorAssignmentItem[]>([]);
  const [activeItem, setActiveItem] = useState<AssessorAssignmentItem | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const authRes = await fetch('/api/assessor/auth');
      const authJson = await authRes.json().catch(() => ({}));
      if (!authJson.authenticated) {
        setAssessor(null);
        return;
      }
      const res = await fetch('/api/assessor/assignments');
      if (!res.ok) {
        setAssessor(null);
        return;
      }
      const data = await res.json();
      setAssessor(data.assessor || null);
      setRoundConfig(data.roundConfig || null);
      setAssignments(data.assignments || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleLogout = async () => {
    await fetch('/api/assessor/auth', { method: 'DELETE' });
    setAssessor(null);
    setAssignments([]);
    setActiveItem(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-4">
        <RlpdLoadingIndicator message="กำลังตรวจสอบสิทธิ์คณะอนุกรรมการ..." />
      </div>
    );
  }

  if (!assessor || !roundConfig) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/40 p-4">
        <AssessorLoginCard initialToken={initialToken} onLoggedIn={loadWorkspace} />
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                พอร์ทัลคณะอนุกรรมการตรวจประเมิน อกตบ. ประจำปี {assessor.round_year}
              </h1>
              <p className="text-xs text-slate-600">
                {assessor.full_name} {assessor.organization ? `• ${assessor.organization}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" /><span>ออกจากระบบ</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <AssessorCenterList items={assignments} onSelect={setActiveItem} />
      </main>

      {activeItem && (
        <AssessorReviewModal
          item={activeItem}
          criteriaSections={
            activeItem.stage === 'stage2_site_visit'
              ? roundConfig.stage2Criteria
              : roundConfig.stage1Criteria
          }
          stage1PassScore={roundConfig.eligibility.stage1_pass_score}
          awardTiers={roundConfig.awardTiers}
          onClose={() => setActiveItem(null)}
          onSaved={loadWorkspace}
        />
      )}
    </div>
  );
}

export default function AssessorPage() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center bg-slate-50"><RlpdLoadingIndicator message="กำลังเปิดพอร์ทัลคณะอนุกรรมการ..." /></div>}>
      <AssessorPortalContent />
    </Suspense>
  );
}
