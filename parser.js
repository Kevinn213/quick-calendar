/*
 * Quick Calendar — date/time detection for English and Vietnamese text.
 * Shared by the content script, the popup and the background service worker.
 */
(function (root) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');

  // Remove Vietnamese diacritics + lowercase for easier matching (string length is preserved).
  function strip(t) {
    return String(t)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function mkDate(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
  }
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  function addDays(d, n) {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  }
  const fixYear = (y) => (y < 100 ? 2000 + y : y);
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  // No year given: if the date is more than 30 days in the past, assume next year.
  function inferYear(m, d, now) {
    const y = now.getFullYear();
    const dt = mkDate(y, m, d);
    if (!dt) return null;
    if (dt < addDays(startOfDay(now), -30)) return mkDate(y + 1, m, d);
    return dt;
  }

  function fromYMD(y, m, d, now) {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return y ? mkDate(fixYear(y), m, d) : inferYear(m, d, now);
  }

  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const MON =
    '(january|february|march|april|may|june|july|august|september|october|november|december|' +
    'jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?(?![a-z])';

  // ---------------------------------------------------------------- DATES
  function findDate(s, now) {
    const today = startOfDay(now);
    let m;

    // 2026-12-05
    if ((m = s.match(/(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/))) {
      const dt = mkDate(+m[1], +m[2], +m[3]);
      if (dt) return dt;
    }

    // 5/12, 05/12/2026, 5/12/26, 5-12-2026, 5.12.2026 (day before month)
    const re = /(?<![\d\/.:])(\d{1,2})([\/.\-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\d:\/])/g;
    while ((m = re.exec(s))) {
      if (m[2] !== '/' && !m[4]) {
        re.lastIndex = m.index + 1;
        continue;
      }
      const dt = fromYMD(m[4] ? +m[4] : 0, +m[3], +m[1], now);
      if (dt) return dt;
      re.lastIndex = m.index + 1;
    }

    // Vietnamese: "ngày 5 tháng 12 (năm 2026)"
    if ((m = s.match(/(?<!\d)(\d{1,2})\s*thang\s*(\d{1,2})(?!\d)(?:\s*(?:,|nam)\s*(\d{4}))?/))) {
      const dt = fromYMD(m[3] ? +m[3] : 0, +m[2], +m[1], now);
      if (dt) return dt;
    }

    // Dec 10, 2026 / December 10th
    if ((m = s.match(new RegExp('\\b' + MON + '\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,?\\s+(\\d{4}))?')))) {
      const dt = fromYMD(m[3] ? +m[3] : 0, MONTHS[m[1].slice(0, 3)], +m[2], now);
      if (dt) return dt;
    }
    // 10 December 2026 / 10th of Dec
    if ((m = s.match(new RegExp('(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MON + '(?:,?\\s+(\\d{4}))?')))) {
      const dt = fromYMD(m[3] ? +m[3] : 0, MONTHS[m[2].slice(0, 3)], +m[1], now);
      if (dt) return dt;
    }

    // Relative dates (today / tomorrow / day after tomorrow, EN + VI)
    if (/\b(?:ngay kia|ngay mot|day after tomorrow)\b/.test(s)) return addDays(today, 2);
    if (
      /\b(?:ngay mai|sang mai|trua mai|chieu mai|toi mai|dem mai|tomorrow)\b/.test(s) ||
      /\d\s*(?:h|g|gio)\s*\d{0,2}\s+mai\b/.test(s)
    )
      return addDays(today, 1);
    if (/\b(?:hom nay|sang nay|trua nay|chieu nay|toi nay|dem nay|today|tonight)\b/.test(s)) return today;

    // Weekdays (EN + VI: "thứ 2", "T3", "chủ nhật")
    const VN_WD = { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 };
    const EN_WD = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 };
    let target = null;
    let next = /\b(?:tuan\s*(?:sau|toi)|next\s+week)\b/.test(s);
    if ((m = s.match(/\bthu\s*(hai|ba|tu|nam|sau|bay|[2-7])\b/))) {
      target = /\d/.test(m[1]) ? +m[1] - 1 : VN_WD[m[1]];
    } else if ((m = s.match(/\bt([2-7])\b/))) {
      target = +m[1] - 1;
    } else if (/\b(?:chu nhat|cn)\b/.test(s)) {
      target = 0;
    } else if ((m = s.match(/\b(next\s+)?(mon|tue|wed|thu|fri|sat|sun)[a-z]*day\b/))) {
      target = EN_WD[m[2]];
      if (m[1]) next = true;
    }
    if (target !== null) {
      const dow = today.getDay();
      if (next) return addDays(today, -((dow + 6) % 7) + 7 + ((target + 6) % 7)); // next week (weeks start on Monday)
      return addDays(today, (target - dow + 7) % 7); // nearest occurrence (including today)
    }
    return null;
  }

  // ----------------------------------------------------------------- TIMES
  const TOKEN =
    /(?<![\d\/.:,])(\d{1,2})(?:(?:\s*(?:h|g|gio)(?![a-z])(?:\s*(?:(\d{1,2})(?!\d)|(ruoi)))?(?:\s*(?:p|phut)(?![a-z]))?)|(?::(\d{2}))|(?=\s*(?:am|pm|a\.m|p\.m)(?![a-z])))(?:\s*(am|pm|a\.m\.?|p\.m\.?)(?![a-z]))?/g;
  const PERIOD_AFTER = /^\s*\(?\s*(sang|trua|chieu|toi|dem)\b(?!\s*(?:luc\s*)?\d)/;
  const PERIOD_BEFORE = /\b(sang|trua|chieu|toi|dem)\s*(?:nay|mai|hom nay)?\s*(?:vao luc|luc|vao)?\s*$/;
  const RANGE_SEP = /^\s*(?:(?:sang|trua|chieu|toi|dem)\s*)?(?:-|–|—|~|den|toi|to|until|till)\s*$/;
  const BARE_START = /(?<![\d\/.:])(\d{1,2})(?::(\d{2}))?\s*(?:-|–|—|~|den|toi|to)\s*$/;

  function normPeriod(p) {
    if (!p) return null;
    if (/^a\.?m/.test(p)) return 'am';
    if (/^p\.?m/.test(p)) return 'pm';
    return p;
  }

  function to24(h, p) {
    switch (p) {
      case 'pm':
      case 'chieu':
      case 'toi':
        return h < 12 ? h + 12 : h;
      case 'am':
      case 'sang':
        return h === 12 ? 0 : h;
      case 'trua':
        return h <= 5 ? h + 12 : h;
      case 'dem':
        return h >= 6 && h < 12 ? h + 12 : h === 12 ? 0 : h;
      default:
        return h;
    }
  }

  function findTimes(s) {
    const toks = [];
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(s))) {
      const h = +m[1];
      const mi = m[2] ? +m[2] : m[3] ? 30 : m[4] ? +m[4] : 0;
      if (h > 23 || mi > 59) continue;
      toks.push({ index: m.index, end: TOKEN.lastIndex, h, mi, zero: m[1].length === 2 && m[1][0] === '0', ap: normPeriod(m[5]) });
    }
    if (!toks.length) return null;

    const periodOf = (t, allowBefore) => {
      if (t.ap) return t.ap;
      let p = s.slice(t.end, t.end + 16).match(PERIOD_AFTER);
      if (p) return p[1];
      if (allowBefore) {
        p = s.slice(Math.max(0, t.index - 20), t.index).match(PERIOD_BEFORE);
        if (p) return p[1];
      }
      return null;
    };

    let start = toks[0];
    let end = null;
    if (toks[1] && RANGE_SEP.test(s.slice(start.end, toks[1].index))) {
      end = toks[1]; // 9h - 11h, 14:00 - 16:00, 3pm to 5pm
    } else {
      const b = s.slice(0, start.index).match(BARE_START); // "2-4pm", "from 2 to 4pm"
      if (b && +b[1] <= 23 && !(b[2] && +b[2] > 59)) {
        end = start;
        start = { index: b.index, end: b.index + b[0].length, h: +b[1], mi: b[2] ? +b[2] : 0, zero: false, ap: null };
      }
    }

    const sp = periodOf(start, true);
    let sh;
    let eh = null;
    if (end) {
      const ep = periodOf(end, false);
      eh = to24(end.h, ep);
      if (sp) sh = to24(start.h, sp);
      else if (ep && to24(start.h, ep) <= eh) sh = to24(start.h, ep);
      else sh = start.h;
      if (!sp && !ep) {
        if (!start.zero && sh >= 1 && sh <= 5) sh += 12; // "2-4" with no am/pm → afternoon
        if (!end.zero && eh < sh && eh + 12 > sh && eh + 12 <= 23) eh += 12; // "10h-2h" → 10:00–14:00
      }
    } else {
      sh = to24(start.h, sp);
      if (!sp && !start.zero && sh >= 1 && sh <= 5) sh += 12; // "meeting at 2" → 14:00
    }
    return {
      start: `${pad(sh)}:${pad(start.mi)}`,
      end: end ? `${pad(eh)}:${pad(end.mi)}` : null,
    };
  }

  // ------------------------------------------------------------ TITLE
  const TITLE_PREFIX = /^(?:thông báo|tb|nhắc nhở|nhắc lịch|reminder|notice|fyi|re|fwd?)\s*[:\-–]\s*/iu;
  const TITLE_CUT =
    /\s+(?:vào lúc|lúc|vào|ngày|hôm nay|ngày mai|sáng|trưa|chiều|tối|từ|tại|at|on|from|starting)\s+|\s*[,:;(|]\s*|\s+[–—-]\s+|\s+(?=\d{1,2}\s*(?:h|g|giờ|:\d|\/\d|am|pm)(?![\p{L}]))/giu;
  const HAS_WHEN = /\d|mai|nay|thứ|chủ nhật|tomorrow|today|tonight|next|day/iu;

  function makeTitle(raw) {
    let line = (raw.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '').replace(TITLE_PREFIX, '');
    TITLE_CUT.lastIndex = 0;
    let m;
    while ((m = TITLE_CUT.exec(line))) {
      const head = line.slice(0, m.index).trim();
      const rest = line.slice(m.index);
      if (head.length >= 4 && HAS_WHEN.test(rest) && !findTimes(strip(head)) && !/\d{1,2}\/\d{1,2}/.test(head)) {
        line = head;
        break;
      }
    }
    line = line.replace(/[\s,.;:–—-]+$/u, '');
    return line.length > 90 ? line.slice(0, 87).trimEnd() + '…' : line;
  }

  // ----------------------------------------------------------- LOCATION
  const MEET_RE = /https?:\/\/(?:meet\.google\.com|(?:[\w-]+\.)?zoom\.us|teams\.microsoft\.com|teams\.live\.com)\/[^\s<>"')]+/i;
  const LOC_PATTERNS = [
    /(?:địa điểm|địa chỉ|đ\/c|location|venue|address|where|place)\s*[:：]\s*([^\n;]+)/iu,
    /(?<![\p{L}])(?<!hiện\s)(?<!thực\s)tại\s+(?!sao|vì|chỗ|đây|thời)([^\n,;]+)/iu,
    /(?<![\p{L}])((?:phòng|hội trường|giảng đường|tòa|tầng)\s+[\p{L}\d.\-\/]+(?:\s*,?\s*(?:phòng|tòa|tầng|nhà|cơ sở)\s+[\p{L}\d.\-\/]+)*)/iu,
    /(?<![\p{L}])at\s+((?:the\s+)?[A-Z][^\n,;]*)/u,
  ];
  function cleanLoc(x) {
    return x
      .split(/\.\s+/)[0]
      .split(/\s+(?:lúc|vào|từ|ngày|hôm nay|ngày mai|sáng|trưa|chiều|tối|at|on|from)\s+/iu)[0]
      .replace(/[\s,.;:–—-]+$/u, '')
      .trim()
      .slice(0, 120);
  }
  function findLocation(raw) {
    for (const re of LOC_PATTERNS) {
      const m = raw.match(re);
      if (m) {
        const loc = cleanLoc(m[1]);
        if (loc && !/^\d{1,2}\s*(?:h|g|giờ|:|am|pm)/iu.test(loc)) return loc;
      }
    }
    return '';
  }

  // ------------------------------------------- TITLE FROM SURROUNDING CONTEXT
  // When only a date is selected (e.g. "31/3/2027"), take the title from its line, the nearest heading or the page title.
  const WHEN_WORDS =
    /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|ngay|thang|nam|gio|phut|ruoi|sang|trua|chieu|toi|dem|hom|nay|mai|kia|tuan|sau|cn|chu|nhat|hai|ba|tu|bay|am|pm|st|nd|rd|th|of|luc|vao|den|from|to|until|at|on|today|tomorrow|tonight|next|week|t[2-7]|h|g)\b/g;
  function isOnlyWhen(x) {
    return strip(x).replace(WHEN_WORDS, ' ').replace(/[^a-z]+/g, '').length < 3;
  }
  const DEADLINE_ONLY = /^(?:deadline|hạn|hạn chót|hạn cuối|hạn nộp|hạn nộp hồ sơ|due|due date|closing date|application deadline|ngày hết hạn)$/iu;

  const cleanPiece = (x) =>
    String(x || '')
      .replace(/^[\s•·*>|:,(\-–—]+/u, '')
      .replace(/[\s:：|,(\-–—]+$/u, '')
      .trim();

  function subjectOf(ctx) {
    const h = cleanPiece(ctx.heading);
    if (h && h.length <= 90) return h;
    const t = cleanPiece(String(ctx.pageTitle || '').split(/\s+[|–—-]\s+/)[0]);
    return t && t.length <= 90 ? t : '';
  }

  function contextTitle(sel, ctx) {
    const key = sel.trim();
    const lines = String(ctx.around || '').split(/\n+/);
    let cand = '';
    let i = -1;
    const line = lines.find((l) => (i = l.indexOf(key)) >= 0) || '';
    if (line) {
      const clauses = (x) => x.split(/[.!?;,]\s+/);
      let before = cleanPiece(line.slice(0, i));
      const lastClause = cleanPiece(clauses(before).pop());
      if (lastClause && !isOnlyWhen(lastClause)) before = lastClause;
      let after = cleanPiece(clauses(line.slice(i + key.length))[0]);
      if (before && !isOnlyWhen(before)) cand = before;
      else if (after && !isOnlyWhen(after)) cand = after;
    }
    const subj = subjectOf(ctx);
    if (!cand) return subj;
    cand = cand.replace(/\s*\|\s*/g, ' – '); // table cells: "MSc AI | Round 3" → "MSc AI – Round 3"
    if (cand.includes(' – ')) return cand;
    const lc = cand.toLowerCase();
    const ls = subj.toLowerCase();
    if (subj && cand.length < 40 && !lc.includes(ls) && !ls.includes(lc)) cand += ' – ' + subj;
    return cand;
  }

  const trunc = (t) => (t.length > 90 ? t.slice(0, 87).trimEnd() + '…' : t);

  // ------------------------------------------------------------- PUBLIC API
  // ctx (optional): { around, heading, pageTitle } — text around the selection.
  function parseEvent(text, now = new Date(), ctx = null) {
    const raw = String(text || '').normalize('NFC').trim();
    const s = strip(raw).replace(/\s+/g, ' ');
    const dateObj = findDate(s, now);
    const times = findTimes(s);
    const meet = raw.match(MEET_RE);
    let title = makeTitle(raw);
    if (ctx && raw) {
      if (!title || isOnlyWhen(title)) {
        const t = contextTitle(raw, ctx);
        if (t) title = trunc(t);
      } else if (DEADLINE_ONLY.test(title) && subjectOf(ctx)) {
        title = trunc(title + ' – ' + subjectOf(ctx));
      }
    }
    return {
      title,
      date: ymd(dateObj || startOfDay(now)),
      start: times ? times.start : null,
      end: times ? times.end : null,
      allDay: !times,
      location: findLocation(raw) || (meet ? meet[0] : ''),
      details: raw,
      found: { date: !!dateObj, time: !!times },
    };
  }

  function parseYMD(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const fmtD = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const fmtDT = (d) => `${fmtD(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

  // Build a Google Calendar "create event" link (no API login / OAuth needed).
  function buildCalendarUrl(ev, opts = {}) {
    const day = ev.date ? parseYMD(ev.date) : startOfDay(new Date());
    let dates;
    let tz = '';
    if (ev.allDay || !ev.start) {
      dates = `${fmtD(day)}/${fmtD(addDays(day, 1))}`;
    } else {
      const [sh, sm] = ev.start.split(':').map(Number);
      const st = new Date(day);
      st.setHours(sh, sm, 0, 0);
      let en;
      if (ev.end) {
        const [eh, em] = ev.end.split(':').map(Number);
        en = new Date(day);
        en.setHours(eh, em, 0, 0);
        if (en <= st) en = addDays(en, 1); // past midnight
      } else {
        en = new Date(st.getTime() + (Number(opts.duration) || 60) * 60000);
      }
      dates = `${fmtDT(st)}/${fmtDT(en)}`;
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch (e) {
        /* ignore */
      }
    }
    const q = [
      ['action', 'TEMPLATE'],
      ['text', ev.title || '(No title)'],
      ['dates', dates],
    ];
    if (ev.details) q.push(['details', String(ev.details).slice(0, 1000)]);
    if (ev.location) q.push(['location', ev.location]);
    if (tz) q.push(['ctz', tz]);
    if (opts.authuser && String(opts.authuser).trim()) q.push(['authuser', String(opts.authuser).trim()]);
    return 'https://calendar.google.com/calendar/render?' + q.map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  }

  const api = { parseEvent, buildCalendarUrl, strip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.VNCalParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
