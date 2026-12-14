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
      status,
      handlerOrder = null,
      orders = null,
      userTag = '',
    } = req.body;

    if (Array.isArray(orders)) {
      if (!issueNumber && !issueId) {
        return res.status(400).json({ error: 'IssueNumber or issueId is required to sync order' });
      }
      try {
        const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
        const cleanIssue = String(issueNumber || '').replace(/'/g, "''");
        for (let idx = 0; idx < orders.length; idx += 1) {
          const item = orders[idx];
          const empId = String(item?.handlerEmpId || '').trim().replace(/'/g, "''");
          if (!empId) continue;
          const empName = String(item?.handlerName || empId).trim().replace(/'/g, "''");
          const orderNum = Number.isFinite(Number(item?.order)) ? parseInt(item.order, 10) : idx + 1;
          await prisma.$executeRawUnsafe(`
            IF EXISTS (
              SELECT 1 FROM dbo.tbl_IssueHandlerStatus
              WHERE ((${cleanId} IS NOT NULL AND MajorIssues_id = ${cleanId})
                     OR (${cleanId} IS NULL AND IssueNumber = N'${cleanIssue}'))
                AND UPPER(LTRIM(RTRIM(HandlerEmpId))) = UPPER(LTRIM(RTRIM(N'${empId}')))
            )
            BEGIN
              UPDATE dbo.tbl_IssueHandlerStatus
              SET HandlerOrder = ${orderNum},
                  HandlerName = N'${empName}',
                  MajorIssues_id = ISNULL(${cleanId}, MajorIssues_id),
                  UpdatedAt = GETDATE()
              WHERE ((${cleanId} IS NOT NULL AND MajorIssues_id = ${cleanId})
                     OR (${cleanId} IS NULL AND IssueNumber = N'${cleanIssue}'))
                AND UPPER(LTRIM(RTRIM(HandlerEmpId))) = UPPER(LTRIM(RTRIM(N'${empId}')));
            END
            ELSE
            BEGIN
              INSERT INTO dbo.tbl_IssueHandlerStatus (MajorIssues_id, IssueNumber, HandlerEmpId, HandlerName, Status, HandlerOrder, CreatedAt, UpdatedAt)
              VALUES (${cleanId}, N'${cleanIssue}', N'${empId}', N'${empName}', N'Open', ${orderNum}, GETDATE(), GETDATE());
            END
          `);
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
      const cleanStatus = String(status || 'Open').replace(/'/g, "''");
      const cleanOrder = handlerOrder !== null && handlerOrder !== undefined && Number.isFinite(Number(handlerOrder))
        ? parseInt(handlerOrder, 10)
        : 'NULL';
      const cleanUser = String(userTag).replace(/'/g, "''");

      const existing = await prisma.$queryRawUnsafe(`
        SELECT TOP 1 Status FROM dbo.tbl_IssueHandlerStatus 
        WHERE ((${cleanId} IS NOT NULL AND MajorIssues_id = ${cleanId}) OR IssueNumber = N'${cleanIssue}')
          AND HandlerEmpId = N'${cleanEmpId}'
      `).catch(() => []);

      const oldStatus = existing && existing[0] && existing[0].Status ? existing[0].Status : 'None';

      const data = await prisma.$queryRawUnsafe(
        `EXEC sp_SaveIssueHandlerStatus @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @HandlerEmpId = N'${cleanEmpId}', @HandlerName = N'${cleanName}', @Status = N'${cleanStatus}', @UserTag = N'${cleanUser}', @HandlerOrder = ${cleanOrder}`
      );

      if (oldStatus !== cleanStatus) {
        await prisma.$executeRawUnsafe(`
          IF NOT EXISTS (
            SELECT 1 FROM dbo.tbl_IssueLogs 
            WHERE (MajorIssues_id = ${cleanId} OR IssueNumber = N'${cleanIssue}')
              AND LogType = 'STATUS_CHANGE' 
              AND FieldName = N'Handler Status (${cleanName})'
              AND CreatedAt >= DATEADD(SECOND, -3, GETDATE())
          )
          BEGIN
            INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, OldValue, NewValue, Comment, CreatedBy, CreatedAt)
            VALUES (
              ${cleanId}, 
              N'${cleanIssue}', 
              'STATUS_CHANGE', 
              N'Handler Status (${cleanName})', 
              N'${oldStatus}',
              N'${cleanStatus}', 
              N'Handler Status (${cleanName}): From "${oldStatus}" To "${cleanStatus}"', 
              N'${cleanUser}', 
              GETDATE()
            )
          END
        `).catch(() => {});
      }

      return res.status(200).json({ success: true, data: Array.isArray(data) ? data : [] });
    } catch (err) {
      console.error('Failed to save handler status:', err);
      return res.status(500).json({ error: 'Failed to save handler status', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
