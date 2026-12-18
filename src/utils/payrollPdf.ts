import { jsPDF } from 'jspdf';
import { ALIFA_LOGO_DATA_URL } from '../assets/alifaLogo';
import type { PayrollSlipRecord } from '../types/hris';
import {
  buildPayrollPdfFilename,
  calculatePayrollBreakdown,
  formatCountComma,
  formatPayrollPeriodLabel,
  formatRupiah,
  formatRupiahAmountOnly,
  getAchievementOmzetTierLabel,
  getMasaKerjaTierLabel,
  getPesananTierLabel,
  isRetailGrosirSlip,
  resolveGrosirDailyFullLabel,
  sanitizeCustomPayrollBonuses,
} from './hrisLogic';

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function drawRpValue(
  doc: jsPDF,
  rpX: number,
  valRightX: number,
  yPos: number,
  amount: number,
  options: { bold?: boolean; dashOnZero?: boolean; hideOnZero?: boolean } = {}
): void {
  const { bold = false, dashOnZero = false, hideOnZero = false } = options;
  const rounded = Math.round(Number(amount) || 0);
  if (hideOnZero && rounded <= 0) return;
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.text('Rp', rpX, yPos);
  doc.text(
    rounded > 0 ? formatRupiahAmountOnly(rounded) : dashOnZero ? '-' : '0',
    valRightX,
    yPos,
    { align: 'right' }
  );
}

export function generatePayrollSlipPdfDoc(slip: PayrollSlipRecord): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const breakdown = calculatePayrollBreakdown(slip);
  const periodUpper = formatPayrollPeriodLabel(slip.periode).toUpperCase();
  const isFullAttendance = slip.hariMasuk >= (slip.hariStandar || 26);
  const isGrosir = isRetailGrosirSlip(slip);
  const isMarketing = slip.kategoriSlip === 'Slip Gaji Admin Marketing';
  const hasTargetMeta =
    slip.targetOmset > 0 || slip.achievementTotal > 0 || slip.targetPesanan > 0;
  const customBonuses = sanitizeCustomPayrollBonuses(slip.customBonuses);

  const left = 16;
  const width = 178; // A4 width 210 - 32
  const right = left + width;
  let y = 18;

  // Gray Header Bar (#B5B5B5)
  doc.setFillColor(181, 181, 181);
  doc.rect(left, y, width, 20, 'F');

  // Official ALIFA Logo (190x90 transparent PNG)
  doc.addImage(ALIFA_LOGO_DATA_URL, 'PNG', left + 8, y + 3.8, 26, 12.3);

  // Header Titles
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(slip.kategoriSlip.toUpperCase(), left + width / 2 + 4, y + 8.5, {
    align: 'center',
  });
  doc.setFontSize(10.5);
  doc.text(periodUpper, left + width / 2 + 4, y + 15.2, { align: 'center' });

  y += 28;

  // Identity Metadata
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  doc.setFont('helvetica', 'bold');
  doc.text('NAMA', left, y);
  doc.text(`: ${slip.namaKaryawan.toUpperCase()}`, left + 34, y);
  y += 5.5;

  const roleLabel =
    slip.posisi.toUpperCase().includes('LEADER') &&
    slip.kategoriSlip === 'Slip Gaji Produksi'
      ? 'JABATAN'
      : 'POSISI';
  doc.text(roleLabel, left, y);
  doc.text(`: ${slip.posisi.toUpperCase()}`, left + 34, y);

  doc.text('DIVISI', left + 122, y);
  doc.text(`: ${slip.divisi.toUpperCase()}`, left + 138, y);
  y += 6.5;

  // Target & Achievement Metadata Block
  if (hasTargetMeta) {
    if (isGrosir) {
      y += 2;
      doc.setFontSize(8.5);
      const metaRpX = left + 40;
      const metaValRightX = left + 76;
      const metaNoteX = left + 79;

      if (slip.targetOmset > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text(`TARGET ${periodUpper.split(' ')[0]}`, left, y);
        drawRpValue(doc, metaRpX, metaValRightX, y, slip.targetOmset, { bold: true });
        doc.setFont('helvetica', 'bold');
        doc.text(
          `${formatRupiahAmountOnly(Math.round(slip.targetOmset / 30))}/hr (30 HARI)`,
          metaNoteX,
          y
        );
        y += 5;
      }

      if (slip.achievementTotal > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text('ACHIEVEMENT TOTAL', left, y);
        drawRpValue(doc, metaRpX, metaValRightX, y, slip.achievementTotal, {
          bold: true,
        });
        const achNote =
          slip.achievementHarianFullLabel ||
          (slip.achievementPersen > 0 ? `${slip.achievementPersen}%` : '');
        if (achNote) {
          doc.setFont('helvetica', 'bold');
          doc.text(achNote, metaNoteX, y);
        }
        y += 5;
      }

      if (slip.targetPesanan > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text('TARGET PESANAN', left, y);
        doc.text(formatCountComma(slip.targetPesanan), metaValRightX, y, {
          align: 'right',
        });
        doc.text(`${Math.round(slip.targetPesanan / 30)}/hr (30 HARI)`, metaNoteX, y);
        y += 5;
      }

      if (slip.jumlahPesanan > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text('JUMLAH PESANAN', left, y);
        doc.text(formatCountComma(slip.jumlahPesanan), metaValRightX, y, {
          align: 'right',
        });
        doc.text('Akumulasi', metaNoteX, y);
        y += 5;
      }

      y += 2;
    } else {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(left, y - 2, right, y - 2);
      y += 3;

      doc.setFontSize(8.5);
      if (slip.targetOmset > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text(`TARGET ${periodUpper.split(' ')[0]}`, left, y);
        doc.text(formatRupiah(slip.targetOmset), left + 44, y);
        y += 5;
      }

      if (slip.achievementTotal > 0) {
        doc.setFont('helvetica', 'bold');
        doc.text('ACHIEVEMENT TOTAL', left, y);
        doc.text(formatRupiah(slip.achievementTotal), left + 44, y);
        if (slip.achievementPersen > 0) {
          doc.text(`${slip.achievementPersen}%`, left + 86, y);
        }
        y += 5;
      }

      y += 2;
    }
  }

  // Main Table Outer Start
  const tableStartY = y;
  const colLabel = left + 2.5;
  const colMid1 = isGrosir ? left + 40 : left + 45;
  const colMid2 = left + 98;
  const colRight = right - 2.5;
  const grosirFinalDividerX = right - 28;
  const grosirFinalRpX = grosirFinalDividerX + 2;

  const drawHorizontalSeparator = (lineY: number) => {
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(isGrosir ? 0.5 : 0.35);
    doc.line(left, lineY, right, lineY);
  };

  if (isGrosir) {
    // === AA MART / BERKAH MART GROSIR FORMAT ===
    y += 5.2;
    doc.setFontSize(8);

    // GAJI POKOK row
    doc.setFont('helvetica', 'bold');
    doc.text('GAJI POKOK', colLabel, y);
    doc.setFont('helvetica', 'normal');
    doc.text(`(${slip.hariStandar || 26} HARI)`, colMid1, y);
    drawRpValue(doc, left + 90, left + 118, y, slip.gajiPokokBulanan);
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.gajiPokokProrate);
    y += 4.8;

    // Attendance line (24 HARI / FULL)
    doc.setFont('helvetica', 'bold');
    doc.text(isFullAttendance ? 'FULL' : `${slip.hariMasuk} HARI`, colMid1, y);
    y += 4.8;

    // TRAINING row (if any)
    if (slip.trainingNominal > 0) {
      doc.setFont('helvetica', 'bold');
      doc.text('TRAINING', colLabel, y);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `${slip.trainingHari} HARI${slip.trainingIncludedInTotal ? '' : ' (terpisah)'}`,
        colMid1,
        y
      );
      drawRpValue(doc, grosirFinalRpX, colRight, y, slip.trainingNominal);
      y += 4.8;
    }

    // OFF IN row
    doc.setFont('helvetica', 'normal');
    doc.text('OFF IN', colMid1, y);
    if (slip.offInHari > 0) {
      doc.text(`${slip.offInHari} HARI`, left + 109, y, { align: 'center' });
    }
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.offInNominal, {
      hideOnZero: slip.offInHari === 0 && slip.offInNominal === 0,
      dashOnZero: slip.offInHari === 0 && slip.offInNominal === 0,
    });
    y += 4.8;

    // LEMBUR X JAM row (split tarif Rp + X jam JAM)
    if (slip.lemburJam > 0 || slip.lemburNominal > 0) {
      doc.setFont('helvetica', 'normal');
      doc.text('LEMBUR X JAM', colMid1, y);
      drawRpValue(doc, left + 90, left + 118, y, slip.lemburTarifPerJam);
      doc.text(`X ${slip.lemburJam} JAM`, left + 123, y);
      drawRpValue(doc, grosirFinalRpX, colRight, y, slip.lemburNominal);
      y += 4.8;
    }

    // Subtotal Utama
    drawRpValue(doc, grosirFinalRpX, colRight, y + 0.5, breakdown.subtotalUtama, {
      bold: true,
    });
    y += 3;
    drawHorizontalSeparator(y);

    const drawGrosirBarRow = (
      label: string,
      amount: number,
      opts: { dashOnZero?: boolean; hideOnZero?: boolean } = {}
    ) => {
      y += 4.6;
      doc.setFont('helvetica', 'bold');
      doc.text(label, colLabel, y);
      drawRpValue(doc, grosirFinalRpX, colRight, y, amount, {
        bold: true,
        ...opts,
      });
      y += 2.2;
      drawHorizontalSeparator(y);
    };

    if (slip.insentifLeader > 0) {
      drawGrosirBarRow('INSENTIF LEADER', slip.insentifLeader);
    }

    // INSENTIF KEHADIRAN is always rendered on Aa Mart / Berkah Mart slips
    drawGrosirBarRow('INSENTIF KEHADIRAN', slip.insentifKehadiran, {
      hideOnZero: true,
    });

    if (slip.tunjanganKasir > 0 || slip.posisi.toUpperCase().includes('KASIR')) {
      drawGrosirBarRow('TUNJANGAN KASIR', slip.tunjanganKasir, {
        dashOnZero: true,
      });
    }

    // INSENTIF BONUS 5-Row Block
    const achTierLabel = getAchievementOmzetTierLabel(slip.achievementPersen);
    const pesananTierLabel = getPesananTierLabel(slip.pesananPersen);
    const masaKerjaTierLabel = getMasaKerjaTierLabel(
      slip.tunjanganMasaKerjaLabel,
      slip.tunjanganMasaKerjaNominal
    );
    const dailyFullLabel = resolveGrosirDailyFullLabel(slip);
    const showMasaKerjaText =
      slip.tunjanganMasaKerjaNominal > 0
        ? slip.tunjanganMasaKerjaLabel
        : slip.divisi === 'Aa Mart' && /1\s*bulan/i.test(slip.tunjanganMasaKerjaLabel || '')
          ? ''
          : slip.tunjanganMasaKerjaLabel;

    y += 4.8;
    doc.setFont('helvetica', 'bold');
    doc.text('INSENTIF BONUS', colLabel, y);

    // Row 1: BONUS ACHIEVEMENT TARGET
    doc.setFont('helvetica', 'normal');
    doc.text('BONUS ACHIEVEMENT TARGET', colMid1, y);
    if (slip.achievementPersen > 0) {
      doc.text(`${slip.achievementPersen}%`, left + 98, y, { align: 'center' });
    }
    if (achTierLabel) {
      doc.text(achTierLabel, left + 116, y, { align: 'center' });
    }
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.bonusAchievementTarget, {
      dashOnZero: true,
    });
    y += 4.8;

    // Row 2: BONUS JUMLAH AKUMULASI PESANAN
    doc.setFont('helvetica', 'normal');
    doc.text('BONUS JUMLAH AKUMULASI PESANAN', colMid1, y);
    if (slip.pesananPersen > 0) {
      doc.text(`${slip.pesananPersen}%`, left + 98, y, { align: 'center' });
    }
    if (pesananTierLabel) {
      doc.text(pesananTierLabel, left + 116, y, { align: 'center' });
    }
    drawRpValue(doc, left + 127, left + 147, y, slip.bonusPesananBase, {
      hideOnZero: true,
    });
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.bonusPesanan, {
      dashOnZero: true,
    });
    y += 4.8;

    // Row 3: BONUS PERFORMA
    doc.setFont('helvetica', 'normal');
    doc.text('BONUS PERFORMA', colMid1, y);
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.bonusPerforma, {
      dashOnZero: true,
    });
    y += 4.8;

    // Row 4: TUNJANGAN MASA KERJA
    doc.setFont('helvetica', 'normal');
    doc.text('TUNJANGAN MASA KERJA', colMid1, y);
    if (showMasaKerjaText) {
      doc.text(showMasaKerjaText, left + 98, y, { align: 'center' });
    }
    if (masaKerjaTierLabel) {
      doc.text(masaKerjaTierLabel, left + 116, y, { align: 'center' });
    }
    drawRpValue(doc, grosirFinalRpX, colRight, y, slip.tunjanganMasaKerjaNominal, {
      hideOnZero: true,
    });
    y += 4.8;

    // Row 5: BONUS ACCHIVEMENT HARIAN FULL
    doc.setFont('helvetica', 'normal');
    doc.text('BONUS ACCHIVEMENT HARIAN FULL', colMid1, y);
    if (dailyFullLabel) {
      doc.text(dailyFullLabel, left + 98, y, { align: 'center' });
    }
    y += 4.8;

    for (const bonus of customBonuses) {
      doc.setFont('helvetica', 'normal');
      doc.text((bonus.nama || 'BONUS TAMBAHAN').toUpperCase(), colMid1, y);
      if (bonus.keterangan) {
        doc.text(bonus.keterangan, left + 108, y, { align: 'center' });
      }
      drawRpValue(doc, grosirFinalRpX, colRight, y, bonus.nominal, {
        dashOnZero: true,
      });
      y += 4.8;
    }

    // Subtotal Bonus
    drawRpValue(doc, grosirFinalRpX, colRight, y, breakdown.subtotalBonus, {
      bold: true,
    });
    y += 2.6;
    drawHorizontalSeparator(y);
  } else {
    // === NON-GROSIR FORMAT (PRODUKSI, PACKING, ADMIN MARKETING & SOSMED) ===
    y += 5.5;
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('GAJI POKOK', colLabel, y);
    doc.setFont('helvetica', 'normal');
    doc.text(`(${slip.hariStandar || 26} HARI)`, colMid1, y);
    doc.text(formatRupiah(slip.gajiPokokBulanan), colMid2 + 28, y, {
      align: 'right',
    });
    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(slip.gajiPokokProrate), colRight, y, { align: 'right' });
    y += 5;

    doc.text(isFullAttendance ? 'FULL' : `${slip.hariMasuk} HARI`, colMid1, y);
    y += 5;

    if (slip.trainingNominal > 0) {
      doc.setFont('helvetica', 'bold');
      doc.text('TRAINING', colLabel, y);
      doc.setFont('helvetica', 'normal');
      doc.text(`${slip.trainingHari} HARI`, colMid1, y);
      const trainTxt = `${formatRupiah(slip.trainingNominal)}${
        slip.trainingIncludedInTotal ? '' : ' (terpisah)'
      }`;
      doc.text(trainTxt, colRight, y, { align: 'right' });
      y += 5;
    }

    if (slip.offInHari > 0 || slip.offInNominal > 0 || !isMarketing) {
      doc.setFont('helvetica', 'normal');
      doc.text('OFF IN', colMid1, y);
      doc.text(slip.offInHari > 0 ? `${slip.offInHari} HARI` : '-', colMid2 + 12, y, {
        align: 'center',
      });
      doc.text(
        slip.offInNominal > 0 ? formatRupiah(slip.offInNominal) : '-',
        colRight,
        y,
        { align: 'right' }
      );
      y += 5;
    }

    if (slip.lemburJam > 0 || slip.lemburNominal > 0) {
      doc.setFont('helvetica', 'normal');
      doc.text('LEMBUR X JAM', colMid1, y);
      doc.text(
        `${formatRupiah(slip.lemburTarifPerJam)} x ${slip.lemburJam} JAM`,
        colMid2 + 12,
        y,
        { align: 'center' }
      );
      doc.text(formatRupiah(slip.lemburNominal), colRight, y, { align: 'right' });
      y += 5;
    }

    // Subtotal Utama
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.line(right - 40, y - 1.5, colRight, y - 1.5);
    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(breakdown.subtotalUtama), colRight, y + 3, {
      align: 'right',
    });
    y += 6.5;

    drawHorizontalSeparator(y);

    // Insentif Rows
    const drawSimpleBarRow = (label: string, amountText: string) => {
      y += 5;
      doc.setFont('helvetica', 'bold');
      doc.text(label, colLabel, y);
      doc.text(amountText, colRight, y, { align: 'right' });
      y += 2.5;
      drawHorizontalSeparator(y);
    };

    if (slip.insentifLeader > 0) {
      drawSimpleBarRow('INSENTIF LEADER', formatRupiah(slip.insentifLeader));
    }
    if (slip.insentifKehadiran > 0) {
      drawSimpleBarRow('INSENTIF KEHADIRAN', formatRupiah(slip.insentifKehadiran));
    }
    if (slip.tunjanganKasir > 0 || slip.posisi.toUpperCase().includes('KASIR')) {
      drawSimpleBarRow(
        'TUNJANGAN KASIR',
        slip.tunjanganKasir > 0 ? formatRupiah(slip.tunjanganKasir) : '-'
      );
    }

    // Marketing Bonus Block
    if (isMarketing) {
      y += 5.5;
      doc.setFont('helvetica', 'bold');
      doc.text('BONUS ACHIEVEMENT', colLabel, y);
      doc.setFont('helvetica', 'normal');
      if (slip.achievementPersen > 0) {
        doc.text(`${slip.achievementPersen}%`, colMid2, y, { align: 'center' });
      }
      doc.text(formatRupiah(slip.bonusAchievementTarget), colRight, y, {
        align: 'right',
      });
      y += 5;

      doc.setFont('helvetica', 'bold');
      doc.text('BONUS WHATSAPP', colLabel, y);
      doc.setFont('helvetica', 'normal');
      if (slip.bonusWhatsappBase > 0) {
        doc.text(
          `${formatRupiah(slip.bonusWhatsappBase)} (${slip.bonusWhatsappPersen}%)`,
          colMid2,
          y,
          { align: 'center' }
        );
      }
      doc.text(formatRupiah(slip.bonusWhatsapp), colRight, y, { align: 'right' });
      y += 4;

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.25);
      doc.line(right - 40, y - 0.5, colRight, y - 0.5);
      doc.setFont('helvetica', 'bold');
      doc.text(
        formatRupiah(slip.bonusAchievementTarget + slip.bonusWhatsapp),
        colRight,
        y + 3.5,
        { align: 'right' }
      );
      y += 6.5;
      drawHorizontalSeparator(y);
    }

    // Insentif Bonus Section (Non-Grosir)
    y += 5.5;
    doc.setFont('helvetica', 'bold');
    doc.text('INSENTIF BONUS', colLabel, y);

    doc.setFont('helvetica', 'normal');
    doc.text('BONUS KINERJA', colMid1, y);
    doc.text(
      slip.bonusKinerjaLain > 0 ? formatRupiah(slip.bonusKinerjaLain) : '-',
      colRight,
      y,
      { align: 'right' }
    );
    y += 5;

    doc.text('BONUS LAIN LAIN', colMid1, y);
    doc.text(
      !isMarketing && slip.bonusPerforma > 0
        ? formatRupiah(slip.bonusPerforma)
        : '-',
      colRight,
      y,
      { align: 'right' }
    );
    y += 5;

    if (slip.bonusAdminNominal > 0) {
      doc.text('BONUS ACHIEVEMENT ADMIN (>100%)', colMid1, y);
      doc.setFont('helvetica', 'bold');
      doc.text(formatRupiah(slip.bonusAdminNominal), colRight, y, {
        align: 'right',
      });
      y += 5;
    }

    for (const bonus of customBonuses) {
      doc.setFont('helvetica', 'normal');
      doc.text((bonus.nama || 'BONUS TAMBAHAN').toUpperCase(), colMid1, y);
      if (bonus.keterangan) {
        doc.text(bonus.keterangan, colMid2 + 12, y, { align: 'center' });
      }
      doc.setFont('helvetica', 'bold');
      doc.text(
        bonus.nominal > 0 ? formatRupiah(bonus.nominal) : '-',
        colRight,
        y,
        { align: 'right' }
      );
      y += 5;
    }

    y += 1;
    drawHorizontalSeparator(y);
  }

  // Deductions / Kasbon Section
  if (
    slip.potonganKasbon > 0 ||
    slip.sisaKasbon > 0 ||
    slip.potonganLainNominal > 0
  ) {
    y += 5;
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');

    if (slip.potonganKasbon > 0 || slip.totalKasbon > 0) {
      doc.text('KASBON', colLabel, y);
      doc.text(`Total Pinjaman: ${formatRupiah(slip.totalKasbon)}`, colMid1, y);
      doc.text(`-${formatRupiah(slip.potonganKasbon)}`, colRight, y, {
        align: 'right',
      });
      y += 5;

      if (slip.sisaKasbon > 0) {
        doc.text('SISA KASBON', colLabel, y);
        doc.text(formatRupiah(slip.sisaKasbon), colMid1, y);
        y += 5;
      }
    }

    if (slip.potonganLainNominal > 0) {
      doc.text(
        (slip.potonganLainKeterangan || 'POTONGAN PRORATE / LAINNYA').toUpperCase(),
        colLabel,
        y
      );
      doc.text(`-${formatRupiah(slip.potonganLainNominal)}`, colRight, y, {
        align: 'right',
      });
      y += 5;
    }

    doc.setTextColor(15, 23, 42);
    drawHorizontalSeparator(y);
  }

  // TOTAL DI TERIMA Footer
  if (isGrosir) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('TOTAL DI TERIMA', left + 12, y + 5.8);

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    doc.line(grosirFinalDividerX, y, grosirFinalDividerX, y + 8.5);
    drawRpValue(doc, grosirFinalRpX, colRight, y + 5.8, slip.totalDiterima, {
      bold: true,
    });
    y += 8.5;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.rect(left, y, width, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('TOTAL DI TERIMA', left + 62, y + 6.5, { align: 'center' });

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.line(right - 46, y, right - 46, y + 10);
    doc.text(formatRupiah(slip.totalDiterima), colRight, y + 6.5, {
      align: 'right',
    });
    y += 10;
  }

  // Outer Table Border
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.rect(left, tableStartY, width, y - tableStartY);

  // Notes & Stamp Footer
  if (slip.catatan) {
    y += 6;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Catatan HRD: ${slip.catatan}`, left, y, { maxWidth: width });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Dokumen slip gaji resmi diterbitkan oleh HRD Application HRQIA.',
    left,
    280
  );

  return doc;
}

export function generatePayrollSlipPdfBytes(slip: PayrollSlipRecord): Uint8Array {
  const doc = generatePayrollSlipPdfDoc(slip);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function generatePayrollSlipPdfBase64(slip: PayrollSlipRecord): string {
  return uint8ToBase64(generatePayrollSlipPdfBytes(slip));
}

export function createPayrollSlipPdfFile(slip: PayrollSlipRecord): File {
  const bytes = generatePayrollSlipPdfBytes(slip);
  const filename = buildPayrollPdfFilename(slip);
  const arrayCopy = new Uint8Array(bytes.byteLength);
  arrayCopy.set(bytes);
  return new File([arrayCopy], filename, { type: 'application/pdf' });
}

export function downloadPayrollPdf(slip: PayrollSlipRecord): string {
  const filename = buildPayrollPdfFilename(slip);
  const bytes = generatePayrollSlipPdfBytes(slip);
  const arrayCopy = new Uint8Array(bytes.byteLength);
  arrayCopy.set(bytes);
  const blob = new Blob([arrayCopy], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
