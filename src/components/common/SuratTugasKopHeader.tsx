import React from 'react';
import type jsPDF from 'jspdf';
import { BGNLogo } from './OfficialLogos';
import { SPPGConfig } from '../../types';

export const SURAT_TUGAS_BGN_LOGO_PATH =
  '/assets/aistudio/Badan_Gizi_Nasional__BGN__Logo_-_Colored_-_zonalogo.com_5e10d066.png';

export function formatSuratTugasKopData(sppgConfig: SPPGConfig): {
  sppgUnitUpper: string;
  addressLine: string;
} {
  const rawSppgName = sppgConfig.sppgName || 'SPPG Probolinggo Krejengan Temenggungan 2';
  const strippedUnit =
    rawSppgName.replace(/^SPPG\s+/i, '').trim() || 'Probolinggo Krejengan Temenggungan 2';
  const sppgUnitUpper = strippedUnit.toUpperCase();
  const addressLine = `${
    sppgConfig.address || 'Dusun Krajan RT/RW 003/004 Desa Temenggungan'
  }, Kecamatan ${sppgConfig.district || 'Krejengan'}, ${
    sppgConfig.regency || 'Kabupaten Probolinggo'
  }, ${sppgConfig.province || 'Jawa Timur'}, ID 67284. Email : ${
    sppgConfig.email || 'sppgkrejengantemenggungan2@gmail.com'
  }`;
  return { sppgUnitUpper, addressLine };
}

export interface SuratTugasKopHeaderProps {
  sppgUnitUpper: string;
  addressLine: string;
  className?: string;
}

export const SuratTugasKopHeader: React.FC<SuratTugasKopHeaderProps> = ({
  sppgUnitUpper,
  addressLine,
  className = '',
}) => {
  return (
    <div className={`flex items-start gap-4 pb-5 font-sans ${className}`}>
      <div className="shrink-0 pt-0.5">
        <BGNLogo size="lg" />
      </div>
      <div className="flex-1 text-left">
        <h3 className="text-[12.5px] sm:text-[14px] font-bold italic uppercase tracking-wide text-[#1e3a8a]">
          BADAN GIZI NASIONAL (NATIONAL NUTRITION AGENCY)
        </h3>
        <h2 className="text-[12px] sm:text-[13.5px] font-bold uppercase tracking-wide text-black leading-tight mt-0.5">
          SATUAN PELAYANAN PEMENUHAN GIZI (SPPG)
        </h2>
        <h2 className="text-[12px] sm:text-[13.5px] font-bold uppercase tracking-wide text-black leading-tight">
          {sppgUnitUpper}
        </h2>
        <p className="text-[10.5px] sm:text-[11px] italic text-[#1e3a8a] mt-0.5 leading-snug">
          {addressLine}
        </p>
      </div>
    </div>
  );
};

export function loadSuratTugasBgnLogoDataUrl(
  url: string = SURAT_TUGAS_BGN_LOGO_PATH
): Promise<string | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 200;
        canvas.height = img.naturalHeight || 200;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(null);
        }
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function drawSuratTugasKopPdf(
  doc: jsPDF,
  options: {
    logoDataUrl: string | null;
    sppgUnitUpper: string;
    addressLine: string;
    left: number;
    right: number;
  }
): number {
  const { logoDataUrl, sppgUnitUpper, addressLine, left, right } = options;

  if (logoDataUrl) {
    const format = logoDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
    doc.addImage(logoDataUrl, format, left, 13, 18, 18);
  } else {
    doc.setFillColor(30, 58, 138);
    doc.circle(left + 9, 22, 8.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('BGN', left + 9, 23, { align: 'center' });
  }

  const kopTextX = left + 22;
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 138);
  doc.text('BADAN GIZI NASIONAL (NATIONAL NUTRITION AGENCY)', kopTextX, 17);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(10);
  doc.text('SATUAN PELAYANAN PEMENUHAN GIZI (SPPG)', kopTextX, 21.8);

  const unitLines = doc.splitTextToSize(sppgUnitUpper, Math.max(40, right - kopTextX));
  doc.text(unitLines, kopTextX, 26.4);

  const addrStartY = 26.4 + Math.max(1, unitLines.length) * 4.4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(30, 58, 138);
  const addrLines = doc.splitTextToSize(addressLine, Math.max(40, right - kopTextX));
  doc.text(addrLines, kopTextX, addrStartY);

  doc.setTextColor(0, 0, 0);
  return Math.max(36, addrStartY + addrLines.length * 3.5 + 3);
}
