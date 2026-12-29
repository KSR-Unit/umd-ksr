import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import type { GradeTierRule } from '@/types/staffCenters';

export const AWARD_TOPIC_TITLES: Record<string, string> = {
  '1': '1. การประกาศหรือแถลงนโยบายการดำเนินงาน',
  '2': '2. การวางแผน และกำหนดผู้รับผิดชอบ กำกับ ติดตาม และรายงานผลการดำเนินงานตามแผน',
  '3': '3. การขับเคลื่อนการดำเนินงานตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562',
  '4': '4. การสื่อสาร เผยแพร่และประชาสัมพันธ์บทบาทภารกิจศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  '5': '5. การดำเนินงานของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
};

export interface AwardEligibilityConfig {
  required_eval_year: string;
  min_grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'all';
  min_score: number;
  min_registered_years: number;
  registered_before_date?: string | null;
  require_active_center: boolean;
  stage1_pass_score: number;
  drive_folder_url?: string | null;
}

export interface AwardConsentItem {
  id: string;
  clause: string;
  required: boolean;
  label: string;
}

export interface AwardDeclarationData {
  consents: Record<string, boolean>;
  previously_awarded: boolean;
  previous_award_year: string;
  continuation_note: string;
  certified_by_name: string;
}

export interface AwardCriterionItem {
  id: string;
  title: string;
  maxScore: number;
  scoreStep?: number;
  allowedScores?: number[];
  rubric?: string[];
}

export interface AwardCriteriaSection {
  step: number;
  title: string;
  maxPoints: number;
  items: AwardCriterionItem[];
}

export const DEFAULT_AWARD_ELIGIBILITY_2570: AwardEligibilityConfig = {
  required_eval_year: '2569',
  min_grade: 'A',
  min_score: 81,
  min_registered_years: 1,
  registered_before_date: null,
  require_active_center: true,
  stage1_pass_score: 65,
};

export const DEFAULT_AWARD_CONSENTS_2570: AwardConsentItem[] = [
  {
    id: 'president_certified',
    clause: '2.1',
    required: true,
    label: 'ประธานคณะทำงานบริหารประจำศูนย์ฯ ขอรับรองว่าข้อมูลและเอกสารหลักฐานที่แนบมาทั้งหมดเป็นความจริงและถูกต้องครบถ้วนทุกประการ',
  },
  {
    id: 'public_disclosure',
    clause: '2.2',
    required: true,
    label: 'ยินยอมให้เปิดเผยรายชื่อศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนต่อสาธารณะบนเว็บไซต์ เพื่อรับฟังความคิดเห็นและตรวจสอบข้อร้องเรียน (เมื่อผ่านเกณฑ์ขั้นที่ 1 ตั้งแต่ 65 คะแนนขึ้นไป)',
  },
  {
    id: 'site_visit_consent',
    clause: '2.4',
    required: true,
    label: 'ยินยอมและพร้อมรับการตรวจผลงานเชิงประจักษ์จากคณะอนุกรรมการตรวจประเมินฯ ทั้งรูปแบบผ่านสื่ออิเล็กทรอนิกส์ (Online) หรือ ณ สถานที่ตั้งของศูนย์ (Onsite) ขึ้นอยู่กับคณะอนุกรรมการตรวจประเมินฯ เป็นผู้พิจารณาคัดเลือก',
  },
  {
    id: 'learning_center_ready',
    clause: '2.6',
    required: true,
    label: 'รับทราบว่าหากได้รับคัดเลือกเป็นองค์กรต้นแบบฯ ระดับดีเด่น พร้อมเป็นศูนย์การเรียนรู้เพื่อถ่ายทอดองค์ความรู้และต่อยอดแก่ศูนย์ไกล่เกลี่ยฯ อื่นต่อไป',
  },
];

/** เกณฑ์การประเมินตนเององค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี 2570 (ขั้นที่ 1 เกณฑ์เอกสาร 100 คะแนน) */
export const AWARD_CRITERIA_SECTIONS: AwardCriteriaSection[] = [
  {
    step: 1,
    title: 'มิติที่ 1 ด้านโครงสร้าง (25 คะแนน)',
    maxPoints: 25,
    items: [
      {
        id: '1_1',
        title: '1.1 ด้านการจัดทำและเห็นชอบร่วมกันต่อประกาศนโยบายการดำเนินงาน ที่เคารพสิทธิมนุษยชน และมีการสร้างความเชื่อมั่นให้กับประชาชนอย่างเป็นรูปธรรม โดยประธาน และคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
        maxScore: 5,
        rubric: [
          'ร่วมกันจัดทำนโยบายและแนวปฏิบัติอย่างเสมอภาค เป็นธรรม โปร่งใส ไม่เลือกปฏิบัติ (2 คะแนน)',
          'ดำเนินการอย่างเป็นรูปธรรม 4 ประการ: ประกาศชัดเจนโดยประธานและคณะทำงานเห็นชอบ, นำไปปฏิบัติจริงมีมาตรการคุ้มครองสิทธิ, สร้างความเชื่อมั่นมีช่องทางร้องเรียนตรวจสอบได้, และติดตามปรับปรุงมีหลักฐานชัดเจน (3 คะแนน)',
        ],
      },
      {
        id: '1_2',
        title: '1.2 ด้านการเผยแพร่ประกาศนโยบายการดำเนินงานที่เคารพสิทธิมนุษยชนต่อสาธารณะ เป็นที่ประจักษ์',
        maxScore: 5,
        rubric: ['เผยแพร่ตามช่องทางต่างๆ เช่น บอร์ด เว็บไซต์ Facebook Line หรืออื่นๆ: 1 ช่องทาง = 1 คะแนน, 2 ช่องทาง = 2 คะแนน, 3 ช่องทาง = 3 คะแนน, 4 ช่องทาง = 4 คะแนน, 5 ช่องทาง = 5 คะแนน (พร้อมหลักฐานเชิงประจักษ์)'],
      },
      {
        id: '1_3',
        title: '1.3 ด้านการประเมินการรับรู้ของคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ผู้ไกล่เกลี่ย และประชาชนผู้รับบริการที่มีต่อประกาศนโยบายการดำเนินงานที่เคารพสิทธิมนุษยชน เป็นที่ประจักษ์',
        maxScore: 5,
        allowedScores: [0, 1, 3, 5],
        rubric: ['จัดทำแบบประเมินการรับรู้ ความเข้าใจ และความเชื่อมั่นต่อการปฏิบัติจริงและนำผลมาปรับปรุงพัฒนา: ครบ 3 กลุ่ม = 5 คะแนน, 2 กลุ่ม = 3 คะแนน, 1 กลุ่ม = 1 คะแนน, ไม่ได้ประเมิน = 0 คะแนน'],
      },
      {
        id: '2_1',
        title: '2.1 ด้านการประชุมของคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน เพื่อจัดทำแผนการดำเนินงานประจำปีของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ที่เคารพสิทธิมนุษยชน และมอบหมายผู้รับผิดชอบในการกำกับ ติดตาม และรายงานผล การดำเนินงานตามแผน',
        maxScore: 5,
        rubric: [
          'มีแผนงานประจำปีชัดเจน ระบุกิจกรรม ระยะเวลา ผู้รับผิดชอบ และการติดตามรายงานผลเป็นลายลักษณ์อักษร (3 คะแนน)',
          'จัดประชุมร่วมกันเพื่อขับเคลื่อนตามแผนโดยนำหลักสิทธิมนุษยชนมาใช้ (1 คะแนน)',
          'ผู้เข้าร่วมประชุมครบหรือเกินกึ่งหนึ่งของคณะทำงานฯ (1 คะแนน)',
        ],
      },
      {
        id: '2_2',
        title: '2.2 ด้านการประชุมคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ที่เคารพสิทธิมนุษยชนเพื่อสรุปผลการดำเนินงานรายไตรมาส',
        maxScore: 5,
        rubric: [
          'ผู้เข้าร่วมประชุมครบหรือเกินกึ่งหนึ่งของคณะทำงานฯ (1 คะแนน)',
          'จัดทำรายงานการประชุมที่เป็นลายลักษณ์อักษร (ประจำเดือนและรายไตรมาสสอดคล้องกับแผนงานข้อ 2.1) (2 คะแนน)',
          'จัดส่งรายงานผลการดำเนินงานตามแผนงานไปยังกรมคุ้มครองสิทธิและเสรีภาพ หรือสำนักงานยุติธรรมจังหวัด (2 คะแนน)',
        ],
      },
    ],
  },
  {
    step: 2,
    title: 'มิติที่ 2 ด้านกระบวนการ (45 คะแนน)',
    maxPoints: 45,
    items: [
      {
        id: '3_1',
        title: '3.1 ด้านการส่งเสริมให้ผู้ไกล่เกลี่ย/คณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ได้รับการพัฒนาศักยภาพและส่งเสริมความรู้เกี่ยวกับสิทธิมนุษยชน และกฎหมายที่เกี่ยวข้องกับการไกล่เกลี่ยข้อพิพาท',
        maxScore: 5,
        scoreStep: 0.5,
        rubric: [
          'ผ่านการอบรมหลักสูตรคณะทำงานฯ และหลักสูตรเกี่ยวกับสิทธิมนุษยชน (สูงสุด 2.5 คะแนน): ประธานคณะทำงาน = 0.5 คะแนน, คณะทำงานฯ คนละ 0.5 คะแนน (5 ท่านขึ้นไปได้เต็ม 2.5)',
          'ผู้ไกล่เกลี่ยซึ่งเป็นคณะทำงานฯ อบรมความเชี่ยวชาญเฉพาะทาง (สูงสุด 2.5 คะแนน): ทางแพ่ง = 0.5, อาญา = 0.5, การเงิน/หมอหนี้ = 0.5, สิทธิมนุษยชน = 1 คะแนน (Onsite/Online/E-Learning พร้อมหลักฐาน)',
        ],
      },
      {
        id: '3_2',
        title: '3.2 ด้านความรู้ความเข้าใจเกี่ยวกับการจัดกระบวนการไกล่เกลี่ยข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ที่เคารพสิทธิมนุษยชน ตลอดจนการถ่ายทอดองค์ความรู้ด้านการไกล่เกลี่ย และด้านสิทธิมนุษยชนเพื่อเพิ่มทักษะให้กับผู้ไกล่เกลี่ยหรือคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน และองค์กรอื่น',
        maxScore: 5,
        rubric: [
          'มีผู้ถ่ายทอดกระบวนการดำเนินงานของศูนย์ตั้งแต่รับเรื่อง/ไกล่เกลี่ย/จัดทำรายงาน/บันทึกข้อตกลง (1 คะแนน)',
          'ส่งบันทึกข้อตกลงให้นายทะเบียนรับรองและส่งมอบฉบับรับรองให้คู่กรณี (1 คะแนน)',
          'ถ่ายทอดองค์ความรู้ด้านการไกล่เกลี่ยและสิทธิมนุษยชนแก่ผู้ไกล่เกลี่ยและประชาชนอย่างน้อยปีละ 2 ครั้ง (1 คะแนน)',
          'ให้คำปรึกษากับคนทุกกลุ่มโดยไม่เลือกปฏิบัติ เป็นธรรม อย่างเท่าเทียม (1 คะแนน)',
          'เป็นแบบอย่างให้กับหน่วยงานหรือองค์กรอื่นๆ มาศึกษาดูงาน (1 คะแนน)',
        ],
      },
      {
        id: '3_3',
        title: '3.3 ด้านความรู้ ความเข้าใจ และสามารถใช้งานเกี่ยวกับระบบสารสนเทศกลางสำหรับการไกล่เกลี่ยข้อพิพาท (E-mediation)',
        maxScore: 5,
        scoreStep: 0.5,
        rubric: [
          'รับเรื่องร้องเรียน/คำร้องผ่านหน้า Website และช่องทางต่างๆ ได้ (0.5 คะแนน)',
          'สอบถามความสมัครใจคู่กรณีในการแต่งตั้งผู้ไกล่เกลี่ยตามระเบียบ (0.5 คะแนน)',
          'จัดประชุมไกล่เกลี่ยผ่านระบบออนไลน์ให้กับคนทุกกลุ่มอย่างเท่าเทียม ไม่เลือกปฏิบัติ (1 คะแนน)',
          'จัดทำรายงาน/บันทึกข้อตกลงผ่านระบบได้ (1 คะแนน)',
          'นำส่งบันทึกข้อตกลงให้นายทะเบียนรับรองผ่านระบบ ส่งให้ผู้ร้อง/คู่กรณี และมีระบบป้องกันความลับคู่กรณี (2 คะแนน)',
        ],
      },
      {
        id: '3_4',
        title: '3.4 ด้านการบริหารจัดการงบประมาณอย่างมีประสิทธิภาพ โปร่งใส ตรวจสอบได้ ตามหลักธรรมาภิบาล',
        maxScore: 5,
        rubric: ['มีการบริหารจัดการงบประมาณชัดเจน โปร่งใส ตรวจสอบได้ ไม่เลือกปฏิบัติ เช่น เอกสารของบประมาณสนับสนุนพร้อมผู้มีอำนาจลงนาม, รายละเอียดค่าใช้จ่ายตามแผนงาน, เอกสารการชำระจ่ายพร้อมลงนาม, และรายงานผลการใช้งบประมาณ (5 คะแนน)'],
      },
      {
        id: '3_5',
        title: '3.5 ด้านการจัดกระบวนการไกล่เกลี่ยข้อพิพาทสิ้นสุดลงได้ถูกต้อง ครบถ้วนอย่างเป็นรูปธรรมตามขั้นตอนและมาตรฐานของหลักสิทธิมนุษยชน และระยะเวลาที่กำหนด (81 วัน)',
        maxScore: 10,
        rubric: [
          'จัดกระบวนการไกล่เกลี่ยตั้งแต่รับเรื่องจนสิ้นสุดถูกต้องตามมาตรฐานหลักสิทธิมนุษยชนไม่เกิน 81 วัน (5 คะแนน)',
          'จัดส่งบันทึกข้อตกลงให้กรมคุ้มครองสิทธิและเสรีภาพ หรือสำนักงานยุติธรรมจังหวัด ภายใน 15 วันหลังสิ้นสุด (4 คะแนน)',
          'บันทึกข้อตกลงแสดงให้เห็นถึงหลักสิทธิมนุษยชน (1 คะแนน)',
        ],
      },
      {
        id: '4_1',
        title: '4.1 ด้านการมีส่วนร่วมของคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนในการประชุมวางแผน และจัดทำแผนการสื่อสาร เผยแพร่และประชาสัมพันธ์ เกี่ยวกับบทบาทภารกิจของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ที่เคารพในสิทธิมนุษยชน ของคู่กรณีและประชาชน',
        maxScore: 5,
        rubric: [
          'จัดประชุมโดยมีคณะทำงานฯ เข้าร่วมเกินกึ่งหนึ่งและจัดทำรายงานการประชุม (2 คะแนน)',
          'จัดทำแผนการสื่อสารฯ ร่วมกันครบ 5 องค์ประกอบ: รูปแบบที่คนทุกกลุ่มเข้าถึงได้รวมคนพิการ, ความถี่, แหล่งจัดเก็บข้อมูล, กรอบเวลา, และผู้รับผิดชอบ (3 คะแนน)',
        ],
      },
      {
        id: '4_2',
        title: '4.2 ด้านช่องทางติดต่อสื่อสารให้ประชาชนผู้รับบริการสามารถติดต่อขอรับบริการศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน รวมถึงติดตามผลได้อย่างสะดวก',
        maxScore: 5,
        rubric: [
          'ช่องทางติดต่อสื่อสารชัดเจน เช่น เบอร์โทรศัพท์ Social Media ใบประกาศ แผ่นพับ: 2 ช่องทาง = 2 คะแนน, 3 ช่องทาง = 3 คะแนน, มากกว่า 3 ช่องทาง = 4 คะแนน',
          'ปักหมุด Google Map = 1 คะแนน',
        ],
      },
      {
        id: '4_3',
        title: '4.3 ด้านการดำเนินการตามแผนการสื่อสาร เผยแพร่และประชาสัมพันธ์ เกี่ยวกับความรู้ด้านสิทธิมนุษยชน และบทบาทภารกิจของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
        maxScore: 5,
        allowedScores: [0, 1, 3, 5],
        rubric: ['แสดงความสำเร็จของการดำเนินงานตามแผนการสื่อสารฯ พร้อมแบบประเมินความพึงพอใจหรือการรับรู้จากประชาชน: ร้อยละ 90 ขึ้นไป = 5 คะแนน, มากกว่าร้อยละ 70 = 3 คะแนน, มากกว่าร้อยละ 50 = 1 คะแนน, ไม่ถึงร้อยละ 50 = 0 คะแนน'],
      },
    ],
  },
  {
    step: 3,
    title: 'มิติที่ 3 ด้านผลลัพธ์ (30 คะแนน)',
    maxPoints: 30,
    items: [
      {
        id: '5_1',
        title: '5.1 ด้านการเก็บแบบสำรวจความพึงพอใจของผู้รับบริการต่อการดำเนินงานด้านการไกล่เกลี่ยข้อพิพาทที่เคารพสิทธิมนุษยชนของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
        maxScore: 5,
        allowedScores: [0, 1, 2, 3, 5],
        rubric: ['ผลการประเมินความพึงพอใจของการบริการที่ไม่เลือกปฏิบัติและมีความเสมอภาค (ทุกการดำเนินงาน): ร้อยละ 80 ขึ้นไป = 5 คะแนน, มากกว่าร้อยละ 70 = 3 คะแนน, มากกว่าร้อยละ 60 = 2 คะแนน, มากกว่าร้อยละ 0 = 1 คะแนน, ไม่มีการเก็บแบบสำรวจ = 0 คะแนน'],
      },
      {
        id: '5_2',
        title: '5.2 ด้านจัดเก็บข้อมูลของจำนวนคดีที่เข้าสู่กระบวนการไกล่เกลี่ยระงับข้อพิพาท อย่างเป็นระบบ และหมวดหมู่ ตลอดจนสามารถกลั่นกรองคดีที่มีความน่าสนใจได้ (Best Practice)',
        maxScore: 20,
        rubric: [
          'จำนวนข้อพิพาทที่เข้าสู่กระบวนการ 3 ระดับ: 10 คดีขึ้นไป = 12 คะแนน, 5–9 คดี = 6 คะแนน, 1–4 คดี = 2 คะแนน',
          'แบ่งหมวดหมู่อย่างเป็นระบบตั้งแต่เรื่องรับเข้า ประเภทคดี ผลการไกล่เกลี่ยรายเดือน/ปี = 2 คะแนน',
          'กลั่นกรองคดีที่มีความน่าสนใจ ยากต่อการไกล่เกลี่ย (Best Practice) = 6 คะแนน (รวมเต็ม 20 คะแนน)',
        ],
      },
      {
        id: '5_3',
        title: '5.3 ด้านการจัดทำรายงานสรุปผลการดำเนินงานด้านการไกล่เกลี่ยระงับข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนที่เคารพสิทธิมนุษยชน และด้านการสื่อสาร เผยแพร่และประชาสัมพันธ์ส่งไปยังกรมคุ้มครองสิทธิและเสรีภาพ',
        maxScore: 5,
        rubric: [
          'สรุปผลการดำเนินงานทั้ง 2 ด้านชัดเจน เข้าใจง่าย สามารถนำไปใช้วิเคราะห์ได้ (2 คะแนน)',
          'จัดส่งรายงานผลไปยังกรมคุ้มครองสิทธิและเสรีภาพ หรือสำนักงานยุติธรรมจังหวัด (3 คะแนน)',
        ],
      },
    ],
  },
];

export const ALL_CRITERIA_IDS = AWARD_CRITERIA_SECTIONS.flatMap((s) => s.items.map((i) => i.id));

export function getAllowedScoreOptions(item: AwardCriterionItem): number[] {
  if (Array.isArray(item.allowedScores) && item.allowedScores.length > 0) {
    return item.allowedScores;
  }
  const step = item.scoreStep && item.scoreStep > 0 ? item.scoreStep : 1;
  const count = Math.round(item.maxScore / step);
  return Array.from({ length: count + 1 }, (_, i) => Number((i * step).toFixed(2)));
}

export function resolveAwardEligibility(raw: unknown, targetYear: string): AwardEligibilityConfig {
  const prevYear = String((parseInt(targetYear, 10) || 2570) - 1);
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AWARD_ELIGIBILITY_2570, required_eval_year: prevYear };
  }
  const r = raw as Partial<AwardEligibilityConfig>;
  const rawBefore = typeof r.registered_before_date === 'string' ? r.registered_before_date.trim().slice(0, 10) : '';
  const rawGrade = String(r.min_grade || 'A');
  const validGrade: AwardEligibilityConfig['min_grade'] =
    rawGrade === 'A' || rawGrade === 'B' || rawGrade === 'C' || rawGrade === 'D' || rawGrade === 'E' || rawGrade === 'all'
      ? rawGrade
      : 'A';
  return {
    required_eval_year: String(r.required_eval_year || prevYear).trim(),
    min_grade: validGrade,
    min_score: typeof r.min_score === 'number' && !Number.isNaN(r.min_score) ? r.min_score : 81,
    min_registered_years: typeof r.min_registered_years === 'number' && r.min_registered_years >= 0 ? r.min_registered_years : 1,
    registered_before_date: /^\d{4}-\d{2}-\d{2}$/.test(rawBefore) ? rawBefore : null,
    require_active_center: r.require_active_center !== false,
    stage1_pass_score: typeof r.stage1_pass_score === 'number' && r.stage1_pass_score > 0 ? r.stage1_pass_score : 65,
    drive_folder_url: typeof r.drive_folder_url === 'string' && r.drive_folder_url.trim() ? r.drive_folder_url.trim() : null,
  };
}

export function resolveAwardCriteria(raw: unknown): AwardCriteriaSection[] {
  if (Array.isArray(raw) && raw.length > 0) return raw as AwardCriteriaSection[];
  return AWARD_CRITERIA_SECTIONS;
}

export function resolveAwardConsents(raw: unknown): AwardConsentItem[] {
  if (Array.isArray(raw) && raw.length > 0) return raw as AwardConsentItem[];
  return DEFAULT_AWARD_CONSENTS_2570;
}

export function getGradeTierMinScore(grade: string, tiers: GradeTierRule[] = DEFAULT_GRADE_TIERS): number {
  const list = tiers.length > 0 ? tiers : DEFAULT_GRADE_TIERS;
  if (grade === 'all') return 0;
  const findBy = (pred: (label: string) => boolean, fallback: number) => {
    const found = list.find((t) => pred(t.label));
    return found ? found.minScore : fallback;
  };
  if (grade === 'A') return findBy((l) => l.toUpperCase().includes('A') || l.includes('ดีเด่น'), 81);
  if (grade === 'B') return findBy((l) => l.toUpperCase().includes('B') || l.includes('ดีมาก'), 71);
  if (grade === 'C') return findBy((l) => l.toUpperCase().includes('C') || l.includes('ระดับดี C'), 61);
  if (grade === 'D') return findBy((l) => l.toUpperCase().includes('D') || l.includes('พอใช้'), 50.01);
  if (grade === 'E') return findBy((l) => l.toUpperCase().includes('E') || l.includes('ต้องพัฒนา'), 0);
  return 0;
}

export function getGradeTierRank(gradeLabel?: string | null): number {
  const raw = String(gradeLabel || '').trim();
  const up = raw.toUpperCase();
  if (!raw || raw.includes('ยุติ') || raw.includes('ไม่พร้อม')) return -1;
  if (up.includes('A') || raw.includes('ดีเด่น')) return 4;
  if (up.includes('B') || raw.includes('ดีมาก')) return 3;
  if (up.includes('C') || raw === 'ระดับดี') return 2;
  if (up.includes('D') || raw.includes('พอใช้')) return 1;
  if (up.includes('E') || raw.includes('ต้องพัฒนา')) return 0;
  return -1;
}

export function matchesGradeAndScore(
  gradeLabel: string | null | undefined,
  score: number,
  minGrade: string,
  minScore: number
): boolean {
  if (score < minScore) return false;
  if (minGrade === 'all') return true;
  const rank = getGradeTierRank(gradeLabel);
  if (minGrade === 'A') return rank >= 4;
  if (minGrade === 'B') return rank >= 3;
  if (minGrade === 'C') return rank >= 2;
  if (minGrade === 'D') return rank >= 1;
  if (minGrade === 'E') return rank >= 0;
  return true;
}

export function inferCompatibleMinGrade(
  currentGrade: AwardEligibilityConfig['min_grade'],
  score: number,
  tiers: GradeTierRule[] = DEFAULT_GRADE_TIERS
): AwardEligibilityConfig['min_grade'] {
  const minA = getGradeTierMinScore('A', tiers);
  const minB = getGradeTierMinScore('B', tiers);
  const minC = getGradeTierMinScore('C', tiers);
  const minD = getGradeTierMinScore('D', tiers);
  if (currentGrade === 'A' && score < minA) {
    if (score >= minB) return 'B';
    if (score >= minC) return 'C';
    if (score >= minD) return 'D';
    return 'E';
  }
  if (currentGrade === 'B' && score < minB) {
    if (score >= minC) return 'C';
    if (score >= minD) return 'D';
    return 'E';
  }
  if (currentGrade === 'C' && score < minC) {
    return score >= minD ? 'D' : 'E';
  }
  if (currentGrade === 'D' && score < minD) {
    return 'E';
  }
  return currentGrade;
}

export function flattenCriteriaIds(sections: AwardCriteriaSection[]): string[] {
  return sections.flatMap((s) => s.items.map((i) => i.id));
}
