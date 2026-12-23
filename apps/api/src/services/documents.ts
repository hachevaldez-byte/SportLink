import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import ExcelJS from 'exceljs';
import { APP_BRAND_NAME, BRAND_PALETTE, maskCurp, maskPhone } from '@rostersport/shared';
import { storageAdapter } from '../lib/storage.js';

export interface CredentialCardData {
  jugadorId: string;
  folioJugador: string;
  nombreCompleto: string;
  tipoSangre: string;
  fechaRegistroClub: string;
  sinCurpValidada: boolean;
  curpMasked: string;
  telefonoMasked: string;
  fotoKey?: string | null;
  equipoFolio: string;
  equipoNombre: string;
  equipoLogoKey?: string | null;
  participaciones: Array<{ torneoNombre: string; torneoFolio: string; categoriaNombre: string }>;
  qrPayload: string;
}

// CR80 standard card dimensions: 85.6 mm x 53.98 mm -> PDF points (1 mm = 2.83465 pt)
const MM_TO_PT = 2.83464567;
const CR80_W = 85.6 * MM_TO_PT; // ~242.65 pt
const CR80_H = 53.98 * MM_TO_PT; // ~153.01 pt
const BLEED_MARGIN = 18;

async function drawSingleCr80Card(
  doc: PDFKit.PDFDocument,
  card: CredentialCardData,
  originX: number,
  originY: number
) {
  // Subtle crop marks outside card borders
  doc.save();
  doc.strokeColor('#888888').lineWidth(0.4);
  const mark = 7;
  // Top-left
  doc.moveTo(originX - mark, originY).lineTo(originX - 2, originY).stroke();
  doc.moveTo(originX, originY - mark).lineTo(originX, originY - 2).stroke();
  // Top-right
  doc.moveTo(originX + CR80_W + 2, originY).lineTo(originX + CR80_W + mark, originY).stroke();
  doc.moveTo(originX + CR80_W, originY - mark).lineTo(originX + CR80_W, originY - 2).stroke();
  // Bottom-left
  doc.moveTo(originX - mark, originY + CR80_H).lineTo(originX - 2, originY + CR80_H).stroke();
  doc.moveTo(originX, originY + CR80_H + 2).lineTo(originX, originY + CR80_H + mark).stroke();
  // Bottom-right
  doc.moveTo(originX + CR80_W + 2, originY + CR80_H).lineTo(originX + CR80_W + mark, originY + CR80_H).stroke();
  doc.moveTo(originX + CR80_W, originY + CR80_H + 2).lineTo(originX + CR80_W, originY + CR80_H + mark).stroke();

  // Card base (#F0EDDA)
  doc.roundedRect(originX, originY, CR80_W, CR80_H, 5).fill(BRAND_PALETTE.bgPrimary);
  doc.roundedRect(originX, originY, CR80_W, CR80_H, 5).lineWidth(0.75).stroke(BRAND_PALETTE.darkPrimary);

  // Top dark header (#17211E)
  doc.rect(originX, originY, CR80_W, 24).fill(BRAND_PALETTE.darkPrimary);
  doc.rect(originX, originY + 24, CR80_W, 2.5).fill(BRAND_PALETTE.accent);

  doc
    .fillColor('#FAF8EE')
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(APP_BRAND_NAME.toUpperCase(), originX + 8, originY + 6, { width: 110 });

  doc
    .fillColor(BRAND_PALETTE.accent)
    .font('Helvetica-Bold')
    .fontSize(7)
    .text(`${card.equipoFolio} · ${card.equipoNombre}`.slice(0, 34), originX + 85, originY + 7.5, {
      width: CR80_W - 93,
      align: 'right',
    });

  // Player photo box (left)
  const photoX = originX + 8;
  const photoY = originY + 32;
  const photoW = 54;
  const photoH = 66;
  doc.rect(photoX, photoY, photoW, photoH).fill('#E5E1CE');
  doc.rect(photoX, photoY, photoW, photoH).lineWidth(0.5).stroke(BRAND_PALETTE.borderSoft);

  let photoRendered = false;
  if (card.fotoKey) {
    try {
      const file = await storageAdapter.read(card.fotoKey);
      if (file.contentType.startsWith('image/')) {
        doc.image(file.buffer, photoX + 1, photoY + 1, {
          fit: [photoW - 2, photoH - 2],
          align: 'center',
          valign: 'center',
        });
        photoRendered = true;
      }
    } catch {
      photoRendered = false;
    }
  }
  if (!photoRendered) {
    doc
      .fillColor(BRAND_PALETTE.darkPrimary)
      .font('Helvetica')
      .fontSize(6)
      .text('SIN FOTO', photoX, photoY + 28, { width: photoW, align: 'center' });
  }

  // Folio badge under photo (#15D49D with #17211E text)
  doc.roundedRect(photoX, photoY + photoH + 4, photoW, 13, 2).fill(BRAND_PALETTE.accent);
  doc
    .fillColor(BRAND_PALETTE.darkPrimary)
    .font('Helvetica-Bold')
    .fontSize(7)
    .text(card.folioJugador, photoX, photoY + photoH + 7, { width: photoW, align: 'center' });

  // Player text details (center)
  const infoX = photoX + photoW + 7;
  const infoW = 112;
  doc
    .fillColor(BRAND_PALETTE.darkPrimary)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(card.nombreCompleto.toUpperCase(), infoX, photoY, { width: infoW, height: 22 });

  doc
    .fillColor(BRAND_PALETTE.darkPrimary)
    .font('Helvetica')
    .fontSize(6.5)
    .text(`Sangre: ${card.tipoSangre}   |   Alta club: ${card.fechaRegistroClub}`, infoX, photoY + 23, {
      width: infoW,
    })
    .text(`ID: ${card.curpMasked}   Tel: ${card.telefonoMasked}`, infoX, photoY + 32, {
      width: infoW,
    });

  // Tournaments & categories list
  const partLines =
    card.participaciones.length > 0
      ? card.participaciones
          .slice(0, 3)
          .map((p) => `• ${p.torneoFolio} ${p.torneoNombre} (${p.categoriaNombre})`)
          .join('\n')
      : '• Banco general del club (sin torneo asignado)';

  doc
    .fillColor('#2E3C37')
    .font('Helvetica')
    .fontSize(5.8)
    .text(partLines, infoX, photoY + 43, { width: infoW, height: 34 });

  // Warning pill if player lacks validated CURP
  if (card.sinCurpValidada) {
    doc.roundedRect(infoX, originY + CR80_H - 17, infoW + 52, 11, 2).fill('#FEF3C7');
    doc
      .fillColor('#92400E')
      .font('Helvetica-Bold')
      .fontSize(5.8)
      .text('SIN CURP VALIDADA — REVISIÓN REQUERIDA', infoX + 3, originY + CR80_H - 14, {
        width: infoW + 46,
      });
  } else {
    doc
      .fillColor('#4B5B55')
      .font('Helvetica')
      .fontSize(5.3)
      .text('Credencial oficial verificable vía QR · RosterSport', infoX, originY + CR80_H - 12, {
        width: infoW + 52,
      });
  }

  // QR Code (right)
  const qrSize = 48;
  const qrX = originX + CR80_W - qrSize - 7;
  const qrY = photoY + 2;
  const qrPng = await QRCode.toBuffer(card.qrPayload, {
    margin: 1,
    width: 180,
    color: { dark: '#17211E', light: '#FAF8EE' },
  });
  doc.image(qrPng, qrX, qrY, { width: qrSize, height: qrSize });
  doc
    .fillColor(BRAND_PALETTE.darkPrimary)
    .font('Helvetica-Bold')
    .fontSize(5.2)
    .text('ESCANEAR QR', qrX, qrY + qrSize + 2, { width: qrSize, align: 'center' });

  doc.restore();
}

/**
 * Generates CR80 PDF for 1 player (card-sized page with crop marks) or full team sheet (Letter grid).
 */
export async function generateCredentialsCr80Pdf(cards: CredentialCardData[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isSingle = cards.length === 1;
    const doc = new PDFDocument({
      size: isSingle ? [CR80_W + BLEED_MARGIN * 2, CR80_H + BLEED_MARGIN * 2] : 'LETTER',
      margin: 0,
      autoFirstPage: true,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    (async () => {
      if (isSingle) {
        await drawSingleCr80Card(doc, cards[0], BLEED_MARGIN, BLEED_MARGIN);
      } else {
        // Letter (612 x 792 pt): 2 columns x 4 rows = 8 CR80 cards per sheet with crop marks
        const cols = 2;
        const rows = 4;
        const marginX = 48;
        const marginY = 44;
        const gapX = 28;
        const gapY = 24;

        for (let i = 0; i < cards.length; i++) {
          const idxOnPage = i % (cols * rows);
          if (i > 0 && idxOnPage === 0) {
            doc.addPage({ size: 'LETTER', margin: 0 });
          }
          const col = idxOnPage % cols;
          const row = Math.floor(idxOnPage / cols);
          const x = marginX + col * (CR80_W + gapX);
          const y = marginY + row * (CR80_H + gapY);
          await drawSingleCr80Card(doc, cards[i], x, y);
        }
      }
      doc.end();
    })().catch(reject);
  });
}

export interface FinancialReportRow {
  folioCobro: string;
  jugadorNombre: string;
  jugadorFolio: string;
  categoriaNombre: string;
  torneoNombre: string;
  tipo: string;
  concepto: string;
  montoTotal: number;
  totalAbonado: number;
  saldoPendiente: number;
  estado: string;
  fechaCreacion: string;
}

export async function generateClubFinancialExcel(
  clubNombre: string,
  rows: FinancialReportRow[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = APP_BRAND_NAME;
  const ws = wb.addWorksheet('Reporte Cobros');

  ws.columns = [
    { header: 'Folio Cobro', key: 'folioCobro', width: 14 },
    { header: 'Folio Jugador', key: 'jugadorFolio', width: 14 },
    { header: 'Jugador', key: 'jugadorNombre', width: 28 },
    { header: 'Categoría', key: 'categoriaNombre', width: 20 },
    { header: 'Torneo', key: 'torneoNombre', width: 24 },
    { header: 'Tipo', key: 'tipo', width: 14 },
    { header: 'Concepto', key: 'concepto', width: 28 },
    { header: 'Monto Total', key: 'montoTotal', width: 14 },
    { header: 'Abonado', key: 'totalAbonado', width: 14 },
    { header: 'Saldo Pendiente', key: 'saldoPendiente', width: 16 },
    { header: 'Estado', key: 'estado', width: 13 },
    { header: 'Fecha', key: 'fechaCreacion', width: 14 },
  ];

  ws.getRow(1).font = { bold: true, color: { argb: 'FFFAF8EE' } };
  ws.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF17211E' },
  };

  for (const r of rows) {
    ws.addRow(r);
  }

  ws.addRow({});
  ws.addRow({
    concepto: `Club: ${clubNombre} — Totales`,
    montoTotal: rows.reduce((s, r) => s + r.montoTotal, 0),
    totalAbonado: rows.reduce((s, r) => s + r.totalAbonado, 0),
    saldoPendiente: rows.reduce((s, r) => s + r.saldoPendiente, 0),
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export function generateClubFinancialCsv(rows: FinancialReportRow[]): string {
  const headers = [
    'FolioCobro',
    'FolioJugador',
    'Jugador',
    'Categoria',
    'Torneo',
    'Tipo',
    'Concepto',
    'MontoTotal',
    'TotalAbonado',
    'SaldoPendiente',
    'Estado',
    'Fecha',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.folioCobro,
        r.jugadorFolio,
        r.jugadorNombre,
        r.categoriaNombre,
        r.torneoNombre,
        r.tipo,
        r.concepto,
        r.montoTotal.toFixed(2),
        r.totalAbonado.toFixed(2),
        r.saldoPendiente.toFixed(2),
        r.estado,
        r.fechaCreacion,
      ]
        .map(esc)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export async function generateClubFinancialPdf(
  clubNombre: string,
  clubFolio: string,
  rows: FinancialReportRow[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 64).fill(BRAND_PALETTE.darkPrimary);
    doc
      .fillColor('#FAF8EE')
      .font('Helvetica-Bold')
      .fontSize(15)
      .text(`${APP_BRAND_NAME} — Reporte de Cobros y Adeudos`, 36, 18);
    doc
      .fillColor(BRAND_PALETTE.accent)
      .font('Helvetica')
      .fontSize(9.5)
      .text(`${clubFolio} · ${clubNombre} | Generado: ${new Date().toISOString().slice(0, 10)}`, 36, 40);

    doc.moveDown(3);
    const totalMonto = rows.reduce((s, r) => s + r.montoTotal, 0);
    const totalAbonado = rows.reduce((s, r) => s + r.totalAbonado, 0);
    const totalSaldo = rows.reduce((s, r) => s + r.saldoPendiente, 0);

    doc
      .fillColor(BRAND_PALETTE.darkPrimary)
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(
        `Total Cobros: $${totalMonto.toFixed(2)}   |   Abonado: $${totalAbonado.toFixed(2)}   |   Saldo Pendiente: $${totalSaldo.toFixed(2)}`
      );
    doc.moveDown(1);

    for (const r of rows) {
      if (doc.y > 710) doc.addPage();
      doc
        .fillColor(BRAND_PALETTE.darkPrimary)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(`${r.folioCobro} · ${r.jugadorFolio} ${r.jugadorNombre} [${r.estado}]`);
      doc
        .fillColor('#374151')
        .font('Helvetica')
        .fontSize(7.8)
        .text(
          `   ${r.categoriaNombre} (${r.torneoNombre}) — ${r.tipo}: ${r.concepto} | Total: $${r.montoTotal.toFixed(2)} | Abonado: $${r.totalAbonado.toFixed(2)} | Pendiente: $${r.saldoPendiente.toFixed(2)}`
        );
      doc.moveDown(0.35);
    }

    doc.end();
  });
}

export function buildMaskedCredentialMeta(curp?: string | null, phone?: string | null) {
  return {
    curpMasked: maskCurp(curp),
    telefonoMasked: maskPhone(phone),
  };
}
