import React from 'react';
import { ReportSignatureEntry } from '../../lib/exportUtils';

interface OfficialSignatureGridProps {
  signatures: ReportSignatureEntry[];
  defaultLocationDate?: string;
  fallbackSppgId?: string;
  variant?: 'formal' | 'card';
  className?: string;
}

export const OfficialSignatureGrid: React.FC<OfficialSignatureGridProps> = ({
  signatures,
  defaultLocationDate = '',
  fallbackSppgId = '',
  variant = 'formal',
  className = '',
}) => {
  if (!signatures || signatures.length === 0) return null;

  const colCount = signatures.length;
  const gridColsClass =
    colCount === 1
      ? 'grid-cols-1 max-w-xs ml-auto'
      : colCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : colCount === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-3';

  if (variant === 'card') {
    return (
      <div className={`mt-8 pt-6 border-t border-slate-200 grid gap-5 text-center text-xs ${gridColsClass} ${className}`}>
        {signatures.map((sig, idx) => {
          const headingText =
            sig.heading !== undefined && sig.heading.trim() !== ''
              ? sig.heading
              : idx === colCount - 1 && defaultLocationDate
              ? defaultLocationDate
              : 'Mengetahui / Memeriksa,';
          return (
            <div
              key={idx}
              className="flex flex-col items-center justify-between p-3 bg-slate-50/50 print:bg-white rounded-xl border border-slate-200 print:border-slate-400"
            >
              <div className="w-full">
                <span className="text-slate-500 print:text-black block text-[11px]">
                  {headingText}
                </span>
                <strong className="text-slate-800 print:text-black block mt-0.5 text-xs">
                  {sig.role}
                </strong>
              </div>

              {/* Kolom Paraf Pejabat */}
              <div className="my-2.5 w-32 h-14 border border-dashed border-slate-400 print:border-black rounded-md bg-white flex flex-col justify-between p-1">
                <span className="text-[9px] uppercase tracking-wider text-slate-400 print:text-slate-600 text-left font-semibold leading-none">
                  {sig.parafLabel || 'Paraf'}
                </span>
              </div>

              <div className="w-full">
                <strong className="text-slate-900 print:text-black block underline font-bold">
                  {sig.name}
                </strong>
                <span className="text-slate-500 print:text-black font-mono text-[10.5px] block mt-0.5">
                  {sig.idNum ? `NIP/ID: ${sig.idNum}` : fallbackSppgId ? `ID: SPPG-${fallbackSppgId}` : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`mt-6 pt-3 grid gap-6 text-center text-[10.5px] sm:text-[11px] text-black font-sans ${gridColsClass} ${className}`}
    >
      {signatures.map((sig, idx) => {
        const headingText =
          sig.heading !== undefined && sig.heading.trim() !== ''
            ? sig.heading
            : idx === colCount - 1 && defaultLocationDate
            ? defaultLocationDate
            : 'Mengetahui / Memeriksa,';
        return (
          <div key={idx} className="flex flex-col items-center justify-between">
            <div>
              <p className="text-black">{headingText}</p>
              <p className="font-semibold text-black mt-0.5">{sig.role}</p>
            </div>

            {/* Kolom Paraf Pejabat */}
            <div className="my-2 w-32 h-14 border border-dashed border-slate-500 print:border-black rounded flex items-start justify-start p-1">
              <span className="text-[8.5px] uppercase tracking-wider text-slate-500 print:text-black font-semibold leading-none">
                {sig.parafLabel || 'Paraf'}
              </span>
            </div>

            <div>
              <p className="font-bold underline decoration-black underline-offset-2 text-black">
                {sig.name}
              </p>
              {sig.idNum ? (
                <p className="text-[9.5px] text-black mt-0.5">NIP/ID: {sig.idNum}</p>
              ) : fallbackSppgId ? (
                <p className="text-[9.5px] text-black mt-0.5">ID SPPG: {fallbackSppgId}</p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
