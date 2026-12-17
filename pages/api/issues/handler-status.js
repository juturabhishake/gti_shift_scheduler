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
        `EXEC sp_GetIssueHandlerStatus @MajorIssues_id = ${cleanId}, @IssueNumber = ${cleanIssue}`
      );
      return res.status(200).json(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to get handler status:', err);
      return res.status(500).json({ error: 'Failed to get handler status', details: err.message });
    }
  }

  if (req.method === 'POST') {
    const {
      issueId,
      issueNumber,
      handlerEmpId,
      handlerName,
      status = null,
      handlerOrder = null,
      expectedTargetDate = null,
      handlerGivenTarget = null,
      orders = null,
      userTag = '',
    } = req.body;

    const toDateSql = (value) => {
      const clean = String(value || '').trim().slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? `'${clean}'` : 'NULL';
    };

    if (Array.isArray(orders)) {
      if (!issueNumber && !issueId) {
        return res.status(400).json({ error: 'IssueNumber or issueId is required to sync order' });
      }
      try {
        const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
        const cleanIssue = String(issueNumber || '').replace(/'/g, "''");
        const cleanUser = String(userTag || 'System').replace(/'/g, "''");
        for (let idx = 0; idx < orders.length; idx += 1) {
          const item = orders[idx];
          const empId = String(item?.handlerEmpId || '').trim().replace(/'/g, "''");
          if (!empId) continue;
          const empName = String(item?.handlerName || empId).trim().replace(/'/g, "''");
          const orderNum = Number.isFinite(Number(item?.order)) ? parseInt(item.order, 10) : idx + 1;
          const expectedSql = toDateSql(item?.expectedTargetDate);
          await prisma.$executeRawUnsafe(
            `EXEC sp_SaveIssueHandlerStatus @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @HandlerEmpId = N'${empId}', @HandlerName = N'${empName}', @Status = NULL, @UserTag = N'${cleanUser}', @HandlerOrder = ${orderNum}, @ExpectedTargetDate = ${expectedSql}, @HandlerGivenTarget = NULL`
          );
        }
        const data = await prisma.$queryRawUnsafe(
          `EXEC sp_GetIssueHandlerStatus @MajorIssues_id = ${cleanId}, @IssueNumber = ${cleanIssue ? `N'${cleanIssue}'` : 'NULL'}`
        );
        return res.status(200).json({ success: true, data: Array.isArray(data) ? data : [] });
      } catch (err) {
        console.error('Failed to sync handler order:', err);
        return res.status(500).json({ error: 'Failed to sync handler order', details: err.message });
      }
    }

    if (!issueNumber || !handlerEmpId || !handlerName) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    try {
      const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
      const cleanIssue = String(issueNumber).replace(/'/g, "''");
      const cleanEmpId = String(handlerEmpId).replace(/'/g, "''");
      const cleanName = String(handlerName).replace(/'/g, "''");
      const statusSql = status ? `N'${String(status).replace(/'/g, "''")}'` : 'NULL';
      const cleanOrder = handlerOrder !== null && handlerOrder !== undefined && Number.isFinite(Number(handlerOrder))
        ? parseInt(handlerOrder, 10)
        : 'NULL';
      const expectedSql = toDateSql(expectedTargetDate);
      const givenSql = toDateSql(handlerGivenTarget);
      const cleanUser = String(userTag || 'System').replace(/'/g, "''");

      const data = await prisma.$queryRawUnsafe(
        `EXEC sp_SaveIssueHandlerStatus @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @HandlerEmpId = N'${cleanEmpId}', @HandlerName = N'${cleanName}', @Status = ${statusSql}, @UserTag = N'${cleanUser}', @HandlerOrder = ${cleanOrder}, @ExpectedTargetDate = ${expectedSql}, @HandlerGivenTarget = ${givenSql}`
      );

      return res.status(200).json({ success: true, data: Array.isArray(data) ? data : [] });
    } catch (err) {
      console.error('Failed to save handler status:', err);
      return res.status(500).json({ error: 'Failed to save handler status', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
