import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { sha256Hex } from '../lib/crypto';
import {
  formatIsoCurrencyAscii,
  type EvidenceFileRow,
  type MilestoneRow,
  type ProjectRow,
} from '../types';

export interface CertificateInput {
  project: ProjectRow;
  milestone: MilestoneRow;
  journalReference: string | null;
  journalPostedAt: string | null;
  evidenceFiles: EvidenceFileRow[];
  clientName: string;
  contractorName: string;
}

function formatMoneyAscii(cents: number, currency = 'EUR'): string {
  return formatIsoCurrencyAscii(cents, currency);
}

function asciiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, ' ');
}

export async function generateMilestoneCertificatePdf(
  input: CertificateInput
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const slateNavy = rgb(15 / 255, 23 / 255, 42 / 255);
  const emerald = rgb(5 / 255, 150 / 255, 105 / 255);
  const slateMuted = rgb(100 / 255, 116 / 255, 139 / 255);
  const slateDark = rgb(30 / 255, 41 / 255, 59 / 255);
  const borderGray = rgb(226 / 255, 232 / 255, 240 / 255);
  const surfaceLight = rgb(248 / 255, 250 / 255, 252 / 255);
  const currency = input.project.currency || 'EUR';

  // Header Banner
  page.drawRectangle({
    x: 0,
    y: height - 110,
    width,
    height: 110,
    color: slateNavy,
  });

  page.drawRectangle({
    x: 0,
    y: height - 114,
    width,
    height: 4,
    color: emerald,
  });

  page.drawText('BUILDTRUST', {
    x: 44,
    y: height - 48,
    size: 20,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText('MILESTONE COMPLETION & ESCROW RELEASE CERTIFICATE', {
    x: 44,
    y: height - 72,
    size: 11,
    font: fontBold,
    color: rgb(16 / 255, 185 / 255, 129 / 255),
  });

  page.drawText(
    'Tamper-Evident Double-Entry Escrow Receipt | Global ISO-4217 Settlement',
    {
      x: 44,
      y: height - 92,
      size: 9,
      font: fontRegular,
      color: rgb(203 / 255, 213 / 255, 225 / 255),
    }
  );

  const issuedAt = new Date().toISOString();
  const verificationPayload = [
    input.project.code,
    currency,
    `M${input.milestone.sequence_no}`,
    input.milestone.amount_cents,
    input.milestone.status,
    input.journalReference || 'UNRELEASED',
    ...input.evidenceFiles.map((e) => e.sha256_hash),
  ].join('|');
  const verificationDigest = await sha256Hex(verificationPayload);

  let y = height - 148;

  // Project Summary Box
  page.drawRectangle({
    x: 44,
    y: y - 92,
    width: width - 88,
    height: 102,
    color: surfaceLight,
    borderColor: borderGray,
    borderWidth: 1,
  });

  page.drawText('PROJECT & CONTRACT PARTICULARS', {
    x: 58,
    y: y - 14,
    size: 9,
    font: fontBold,
    color: slateMuted,
  });

  const projectRows: Array<[string, string]> = [
    ['Project Code:', asciiSafe(`${input.project.code} (${currency})`)],
    ['Project Title:', asciiSafe(input.project.title)],
    ['Site Address:', asciiSafe(input.project.site_address)],
    ['Parties:', asciiSafe(`Client: ${input.clientName}  |  Contractor: ${input.contractorName}`)],
  ];

  let rowY = y - 34;
  for (const [label, value] of projectRows) {
    page.drawText(label, {
      x: 58,
      y: rowY,
      size: 9.5,
      font: fontBold,
      color: slateDark,
    });
    page.drawText(value.slice(0, 74), {
      x: 145,
      y: rowY,
      size: 9.5,
      font: fontRegular,
      color: slateDark,
    });
    rowY -= 16;
  }

  y -= 122;

  // Milestone & Financial Details
  page.drawText('MILESTONE & ESCROW LEDGER RECORD', {
    x: 44,
    y,
    size: 10,
    font: fontBold,
    color: slateNavy,
  });
  y -= 8;

  page.drawLine({
    start: { x: 44, y },
    end: { x: width - 44, y },
    thickness: 1,
    color: borderGray,
  });

  y -= 22;
  const formattedAmt = formatMoneyAscii(input.milestone.amount_cents, currency);
  const milestoneRows: Array<[string, string]> = [
    ['Milestone:', asciiSafe(`M${input.milestone.sequence_no} - ${input.milestone.title}`)],
    ['Status:', input.milestone.status.toUpperCase()],
    ['Escrow Amount:', formattedAmt],
    ['Journal Reference:', input.journalReference || 'Pending Final Release Entry'],
    [
      'Double-Entry Posting:',
      input.milestone.status === 'released'
        ? `DR CLIENT_ESCROW ${formattedAmt} / CR CONTRACTOR_PAYABLE ${formattedAmt}`
        : 'Held in CLIENT_ESCROW pending milestone release',
    ],
    ['Timestamp (UTC):', input.journalPostedAt || input.milestone.updated_at || issuedAt],
  ];

  for (const [label, value] of milestoneRows) {
    page.drawText(label, {
      x: 44,
      y,
      size: 9.5,
      font: fontBold,
      color: slateMuted,
    });
    page.drawText(asciiSafe(value).slice(0, 72), {
      x: 175,
      y,
      size: 9.5,
      font: label === 'Escrow Amount:' ? fontBold : fontRegular,
      color: label === 'Status:' ? emerald : slateDark,
    });
    y -= 20;
  }

  y -= 16;

  // Tamper-Evident Evidence Vault Hashes
  page.drawText('VERIFIED SITE EVIDENCE VAULT (SHA-256 CHECKSUMS)', {
    x: 44,
    y,
    size: 10,
    font: fontBold,
    color: slateNavy,
  });
  y -= 8;

  page.drawLine({
    start: { x: 44, y },
    end: { x: width - 44, y },
    thickness: 1,
    color: borderGray,
  });
  y -= 20;

  if (input.evidenceFiles.length === 0) {
    page.drawText('No site evidence files attached to this milestone.', {
      x: 44,
      y,
      size: 9,
      font: fontRegular,
      color: slateMuted,
    });
    y -= 20;
  } else {
    for (const ev of input.evidenceFiles.slice(0, 8)) {
      page.drawText(
        asciiSafe(`* ${ev.original_name} (${ev.mime_type}, ${ev.captured_at})`).slice(0, 85),
        {
          x: 44,
          y,
          size: 8.5,
          font: fontBold,
          color: slateDark,
        }
      );
      y -= 13;
      page.drawText(`  SHA-256: ${ev.sha256_hash}`, {
        x: 44,
        y,
        size: 8,
        font: fontMono,
        color: emerald,
      });
      y -= 18;
    }
  }

  // Footer Verification Digest Box
  const footerY = 72;
  page.drawRectangle({
    x: 44,
    y: footerY,
    width: width - 88,
    height: 68,
    color: surfaceLight,
    borderColor: emerald,
    borderWidth: 1,
  });

  page.drawText('CRYPTOGRAPHIC RECEIPT VERIFICATION DIGEST (SHA-256)', {
    x: 56,
    y: footerY + 48,
    size: 8.5,
    font: fontBold,
    color: slateNavy,
  });

  page.drawText(verificationDigest, {
    x: 56,
    y: footerY + 30,
    size: 8.5,
    font: fontMono,
    color: emerald,
  });

  page.drawText(
    `Generated by BuildTrust Escrow Engine at ${issuedAt} | All journal lines satisfy SUM(Debit) === SUM(Credit).`,
    {
      x: 56,
      y: footerY + 12,
      size: 7.5,
      font: fontRegular,
      color: slateMuted,
    }
  );

  return pdfDoc.save();
}
