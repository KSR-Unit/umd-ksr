export interface StaffScreeningEntry {
  score: number | null;
  passed_rubrics: number[];
  evidence_note: string;
}

export type Stage1DecisionType = 'agree_staff' | 'adjusted' | 'voted';

export interface Stage1ResolutionEntry {
  decision: Stage1DecisionType;
  score: number | null;
  vote_summary?: string;
  resolution_note?: string;
}

export interface Stage1ResolutionHistoryItem {
  action: 'resolved' | 'unlocked';
  actor_id: string;
  actor_name: string;
  at: string;
  score?: number | null;
  meeting_no?: string | null;
  meeting_date?: string | null;
  reason?: string | null;
}

export interface AssessorCriterionInput {
  score: number | null;
  comment?: string;
  stance?: 'agree_staff' | 'disagree';
}

export interface AssessorStage1Feedback {
  review_id: string;
  assessor_id: string;
  assessor_name: string;
  organization: string | null;
  status: string;
  total_score: number;
  strengths: string | null;
  recommendations: string | null;
  criteria_scores: Record<string, AssessorCriterionInput>;
  submitted_at: string | null;
}

export interface Stage1SubmissionRecord {
  id: string;
  user_id: string;
  unit_code: string;
  year: string;
  status: string;
  total_score: number;
  submission_channel?: string | null;
  postal_tracking_no?: string | null;
  postal_attachment_url?: string | null;
  certified_by_name?: string | null;
  previously_awarded?: boolean;
  previous_award_year?: string | null;
  criteria: Record<string, { score?: number | null; desc?: string; summary?: string; file_url?: string | null; file_name?: string | null }>;
  staff_screening: Record<string, StaffScreeningEntry>;
  staff_screened_score: number | null;
  staff_screening_status: 'pending' | 'in_progress' | 'completed';
  staff_screening_summary: string | null;
  staff_screened_by_name: string | null;
  staff_screened_at: string | null;
  stage1_resolution: Record<string, Stage1ResolutionEntry>;
  stage1_resolution_status: 'pending' | 'in_progress' | 'resolved';
  stage1_meeting_no: string | null;
  stage1_meeting_date: string | null;
  stage1_meeting_note: string | null;
  stage1_resolved_by_name: string | null;
  stage1_resolved_at: string | null;
  stage1_resolution_history: Stage1ResolutionHistoryItem[];
  stage1_avg_score: number | null;
  stage1_passed: boolean | null;
  center_name: string;
  province: string;
  district?: string;
  subdistrict?: string;
  assessor_reviews?: AssessorStage1Feedback[];
}
