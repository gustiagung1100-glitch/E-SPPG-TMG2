import React from 'react';
import { useApp } from '../../lib/store';
import { PrintHeader } from './PrintHeader';

export interface PrintSigner {
  heading?: string;
  role: string;
  name?: string;
  idLabel?: string;
}

interface PrintSignatureFooterProps {
  signers?: PrintSigner[];
  location?: string;
  className?: string;
  notes?: string;
}

export const PrintSignatureFooter: React.FC<PrintSignatureFooterProps> = ({
  signers,
  location = 'Krejengan',
  className = '',
  notes,
}) => {
  const { sppgConfig, currentUser } = useApp();
  const now = new Date();
  const todayIndo = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const timestampIndo = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  const resolvedSigners: PrintSigner[] =
    signers && signers.length > 0
      ? signers
      : [
          {
            heading: 'Dibuat / Disiapkan Oleh,',
            role: currentUser?.role ? `Petugas (${currentUser.role})` : 'Petugas Pelaksana',
            name: currentUser?.name || 'Admin SPPG',
            idLabel: 'Paraf Petugas',
          },
          {
            heading: 'Diperiksa / Verifikasi,',
            role: 'Verifikator / Koordinator',
            name: '( ........................................ )',
            idLabel: 'Paraf Pemeriksa',
          },
          {
            heading: `${location}, ${todayIndo}`,
            role: 'Mengetahui, Kepala SPPG',
            name: sppgConfig.headOfSppg,
            idLabel: `ID SPPG: ${sppgConfig.sppgId}`,
          },
        ];

  return (
    <div
      className={`print-signature-footer mt-6 pt-4 border-t border-slate-300 text-slate-900 break-inside-avoid ${className}`}
    >
      {notes && (
        <p className="text-[10px] italic text-slate-600 mb-3">
          Catatan: {notes}
        </p>
      )}

      <div
        className={`grid gap-6 text-center text-[11px] leading-snug ${
          resolvedSigners.length === 1
            ? 'grid-cols-1 max-w-xs ml-auto'
            : resolvedSigners.length === 2
            ? 'grid-cols-2'
            : 'grid-cols-3'
        }`}
      >
        {resolvedSigners.map((sig, idx) => (
          <div key={`${sig.role}-${idx}`} className="flex flex-col items-center">
            <p className="text-[10px] text-slate-600">
              {sig.heading || (idx === resolvedSigners.length - 1 ? `${location}, ${todayIndo}` : 'Mengetahui,')}
            </p>
            <p className="font-bold text-slate-900 mt-0.5">{sig.role}</p>

            {/* Kolom Paraf / Tanda Tangan */}
            <div className="w-44 h-16 mt-2 mb-1.5 border border-dashed border-slate-300 rounded flex flex-col justify-between p-1.5 bg-slate-50/40">
              <span className="text-[8px] uppercase tracking-wider text-slate-400 self-start">
                Paraf
              </span>
              <span className="text-[8px] text-slate-300 self-end">
                Tgl: ..../..../20....
              </span>
            </div>

            <p className="font-bold text-slate-900 underline decoration-slate-400 underline-offset-4">
              {sig.name || '( ........................................ )'}
            </p>
            {sig.idLabel && (
              <p className="text-[9px] text-slate-600 mt-0.5">{sig.idLabel}</p>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-500">
        <span>Dokumen Resmi Operasional {sppgConfig.sppgName}</span>
        <span>Dicetak: {timestampIndo}</span>
      </div>
    </div>
  );
};

interface PrintableSectionProps {
  id?: string;
  title: string;
  subtitle?: string;
  docNumber?: string;
  signers?: PrintSigner[];
  notes?: string;
  className?: string;
  children: React.ReactNode;
}

export const PrintableSection: React.FC<PrintableSectionProps> = ({
  id,
  title,
  subtitle,
  docNumber,
  signers,
  notes,
  className = '',
  children,
}) => {
  return (
    <div id={id} data-printable-section="true" className={className}>
      <div className="hidden print:block print-kop-wrapper">
        <PrintHeader title={title} subtitle={subtitle} docNumber={docNumber} />
      </div>
      {children}
      <div className="hidden print:block print-paraf-wrapper">
        <PrintSignatureFooter signers={signers} notes={notes} />
      </div>
    </div>
  );
};
