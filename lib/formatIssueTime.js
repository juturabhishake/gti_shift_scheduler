export function formatIssueTime(value) {
  if (!value) return '—';
  const text = value instanceof Date ? value.toISOString() : String(value).trim();
  const time = text.match(/(?:T|\s)(\d{2}:\d{2})(?::\d{2})?/);
  if (time) return time[1];
  const shortTime = text.match(/^(\d{1,2}):(\d{2})/);
  return shortTime ? `${shortTime[1].padStart(2, '0')}:${shortTime[2]}` : text;
}
