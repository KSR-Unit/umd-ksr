const TH_MONTHS = {
  'ม.ค.': 1, 'ก.พ.': 2, 'มี.ค.': 3, 'เม.ย.': 4, 'พ.ค.': 5, 'มิ.ย.': 6,
  'ก.ค.': 7, 'ส.ค.': 8, 'ก.ย.': 9, 'ต.ค.': 10, 'พ.ย.': 11, 'ธ.ค.': 12,
  มกราคม: 1, กุมภาพันธ์: 2, มีนาคม: 3, เมษายน: 4, พฤษภาคม: 5, มิถุนายน: 6,
  กรกฎาคม: 7, สิงหาคม: 8, กันยายน: 9, ตุลาคม: 10, พฤศจิกายน: 11, ธันวาคม: 12,
  มค: 1, กพ: 2, มีค: 3, เมย: 4, พค: 5, มิย: 6, กค: 7, สค: 8, กย: 9, ตค: 10, พย: 11, ธค: 12,
};

export function parseThaiDateIso(raw) {
  const s = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!s) return null;
  let m = s.match(/^(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{2,4})$/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2500;
    if (y > 2400) y -= 543;
    const mo = Number(m[2]);
    const d = Number(m[1]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2018 && y <= 2035) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  m = s.match(/^(\d{1,2})\s*([^\d\s]+?)\.?\s*(\d{2,4})$/);
  if (!m) return null;
  const d = Number(m[1]);
  const key = m[2].trim();
  const mo = TH_MONTHS[key] || TH_MONTHS[`${key}.`] || TH_MONTHS[key.replace(/\./g, '')];
  let y = Number(m[3]);
  if (y < 100) y += 2500;
  if (y > 2400) y -= 543;
  if (!mo || d < 1 || d > 31 || y < 2018 || y > 2035) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addYearsMinus1DayIso(startIso, years = 3) {
  if (!startIso) return null;
  const [y, m, d] = startIso.split('-').map(Number);
  if (!y || !m || !d) return null;
  const maxDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  const end = new Date(Date.UTC(y + years, m - 1, Math.min(d, maxDay)));
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

const normCode = (s) => String(s || '').trim().replace(/\s+/g, '').toLowerCase();
const cleanCell = (v) => {
  const s = String(v || '').trim();
  if (!s || s === 'COMPUTED_VALUE' || /^#(REF|N\/A|VALUE|NAME|DIV\/0|ERROR)!?$/i.test(s)) return '';
  return s;
};
const orderNumVal = (v) => Number(String(v || '').replace(/\D/g, '')) || 0;

function compareOrdersAsc(a, b) {
  return (
    (a.effectiveStart || a.signedDate || '').localeCompare(b.effectiveStart || b.signedDate || '') ||
    (a.signedDate || '').localeCompare(b.signedDate || '') ||
    orderNumVal(a.orderYear) - orderNumVal(b.orderYear) ||
    orderNumVal(a.orderNo) - orderNumVal(b.orderNo)
  );
}

async function upsertOrderRecords(pool, records) {
  const chunkSize = 200;
  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    const values = [];
    const placeholders = chunk.map((r, idx) => {
      const base = idx * 12;
      values.push(
        r.centerId, r.centerCode, r.province, r.orderType, r.orderNo, r.orderYear,
        r.signedDate, r.effectiveStart, r.effectiveEnd, r.summary, r.roundNo, 'legacy_sheet'
      );
      return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},'นำเข้าจากทะเบียนเดิม')`;
    });
    await pool.query(
      `INSERT INTO public.mediation_center_orders (
        center_id, center_code, province, order_type, order_no, order_year,
        signed_date, effective_start_date, effective_end_date, summary, round_no, source, created_by_name
      ) VALUES ${placeholders.join(',')}
      ON CONFLICT (center_id, order_type, order_no, order_year) DO UPDATE SET
        signed_date = COALESCE(EXCLUDED.signed_date, mediation_center_orders.signed_date),
        effective_start_date = COALESCE(EXCLUDED.effective_start_date, mediation_center_orders.effective_start_date),
        effective_end_date = COALESCE(EXCLUDED.effective_end_date, mediation_center_orders.effective_end_date),
        summary = EXCLUDED.summary,
        round_no = EXCLUDED.round_no
      WHERE mediation_center_orders.source = 'legacy_sheet'`,
      values
    );
  }
}

/**
 * อ่านประวัติคำสั่งต่อวาระและคำสั่งแก้ไขตรงจากชีตต้นทาง (ใส่เลขต่อคน + ใส่เลขแก้ไขคน)
 * จับคู่ด้วยคอลัมน์ B (รหัสศูนย์) ไม่พึ่ง Col A เพื่อตัดวงจร #REF! อย่างถาวร
 */
export async function syncLegacyOrdersFromSheets(pool, fetchSheet, token, sheetId) {
  const [{ rows: centers }, extRows, amdRows] = await Promise.all([
    pool.query(`
      SELECT id, legacy_rowkey, center_code, province, status, termination_order_no,
             has_pending_extension, pending_extension_data, has_pending_amendment, pending_amendment_data
      FROM public.mediation_centers
    `),
    fetchSheet(token, sheetId, 'ใส่เลขต่อคน!A2:F'),
    fetchSheet(token, sheetId, 'ใส่เลขแก้ไขคน!A2:E'),
  ]);

  const byCode = new Map(centers.map((c) => [normCode(c.center_code), c]));
  const byKey = new Map(centers.filter((c) => c.legacy_rowkey).map((c) => [String(c.legacy_rowkey).trim(), c]));
  const resolveCenter = (rawKey, rawCode) => byCode.get(normCode(rawCode)) || byKey.get(cleanCell(rawKey)) || null;

  // 1) ประมวลผลชีต ใส่เลขต่อคน (คอลัมน์ A-F)
  const extDedup = new Map();
  for (const r of extRows) {
    const c = resolveCenter(r[0], r[1]);
    const orderNo = cleanCell(r[2]);
    const orderYear = cleanCell(r[3]);
    if (!c || !orderNo || !orderYear || orderNo.startsWith('-')) continue;
    const effectiveStart = parseThaiDateIso(r[4]);
    const signedDate = parseThaiDateIso(r[5]) || effectiveStart;
    if (!effectiveStart) continue;
    const key = `${c.id}::${orderNo}::${orderYear}`;
    if (!extDedup.has(key)) {
      extDedup.set(key, {
        centerId: c.id,
        centerCode: c.center_code,
        province: c.province,
        orderType: 'extension',
        orderNo,
        orderYear,
        signedDate,
        effectiveStart,
        effectiveEnd: addYearsMinus1DayIso(effectiveStart, 3),
        roundNo: 1,
        summary: '',
      });
    }
  }

  const extByCenter = new Map();
  for (const item of extDedup.values()) {
    const arr = extByCenter.get(item.centerId) || [];
    arr.push(item);
    extByCenter.set(item.centerId, arr);
  }
  const allExtRecords = [];
  for (const arr of extByCenter.values()) {
    arr.sort(compareOrdersAsc);
    arr.forEach((item, idx) => {
      item.roundNo = idx + 1;
      item.summary = `คำสั่งต่อวาระคณะทำงาน (รอบที่ ${item.roundNo}) ที่ ${item.orderNo}/${item.orderYear}`;
      allExtRecords.push(item);
    });
  }

  // 2) ประมวลผลชีต ใส่เลขแก้ไขคน (คอลัมน์ A-E)
  const amdDedup = new Map();
  for (const r of amdRows) {
    const c = resolveCenter(r[0], r[1]);
    const orderNo = cleanCell(r[2]);
    const orderYear = cleanCell(r[3]);
    if (!c || !orderNo || !orderYear || orderNo.startsWith('-')) continue;
    const signedDate = parseThaiDateIso(r[4]);
    const key = `${c.id}::${orderNo}::${orderYear}`;
    if (!amdDedup.has(key)) {
      amdDedup.set(key, {
        centerId: c.id,
        centerCode: c.center_code,
        province: c.province,
        orderType: 'amendment',
        orderNo,
        orderYear,
        signedDate,
        effectiveStart: null,
        effectiveEnd: null,
        roundNo: 1,
        summary: '',
      });
    }
  }

  const amdByCenter = new Map();
  for (const item of amdDedup.values()) {
    const arr = amdByCenter.get(item.centerId) || [];
    arr.push(item);
    amdByCenter.set(item.centerId, arr);
  }
  const allAmdRecords = [];
  for (const arr of amdByCenter.values()) {
    arr.sort(compareOrdersAsc);
    arr.forEach((item, idx) => {
      item.roundNo = idx + 1;
      item.summary = `คำสั่งแก้ไขคณะทำงาน (ครั้งที่ ${item.roundNo}) ที่ ${item.orderNo}/${item.orderYear}`;
      allAmdRecords.push(item);
    });
  }

  // 3) Upsert ประวัติคำสั่งทั้ง 2 ประเภทลง mediation_center_orders
  await upsertOrderRecords(pool, [...allExtRecords, ...allAmdRecords]);

  // 4) อัปเดตวันเริ่ม-ครบวาระจริง + เลขคำสั่งต่อวาระล่าสุดแบบ Bulk UNNEST (แก้ #REF! และวันประมาณการภายใน 1 วินาที)
  const extIds = [], extNos = [], extYrs = [], extStarts = [], extEnds = [];
  for (const [centerId, arr] of extByCenter.entries()) {
    const latest = arr[arr.length - 1];
    extIds.push(centerId);
    extNos.push(latest.orderNo);
    extYrs.push(latest.orderYear);
    extStarts.push(latest.effectiveStart);
    extEnds.push(latest.effectiveEnd);
  }

  let updatedExtCommittees = 0;
  let clearedLegacyPendingExt = 0;
  if (extIds.length > 0) {
    const resExt = await pool.query(
      `WITH latest_ext AS (
         SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[], $4::date[], $5::date[])
           AS t(center_id, order_no, order_year, eff_start, eff_end)
       )
       UPDATE public.mediation_center_committees cc
       SET
         extension_order_no = le.order_no,
         extension_order_year = le.order_year,
         term_start_date = le.eff_start,
         term_end_date = le.eff_end,
         updated_at = NOW()
       FROM latest_ext le
       WHERE cc.center_id = le.center_id
         AND COALESCE(cc.term_status, 'active') NOT IN ('expired', 'deleted')
         AND cc.first_name <> '-'
         AND NOT EXISTS (
           SELECT 1 FROM public.mediation_center_orders o
           WHERE o.center_id = le.center_id
             AND o.order_type = 'extension'
             AND o.source = 'web'
             AND o.effective_start_date > le.eff_start
         )`,
      [extIds, extNos, extYrs, extStarts, extEnds]
    );
    updatedExtCommittees = resExt.rowCount || 0;

    // ปิดคิวรอต่อวาระค้างที่เกิดจากเลขติดลบเดิม หากชีตใส่เลขต่อคนออกคำสั่งจริงแล้ว (ไม่แตะคิวที่เจ้าหน้าที่กดส่งเองบนเว็บ)
    const clr = await pool.query(
      `UPDATE public.mediation_centers
       SET has_pending_extension = false, pending_extension_data = NULL, draft_extension_batch_id = NULL, updated_at = NOW()
       WHERE id = ANY($1::uuid[])
         AND has_pending_extension = true
         AND (pending_extension_data IS NULL OR pending_extension_data->>'staged_by' IS NULL)`,
      [extIds]
    );
    clearedLegacyPendingExt = clr.rowCount || 0;
  }

  // 5) ซ่อมเลขคำสั่งแก้ไขล่าสุดแบบ Bulk UNNEST ในศูนย์ที่ชีตคณะทำงานเคยติด #REF! (เช่น ศกช.ลป 020301)
  const amdIds = [], amdNos = [], amdYrs = [];
  for (const [centerId, arr] of amdByCenter.entries()) {
    const latest = arr[arr.length - 1];
    amdIds.push(centerId);
    amdNos.push(latest.orderNo);
    amdYrs.push(latest.orderYear);
  }
  let updatedAmdCommittees = 0;
  if (amdIds.length > 0) {
    const resAmd = await pool.query(
      `WITH latest_amd AS (
         SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[])
           AS t(center_id, order_no, order_year)
       )
       UPDATE public.mediation_center_committees cc
       SET amendment_order_no = la.order_no, amendment_order_year = la.order_year, updated_at = NOW()
       FROM latest_amd la
       WHERE cc.center_id = la.center_id
         AND COALESCE(cc.term_status, 'active') NOT IN ('expired', 'deleted')
         AND cc.first_name <> '-'
         AND (COALESCE(trim(cc.amendment_order_no), '') = '' OR cc.amendment_order_no LIKE '#%')`,
      [amdIds, amdNos, amdYrs]
    );
    updatedAmdCommittees = resAmd.rowCount || 0;
  }

  return {
    extensionOrdersUpserted: allExtRecords.length,
    extensionCentersCount: extByCenter.size,
    amendmentOrdersUpserted: allAmdRecords.length,
    amendmentCentersCount: amdByCenter.size,
    updatedExtCommittees,
    clearedLegacyPendingExt,
    updatedAmdCommittees,
  };
}
