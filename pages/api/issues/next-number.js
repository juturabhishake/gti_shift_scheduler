import prisma from '@/lib/prisma';
import Cors from 'cors';

const cors = Cors({
  methods: ['GET', 'HEAD'],
  origin: '*',
  allowedHeaders: ['Content-Type'],
  credentials: true,
});

function runMiddleware(req, res, fn) {
  return new Promise((resolve, reject) => {
    fn(req, res, (result) => {
      if (result instanceof Error) return reject(result);
      return resolve(result);
    });
  });
}

export default async function handler(req, res) {
  await runMiddleware(req, res, cors);

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const rawDate = typeof req.query?.dateRaised === 'string' ? req.query.dateRaised.trim() : '';
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
    const result = validDate
      ? await prisma.$queryRaw`
          EXEC dbo.sp_GetNextMajorIssueNumber @DateRaised = ${validDate}
        `
      : await prisma.$queryRaw`
          EXEC dbo.sp_GetNextMajorIssueNumber
        `;
    const row = result?.[0];

    if (!row?.IssueNumber || row.SNo == null || !row.DateRaised) {
      throw new Error('Issue number procedure returned an incomplete result.');
    }

    return res.status(200).json({
      issueNumber: String(row.IssueNumber),
      sNo: Number(row.SNo),
      dateRaised: row.DateRaised instanceof Date
        ? row.DateRaised.toISOString().slice(0, 10)
        : String(row.DateRaised).slice(0, 10),
    });
  } catch (error) {
    console.error('Error generating issue number:', error);
    return res.status(500).json({ error: 'Failed to generate issue number', details: error.message });
  }
}
