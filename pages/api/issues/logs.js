import prisma from '@/lib/prisma';
import Cors from 'cors';

const cors = Cors({
  methods: ['GET', 'POST', 'HEAD'],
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

  if (req.method === 'GET') {
    const { issueNumber, issueId } = req.query;
    if (!issueNumber && !issueId) {
      return res.status(400).json({ error: 'IssueNumber or issueId is required' });
    }
    try {
      const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
      const cleanIssue = issueNumber ? `N'${String(issueNumber).replace(/'/g, "''")}'` : 'NULL';

      const data = await prisma.$queryRawUnsafe(
        `EXEC sp_GetIssueLogs @MajorIssues_id = ${cleanId}, @IssueNumber = ${cleanIssue}`
      );
      return res.status(200).json(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to get issue logs:', err);
      return res.status(500).json({ error: 'Failed to get issue logs', details: err.message });
    }
  }

  if (req.method === 'POST') {
    const { issueId, issueNumber, logType = 'COMMENT', comment, userTag = 'System' } = req.body;
    if ((!issueNumber && !issueId) || typeof comment !== 'string') {
      return res.status(400).json({ error: 'Issue identifier and comment are required' });
    }
    try {
      const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
      const cleanIssue = String(issueNumber || '').replace(/'/g, "''");
      const cleanType = String(logType).replace(/'/g, "''");
      const cleanComment = String(comment).replace(/'/g, "''");
      const cleanUser = String(userTag).replace(/'/g, "''");

      const result = await prisma.$queryRawUnsafe(
        `EXEC sp_SaveIssueLog @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @LogType = N'${cleanType}', @Comment = N'${cleanComment}', @CreatedBy = N'${cleanUser}'`
      );
      return res.status(200).json({ success: true, logId: result?.[0]?.LogId });
    } catch (err) {
      console.error('Failed to save log:', err);
      return res.status(500).json({ error: 'Failed to save log', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
