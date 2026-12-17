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
    const { viewType = 'ALL', employeeId = '', fromDate = '', toDate = '' } = req.query;

    const safeViewType = viewType === 'HISTORY' ? 'HISTORY' : viewType === 'PPC' ? 'PPC' : 'ALL';
    const safeEmployeeId = String(employeeId).replace(/'/g, "''");
    const safeFromDate = String(fromDate).replace(/'/g, "''");
    const safeToDate = String(toDate).replace(/'/g, "''");

    const sql = `EXEC sp_GetMajorIssues @ViewType = N'${safeViewType}', @EmployeeId = N'${safeEmployeeId}', @FromDate = ${
      safeFromDate ? `N'${safeFromDate}'` : 'NULL'
    }, @ToDate = ${safeToDate ? `N'${safeToDate}'` : 'NULL'}`;

    const result = await prisma.$queryRawUnsafe(sql);

    const recordsById = new Map();
    const handlerMapsByIssue = new Map();
    for (const row of Array.isArray(result) ? result : []) {
      const {
        FormAttachmentId,
        FormAttachmentName,
        FormAttachmentPath,
        AssignedHandlerEmpId,
        AssignedHandlerName,
        AssignedHandlerStatus,
        AssignedHandlerOrder,
        AssignedHandlerExpectedTargetDate,
        AssignedHandlerGivenTarget,
        AssignedHandlerActualCompletionDate,
        AssignedHandlerCompletionPeriod,
        ...record
      } = row;
      const key = String(record.Id ?? record.IssueNumber);
      let issue = recordsById.get(key);
      if (!issue) {
        issue = { ...record, FormAttachments: [], HandlerStatuses: [] };
        recordsById.set(key, issue);
        handlerMapsByIssue.set(key, new Map());
      }
      if (FormAttachmentId != null) {
        if (!issue.FormAttachments.some((file) => String(file.Id) === String(FormAttachmentId))) {
          issue.FormAttachments.push({
            Id: FormAttachmentId,
            FileName: FormAttachmentName,
            FilePath: FormAttachmentPath,
          });
        }
      }
      if (AssignedHandlerEmpId) {
        const handlerMap = handlerMapsByIssue.get(key);
        const handlerKey = String(AssignedHandlerEmpId).trim().toUpperCase();
        if (!handlerMap.has(handlerKey)) {
          handlerMap.set(handlerKey, {
            HandlerEmpId: String(AssignedHandlerEmpId).trim(),
            HandlerName: AssignedHandlerName || String(AssignedHandlerEmpId).trim(),
            Status: AssignedHandlerStatus || 'Open',
            Order: AssignedHandlerOrder != null ? Number(AssignedHandlerOrder) : null,
            ExpectedTargetDate: AssignedHandlerExpectedTargetDate || null,
            HandlerGivenTarget: AssignedHandlerGivenTarget || null,
            ActualCompletionDate: AssignedHandlerActualCompletionDate || null,
            CompletionPeriod: AssignedHandlerCompletionPeriod || null,
          });
        }
      }
    }

    for (const [key, issue] of recordsById) {
      const idOrder = String(issue.ResponsibleSectionHeadId || '')
        .split(',')
        .map((id) => id.trim().toUpperCase())
        .filter(Boolean);
      const handlers = Array.from(handlerMapsByIssue.get(key).values()).sort((a, b) => {
        const oa = a.Order != null ? a.Order : idOrder.indexOf(a.HandlerEmpId.toUpperCase()) + 1000;
        const ob = b.Order != null ? b.Order : idOrder.indexOf(b.HandlerEmpId.toUpperCase()) + 1000;
        return oa - ob;
      });
      const isDone = (status) => ['CLOSED', 'TERMINATED', 'TERMINATE'].includes(String(status || '').trim().toUpperCase());
      const closedCount = handlers.filter((handler) => isDone(handler.Status)).length;
      const allDone = handlers.length > 0 && closedCount === handlers.length;
      const anyTerminated = handlers.some((handler) => String(handler.Status || '').trim().toUpperCase().includes('TERMINAT'));
      if (!issue.ExpectedTargetDate && handlers.length) {
        const targetDates = handlers
          .map((h) => h.ExpectedTargetDate)
          .filter(Boolean)
          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
        if (targetDates.length) issue.ExpectedTargetDate = targetDates[0];
      }
      issue.HandlerStatuses = handlers;
      issue.HandlerCount = handlers.length;
      issue.HandlerClosedCount = closedCount;
      if (handlers.length) {
        issue.TaskCompletionStatusByHandler = allDone ? (anyTerminated ? 'Terminated' : 'Closed') : 'Pending';
      } else {
        issue.TaskCompletionStatusByHandler = '';
      }
    }

    return res.status(200).json(Array.from(recordsById.values()));
  } catch (error) {
    console.error('Error fetching issues list:', error);
    return res.status(500).json({ error: 'Failed to fetch issues', details: error.message });
  }
}
