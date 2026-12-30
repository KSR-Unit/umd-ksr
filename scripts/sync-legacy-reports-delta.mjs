/**
 * สคริปต์ดูดข้อมูล "ส่วนต่างเฉพาะตารางรายงานผล 9 โมดูล" จาก Google Sheets เดิมเข้าสู่ UMD Production
 * ความปลอดภัย 100%:
 * - ไม่แตะ app_user_profiles, auth.users, mediation_centers, mediation_center_committees, อกตบ.
 * - ไม่ทับข้อมูลที่ศูนย์กรอกตรงบนเว็บ UMD (legacy_id IS NULL)
 * - ใช้โหมด INSERT เฉพาะ legacy_id ที่ยังไม่มีในฐานข้อมูล (และอัปเดตเฉพาะสถานะ Deleted หากถูกลบในชีตเดิม)
 * - ค่าเริ่มต้นเป็นโหมดตรวจสอบ (--dry-run) ต้องระบุ --apply จึงจะเขียนลงฐานข้อมูลจริง
 *
 * วิธีใช้งาน:
 *   node scripts/sync-legacy-reports-delta.mjs           # ตรวจสอบส่วนต่าง (Dry-Run)
 *   node scripts/sync-legacy-reports-delta.mjs --apply   # นำเข้าส่วนต่างจริง
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv() {
  const envPath = path.join(rootDir, '.env.local');
  if (!fs.existsSync(envPath)) throw new Error('ไม่พบไฟล์ .env.local');
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) {
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  }
}
loadEnv();

const APPLY = process.argv.includes('--apply');
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DATABASE_URL = process.env.DATABASE_URL;

if (!SUPABASE_URL || !SERVICE_KEY || !DATABASE_URL) {
  throw new Error('กรุณาตั้งค่า NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY และ DATABASE_URL');
}

const sbAdmin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const SHEETS = {
  MAIN: '1kkoLj7lYu7ZuM0kzPXt4-MdxRRei8XzgmyIC2Ch_X2w',
  EMS: '1fuZM_ZGM7BrCF5gk9OcBz0rGND8b6xP10SEOQLCqrcU',
  OTHER_LAWS: '1qXIE8QJ0ckiwtELOiyU76BYQKNtUIvmczBLtMHsjmhY',
  ZERO: '1br1_xXzyky_f0d9brScyyA1fO64hU2ykeLi2Jc0-kck',
  FUND: '1FtqWewVX481pvidlpLuS4rCm7hsH3mCDEXZOsFExqFU',
};

function parseCsv(text) {
  const rows = [];
  let cur = [];
  let val = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') {
        val += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        val += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      cur.push(val);
      val = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      cur.push(val);
      rows.push(cur);
      cur = [];
      val = '';
    } else {
      val += ch;
    }
  }
  if (val || cur.length) {
    cur.push(val);
    rows.push(cur);
  }
  return rows;
}

async function fetchSheetRows(spreadsheetId, sheetName) {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ดึงชีท ${sheetName} ไม่สำเร็จ: HTTP ${res.status}`);
  const text = await res.text();
  if (text.trim().startsWith('<!DOCTYPE')) throw new Error(`ชีท ${sheetName} ติดสิทธิ์การเข้าถึง`);
  const rows = parseCsv(text);
  const headers = (rows[0] || []).map((h) => String(h || '').trim());
  const data = rows.slice(1).filter((r) => r.some((c) => String(c || '').trim() !== ''));
  return { headers, data };
}

const fixedAbnormalYears = [];

function normalizeYearCE(y, ctx = '') {
  let yr = parseInt(y, 10);
  if (Number.isNaN(yr)) return null;
  if (yr >= 2400) yr -= 543;
  // แก้กรณีพิมพ์ พ.ศ. ผิดเป็น 2065–2075 (เช่น 2069 แทน 2569 -> 2026)
  if (yr >= 2055 && yr <= 2099) {
    const fixed = yr - 43;
    fixedAbnormalYears.push(`${ctx}: ${yr} -> ${fixed}`);
    yr = fixed;
  }
  if (yr < 1990 || yr > 2035) return null;
  return yr;
}

function makeSafeDateStr(y, m, d, ctx = '') {
  const yr = normalizeYearCE(y, ctx);
  const mo = parseInt(m, 10);
  let da = parseInt(d, 10);
  if (!yr || Number.isNaN(mo) || Number.isNaN(da) || mo < 1 || mo > 12 || da < 1) return null;
  const maxDay = new Date(yr, mo, 0).getDate();
  if (da > maxDay) da = maxDay;
  return `${String(yr).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}

function parseFlexibleDate(raw, ctx = '') {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return makeSafeDateStr(iso[1], iso[2], iso[3], ctx);
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) return makeSafeDateStr(dmy[3], dmy[2], dmy[1], ctx);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return makeSafeDateStr(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate(), ctx);
  }
  return null;
}

function parseFlexibleTimestamp(raw, fallbackDateStr = null) {
  if (raw) {
    const s = String(raw).trim();
    const dmyTime = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (dmyTime) {
      const datePart = makeSafeDateStr(dmyTime[3], dmyTime[2], dmyTime[1]);
      if (datePart) {
        const hh = String(parseInt(dmyTime[4] || '0', 10)).padStart(2, '0');
        const mm = String(parseInt(dmyTime[5] || '0', 10)).padStart(2, '0');
        const ss = String(parseInt(dmyTime[6] || '0', 10)).padStart(2, '0');
        return `${datePart}T${hh}:${mm}:${ss}+07:00`;
      }
    }
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime()) && dt.getFullYear() > 1990 && dt.getFullYear() < 2040) {
      return dt.toISOString();
    }
  }
  if (fallbackDateStr) return `${fallbackDateStr}T09:00:00+07:00`;
  return new Date().toISOString();
}

function parseNum(raw) {
  if (raw === null || raw === undefined || raw === '') return 0;
  const n = parseFloat(String(raw).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function findCol(headers, candidates) {
  const lower = candidates.map((c) => c.toLowerCase());
  return headers.findIndex((h) => lower.includes(h.toLowerCase()));
}

async function applyDeltaTable(pool, tableName, parsedRows) {
  const res = await pool.query(
    `SELECT legacy_id, status FROM public.${tableName} WHERE legacy_id IS NOT NULL`
  );
  const existingMap = new Map(res.rows.map((r) => [r.legacy_id, r.status]));

  const toInsert = [];
  const toMarkDeleted = [];
  for (const row of parsedRows) {
    if (!existingMap.has(row.legacy_id)) {
      toInsert.push(row);
    } else if (row.status === 'Deleted' && existingMap.get(row.legacy_id) !== 'Deleted') {
      toMarkDeleted.push(row.legacy_id);
    }
  }

  if (APPLY && toInsert.length > 0) {
    for (let i = 0; i < toInsert.length; i += 300) {
      const chunk = toInsert.slice(i, i + 300);
      const { error } = await sbAdmin
        .from(tableName)
        .upsert(chunk, { onConflict: 'legacy_id', ignoreDuplicates: true });
      if (error) throw new Error(`Insert ${tableName} chunk ${i} failed: ${error.message}`);
    }
  }

  if (APPLY && toMarkDeleted.length > 0) {
    await pool.query(
      `UPDATE public.${tableName} SET status = 'Deleted' WHERE legacy_id = ANY($1::text[])`,
      [toMarkDeleted]
    );
  }

  return {
    table: tableName,
    sheetTotal: parsedRows.length,
    existingLegacy: existingMap.size,
    newRows: toInsert.length,
    newlyDeleted: toMarkDeleted.length,
  };
}

async function main() {
  console.log(`\n=== ซิงก์ส่วนต่างรายงานผล 9 โมดูลจาก Google Sheets เดิม (${APPLY ? 'APPLY — เขียนลงฐานข้อมูลจริง' : 'DRY-RUN — ตรวจสอบอย่างเดียว'}) ===\n`);

  const pool = new pg.Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  try {
    const profRes = await pool.query(`SELECT id, unit_code, center_code, role FROM public.app_user_profiles`);
    const unitToUuid = new Map();
    let adminUuid = null;
    for (const p of profRes.rows) {
      if (p.unit_code) unitToUuid.set(String(p.unit_code).trim().toUpperCase(), p.id);
      if (p.center_code) unitToUuid.set(String(p.center_code).trim().toUpperCase(), p.id);
      if (p.role === 'admin' && !adminUuid) adminUuid = p.id;
    }

    const unresolvedCodes = new Set();
    const resolveUser = (rawUid) => {
      const clean = String(rawUid || '').trim();
      const found = unitToUuid.get(clean.toUpperCase());
      if (!found && clean) unresolvedCodes.add(clean);
      return { user_id: found || adminUuid, unit_code: clean || 'ADMIN' };
    };

    const [meetS, planS, actS, trS, bgS, emsS, olS, zrS, fdS] = await Promise.all([
      fetchSheetRows(SHEETS.MAIN, 'Meeting'),
      fetchSheetRows(SHEETS.MAIN, 'Plan'),
      fetchSheetRows(SHEETS.MAIN, 'Activity'),
      fetchSheetRows(SHEETS.MAIN, 'Training'),
      fetchSheetRows(SHEETS.MAIN, 'Budget'),
      fetchSheetRows(SHEETS.EMS, 'EMSReport'),
      fetchSheetRows(SHEETS.OTHER_LAWS, 'OtherLaws'),
      fetchSheetRows(SHEETS.ZERO, 'ZeroReport'),
      fetchSheetRows(SHEETS.FUND, 'Requests'),
    ]);

    const extractMeta = (headers) => ({
      fileIdx: findCol(headers, ['filelink', 'file_link', 'เอกสาร']),
      statusIdx: findCol(headers, ['status']),
      tsIdx: findCol(headers, ['timestamp']),
      repIdx: findCol(headers, ['reportername']),
      phoneIdx: findCol(headers, ['reporterphone']),
      srcIdx: findCol(headers, ['sourceinfo']),
      srcConIdx: findCol(headers, ['sourcecontact']),
    });

    // 1. Meeting
    const mm = extractMeta(meetS.headers);
    const meetMap = new Map();
    meetS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `M-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const dt = parseFlexibleDate(r[2], legacyId);
      meetMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, meeting_date: dt,
        meeting_name: String(r[3] || '').trim() || '(ไม่ระบุหัวข้อประชุม)',
        location: String(r[4] || '').trim() || null,
        summary: String(r[5] || '').trim() || null,
        file_link: mm.fileIdx >= 0 ? String(r[mm.fileIdx] || '').trim() || null : null,
        status: mm.statusIdx >= 0 && String(r[mm.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: mm.repIdx >= 0 ? String(r[mm.repIdx] || '').trim() || null : null,
        reporter_phone: mm.phoneIdx >= 0 ? String(r[mm.phoneIdx] || '').trim() || null : null,
        source_info: mm.srcIdx >= 0 ? String(r[mm.srcIdx] || '').trim() || null : null,
        source_contact: mm.srcConIdx >= 0 ? String(r[mm.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(mm.tsIdx >= 0 ? r[mm.tsIdx] : null, dt),
      });
    });

    // 2. Plan
    const pm = extractMeta(planS.headers);
    const planMap = new Map();
    planS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `P-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      let yr = String(r[2] || '').trim().replace(/\.0+$/, '');
      if (/^\d{4}$/.test(yr) && parseInt(yr, 10) < 2400) yr = String(parseInt(yr, 10) + 543);
      planMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, year: yr || '2569',
        title: String(r[3] || '').trim() || '(ไม่ระบุชื่อแผนงาน)',
        description: String(r[4] || '').trim() || null,
        activities: [],
        file_link: pm.fileIdx >= 0 ? String(r[pm.fileIdx] || '').trim() || null : null,
        status: pm.statusIdx >= 0 && String(r[pm.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: pm.repIdx >= 0 ? String(r[pm.repIdx] || '').trim() || null : null,
        reporter_phone: pm.phoneIdx >= 0 ? String(r[pm.phoneIdx] || '').trim() || null : null,
        source_info: pm.srcIdx >= 0 ? String(r[pm.srcIdx] || '').trim() || null : null,
        source_contact: pm.srcConIdx >= 0 ? String(r[pm.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(pm.tsIdx >= 0 ? r[pm.tsIdx] : null),
      });
    });

    // 3. Activity
    const am = extractMeta(actS.headers);
    const actMap = new Map();
    actS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `A-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const dt = parseFlexibleDate(r[2], legacyId);
      actMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, activity_date: dt,
        activity_name: String(r[3] || '').trim() || '(ไม่ระบุชื่อกิจกรรม)',
        location: String(r[4] || '').trim() || null,
        summary: String(r[5] || '').trim() || null,
        file_link: am.fileIdx >= 0 ? String(r[am.fileIdx] || '').trim() || null : null,
        status: am.statusIdx >= 0 && String(r[am.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: am.repIdx >= 0 ? String(r[am.repIdx] || '').trim() || null : null,
        reporter_phone: am.phoneIdx >= 0 ? String(r[am.phoneIdx] || '').trim() || null : null,
        source_info: am.srcIdx >= 0 ? String(r[am.srcIdx] || '').trim() || null : null,
        source_contact: am.srcConIdx >= 0 ? String(r[am.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(am.tsIdx >= 0 ? r[am.tsIdx] : null, dt),
      });
    });

    // 4. Training
    const tm = extractMeta(trS.headers);
    const trMap = new Map();
    trS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `T-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const dt = parseFlexibleDate(r[2], legacyId);
      const loc = String(r[4] || '').trim();
      trMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, training_date: dt, end_date: dt,
        training_format: /ออนไลน์|zoom|teams|webex|meet|e-learning/i.test(loc) ? 'ออนไลน์' : 'ออนไซต์',
        course_name: String(r[3] || '').trim() || '(ไม่ระบุชื่อหลักสูตร)',
        location: loc || null,
        unit_training: String(r[5] || '').trim() || null,
        summary: String(r[6] || '').trim() || null,
        file_link: tm.fileIdx >= 0 ? String(r[tm.fileIdx] || '').trim() || null : null,
        status: tm.statusIdx >= 0 && String(r[tm.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: tm.repIdx >= 0 ? String(r[tm.repIdx] || '').trim() || null : null,
        reporter_phone: tm.phoneIdx >= 0 ? String(r[tm.phoneIdx] || '').trim() || null : null,
        source_info: tm.srcIdx >= 0 ? String(r[tm.srcIdx] || '').trim() || null : null,
        source_contact: tm.srcConIdx >= 0 ? String(r[tm.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(tm.tsIdx >= 0 ? r[tm.tsIdx] : null, dt),
      });
    });

    // 5. Budget
    const bm = extractMeta(bgS.headers);
    const bgMap = new Map();
    bgS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `B-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const appDt = parseFlexibleDate(r[3], legacyId);
      const endDt = parseFlexibleDate(r[5], legacyId);
      const budgetAmt = parseNum(r[4]);
      const refundAmt = parseNum(r[6]);
      bgMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code,
        project_name: String(r[2] || '').trim() || '(ไม่ระบุชื่อโครงการ)',
        approval_date: appDt, end_date: endDt,
        budget_amount: budgetAmt, actual_spent: Math.max(0, budgetAmt - refundAmt), refund_amount: refundAmt,
        workflow_stage: refundAmt > 0 ? 'รายงานผลแล้ว' : 'ได้รับอนุมัติ/อยู่ระหว่างจัด',
        summary: String(r[7] || '').trim() || null,
        file_link: bm.fileIdx >= 0 ? String(r[bm.fileIdx] || '').trim() || null : null,
        status: bm.statusIdx >= 0 && String(r[bm.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: bm.repIdx >= 0 ? String(r[bm.repIdx] || '').trim() || null : null,
        reporter_phone: bm.phoneIdx >= 0 ? String(r[bm.phoneIdx] || '').trim() || null : null,
        source_info: bm.srcIdx >= 0 ? String(r[bm.srcIdx] || '').trim() || null : null,
        source_contact: bm.srcConIdx >= 0 ? String(r[bm.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(bm.tsIdx >= 0 ? r[bm.tsIdx] : null, appDt),
      });
    });

    // 6. EMSReport
    const em = extractMeta(emsS.headers);
    const emsMap = new Map();
    emsS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `Re-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const startDt = parseFlexibleDate(r[3], legacyId);
      const endDt = parseFlexibleDate(r[7], legacyId) || startDt;
      emsMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code,
        case_no: String(r[2] || '').trim() || '-',
        start_date_mediation: startDt, end_date_mediation: endDt,
        case_type: String(r[4] || '').trim() || null,
        case_status: String(r[5] || '').trim() || null,
        value_in_dispute: parseNum(r[6]),
        case_final: String(r[8] || '').trim() || null,
        summary: String(r[9] || '').trim() || null,
        file_link: em.fileIdx >= 0 ? String(r[em.fileIdx] || '').trim() || null : null,
        status: em.statusIdx >= 0 && String(r[em.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: em.repIdx >= 0 ? String(r[em.repIdx] || '').trim() || null : null,
        reporter_phone: em.phoneIdx >= 0 ? String(r[em.phoneIdx] || '').trim() || null : null,
        source_info: em.srcIdx >= 0 ? String(r[em.srcIdx] || '').trim() || null : null,
        source_contact: em.srcConIdx >= 0 ? String(r[em.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(em.tsIdx >= 0 ? r[em.tsIdx] : null, endDt || startDt),
      });
    });

    // 7. OtherLaws
    const om = extractMeta(olS.headers);
    const olMap = new Map();
    olS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `L-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const dt = parseFlexibleDate(r[2], legacyId);
      olMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, report_date: dt,
        dispute_type: String(r[3] || '').trim() || '(ไม่ระบุประเภทกฎหมาย)',
        details: String(r[4] || '').trim() || null,
        action_type: String(r[5] || '').trim() || null,
        action_detail: String(r[6] || '').trim() || null,
        file_link: om.fileIdx >= 0 ? String(r[om.fileIdx] || '').trim() || null : null,
        status: om.statusIdx >= 0 && String(r[om.statusIdx] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        reporter_name: om.repIdx >= 0 ? String(r[om.repIdx] || '').trim() || null : null,
        reporter_phone: om.phoneIdx >= 0 ? String(r[om.phoneIdx] || '').trim() || null : null,
        source_info: om.srcIdx >= 0 ? String(r[om.srcIdx] || '').trim() || null : null,
        source_contact: om.srcConIdx >= 0 ? String(r[om.srcConIdx] || '').trim() || null : null,
        created_at: parseFlexibleTimestamp(om.tsIdx >= 0 ? r[om.tsIdx] : null, dt),
      });
    });

    // 8. ZeroReport
    const zrMap = new Map();
    zrS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `ZR-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const mo = parseInt(r[2], 10);
      let yr = parseInt(r[3], 10);
      if (!mo || mo < 1 || mo > 12 || Number.isNaN(yr)) return;
      if (yr < 2400) yr += 543;
      zrMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code, month: mo, year: yr,
        reporter_name: String(r[4] || '').trim() || null,
        reporter_position: String(r[5] || '').trim() || null,
        reporter_phone: String(r[6] || '').trim() || null,
        status: String(r[8] || '').trim().toLowerCase() === 'deleted' ? 'Deleted' : 'Active',
        created_at: parseFlexibleTimestamp(r[7]),
      });
    });

    // 9. Fund Requests
    const fdMap = new Map();
    fdS.data.forEach((r, i) => {
      const legacyId = String(r[0] || '').trim() || `FND-LEGACY-${i + 1}`;
      const { user_id, unit_code } = resolveUser(r[1]);
      const evDt = parseFlexibleDate(r[7], legacyId);
      fdMap.set(legacyId, {
        legacy_id: legacyId, user_id, unit_code,
        center_name: String(r[2] || '').trim() || null,
        project_name: String(r[4] || '').trim() || '(ไม่ระบุชื่อโครงการ)',
        target_group: String(r[5] || '').trim() || null,
        target_count: parseInt(r[6], 10) || 100,
        event_date: evDt, end_date: evDt,
        budget_request: parseNum(r[8]),
        project_file: String(r[9] || '').trim() || null,
        speaker_file: String(r[10] || '').trim() || null,
        status: String(r[11] || 'รอดำเนินการ').trim() || 'รอดำเนินการ',
        feedback: String(r[12] || '').trim() || null,
        created_at: parseFlexibleTimestamp(r[3], evDt),
        updated_at: parseFlexibleTimestamp(r[3], evDt),
      });
    });

    const results = [
      await applyDeltaTable(pool, 'dispute_ems_reports', [...emsMap.values()]),
      await applyDeltaTable(pool, 'dispute_other_laws', [...olMap.values()]),
      await applyDeltaTable(pool, 'mediation_meetings', [...meetMap.values()]),
      await applyDeltaTable(pool, 'mediation_activities', [...actMap.values()]),
      await applyDeltaTable(pool, 'mediation_trainings', [...trMap.values()]),
      await applyDeltaTable(pool, 'mediation_zero_reports', [...zrMap.values()]),
      await applyDeltaTable(pool, 'pmo_center_plans', [...planMap.values()]),
      await applyDeltaTable(pool, 'pmo_center_budgets', [...bgMap.values()]),
      await applyDeltaTable(pool, 'mediation_fund_requests', [...fdMap.values()]),
    ];

    console.table(results);
    const totalNew = results.reduce((s, x) => s + x.newRows, 0);
    const totalDel = results.reduce((s, x) => s + x.newlyDeleted, 0);
    console.log(`รวมรายการใหม่: ${totalNew.toLocaleString('en-US')} รายการ | อัปเดตสถานะลบ: ${totalDel.toLocaleString('en-US')} รายการ`);
    console.log(`รหัสศูนย์ที่ไม่พบใน app_user_profiles: ${unresolvedCodes.size} รหัส`, [...unresolvedCodes]);
    console.log(`วันที่ปีผิดปกติที่แก้ไขอัตโนมัติ: ${fixedAbnormalYears.length} รายการ`, fixedAbnormalYears.slice(0, 10));
    console.log(APPLY ? '\n✅ นำเข้าส่วนต่างลงฐานข้อมูล Production เรียบร้อยแล้ว!' : '\nℹ️ โหมด DRY-RUN เสร็จสิ้น (ยังไม่ได้เขียนลงฐานข้อมูล — รันด้วย --apply เพื่อนำเข้าจริง)');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('❌ Delta Sync Error:', err.message);
  process.exit(1);
});
