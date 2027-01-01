import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('marketing/flyers');
await mkdir(outDir, { recursive: true });
const logo = (await readFile(path.resolve('frontend/public/saptech-logo.png'))).toString('base64');
const logoData = `data:image/png;base64,${logo}`;

const ink = '#161719';
const red = '#c81024';
const muted = '#555b62';
const paper = '#f5f4f1';
const white = '#ffffff';
const line = '#dedfdf';

function text(x, y, value, size, fill = ink, weight = 400, extra = '') {
  return `<text x="${x}" y="${y}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${value}</text>`;
}

function lines(x, y, values, size, fill = ink, weight = 700, gap = 1.12) {
  return values.map((value, index) => text(x, y + index * size * gap, value, size, fill, weight)).join('');
}

function roundRect(x, y, w, h, fill, radius = 20, stroke = 'none') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
}

function commonStart(eyebrow, titleLines, subcopy) {
  return `
    <rect width="1200" height="1500" fill="${paper}"/>
    <rect x="0" y="0" width="1200" height="15" fill="${red}"/>
    <image href="${logoData}" x="72" y="48" width="78" height="88" preserveAspectRatio="xMidYMid meet"/>
    ${text(172, 82, 'SAPTECH', 28, ink, 800, 'letter-spacing="2.4"')}
    ${text(172, 112, 'SCHOOL MANAGEMENT SYSTEM', 15, muted, 700, 'letter-spacing="1.5"')}
    <line x1="72" y1="156" x2="1128" y2="156" stroke="${line}" stroke-width="2"/>
    ${text(72, 222, eyebrow, 16, red, 700, 'letter-spacing="2.8"')}
    ${lines(72, 310, titleLines, 64, ink, 700, 1.08)}
    ${subcopy}
  `;
}

function footer() {
  return `
    <rect x="0" y="1320" width="1200" height="180" fill="${ink}"/>
    <rect x="72" y="1351" width="7" height="78" rx="3" fill="${red}"/>
    ${text(100, 1382, 'Register your school at', 17, '#dedede', 400)}
    ${text(100, 1421, 'sapsms.com', 30, white, 700)}
    ${text(1128, 1374, 'SapSMS', 22, white, 700, 'text-anchor="end"')}
    ${text(1128, 1406, 'A product of Saptech UG', 15, '#d2d2d2', 400, 'text-anchor="end"')}
    ${text(1128, 1435, 'saptechug.com  |  support@saptechug.com', 13, '#d2d2d2', 400, 'text-anchor="end"')}
  `;
}

const flyers = [
  {
    file: '01-one-school-workspace',
    content: () => `
      ${commonStart('SCHOOL OPERATIONS', ['A clearer way to', 'run your school.'], `
        ${text(72, 470, 'Bring the everyday work of your school into one', 24, muted, 400)}
        ${text(72, 505, 'workspace your team can use with confidence.', 24, muted, 400)}
      `)}
      ${roundRect(72, 572, 1056, 610, white, 28, line)}
      ${text(112, 632, 'ONE SCHOOL WORKSPACE', 15, red, 700, 'letter-spacing="2"')}
      ${text(112, 682, 'Keep the important details together.', 29, ink, 700)}
      <line x1="112" y1="712" x2="1088" y2="712" stroke="${line}" stroke-width="2"/>
      ${roundRect(112, 754, 455, 144, '#fafafa', 16, line)}
      <circle cx="153" cy="797" r="17" fill="${red}"/><path d="M145 797l6 6 11-14" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(184, 796, 'Student records', 21, ink, 700)}
      ${text(184, 829, 'Admissions, enrolment and progress', 16, muted, 400)}
      ${text(184, 855, 'through the school journey.', 16, muted, 400)}
      ${roundRect(607, 754, 480, 144, '#fafafa', 16, line)}
      <circle cx="648" cy="797" r="17" fill="${red}"/><path d="M640 797l6 6 11-14" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(679, 796, 'Academics and attendance', 21, ink, 700)}
      ${text(679, 829, 'Record class attendance, exams', 16, muted, 400)}
      ${text(679, 855, 'and student results.', 16, muted, 400)}
      ${roundRect(112, 924, 455, 144, '#fafafa', 16, line)}
      <circle cx="153" cy="967" r="17" fill="${red}"/><path d="M145 967l6 6 11-14" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(184, 966, 'Fees and reports', 21, ink, 700)}
      ${text(184, 999, 'Keep invoices, payments and', 16, muted, 400)}
      ${text(184, 1025, 'school reports organised.', 16, muted, 400)}
      ${roundRect(607, 924, 480, 144, '#fafafa', 16, line)}
      <circle cx="648" cy="967" r="17" fill="${red}"/><path d="M640 967l6 6 11-14" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(679, 966, 'Staff and families', 21, ink, 700)}
      ${text(679, 999, 'Give people the access that fits', 16, muted, 400)}
      ${text(679, 1025, 'their role and linked records.', 16, muted, 400)}
      ${text(112, 1135, 'Saptech School Management System', 18, muted, 700)}
      ${footer()}
    `,
  },
  {
    file: '02-student-journey',
    content: () => `
      ${commonStart('STUDENT JOURNEY', ['From first application', 'to graduation.'], `
        ${text(72, 470, 'Follow each student’s school story from the first', 24, muted, 400)}
        ${text(72, 505, 'application through progress and completion.', 24, muted, 400)}
      `)}
      ${roundRect(72, 574, 1056, 610, white, 28, line)}
      <line x1="142" y1="686" x2="142" y2="1082" stroke="#d9d9d9" stroke-width="4"/>
      <circle cx="142" cy="697" r="25" fill="${red}"/>${text(142, 705, '1', 21, white, 700, 'text-anchor="middle"')}
      ${text(198, 688, 'Admissions', 25, ink, 700)}
      ${text(198, 723, 'Review applications and supporting documents.', 18, muted, 400)}
      <line x1="198" y1="753" x2="1080" y2="753" stroke="${line}" stroke-width="2"/>
      <circle cx="142" cy="805" r="25" fill="${red}"/>${text(142, 813, '2', 21, white, 700, 'text-anchor="middle"')}
      ${text(198, 796, 'Enrolment', 25, ink, 700)}
      ${text(198, 831, 'Turn accepted applications into student records.', 18, muted, 400)}
      <line x1="198" y1="861" x2="1080" y2="861" stroke="${line}" stroke-width="2"/>
      <circle cx="142" cy="913" r="25" fill="${red}"/>${text(142, 921, '3', 21, white, 700, 'text-anchor="middle"')}
      ${text(198, 904, 'Progress', 25, ink, 700)}
      ${text(198, 939, 'Keep attendance, results and class changes on record.', 18, muted, 400)}
      <line x1="198" y1="969" x2="1080" y2="969" stroke="${line}" stroke-width="2"/>
      <circle cx="142" cy="1021" r="25" fill="${red}"/>${text(142, 1029, '4', 21, white, 700, 'text-anchor="middle"')}
      ${text(198, 1012, 'Completion or leaving', 25, ink, 700)}
      ${text(198, 1047, 'Record promotion, completion or a student’s exit.', 18, muted, 400)}
      ${roundRect(198, 1090, 855, 54, '#f7eeee', 12)}
      ${text(222, 1124, 'A clear history helps your team understand what comes next.', 16, '#5e2027', 600)}
      ${footer()}
    `,
  },
  {
    file: '03-school-and-family',
    content: () => `
      ${commonStart('FAMILY PORTAL', ['A better view for', 'school and home.'], `
        ${text(72, 470, 'Invite parents and students to see the information', 24, muted, 400)}
        ${text(72, 505, 'their school has shared with their account.', 24, muted, 400)}
      `)}
      ${roundRect(72, 574, 1056, 610, '#171819', 28)}
      ${text(112, 638, 'FAMILY ACCESS', 15, '#ffb7bd', 700, 'letter-spacing="2.4"')}
      ${text(112, 690, 'The records families need,', 31, white, 700)}
      ${text(112, 730, 'in one place.', 31, white, 700)}
      ${roundRect(112, 774, 976, 96, '#242628', 14, '#393b3d')}
      <rect x="139" y="799" width="46" height="46" rx="12" fill="${red}"/>
      <path d="M151 814h22M151 822h22M151 830h14" stroke="white" stroke-width="3" stroke-linecap="round"/>
      ${text(208, 812, 'Attendance and marks', 20, white, 700)}
      ${text(208, 841, 'Follow class attendance, exams and results.', 16, '#c9cbcc', 400)}
      ${roundRect(112, 888, 976, 96, '#242628', 14, '#393b3d')}
      <rect x="139" y="913" width="46" height="46" rx="12" fill="${red}"/>
      <path d="M150 926h24v19h-24zM154 922h16" fill="none" stroke="white" stroke-width="2.5" stroke-linejoin="round"/>
      ${text(208, 926, 'Fee statements', 20, white, 700)}
      ${text(208, 955, 'Review school fee information and payments.', 16, '#c9cbcc', 400)}
      ${roundRect(112, 1002, 976, 96, '#242628', 14, '#393b3d')}
      <rect x="139" y="1027" width="46" height="46" rx="12" fill="${red}"/>
      <path d="M149 1040h26v18h-14l-8 7v-7h-4z" fill="none" stroke="white" stroke-width="2.5" stroke-linejoin="round"/>
      ${text(208, 1040, 'Announcements and messages', 20, white, 700)}
      ${text(208, 1069, 'Stay in touch with school updates.', 16, '#c9cbcc', 400)}
      ${text(112, 1147, 'Families see only students linked to their account.', 16, '#e5e5e5', 500)}
      ${footer()}
    `,
  },
  {
    file: '04-day-to-day-management',
    content: () => `
      ${commonStart('DAILY PLANNING', ['Keep the school day', 'moving smoothly.'], `
        ${text(72, 470, 'Give your team practical tools for planning,', 24, muted, 400)}
        ${text(72, 505, 'recording and reviewing the work of each day.', 24, muted, 400)}
      `)}
      ${roundRect(72, 572, 1056, 610, white, 28, line)}
      ${text(112, 634, 'PLAN. RECORD. REVIEW.', 15, red, 700, 'letter-spacing="2.2"')}
      ${text(112, 683, 'A useful picture of what’s happening.', 28, ink, 700)}
      ${roundRect(112, 730, 306, 286, '#fafafa', 18, line)}
      <rect x="138" y="758" width="52" height="52" rx="14" fill="#f7e9ea"/>
      <path d="M151 774h26v24h-26zM151 781h26M158 769v10M170 769v10" fill="none" stroke="${red}" stroke-width="2.5" stroke-linejoin="round"/>
      ${text(138, 848, 'Calendar and', 21, ink, 700)}
      ${text(138, 877, 'timetable', 21, ink, 700)}
      ${text(138, 926, 'Plan terms, school', 16, muted, 400)}
      ${text(138, 951, 'events and class schedules.', 16, muted, 400)}
      ${roundRect(447, 730, 306, 286, '#fafafa', 18, line)}
      <rect x="473" y="758" width="52" height="52" rx="14" fill="#f7e9ea"/>
      <path d="M485 772h28v29h-28zM491 767v10M507 767v10M485 781h28M491 788h7M503 788h5M491 794h7" fill="none" stroke="${red}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(473, 848, 'Library', 21, ink, 700)}
      ${text(473, 901, 'Track books, copies,', 16, muted, 400)}
      ${text(473, 926, 'loans and returns.', 16, muted, 400)}
      ${roundRect(782, 730, 306, 286, '#fafafa', 18, line)}
      <rect x="808" y="758" width="52" height="52" rx="14" fill="#f7e9ea"/>
      <path d="M820 798v-23h28v23M825 781h18M825 787h18M825 793h11" fill="none" stroke="${red}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(808, 848, 'Reports and', 21, ink, 700)}
      ${text(808, 877, 'school overview', 21, ink, 700)}
      ${text(808, 926, 'Review attendance,', 16, muted, 400)}
      ${text(808, 951, 'results, fees and enrolment.', 16, muted, 400)}
      ${roundRect(112, 1044, 976, 88, '#f7eeee', 14)}
      <circle cx="151" cy="1088" r="15" fill="${red}"/><path d="M144 1088l5 5 10-12" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${text(181, 1084, 'Access follows each staff member’s role and permissions.', 18, '#4d252a', 600)}
      ${text(181, 1110, 'Your school keeps control of its records.', 15, muted, 400)}
      ${footer()}
    `,
  },
];

for (const flyer of flyers) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="1500" viewBox="0 0 1200 1500">${flyer.content()}</svg>`;
  const svgPath = path.join(outDir, `${flyer.file}.svg`);
  const pngPath = path.join(outDir, `${flyer.file}.png`);
  await writeFile(svgPath, svg, 'utf8');
  await sharp(Buffer.from(svg)).resize(2400, 3000).png({ compressionLevel: 9 }).toFile(pngPath);
  console.log(`Created ${path.relative(process.cwd(), pngPath)}`);
}
