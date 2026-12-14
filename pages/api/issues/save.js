import prisma from '@/lib/prisma';
import Cors from 'cors';

const cors = Cors({
  methods: ['POST', 'HEAD'],
  origin: '*',
  allowedHeaders: ['Content-Type'],
  credentials: true,
});

const ISSUE_XML_FIELDS = [
  'Id',
  'IssueNumber',
  'DateRaised',
  'TimeRaised',
  'RaisedSection',
  'SubSection',
  'RaisedPersonId',
  'RaisedPersonName',
  'TypeOfRequest',
  'Description',
  'EffectsOn',
  'ResponsibleSection',
  'FirstLevelInformedId',
  'FirstLevelInformedName',
  'ResponsibleSectionHeadId',
  'ResponsibleSectionHeadName',
  'PriorityCategory',
  'ExpectedTargetDate',
  'SubmissionStatus',
  'HandlerGivenTarget',
  'ActualTaskCompletionDate',
  'TaskCompletionStatusByHandler',
  'TaskCompletionStatusByPPC',
  'TaskCompletionPeriod',
  'RaisedByStatusEmpId',
  'RaisedByStatusName',
  'TaskCompletionStatusByRaisedBy',
  'HandlerSequenceMode',
  'UserTag',
];

function runMiddleware(req, res, fn) {
  return new Promise((resolve, reject) => {
    fn(req, res, (result) => {
      if (result instanceof Error) return reject(result);
      return resolve(result);
    });
  });
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildIssueXml(payload) {
  const fields = ISSUE_XML_FIELDS.map((field) => {
    const value = payload[field];
    if (
      value !== undefined &&
      value !== null &&
      !['string', 'number', 'boolean'].includes(typeof value)
    ) {
      throw new TypeError(`${field} must be a scalar value`);
    }

    return `<${field}>${escapeXml(value ?? '')}</${field}>`;
  });

  return `<Issue>${fields.join('')}</Issue>`;
}

export default async function handler(req, res) {
  await runMiddleware(req, res, cors);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'A JSON object payload is required' });
  }

  const submissionKey = String(req.body.SubmissionStatus || '').trim().toLowerCase();
  const hasAssignedHeads = String(req.body.ResponsibleSectionHeadId || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean).length > 0;

  if (submissionKey === 'submitted' && !hasAssignedHeads) {
    return res.status(400).json({
      error: 'Please assign at least one Responsible Section Head before setting Submission Status to Submitted.',
    });
  }
  if ((submissionKey === 'solved' || submissionKey === 'terminated') && hasAssignedHeads) {
    return res.status(400).json({
      error: `Remove all assigned handlers before setting Submission Status to ${req.body.SubmissionStatus}.`,
    });
  }

  let payloadXml;
  try {
    payloadXml = buildIssueXml(req.body);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  try {
    const result = await prisma.$queryRaw`
      EXEC dbo.sp_SaveMajorIssue @Payload = ${payloadXml}
    `;

    const row = result && result[0] ? result[0] : {};
    const savedId = row.NewId || row.Id || row.id || req.body.Id;

    return res.status(200).json({
      success: true,
      id: savedId,
      issueNumber: row.IssueNumber || req.body.IssueNumber,
      sNo: row.SNo || req.body.SNo,
      createdBy: row.CreatedBy,
      createdAt: row.CreatedAt,
      updatedBy: row.UpdatedBy,
      updatedAt: row.UpdatedAt,
      ppcSubmittedAt: row.PpcSubmittedAt ?? row.ppcsubmittedat ?? null,
    });
  } catch (error) {
    if (/issue number (already exists|is no longer current)/i.test(String(error?.message || ''))) {
      return res.status(409).json({
        error: 'This issue number is already used or no longer current. Refresh the form to generate a new number.',
        code: 'ISSUE_NUMBER_EXISTS',
      });
    }
    console.error('Error saving issue:', error);
    return res.status(500).json({ error: 'Failed to save issue', details: error.message });
  }
}

export const config = {
  api: {
    bodyParser: true,
  },
};
