// Run: node test/parser.test.js
const assert = require('node:assert/strict');
const { parseEvent, buildCalendarUrl } = require('../parser.js');

const NOW = new Date(2026, 11, 3, 16, 0); // Thursday, 3 Dec 2026

const cases = [
  ['Họp nhóm lúc 14h30 ngày 5/12 tại phòng A101',
    { title: 'Họp nhóm', date: '2026-12-05', start: '14:30', end: null, location: 'phòng A101' }],
  ['Thông báo: Seminar AI trong y tế, 9h - 11h30 sáng thứ 6 tuần sau, Địa điểm: Hội trường B1',
    { title: 'Seminar AI trong y tế', date: '2026-12-11', start: '09:00', end: '11:30', location: 'Hội trường B1' }],
  ['Phỏng vấn 2h chiều mai qua Google Meet https://meet.google.com/abc-defg-hij',
    { title: 'Phỏng vấn', date: '2026-12-04', start: '14:00', location: 'https://meet.google.com/abc-defg-hij' }],
  ['Meeting with Dr. Smith on Dec 10, 2026 from 3:00 PM to 4:30 PM at Royal London Hospital',
    { title: 'Meeting with Dr. Smith', date: '2026-12-10', start: '15:00', end: '16:30', location: 'Royal London Hospital' }],
  ['Deadline nộp hồ sơ: 15/01/2027',
    { title: 'Deadline nộp hồ sơ', date: '2027-01-15', start: null, allDay: true }],
  ['Khám bệnh 8h sáng thứ hai', { title: 'Khám bệnh', date: '2026-12-07', start: '08:00' }],
  ['Từ 2 đến 4 giờ chiều hôm nay họp lab', { date: '2026-12-03', start: '14:00', end: '16:00' }],
  ['Học tiếng Anh 19:00-20:30 T3, T5', { title: 'Học tiếng Anh', date: '2026-12-08', start: '19:00', end: '20:30' }],
  ['Interview from 9am to 11am tomorrow', { date: '2026-12-04', start: '09:00', end: '11:00' }],
  ['Gặp ở quán cafe lúc 10h ngày 20 tháng 12', { title: 'Gặp ở quán cafe', date: '2026-12-20', start: '10:00' }],
  ['Hiện tại chưa có lịch', { location: '', found: { date: false, time: false } }],
  ['Tiệc tất niên 18h30 tối thứ 7, 26/12', { title: 'Tiệc tất niên', date: '2026-12-26', start: '18:30' }],
  ['Lớp 12A họp phụ huynh lúc 7h30 sáng chủ nhật', { title: 'Lớp 12A họp phụ huynh', date: '2026-12-06', start: '07:30' }],
  ['Webinar 2026-12-15 10:00 - 12:00', { date: '2026-12-15', start: '10:00', end: '12:00' }],
  ['Đi khám răng 9 giờ rưỡi sáng ngày kia', { date: '2026-12-05', start: '09:30' }],
  ['Họp từ 9h tới 11h thứ ba', { date: '2026-12-08', start: '09:00', end: '11:00' }],
  ['Ăn tối 8h tối nay ở nhà hàng', { date: '2026-12-03', start: '20:00' }],
  ['Covid-19 vaccine 2nd dose: 9 Jan', { date: '2027-01-09', allDay: true }],
];

let fail = 0;
for (const [text, exp] of cases) {
  const got = parseEvent(text, NOW);
  try {
    for (const k of Object.keys(exp)) assert.deepEqual(got[k], exp[k], `${k}`);
    console.log('✓', text);
  } catch (e) {
    fail++;
    console.log('✗', text, '\n   ', e.message, '\n    got:', JSON.stringify({ ...got, details: undefined }));
  }
}

// Only the date selected → title comes from the surrounding context
const ctxCases = [
  ['31/3/2027', { around: 'Application deadline: 31/3/2027 (23:59 UK time)', heading: 'MSc Artificial Intelligence', pageTitle: 'Study | University of Edinburgh' },
    { title: 'Application deadline – MSc Artificial Intelligence', date: '2027-03-31', allDay: true }],
  ['31/3/2027', { around: 'MSc Data Science | Round 3 | 31/3/2027\nColumns: Programme | Round | Deadline', heading: 'Deadlines', pageTitle: 'Admissions' },
    { title: 'MSc Data Science – Round 3', date: '2027-03-31' }],
  ['15/01/2027', { around: 'Vòng 1: 15/01/2027, vòng 2: 31/03/2027', heading: 'Học bổng Chevening', pageTitle: 'x' },
    { title: 'Vòng 1 – Học bổng Chevening', date: '2027-01-15' }],
  ['31 March 2027', { around: '31 March 2027', heading: 'Scholarship deadline', pageTitle: 'Funding – UCL' },
    { title: 'Scholarship deadline', date: '2027-03-31' }],
  ['Deadline: 31/3/2027', { around: 'Deadline: 31/3/2027', heading: 'MSc AI', pageTitle: 'x' },
    { title: 'Deadline – MSc AI', date: '2027-03-31' }],
  ['Họp nhóm 14h thứ 6', { around: 'Họp nhóm 14h thứ 6', heading: 'Inbox', pageTitle: 'Gmail' },
    { title: 'Họp nhóm', date: '2026-12-04' }],
];
for (const [text, ctx, exp] of ctxCases) {
  const got = parseEvent(text, NOW, ctx);
  try {
    for (const k of Object.keys(exp)) assert.deepEqual(got[k], exp[k], k);
    console.log('✓ [context]', text, '→', got.title);
  } catch (e) {
    fail++;
    console.log('✗ [context]', text, e.message, JSON.stringify({ ...got, details: undefined }));
  }
}

const url = buildCalendarUrl({ title: 'Họp', date: '2026-12-05', start: '23:30', end: '00:30', location: 'P1', details: 'x' });
assert.match(url, /dates=20261205T233000%2F20261206T003000/);
const allDay = buildCalendarUrl({ title: 'Nghỉ', date: '2026-12-31', allDay: true });
assert.match(allDay, /dates=20261231%2F20270101/);
console.log('✓ buildCalendarUrl');

console.log(fail ? `\n${fail} failed` : '\nAll tests passed');
process.exit(fail ? 1 : 0);
