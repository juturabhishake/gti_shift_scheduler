export const ISSUE_SCOPED_ATTACHMENT_TABS = [
  'FORM',
  'PPC',
  'HANDLER',
  'TASK_PPC',
  'TASK_HANDLER',
];

export const ATTACHMENT_STAGE_META = {
  FORM: {
    label: 'Initial Report',
    logLabel: 'Initial Report (Issue Details)',
    order: 1,
    badgeClass: 'border-rose-500/20 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  PPC: {
    label: 'Investigation',
    logLabel: 'Investigation (PPC)',
    order: 2,
    badgeClass: 'border-blue-500/20 bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  HANDLER: {
    label: 'Action Taken',
    logLabel: 'Action Taken (Handler)',
    order: 3,
    badgeClass: 'border-amber-500/20 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  TASK_HANDLER: {
    label: 'Verification',
    logLabel: 'Verification (Handler Task Status)',
    order: 4,
    badgeClass: 'border-emerald-500/20 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  TASK_PPC: {
    label: 'PPC Task',
    logLabel: 'PPC Task Status',
    order: 5,
    badgeClass: 'border-violet-500/20 bg-violet-500/15 text-violet-700 dark:text-violet-300',
  },
  ATTACHMENT: {
    label: 'Attachment',
    logLabel: 'Attachments Tab',
    order: 6,
    badgeClass: 'border-slate-500/20 bg-slate-500/15 text-slate-700 dark:text-slate-300',
  },
  LOGS: {
    label: 'Comment Log',
    logLabel: 'Activity Comments',
    order: 7,
    badgeClass: 'border-indigo-500/20 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  },
};

export function getAttachmentStage(tab) {
  const key = String(tab || 'ATTACHMENT').trim().toUpperCase();
  return ATTACHMENT_STAGE_META[key] || ATTACHMENT_STAGE_META.ATTACHMENT;
}

export function sortAttachmentsByStage(list) {
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
    const orderDiff = getAttachmentStage(a?.Tab).order - getAttachmentStage(b?.Tab).order;
    if (orderDiff !== 0) return orderDiff;
    const timeDiff = new Date(a?.CreatedAt || 0).getTime() - new Date(b?.CreatedAt || 0).getTime();
    if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
    return Number(a?.Id || 0) - Number(b?.Id || 0);
  });
}

export function isImageAttachment(file) {
  if (!file) return false;
  if (typeof file === 'string') {
    return /\.(avif|bmp|gif|heic|heif|jfif|jpe?g|png|svg|tiff?|webp)(\?.*)?$/i.test(file);
  }
  const type = String(file.FileType || '').toLowerCase();
  const name = String(file.FileName || file.FilePath || '').toLowerCase();
  return Boolean(file.FilePath) && (type.startsWith('image/') || /\.(avif|bmp|gif|heic|heif|jfif|jpe?g|png|svg|tiff?|webp)$/.test(name));
}

export function formatBadgeDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}-${month} ${hours}:${minutes}`;
}
