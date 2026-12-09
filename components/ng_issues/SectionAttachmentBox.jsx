'use client';

import React, { useRef } from 'react';
import Image from 'next/image';
import { ExternalLink, Loader2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { isImageAttachment } from '@/lib/issueAttachments';

const ACCEPT_FILES =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png,.gif,.webp,.bmp';

export default function SectionAttachmentBox({
  title = 'Attachments (Optional)',
  description = 'Optional supporting files, up to 20MB each.',
  files = [],
  canUpload = false,
  canDelete = false,
  uploading = false,
  deletingId = null,
  onUpload,
  onDelete,
  compact = false,
}) {
  const inputRef = useRef(null);

  function handleChange(event) {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!selected.length) return;
    const valid = selected.filter((file) => file.size > 0 && file.size <= 20 * 1024 * 1024);
    if (valid.length !== selected.length) {
      toast.error('Each file must be between 1 byte and 20MB.');
    }
    if (valid.length && onUpload) {
      onUpload(valid);
    }
  }

  return (
    <div className={`rounded-xl border border-border/70 bg-background/60 ${compact ? 'p-2.5' : 'p-3'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-foreground">
            {title} {files.length > 0 ? `(${files.length})` : ''}
          </p>
          {description && <p className="text-[10px] text-muted-foreground">{description}</p>}
        </div>
        {canUpload && (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? <Loader2 className="size-3 animate-spin" /> : <Plus className="size-3" />}
              <span>{uploading ? 'Uploading...' : 'Attach file'}</span>
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT_FILES}
              className="hidden"
              disabled={uploading}
              onChange={handleChange}
            />
          </>
        )}
      </div>

      {files.length > 0 ? (
        <ul className="mt-2.5 space-y-1.5">
          {files.map((file) => {
            const isImg = isImageAttachment(file);
            return (
              <li
                key={file.Id || file.FilePath}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card/70 px-2 py-1.5 text-[11px]"
              >
                <a
                  href={file.FilePath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-2 hover:text-primary"
                >
                  {isImg ? (
                    <Image
                      src={file.FilePath}
                      alt={file.FileName || 'Attachment'}
                      width={64}
                      height={64}
                      unoptimized
                      className="size-8 shrink-0 rounded border border-border/70 object-cover"
                    />
                  ) : (
                    <span className="flex size-7 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                      <Paperclip className="size-3.5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{file.FileName}</span>
                  <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                </a>
                {canDelete && onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(file)}
                    disabled={deletingId === file.Id}
                    aria-label={`Delete ${file.FileName}`}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                  >
                    {deletingId === file.Id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[10px] text-muted-foreground">No files attached (optional).</p>
      )}
    </div>
  );
}
