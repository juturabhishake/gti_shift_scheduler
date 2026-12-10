export function formatIssueTime(value) {
  if (!value) return '—';
  const text = value instanceof Date ? value.toISOString() : String(value).trim();
  const time = text.match(/(?:T|\s)(\d{2}:\d{2})(?::\d{2})?/);
  if (time) return time[1];
  const shortTime = text.match(/^(\d{1,2}):(\d{2})/);
  return shortTime ? `${shortTime[1].padStart(2, '0')}:${shortTime[2]}` : text;
}

export function formatIssueTime12Hour(value) {
  const time24 = formatIssueTime(value);
  if (!time24 || time24 === '—') return '—';
  const match = time24.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24;
  const hours = Number(match[1]);
  const minutes = match[2];
  if (Number.isNaN(hours) || hours < 0 || hours > 23) return time24;
  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${String(hour12).padStart(2, '0')} : ${minutes} ${period}`;
}
