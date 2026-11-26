import { useState } from 'preact/hooks';
import { ClipboardList, Copy, FileText, Share } from 'lucide-preact';
import { BottomSheet } from './Controls';
import { Row } from './List';
import { copyText } from '../app/clipboard';
import { formatITGlueNote, formatTicketNote, shareText, type ExportDoc } from '../lib/export';
import { toast } from '../app/toast';

/**
 * "Copy" action-bar button that opens the export sheet: ticket note, ITGlue note, share.
 * `doc` is computed lazily so it always reflects the latest result.
 */
export function ExportButton({
  doc,
  label = 'Copy',
  primary = false,
  sensitive = false,
}: {
  doc: () => ExportDoc | null;
  label?: string;
  primary?: boolean;
  sensitive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const d = open ? doc() : null;
  const done = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        class={`btn ${primary ? 'btn-primary' : 'btn-secondary'}`}
        onClick={() => {
          if (!doc()) toast('Nothing to copy yet');
          else setOpen(true);
        }}
      >
        <Copy size={18} aria-hidden="true" />
        {label}
      </button>
      <BottomSheet open={open && !!d} onClose={done} title="Copy or share">
        {d && (
          <div class="group" style={{ marginTop: '12px' }}>
            <Row
              icon={<ClipboardList size={20} aria-hidden="true" />}
              label="Copy as ticket note"
              detail="Compact, for the PSA ticket"
              onClick={async () => {
                done();
                await copyText(formatTicketNote(d), { sensitive });
              }}
            />
            <Row
              icon={<FileText size={20} aria-hidden="true" />}
              label="Copy as ITGlue note"
              detail="Titled section with date, inputs and results"
              onClick={async () => {
                done();
                await copyText(formatITGlueNote(d), { sensitive });
              }}
            />
            <Row
              icon={<Share size={20} aria-hidden="true" />}
              label="Share…"
              detail="Mail, Messages, Teams…"
              onClick={async () => {
                done();
                if (!(await shareText(d.title, formatTicketNote(d)))) {
                  await copyText(formatTicketNote(d), { sensitive });
                }
              }}
            />
          </div>
        )}
      </BottomSheet>
    </>
  );
}
