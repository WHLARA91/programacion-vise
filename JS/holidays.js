/**
 * Módulo de Calendario Laboral Colombiano
 * Identifica domingos y festivos en Colombia para resaltar día y fecha en rojo.
 */
const ColombiaHolidays = (() => {
  const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

  function getEasterDate(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month, day);
  }

  function addDays(date, days) {
    const res = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    res.setDate(res.getDate() + days);
    return res;
  }

  function nextMonday(date) {
    const day = date.getDay();
    if (day === 1) return date;
    const diff = day === 0 ? 1 : 8 - day;
    return addDays(date, diff);
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDaysIso(isoStr, days) {
    const [y, m, d] = isoStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + Number(days));
    return toISODate(dt);
  }

  function getHolidaysForYear(year) {
    const holidays = new Set();
    const easter = getEasterDate(year);

    [
      new Date(year, 0, 1),
      new Date(year, 4, 1),
      new Date(year, 6, 20),
      new Date(year, 7, 7),
      new Date(year, 11, 8),
      new Date(year, 11, 25),
    ].forEach((d) => holidays.add(toISODate(d)));

    [
      new Date(year, 0, 6),
      new Date(year, 2, 19),
      new Date(year, 5, 29),
      new Date(year, 7, 15),
      new Date(year, 9, 12),
      new Date(year, 10, 1),
      new Date(year, 10, 11),
    ].forEach((d) => holidays.add(toISODate(nextMonday(d))));

    holidays.add(toISODate(addDays(easter, -3)));
    holidays.add(toISODate(addDays(easter, -2)));
    holidays.add(toISODate(nextMonday(addDays(easter, 39))));
    holidays.add(toISODate(nextMonday(addDays(easter, 60))));
    holidays.add(toISODate(nextMonday(addDays(easter, 68))));

    return holidays;
  }

  function isSundayOrHoliday(isoDateStr) {
    const [y, m, d] = isoDateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (dt.getDay() === 0) return true;
    return getHolidaysForYear(y).has(isoDateStr);
  }

  function getDayName(isoDateStr) {
    const [y, m, d] = isoDateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return DAY_NAMES[dt.getDay()];
  }

  function formatDDMMYYYY(isoDateStr) {
    const [y, m, d] = isoDateStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function getQuincenaDates(year, month, quincena) {
    const startDay = quincena === 1 ? 1 : 16;
    const endDay = quincena === 1 ? 15 : new Date(year, month + 1, 0).getDate();
    const dates = [];
    for (let day = startDay; day <= endDay; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      dates.push({
        iso,
        dayNumber: day,
        dayName: getDayName(iso),
        formatted: formatDDMMYYYY(iso),
        isRed: isSundayOrHoliday(iso),
      });
    }
    return dates;
  }

  function getMonthDates(year, month) {
    const endDay = new Date(year, month + 1, 0).getDate();
    const dates = [];
    for (let day = 1; day <= endDay; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      dates.push({
        iso,
        dayNumber: day,
        dayName: getDayName(iso),
        formatted: formatDDMMYYYY(iso),
        isRed: isSundayOrHoliday(iso),
      });
    }
    return dates;
  }

  function getDateRangeISOs(startIso, endIso) {
    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    let cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    const result = [];
    while (cur <= end) {
      result.push(toISODate(cur));
      cur = addDays(cur, 1);
    }
    return result;
  }

  return {
    toISODate,
    addDays,
    addDaysIso,
    isSundayOrHoliday,
    getDayName,
    formatDDMMYYYY,
    getQuincenaDates,
    getMonthDates,
    getDateRangeISOs,
  };
})();
