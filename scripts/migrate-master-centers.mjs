import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import { syncLegacyOrdersFromSheets } from './lib/syncLegacyOrders.mjs';

const SHEET1_ID = '1SmxXS_DOKr_o8z7ShnRNHwZMBUzw62ZQVAJ_9K1j1uw'; // DBUC & คณะทำงาน
const SHEET2_ID = '1e4G1abaJHn-dI7rMJnllderWTT6dBkmb9ET9wsktoZ0'; // คะแนนตรวจตั้ง & คะแนนประจำปี
const CRED_PATH = '/Volumes/Seagate/Dev/KorSorRor/All_KSR/credentials/google-service-account.json';

const REGION_MAP = {
  กรุงเทพมหานคร: 'ภาคกลาง', นนทบุรี: 'ภาคกลาง', ปทุมธานี: 'ภาคกลาง', สมุทรปราการ: 'ภาคกลาง',
  สมุทรสาคร: 'ภาคกลาง', สมุทรสงคราม: 'ภาคกลาง', นครปฐม: 'ภาคกลาง', พระนครศรีอยุธยา: 'ภาคกลาง',
  สระบุรี: 'ภาคกลาง', ลพบุรี: 'ภาคกลาง', สิงห์บุรี: 'ภาคกลาง', ชัยนาท: 'ภาคกลาง', อ่างทอง: 'ภาคกลาง',
  เชียงใหม่: 'ภาคเหนือ', เชียงราย: 'ภาคเหนือ', ลำปาง: 'ภาคเหนือ', ลำพูน: 'ภาคเหนือ',
  แม่ฮ่องสอน: 'ภาคเหนือ', น่าน: 'ภาคเหนือ', พะเยา: 'ภาคเหนือ', แพร่: 'ภาคเหนือ',
  อุตรดิตถ์: 'ภาคเหนือ', พิษณุโลก: 'ภาคเหนือ', สุโขทัย: 'ภาคเหนือ', ตาก: 'ภาคเหนือ',
  กำแพงเพชร: 'ภาคเหนือ', พิจิตร: 'ภาคเหนือ', นครสวรรค์: 'ภาคเหนือ', อุทัยธานี: 'ภาคเหนือ',
  นครราชสีมา: 'ภาคตะวันออกเฉียงเหนือ', ขอนแก่น: 'ภาคตะวันออกเฉียงเหนือ', อุบลราชธานี: 'ภาคตะวันออกเฉียงเหนือ',
  อุดรธานี: 'ภาคตะวันออกเฉียงเหนือ', บุรีรัมย์: 'ภาคตะวันออกเฉียงเหนือ', สุรินทร์: 'ภาคตะวันออกเฉียงเหนือ',
  ศรีสะเกษ: 'ภาคตะวันออกเฉียงเหนือ', ร้อยเอ็ด: 'ภาคตะวันออกเฉียงเหนือ', สกลนคร: 'ภาคตะวันออกเฉียงเหนือ',
  กาฬสินธุ์: 'ภาคตะวันออกเฉียงเหนือ', มหาสารคาม: 'ภาคตะวันออกเฉียงเหนือ', ชัยภูมิ: 'ภาคตะวันออกเฉียงเหนือ',
  มุกดาหาร: 'ภาคตะวันออกเฉียงเหนือ', ยโสธร: 'ภาคตะวันออกเฉียงเหนือ', หนองคาย: 'ภาคตะวันออกเฉียงเหนือ',
  เลย: 'ภาคตะวันออกเฉียงเหนือ', หนองบัวลำภู: 'ภาคตะวันออกเฉียงเหนือ', บึงกาฬ: 'ภาคตะวันออกเฉียงเหนือ',
  อำนาจเจริญ: 'ภาคตะวันออกเฉียงเหนือ', นครพนม: 'ภาคตะวันออกเฉียงเหนือ',
  ชลบุรี: 'ภาคตะวันออก', ระยอง: 'ภาคตะวันออก', จันทบุรี: 'ภาคตะวันออก', ตราด: 'ภาคตะวันออก',
  ฉะเชิงเทรา: 'ภาคตะวันออก', ปราจีนบุรี: 'ภาคตะวันออก', สระแก้ว: 'ภาคตะวันออก', นครนายก: 'ภาคตะวันออก',
  ราชบุรี: 'ภาคตะวันตก', กาญจนบุรี: 'ภาคตะวันตก', สุพรรณบุรี: 'ภาคตะวันตก', เพชรบุรี: 'ภาคตะวันตก', ประจวบคีรีขันธ์: 'ภาคตะวันตก',
  สงขลา: 'ภาคใต้', ภูเก็ต: 'ภาคใต้', สุราษฎร์ธานี: 'ภาคใต้', นครศรีธรรมราช: 'ภาคใต้',
  กระบี่: 'ภาคใต้', พังงา: 'ภาคใต้', ตรัง: 'ภาคใต้', พัทลุง: 'ภาคใต้', สตูล: 'ภาคใต้',
  ระนอง: 'ภาคใต้', ชุมพร: 'ภาคใต้', ปัตตานี: 'ภาคใต้', ยะลา: 'ภาคใต้', นราธิวาส: 'ภาคใต้',
};

const b64url = (input) => Buffer.from(input).toString('base64url');

async function getGoogleAccessToken() {
  const sa = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
    ? JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON)
    : JSON.parse(fs.readFileSync(CRED_PATH, 'utf8'));
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const sig = signer.sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${payload}.${sig}`,
    }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`Google OAuth failed: ${JSON.stringify(json)}`);
  return json.access_token;
}

async function fetchSheet(token, sheetId, range) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const json = await res.json();
  if (!res.ok) throw new Error(`Sheets API error (${range}): ${JSON.stringify(json)}`);
  return json.values || [];
}

const cell = (r, i) => {
  if (!r[i]) return null;
  const s = String(r[i]).trim();
  if (!s || s === 'COMPUTED_VALUE' || /^#(REF|N\/A|VALUE|NAME|DIV\/0|ERROR)!?$/i.test(s)) return null;
  return s;
};

function parseLatLng(raw) {
  if (!raw) return [null, null];
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length >= 2 && parts[0] >= 5 && parts[0] <= 21 && parts[1] >= 97 && parts[1] <= 106) {
    return [parts[0], parts[1]];
  }
  return [null, null];
}

async function batchUpsert(pool, table, cols, rows, conflictTarget, chunkSize = 350) {
  let done = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const values = [];
    const placeholders = chunk.map((row, rIdx) => {
      const p = cols.map((c, cIdx) => {
        values.push(row[c] === undefined ? null : row[c]);
        return `$${rIdx * cols.length + cIdx + 1}`;
      });
      return `(${p.join(',')})`;
    });
    const updates = cols
      .filter((c) => !conflictTarget.includes(c))
      .map((c) => `${c} = EXCLUDED.${c}`)
      .join(', ');
    const sql = `
      INSERT INTO public.${table} (${cols.join(',')})
      VALUES ${placeholders.join(',')}
      ON CONFLICT (${conflictTarget.join(',')}) DO UPDATE SET ${updates}, updated_at = NOW()
    `;
    await pool.query(sql, values);
    done += chunk.length;
    console.log(`  [${table}] ${done}/${rows.length}`);
  }
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  try {
    console.log('1. Applying master center tables & RLS from supabase/schema.sql...');
    const schemaSql = fs.readFileSync(path.join(process.cwd(), 'supabase/schema.sql'), 'utf8');
    const masterIdx = schemaSql.indexOf('-- 5. กลุ่มทะเบียนศูนย์ไกล่เกลี่ย');
    if (masterIdx === -1) throw new Error('Section 5 not found in supabase/schema.sql');
    await pool.query(schemaSql.slice(masterIdx));

    console.log('2. Authenticating Google Sheets API...');
    const token = await getGoogleAccessToken();

    // --- DBUC -> mediation_centers ---
    const dbucRows = await fetchSheet(token, SHEET1_ID, 'DBUC!A:AW');
    const centerMap = new Map();
    for (const r of dbucRows.slice(1)) {
      const rowkey = cell(r, 21);
      if (!rowkey) continue;
      const code = cell(r, 3) || `ศกช.-${rowkey}`;
      const prov = cell(r, 12) || 'ไม่ระบุ';
      const [lat, lng] = parseLatLng(cell(r, 28));
      const termNo = cell(r, 44);
      const hasRealTerm = Boolean(termNo) && !termNo.startsWith('-') && termNo !== '0';
      const termDate = [cell(r, 46), cell(r, 47), cell(r, 48)].filter(Boolean).join(' ') || null;
      centerMap.set(rowkey, {
        legacy_rowkey: rowkey,
        center_code: code,
        abbreviation: cell(r, 4) || 'ศกช.',
        name: cell(r, 10) || `ศูนย์ไกล่เกลี่ยฯ ${code}`,
        center_type_current: cell(r, 5),
        center_type_original: cell(r, 6),
        center_type_new: cell(r, 7),
        status: hasRealTerm ? 'ยุติ' : (cell(r, 0) || 'ขึ้นทะเบียนแล้ว'),
        address_no: cell(r, 8),
        moo: cell(r, 9),
        village_or_building: cell(r, 10),
        road_soi: cell(r, 11),
        province: prov,
        district: cell(r, 13) || '',
        subdistrict: cell(r, 14) || '',
        postcode: cell(r, 15),
        region: REGION_MAP[prov] || 'อื่นๆ',
        area_code: cell(r, 16),
        province_abbr: cell(r, 17),
        center_seq: cell(r, 18),
        phone: cell(r, 19),
        co_applicants_count: /^\d+$/.test(cell(r, 20) || '') ? Number(cell(r, 20)) : 0,
        has_signboard: cell(r, 26),
        latitude: lat,
        longitude: lng,
        raw_lat_long: cell(r, 28),
        order_no: cell(r, 29),
        order_year: cell(r, 30),
        notes: cell(r, 31),
        venue_type: cell(r, 32),
        organization_type: cell(r, 33),
        application_day: cell(r, 34),
        application_month: cell(r, 35),
        application_year: cell(r, 36),
        has_score: cell(r, 37) === 'TRUE',
        has_qualification: cell(r, 38) === 'TRUE',
        order_date_day: cell(r, 39),
        order_date_month: cell(r, 40),
        order_date_year: cell(r, 41),
        is_score_passed: cell(r, 42) === 'TRUE',
        termination_order_no: cell(r, 44),
        termination_order_year: cell(r, 45),
        termination_date: termDate,
        fiscal_year: cell(r, 30) || '2568',
      });
    }
    const centers = [...centerMap.values()];
    console.log(`3. Upserting mediation_centers (${centers.length})...`);
    await batchUpsert(pool, 'mediation_centers', Object.keys(centers[0]), centers, ['legacy_rowkey']);

    // --- คณะทำงาน -> mediation_center_committees ---
    const commRows = await fetchSheet(token, SHEET1_ID, 'คณะทำงาน!A:AS');
    const commMap = new Map();
    let commSeq = 0;
    for (const r of commRows.slice(1)) {
      const firstName = cell(r, 4);
      const lastName = cell(r, 5);
      const isBlankOrDash = (s) => !s || /^[-–—.*\s]+$/.test(s);
      if (isBlankOrDash(firstName) && isBlankOrDash(lastName)) continue;
      commSeq++;
      const resolvedFirst = isBlankOrDash(firstName) ? lastName : firstName;
      const resolvedLast = isBlankOrDash(firstName) ? '' : (isBlankOrDash(lastName) ? '' : lastName);
      const centerKey = cell(r, 1);
      let key = cell(r, 44) || `comm-${commSeq}`;
      const prev = commMap.get(key);
      if (
        prev &&
        (prev.first_name !== resolvedFirst || prev.last_name !== resolvedLast || prev.legacy_center_key !== centerKey)
      ) {
        key = `${key}-r${commSeq}`;
      }
      const role = cell(r, 25) || 'คณะทำงาน';
      commMap.set(key, {
        legacy_committee_key: key,
        legacy_center_key: centerKey,
        citizen_id: cell(r, 2),
        title: cell(r, 3),
        first_name: resolvedFirst,
        last_name: resolvedLast,
        ethnicity: cell(r, 6) || 'ไทย',
        nationality: cell(r, 7) || 'ไทย',
        address_no: cell(r, 8),
        moo: cell(r, 9),
        village_or_building: cell(r, 10),
        road_soi: cell(r, 11),
        province: cell(r, 12) || 'ไม่ระบุ',
        district: cell(r, 13) || '',
        subdistrict: cell(r, 14) || '',
        postcode: cell(r, 15),
        phone: cell(r, 16),
        fax: cell(r, 17),
        email: cell(r, 18),
        is_establishment_applicant: cell(r, 19) === 'TRUE',
        is_trained_mediator: cell(r, 20) === 'TRUE',
        is_trained_center_committee: cell(r, 21) === 'TRUE',
        training_batch: cell(r, 22),
        certificate_no: cell(r, 23),
        social_position: cell(r, 24),
        committee_role: role,
        term_status: role.includes('หมดวาระ') ? 'expired' : 'active',
        is_competent: cell(r, 27) !== 'FALSE',
        has_no_imprisonment: cell(r, 28) !== 'FALSE',
        order_no: cell(r, 29),
        order_year: cell(r, 30),
        order_seq: cell(r, 31),
        extension_order_no: cell(r, 33),
        extension_order_year: cell(r, 34),
        amendment_order_no: cell(r, 35),
        amendment_order_year: cell(r, 36),
      });
    }
    const committees = [...commMap.values()];
    console.log(`4. Upserting mediation_center_committees (${committees.length})...`);
    await batchUpsert(pool, 'mediation_center_committees', Object.keys(committees[0]), committees, ['legacy_committee_key'], 300);

    // --- คะแนนตรวจตั้ง & คะแนนประจำปี & การประเมินศูนย์(เก่า) -> mediation_center_assessments ---
    const assMap = new Map();
    const normIndCode = (h) => {
      const m = String(h || '').trim().match(/^(\d+\.\d+)(?:\.(\d+))?$/);
      if (!m) return null;
      if (m[2] !== undefined) return `${m[1]}.${m[2]}`;
      // แปลง 1.10 -> 1.1, 2.20 -> 2.2
      return m[1].replace(/\.([1-9])0$/, '.$1');
    };
    const collectAssessments = (rows, forcedType) => {
      if (!rows || rows.length < 2) return;
      const headers = rows[0].map((h) => String(h || '').trim());
      const col = (r, name) => {
        const i = headers.indexOf(name);
        return i >= 0 ? cell(r, i) : '';
      };
      let idx = 0;
      for (const r of rows.slice(1)) {
        idx++;
        const k = cell(r, 1) || `${forcedType || 'legacy'}-${idx}`;
        const roundText = col(r, 'รอบการประเมิน') || '';
        const actionText = col(r, 'Action') || '';
        const type = forcedType || (actionText.includes('การตรวจ') || roundText.includes('ตั้ง') ? 'establishment' : 'annual');
        const scores = {};
        const photos = {};
        headers.forEach((h, i) => {
          const code = normIndCode(h);
          if (code) {
            const v = Number(cell(r, i));
            if (!Number.isNaN(v) && cell(r, i) !== '') scores[code] = v;
          } else if (h.startsWith('LM ')) {
            const pCode = normIndCode(h.slice(3));
            const link = cell(r, i);
            if (pCode && link) photos[pCode] = link;
          }
        });
        const totalRaw = col(r, 'คะแนนรวมทั้งสิ้น');
        const totalScore = totalRaw !== '' && !Number.isNaN(Number(totalRaw)) ? Number(totalRaw) : null;
        const extractYear = (txt) => {
          const m = String(txt || '').match(/(25\d{2}|20\d{2})/);
          if (!m) return null;
          const y = Number(m[1]);
          return String(y < 2400 ? y + 543 : y);
        };
        const fiscalYear =
          col(r, 'ปีการประเมิน') ||
          col(r, 'ปีตั้งศูนย์') ||
          extractYear(roundText) ||
          extractYear(col(r, 'วันที่ตรวจ')) ||
          extractYear(col(r, 'วันที่ลงข้อมูล')) ||
          null;
        const rawData = JSON.stringify({
          total_score: totalScore,
          scores,
          photos,
          round: roundText || null,
          assessed_at: col(r, 'วันที่ตรวจ') || null,
          legacy_format: forcedType ? 'new' : 'old',
        });

        const rawCode = col(r, 'เลขรหัสศูนย์') || cell(r, 2);
        const rawRef = col(r, 'อ้างอิงเลขรหัสศูนย์') || cell(r, 3);
        const isCenterCode = (s) => String(s || '').trim().startsWith('ศกช.');
        const resolvedCenterCode = isCenterCode(rawCode) ? rawCode : (isCenterCode(rawRef) ? rawRef : rawCode);
        const resolvedLegacyKey = isCenterCode(rawCode) ? rawRef : (isCenterCode(rawRef) ? rawCode : rawRef);

        assMap.set(`${type}::${k}`, {
          legacy_assessment_key: k,
          legacy_center_key: resolvedLegacyKey,
          center_code: resolvedCenterCode,
          assessment_type: type,
          center_name: col(r, 'ชื่อศูนย์'),
          province: col(r, 'จังหวัด') || 'ไม่ระบุ',
          district: col(r, 'อำเภอ'),
          subdistrict: col(r, 'ตำบล'),
          fiscal_year: fiscalYear,
          assessment_result: col(r, 'ผลการประเมิน'),
          grade_tier: col(r, 'ระดับผลการประเมิน') || col(r, 'ระดับผลการตรวจ') || 'ไม่ระบุ',
          raw_data: rawData,
        });
      }
    };
    collectAssessments(await fetchSheet(token, SHEET1_ID, 'การประเมินศูนย์!A:GZ'), null);
    collectAssessments(await fetchSheet(token, SHEET2_ID, 'คะแนนตรวจตั้ง!A:DZ'), 'establishment');
    collectAssessments(await fetchSheet(token, SHEET2_ID, 'คะแนนประจำปี!A:FZ'), 'annual');
    const assessments = [...assMap.values()];
    console.log(`5. Upserting mediation_center_assessments (${assessments.length})...`);
    await batchUpsert(pool, 'mediation_center_assessments', Object.keys(assessments[0]), assessments, ['assessment_type', 'legacy_assessment_key']);

    console.log('6. Linking center_id FKs and app_user_profiles.center_code...');
    await pool.query(`
      UPDATE public.mediation_center_committees c
      SET center_id = m.id
      FROM public.mediation_centers m
      WHERE c.legacy_center_key = m.legacy_rowkey AND (c.center_id IS NULL OR c.center_id <> m.id);

      UPDATE public.mediation_center_assessments a
      SET center_id = m.id
      FROM public.mediation_centers m
      WHERE (
        (trim(coalesce(a.legacy_center_key, '')) <> '' AND trim(a.legacy_center_key) = trim(coalesce(m.legacy_rowkey, '')))
        OR (
          replace(lower(trim(coalesce(a.center_code, ''))), ' ', '') <> ''
          AND replace(lower(trim(a.center_code)), ' ', '') = replace(lower(trim(coalesce(m.center_code, ''))), ' ', '')
        )
      )
        AND (a.center_id IS NULL OR a.center_id <> m.id);

      UPDATE public.app_user_profiles p
      SET center_code = m.center_code, legacy_center_key = m.legacy_rowkey
      FROM public.mediation_centers m
      WHERE p.role = 'user'
        AND replace(lower(trim(coalesce(p.name, ''))), ' ', '')
          = replace(lower(trim(coalesce(m.center_code, ''))), ' ', '');
    `);

    const postSyncMigrations = [
      'supabase/migrations/20261217_enforce_ready_requires_assessment.sql',
      'supabase/migrations/20261224_phase6_cutover_prep_backfill_and_pdpa.sql',
      'supabase/migrations/20261224_phase7_all_4_order_batches_and_legacy_cleanup.sql',
      'supabase/migrations/20261224_phase10_order_history_and_term_rules.sql',
    ];
    for (const relPath of postSyncMigrations) {
      const fullPath = path.join(process.cwd(), relPath);
      if (fs.existsSync(fullPath)) {
        console.log(`7. Applying post-sync rule: ${relPath}...`);
        await pool.query(fs.readFileSync(fullPath, 'utf8'));
      }
    }

    console.log('8. Syncing legacy extension & amendment order histories directly from source sheets (bypassing #REF!)...');
    const legacyOrdSummary = await syncLegacyOrdersFromSheets(pool, fetchSheet, token, SHEET1_ID);
    console.log('   Legacy order sync result:', legacyOrdSummary);

    const summary = await pool.query(`
      SELECT
        (SELECT count(*) FROM public.mediation_centers) AS centers,
        (SELECT count(*) FROM public.mediation_center_committees) AS committees,
        (SELECT count(*) FROM public.mediation_center_assessments) AS assessments,
        (SELECT count(*) FROM public.app_user_profiles WHERE role = 'user' AND center_code IS NOT NULL) AS linked_users
    `);
    console.log('DONE:', summary.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
