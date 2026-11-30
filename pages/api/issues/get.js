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

  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const rawIssueNumber = Array.isArray(req.query.issueNumber)
    ? req.query.issueNumber[0]
    : req.query.issueNumber;
  const idValue = String(rawId ?? '').trim();
  const issueNumber = String(rawIssueNumber ?? '').trim();

  let id = null;
  if (idValue) {
    if (!/^[1-9]\d*$/.test(idValue)) {
      return res.status(400).json({ error: 'Id must be a positive integer' });
    }
    id = Number(idValue);
    if (!Number.isSafeInteger(id)) {
      return res.status(400).json({ error: 'Id is outside the supported range' });
    }
  }

  if (id === null && !issueNumber) {
    return res.status(400).json({ error: 'Provide an Id or Issue Number' });
  }

  try {
    const result = await prisma.$queryRaw`
      EXEC dbo.sp_GetMajorIssueByKey
        @Id = ${id},
        @IssueNumber = ${issueNumber || null}
    `;

    return res.status(200).json(result[0] ?? null);
  } catch (error) {
    console.error('Error fetching issue:', error);
    return res.status(500).json({ error: 'Failed to fetch issue', details: error.message });
  }
}
