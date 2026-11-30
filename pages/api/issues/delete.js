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

export default async function handler(req, res) {
  await runMiddleware(req, res, cors);

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id, issueNumber } = req.body || req.query;

  if (!id && !issueNumber) {
    return res.status(400).json({ error: 'Issue id and issueNumber are required' });
  }

  try {
    const cleanId = id ? parseInt(id, 10) : 'NULL';
    const cleanIssue = String(issueNumber || '').replace(/'/g, "''");

    const attachments = await prisma.$queryRawUnsafe(
      `SELECT FilePath FROM dbo.tbl_IssueAttachments WHERE (${cleanId} IS NOT NULL AND MajorIssues_id = ${cleanId}) OR IssueNumber = N'${cleanIssue}'`
    ).catch(() => []);

    if (Array.isArray(attachments)) {
      attachments.forEach((att) => {
        if (att.FilePath) {
          try {
            const diskPath = path.join(process.cwd(), 'public', att.FilePath.replace(/^\//, ''));
            if (fs.existsSync(diskPath)) {
              fs.unlinkSync(diskPath);
            }
          } catch (e) {
            console.warn('Failed to delete file from disk:', e.message);
          }
        }
      });
    }

    await prisma.$queryRawUnsafe(
      `EXEC sp_DeleteMajorIssue @Id = ${cleanId}, @IssueNumber = N'${cleanIssue}'`
    );

    return res.status(200).json({ success: true, message: 'Issue and all related records deleted successfully' });
  } catch (err) {
    console.error('Failed to delete issue:', err);
    return res.status(500).json({ error: 'Failed to delete issue', details: err.message });
  }
}
