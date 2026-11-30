import prisma from '@/lib/prisma';
import Cors from 'cors';

const cors = Cors({
  methods: ['POST', 'HEAD'],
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

function sqlParam(val, isNumeric = false) {
  if (val === null || val === undefined || val === '') return 'NULL';
  if (isNumeric) {
    const num = Number(val);
    return isNaN(num) ? 'NULL' : String(num);
  }
  return `N'${String(val).replace(/'/g, "''")}'`;
}

export default async function handler(req, res) {
  await runMiddleware(req, res, cors);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      Id = 0,
      SNo = 0,
      IssueNumber,
      DateRaised,
      TimeRaised,
      RaisedSection,
      SubSection,
      RaisedPersonId,
      RaisedPersonName,
      TypeOfRequest,
      Description,
      EffectsOn,
      ResponsibleSection,
      FirstLevelInformedId,
      FirstLevelInformedName,
      ResponsibleSectionHeadId,
      ResponsibleSectionHeadName,
      PriorityCategory,
      ExpectedTargetDate,
      SubmissionStatus,
      HandlerGivenTarget,
      ActualTaskCompletionDate,
      TaskCompletionStatusByHandler,
      TaskCompletionStatusByPPC,
      TaskCompletionPeriod,
      UserTag = '',
    } = req.body;

    const cleanId = Id ? parseInt(Id, 10) : 'NULL';
    const query = `EXEC sp_SaveMajorIssue ` +
      `@Id = ${cleanId}, ` +
      `@IssueNumber = ${sqlParam(IssueNumber)}, ` +
      `@DateRaised = ${sqlParam(DateRaised)}, ` +
      `@TimeRaised = ${sqlParam(TimeRaised)}, ` +
      `@RaisedSection = ${sqlParam(RaisedSection)}, ` +
      `@SubSection = ${sqlParam(SubSection)}, ` +
      `@RaisedPersonId = ${sqlParam(RaisedPersonId)}, ` +
      `@RaisedPersonName = ${sqlParam(RaisedPersonName)}, ` +
      `@TypeOfRequest = ${sqlParam(TypeOfRequest)}, ` +
      `@Description = ${sqlParam(Description)}, ` +
      `@EffectsOn = ${sqlParam(EffectsOn)}, ` +
      `@ResponsibleSection = ${sqlParam(ResponsibleSection)}, ` +
      `@FirstLevelInformedId = ${sqlParam(FirstLevelInformedId)}, ` +
      `@FirstLevelInformedName = ${sqlParam(FirstLevelInformedName)}, ` +
      `@ResponsibleSectionHeadId = ${sqlParam(ResponsibleSectionHeadId)}, ` +
      `@ResponsibleSectionHeadName = ${sqlParam(ResponsibleSectionHeadName)}, ` +
      `@PriorityCategory = ${sqlParam(PriorityCategory)}, ` +
      `@ExpectedTargetDate = ${sqlParam(ExpectedTargetDate)}, ` +
      `@SubmissionStatus = ${sqlParam(SubmissionStatus)}, ` +
      `@HandlerGivenTarget = ${sqlParam(HandlerGivenTarget)}, ` +
      `@ActualTaskCompletionDate = ${sqlParam(ActualTaskCompletionDate)}, ` +
      `@TaskCompletionStatusByHandler = ${sqlParam(TaskCompletionStatusByHandler)}, ` +
      `@TaskCompletionStatusByPPC = ${sqlParam(TaskCompletionStatusByPPC)}, ` +
      `@TaskCompletionPeriod = ${sqlParam(TaskCompletionPeriod)}, ` +
      `@UserTag = ${sqlParam(UserTag)}`;

    const result = await prisma.$queryRawUnsafe(query);

    const row = result && result[0] ? result[0] : {};
    const savedId = row.NewId || row.Id || row.id || Id;
    const issueNum = row.IssueNumber || IssueNumber;

    return res.status(200).json({
      success: true,
      id: savedId,
      issueNumber: issueNum,
      sNo: row.SNo || SNo,
      createdBy: row.CreatedBy,
      createdAt: row.CreatedAt,
      updatedBy: row.UpdatedBy,
      updatedAt: row.UpdatedAt,
    });
  } catch (error) {
    console.error('Error saving issue:', error);
    return res.status(500).json({ error: 'Failed to save issue', details: error.message });
  }
}

export const config = {
  api: {
    bodyParser: true,
  },
};
