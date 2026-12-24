/**
 * สคริปต์ซิงก์ข้อมูลทะเบียนศูนย์ฯ คณะทำงาน และผลการประเมิน
 * จากฐานข้อมูล UMD (Master Source) -> ไปยังฐานข้อมูล All_KSR โดยตรง (เลิกพึ่ง Google Sheets)
 *
 * การใช้งาน:
 *   node scripts/sync-umd-to-allksr.mjs [--dry-run]
 *
 * ตัวแปรสภาพแวดล้อมที่ต้องตั้งค่า:
 *   - DATABASE_URL: Postgres Connection String ของ UMD (ต้นทาง)
 *   - ALL_KSR_DATABASE_URL: Postgres Connection String ของ All_KSR (ปลายทาง)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadLocalEnv() {
  const envPath = path.join(rootDir, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}
loadLocalEnv();

const DRY_RUN = process.argv.includes('--dry-run');
const SRC_URL = process.env.DATABASE_URL || '';
const DST_URL = process.env.ALL_KSR_DATABASE_URL || '';

const CENTER_COLS = [
  'legacy_rowkey', 'center_code', 'abbreviation', 'name',
  'center_type_current', 'center_type_original', 'center_type_new', 'status',
  'address_no', 'moo', 'village_or_building', 'road_soi',
  'province', 'district', 'subdistrict', 'postcode', 'region',
  'area_code', 'province_abbr', 'center_seq', 'phone', 'co_applicants_count',
  'has_signboard', 'latitude', 'longitude', 'raw_lat_long',
  'order_no', 'order_year', 'notes', 'venue_type', 'organization_type',
  'application_day', 'application_month', 'application_year',
  'has_score', 'has_qualification', 'order_date_day', 'order_date_month', 'order_date_year',
  'is_score_passed', 'termination_order_no', 'termination_order_year', 'termination_date', 'fiscal_year',
];

const COMMITTEE_COLS = [
  'legacy_committee_key', 'legacy_center_key', 'citizen_id', 'title', 'first_name', 'last_name',
  'ethnicity', 'nationality', 'address_no', 'moo', 'village_or_building', 'road_soi',
  'province', 'district', 'subdistrict', 'postcode', 'phone', 'fax', 'email',
  'is_establishment_applicant', 'is_trained_mediator', 'is_trained_center_committee',
  'training_batch', 'certificate_no', 'social_position', 'committee_role', 'term_status',
  'is_competent', 'has_no_imprisonment', 'order_no', 'order_year', 'order_seq',
  'extension_order_no', 'extension_order_year', 'amendment_order_no', 'amendment_order_year',
];

const ASSESSMENT_COLS = [
  'legacy_assessment_key', 'legacy_center_key', 'center_code', 'assessment_type',
  'center_name', 'province', 'district', 'subdistrict', 'fiscal_year', 'assessment_result', 'grade_tier',
];

function sanitizeVal(v) {
  if (typeof v !== 'string') return v === undefined ? null : v;
  const s = v.trim();
  if (!s || s === 'COMPUTED_VALUE' || /^#(REF|N\/A|VALUE|NAME|DIV\/0|ERROR)!?$/i.test(s)) return null;
  return s;
}

async function batchUpsert(pool, table, cols, rows, conflictCol, chunkSize = 400) {
  let done = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = [];
    const tuples = chunk.map((row, rIdx) => {
      const params = cols.map((c, cIdx) => {
        values.push(sanitizeVal(row[c]));
        return `$${rIdx * cols.length + cIdx + 1}`;
      });
      return `(${params.join(',')})`;
    });
    const updates = cols
      .filter((c) => c !== conflictCol)
      .map((c) => `${c} = EXCLUDED.${c}`)
      .join(', ');
    await pool.query(
      `INSERT INTO public.${table} (${cols.join(',')}) VALUES ${tuples.join(',')}
       ON CONFLICT (${conflictCol}) WHERE ${conflictCol} IS NOT NULL DO UPDATE SET ${updates}, updated_at = NOW()`,
      values
    );
    done += chunk.length;
  }
  console.log(`  [${table}] synced ${done.toLocaleString('en-US')} rows`);
}

async function main() {
  if (!SRC_URL) throw new Error('กรุณาตั้งค่า DATABASE_URL (ต้นทาง UMD)');
  if (!DRY_RUN && !DST_URL) {
    console.log('Skipping sync: ALL_KSR_DATABASE_URL is not configured.');
    return;
  }
  if (!DRY_RUN && DST_URL.includes('uvogfersksxhqznqsqhu')) {
    throw new Error('ABORTED: ALL_KSR_DATABASE_URL ชี้กลับมาที่ฐานข้อมูล UMD เอง!');
  }

  const src = new pg.Pool({ connectionString: SRC_URL, ssl: { rejectUnauthorized: false } });
  const dst = DRY_RUN ? null : new pg.Pool({ connectionString: DST_URL, ssl: { rejectUnauthorized: false } });

  try {
    console.log(`1. Reading master data from UMD Supabase${DRY_RUN ? ' (DRY RUN)' : ''}...`);
    const [cRes, mRes, aRes] = await Promise.all([
      src.query(`
        SELECT COALESCE(NULLIF(trim(legacy_rowkey), ''), id::text) AS legacy_rowkey,
          ${CENTER_COLS.slice(1).join(', ')}
        FROM public.mediation_centers
      `),
      src.query(`
        SELECT COALESCE(NULLIF(trim(cc.legacy_committee_key), ''), cc.id::text) AS legacy_committee_key,
          COALESCE(NULLIF(trim(cc.legacy_center_key), ''), NULLIF(trim(mc.legacy_rowkey), ''), mc.id::text) AS legacy_center_key,
          ${COMMITTEE_COLS.slice(2).map((c) => `cc.${c}`).join(', ')}
        FROM public.mediation_center_committees cc
        LEFT JOIN public.mediation_centers mc ON mc.id = cc.center_id
        WHERE COALESCE(cc.term_status, 'active') <> 'deleted'
      `),
      src.query(`
        SELECT COALESCE(NULLIF(trim(a.legacy_assessment_key), ''), a.id::text) AS legacy_assessment_key,
          COALESCE(NULLIF(trim(a.legacy_center_key), ''), NULLIF(trim(mc.legacy_rowkey), ''), mc.id::text) AS legacy_center_key,
          ${ASSESSMENT_COLS.slice(2).map((c) => `a.${c}`).join(', ')}
        FROM public.mediation_center_assessments a
        LEFT JOIN public.mediation_centers mc ON mc.id = a.center_id
      `),
    ]);

    console.log(
      `   Loaded: centers=${cRes.rows.length}, committees=${mRes.rows.length}, assessments=${aRes.rows.length}`
    );
    if (DRY_RUN) {
      console.log('Dry run passed cleanly (no writes performed).');
      return;
    }

    console.log('2. Widening legacy VARCHAR columns & ensuring unique upsert indexes on All_KSR...');
    await dst.query(`
      DO $$
      BEGIN
        ALTER TABLE public.mediation_center_committees
          ALTER COLUMN order_no TYPE TEXT,
          ALTER COLUMN order_year TYPE TEXT,
          ALTER COLUMN extension_order_no TYPE TEXT,
          ALTER COLUMN extension_order_year TYPE TEXT,
          ALTER COLUMN amendment_order_no TYPE TEXT,
          ALTER COLUMN amendment_order_year TYPE TEXT;
        ALTER TABLE public.mediation_center_assessments
          ALTER COLUMN fiscal_year TYPE TEXT,
          ALTER COLUMN center_code TYPE TEXT;
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;

      -- ลบแถวซ้ำจากสคริปต์ Python เดิมก่อนสร้าง Unique Index (เก็บแถวล่าสุดไว้)
      DELETE FROM public.mediation_center_committees a
      USING public.mediation_center_committees b
      WHERE a.legacy_committee_key IS NOT NULL
        AND a.legacy_committee_key = b.legacy_committee_key
        AND a.ctid < b.ctid;

      DELETE FROM public.mediation_center_assessments a
      USING public.mediation_center_assessments b
      WHERE a.legacy_assessment_key IS NOT NULL
        AND a.legacy_assessment_key = b.legacy_assessment_key
        AND a.ctid < b.ctid;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_mediation_centers_legacy_rowkey
        ON public.mediation_centers (legacy_rowkey) WHERE legacy_rowkey IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_mediation_center_committees_legacy_key
        ON public.mediation_center_committees (legacy_committee_key) WHERE legacy_committee_key IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_mediation_center_assessments_legacy_key
        ON public.mediation_center_assessments (legacy_assessment_key) WHERE legacy_assessment_key IS NOT NULL;
    `);

    console.log('3. Upserting into All_KSR Supabase...');
    await batchUpsert(dst, 'mediation_centers', CENTER_COLS, cRes.rows, 'legacy_rowkey');
    await batchUpsert(dst, 'mediation_center_committees', COMMITTEE_COLS, mRes.rows, 'legacy_committee_key');
    await batchUpsert(dst, 'mediation_center_assessments', ASSESSMENT_COLS, aRes.rows, 'legacy_assessment_key');

    console.log('4. Linking foreign key center_id on All_KSR...');
    await dst.query(`
      UPDATE public.mediation_center_committees cc
      SET center_id = mc.id
      FROM public.mediation_centers mc
      WHERE cc.legacy_center_key = mc.legacy_rowkey
        AND (cc.center_id IS NULL OR cc.center_id <> mc.id);

      UPDATE public.mediation_center_assessments a
      SET center_id = mc.id
      FROM public.mediation_centers mc
      WHERE a.legacy_center_key = mc.legacy_rowkey
        AND (a.center_id IS NULL OR a.center_id <> mc.id);
    `);

    console.log('UMD -> All_KSR direct database sync completed successfully!');
  } finally {
    await src.end();
    if (dst) await dst.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
