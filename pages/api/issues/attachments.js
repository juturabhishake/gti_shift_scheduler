import prisma from '@/lib/prisma';
import fs from 'fs';
import path from 'path';
import Cors from 'cors';

const cors = Cors({
  methods: ['GET', 'POST', 'DELETE', 'HEAD'],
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

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '25mb',
    },
  },
};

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
        `EXEC sp_GetIssueAttachments @MajorIssues_id = ${cleanId}, @IssueNumber = ${cleanIssue}`
      );
      return res.status(200).json(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to get attachments:', err);
      return res.status(500).json({ error: 'Failed to get attachments', details: err.message });
    }
  }

  if (req.method === 'POST') {
    const { issueId, issueNumber, fileName, fileType = '', fileSize = 0, base64Data, userTag = 'System' } = req.body;
    if ((!issueNumber && !issueId) || !fileName || !base64Data) {
      return res.status(400).json({ error: 'Missing required file data' });
    }

    try {
      const uploadDir = path.join(process.cwd(), 'public', 'MajorIssues');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      const ext = path.extname(fileName) || '';
      const baseName = path.basename(fileName, ext);
      const sanitizedBase = baseName.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const sanitizedIssue = String(issueNumber || 'ISSUE').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const cleanIssueId = issueId ? String(issueId).trim() : '0';

      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const dateWithTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

      const uniqueFileName = `${sanitizedIssue}_${cleanIssueId}_${sanitizedBase}_${dateWithTime}${ext}`;
      const filePathOnDisk = path.join(uploadDir, uniqueFileName);

      const pureBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(pureBase64, 'base64');
      fs.writeFileSync(filePathOnDisk, buffer);

      const publicPath = `/MajorIssues/${uniqueFileName}`;

      const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
      const cleanIssue = String(issueNumber || '').replace(/'/g, "''");
      const cleanName = String(uniqueFileName).replace(/'/g, "''");
      const cleanPath = String(publicPath).replace(/'/g, "''");
      const cleanType = String(fileType).replace(/'/g, "''");
      const cleanSize = parseInt(fileSize, 10) || buffer.length || 0;
      const cleanUser = String(userTag).replace(/'/g, "''");

      const result = await prisma.$queryRawUnsafe(
        `EXEC sp_SaveIssueAttachment @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @FileName = N'${cleanName}', @FilePath = N'${cleanPath}', @FileType = N'${cleanType}', @FileSize = ${cleanSize}, @CreatedBy = N'${cleanUser}'`
      );

      await prisma.$executeRawUnsafe(
        `UPDATE dbo.tbl_IssueLogs SET NewValue = N'${cleanPath}', FieldName = N'${cleanName}' WHERE IssueNumber = N'${cleanIssue}' AND LogType = 'ATTACHMENT' AND (NewValue IS NULL OR NewValue = '') AND (Comment LIKE N'%${cleanName}%' OR FieldName = N'${cleanName}')`
      ).catch(() => {});

      return res.status(200).json({ success: true, attachment: result?.[0] || { FilePath: publicPath } });
    } catch (err) {
      console.error('Failed to upload attachment:', err);
      return res.status(500).json({ error: 'Failed to upload attachment', details: err.message });
    }
  }

  if (req.method === 'DELETE') {
    const { attachmentId, issueId, issueNumber, userTag = 'System' } = req.body;
    if (!attachmentId || (!issueNumber && !issueId)) {
      return res.status(400).json({ error: 'Missing attachmentId or issue details' });
    }

    try {
      const cleanAttId = parseInt(attachmentId, 10);
      const cleanId = issueId ? parseInt(issueId, 10) : 'NULL';
      const cleanIssue = String(issueNumber || '').replace(/'/g, "''");
      const cleanUser = String(userTag).replace(/'/g, "''");

      const existing = await prisma.$queryRawUnsafe(
        `SELECT TOP 1 * FROM dbo.tbl_IssueAttachments WHERE Id = ${cleanAttId} AND ((${cleanId} IS NOT NULL AND MajorIssues_id = ${cleanId}) OR IssueNumber = N'${cleanIssue}')`
      ).catch(() => []);

      const attRow = existing && existing[0] ? existing[0] : null;

      if (attRow && attRow.FilePath) {
        try {
          const filePathOnDisk = path.join(process.cwd(), 'public', attRow.FilePath.replace(/^\//, ''));
          if (fs.existsSync(filePathOnDisk)) {
            fs.unlinkSync(filePathOnDisk);
          }
        } catch (e) {
          console.warn('Could not delete file from disk:', e.message);
        }
      }

      await prisma.$queryRawUnsafe(
        `EXEC sp_DeleteIssueAttachment @AttachmentId = ${cleanAttId}, @MajorIssues_id = ${cleanId}, @IssueNumber = N'${cleanIssue}', @UserTag = N'${cleanUser}'`
      ).catch(async () => {
        const fileName = attRow?.FileName ? String(attRow.FileName).replace(/'/g, "''") : 'Attachment';
        await prisma.$queryRawUnsafe(
          `DELETE FROM dbo.tbl_IssueAttachments WHERE Id = ${cleanAttId};
           INSERT INTO dbo.tbl_IssueLogs (MajorIssues_id, IssueNumber, LogType, FieldName, NewValue, Comment, CreatedBy, CreatedAt)
           VALUES (${cleanId}, N'${cleanIssue}', 'ATTACHMENT', N'${fileName}', NULL, N'Deleted attachment: ${fileName}', N'${cleanUser}', GETDATE());`
        );
      });

      return res.status(200).json({ success: true, message: 'Attachment deleted successfully' });
    } catch (err) {
      console.error('Failed to delete attachment:', err);
      return res.status(500).json({ error: 'Failed to delete attachment', details: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
