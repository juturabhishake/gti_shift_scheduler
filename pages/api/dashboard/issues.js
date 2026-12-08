import prisma from '@/lib/prisma';

class RequestValidationError extends Error {}

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function getDateParameter(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const normalized = String(value);
  if (!isValidDate(normalized)) {
    throw new RequestValidationError(`Invalid ${name}. Use YYYY-MM-DD.`);
  }
  return normalized;
}

function getFilterParameter(value, maxLength) {
  const normalized = String(value || '').trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const now = new Date();
    const defaultFromDate = localDateString(new Date(now.getFullYear(), now.getMonth(), 1));
    const defaultToDate = localDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const fromDate = getDateParameter(req.query.fromDate, defaultFromDate, 'fromDate');
    const toDate = getDateParameter(req.query.toDate, defaultToDate, 'toDate');

    if (fromDate > toDate) {
      return res.status(400).json({ error: 'fromDate must be on or before toDate.' });
    }

    const department = getFilterParameter(req.query.department, 200);
    const category = getFilterParameter(req.query.category, 200);
    const priority = getFilterParameter(req.query.priority, 100);
    const status = getFilterParameter(req.query.status, 50);

    const rows = await prisma.$queryRaw`
      EXEC dbo.sp_GetIssueDashboard
        @FromDate = ${fromDate},
        @ToDate = ${toDate},
        @Department = ${department},
        @Category = ${category},
        @Priority = ${priority},
        @Status = ${status}
    `;

    const safeRows = rows.map((row) => ({
      ...row,
      Value: row.Value == null ? null : Number(row.Value),
      SecondaryValue: row.SecondaryValue == null ? null : Number(row.SecondaryValue),
      IssueId: row.IssueId == null ? null : Number(row.IssueId),
      OpenDays: row.OpenDays == null ? null : Number(row.OpenDays),
    }));

    return res.status(200).json({ rows: safeRows });
  } catch (error) {
    if (error instanceof RequestValidationError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Issue dashboard API error:', error);
    return res.status(500).json({ error: 'Failed to load dashboard data.' });
  }
}
