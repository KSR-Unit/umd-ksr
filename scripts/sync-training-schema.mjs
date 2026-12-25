import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const targetDbUrl = process.env.TRAINING_DATABASE_URL || '';

if (!targetDbUrl) {
  console.warn('::warning::Skipping training schema sync: TRAINING_DATABASE_URL secret is not set.');
  process.exit(0);
}

if (
  targetDbUrl.includes('uvogfersksxhqznqsqhu') ||
  targetDbUrl.includes('kqwrszghsuqgoqxjieqf')
) {
  console.error('ABORTED: TRAINING_DATABASE_URL points to a Production database!');
  process.exit(1);
}

async function main() {
  const pool = new pg.Pool({ connectionString: targetDbUrl, ssl: { rejectUnauthorized: false } });
  try {
    console.log('Syncing UMD schema & RPC functions into shared Training DB...');
    const schemaSql = fs.readFileSync(path.join(process.cwd(), 'supabase/training_shared_setup.sql'), 'utf8');

    // รองรับการใช้งานร่วมกับ All_KSR บน Supabase อบรมเดียวกันโดยไม่ทำลายคอลัมน์หรือ Policy ของ All_KSR
    await pool.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'mediation_centers') THEN
          ALTER TABLE public.mediation_centers
            ALTER COLUMN fiscal_year TYPE TEXT,
            ALTER COLUMN center_code TYPE TEXT,
            ALTER COLUMN province TYPE TEXT,
            ALTER COLUMN district TYPE TEXT,
            ALTER COLUMN subdistrict TYPE TEXT,
            ALTER COLUMN region TYPE TEXT,
            ALTER COLUMN status TYPE TEXT;
        END IF;
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;
    `);

    await pool.query(schemaSql);

    // รันไฟล์ migration ทั้งหมดใน supabase/migrations/ เรียงตามลำดับเวลาให้อัตโนมัติ
    const migDir = path.join(process.cwd(), 'supabase/migrations');
    if (fs.existsSync(migDir)) {
      const migFiles = fs
        .readdirSync(migDir)
        .filter((f) => f.endsWith('.sql') && !f.startsWith('._'))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      for (const file of migFiles) {
        console.log(`  Applying migration: ${file}...`);
        const migSql = fs.readFileSync(path.join(migDir, file), 'utf8');
        await pool.query(migSql);
      }
    }

    // คงสิทธิ์อ่านของ All_KSR บนตารางทะเบียนศูนย์ที่ใช้ร่วมกันในเว็บอบรม
    await pool.query(`
      DROP POLICY IF EXISTS "all_ksr_training_read_centers" ON public.mediation_centers;
      CREATE POLICY "all_ksr_training_read_centers" ON public.mediation_centers FOR SELECT USING (auth.uid() IS NOT NULL);

      DROP POLICY IF EXISTS "all_ksr_training_read_assessments" ON public.mediation_center_assessments;
      CREATE POLICY "all_ksr_training_read_assessments" ON public.mediation_center_assessments FOR SELECT USING (auth.uid() IS NOT NULL);
    `);

    console.log('Training DB schema & RPC functions synced successfully!');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
