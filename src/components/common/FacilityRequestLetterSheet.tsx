import React from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BGNLogo } from './OfficialLogos';
import { OfficialSignatureGrid } from './OfficialSignatureGrid';
import {
  drawPdfSignaturesSection,
  parseLocalDate,
  ReportSignatureEntry,
} from '../../lib/exportUtils';
import {
  CookingInspectionRecord,
  DistributionDeliveryRecord,
  FacilityInventoryItem,
  FacilityTemperatures,
  FuelLogRecord,
  OmprengReturnRecord,
  OutgoingDocument,
  PortioningInspectionRecord,
  PreparationInspectionRecord,
  QualityControlRecord,
  SPPGConfig,
  StockMutation,
  WashingWasteRecord,
} from '../../types';

export type FacilityUrgencyLevel = 'Mendesak' | 'Penting' | 'Penunjang' | '';

export const FACILITY_URGENCY_LEVELS: readonly Exclude<FacilityUrgencyLevel, ''>[] = [
  'Mendesak',
  'Penting',
  'Penunjang',
] as const;

export interface FacilityRepairRow {
  namaFasilitas: string;
  kondisiKerusakan: string;
  usulanPerbaikan: string;
  tingkatUrgensitas: FacilityUrgencyLevel | string;
  photoUrl?: string;
  photoSource?: string;
}

export interface FacilityAdditionRow {
  namaFasilitas: string;
  jumlah: string;
  alasanKebutuhan: string;
  tingkatUrgensitas: FacilityUrgencyLevel | string;
  photoUrl?: string;
  photoSource?: string;
}

export interface FacilityRequestLetterData {
  sppgUnitName: string;
  sppgUnitUpper: string;
  addressLine: string;
  contactLine: string;
  letterNumber: string;
  lampiran: string;
  perihal: string;
  recipientTitle: string;
  rawDate: string;
  placeDateLabel: string;
  repairRows: FacilityRepairRow[];
  additionRows: FacilityAdditionRow[];
  kepalaSppgName: string;
  kepalaSppgNip?: string;
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function generateFacilityRequestNumber(seq: number, dateStr?: string): string {
  const d = parseLocalDate(dateStr) || new Date();
  const monthIdx = isNaN(d.getTime()) ? 10 : d.getMonth();
  const romanMonth = ROMAN_MONTHS[monthIdx] || 'XI';
  const year = isNaN(d.getFullYear()) ? 2026 : d.getFullYear();
  const paddedSeq = String(Math.max(1, seq)).padStart(3, '0');
  return `${paddedSeq}/SPPG-TMG2/FAS/${romanMonth}/${year}`;
}

function formatPlaceAndDate(regency: string, dateStr?: string): string {
  const d = parseLocalDate(dateStr) || new Date();
  const dayNum = d.getDate();
  const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(d);
  const year = d.getFullYear();
  const cleanCity =
    (regency || 'Probolinggo').replace(/^(Kabupaten|Kota)\s+/i, '').trim() || 'Probolinggo';
  return `${cleanCity}, ${dayNum} ${monthName} ${year}`;
}

export interface FacilityDocumentationSources {
  date?: string;
  facilityInventoryItems?: FacilityInventoryItem[];
  prepRecords?: PreparationInspectionRecord[];
  cookingRecords?: CookingInspectionRecord[];
  portioningRecords?: PortioningInspectionRecord[];
  washingWasteRecords?: WashingWasteRecord[];
  distributionDeliveries?: DistributionDeliveryRecord[];
  omprengReturns?: OmprengReturnRecord[];
  fuelLogs?: FuelLogRecord[];
  stockMutations?: StockMutation[];
  qualityControlRecords?: QualityControlRecord[];
}

export interface ResolveFacilityRequestParams extends FacilityDocumentationSources {
  sppgConfig: SPPGConfig;
  outgoingDocuments?: OutgoingDocument[];
  blankMode?: boolean;
  overrides?: {
    letterNumber?: string;
    lampiran?: string;
    perihal?: string;
    recipientTitle?: string;
    placeDateLabel?: string;
    kepalaSppgName?: string;
    kepalaSppgNip?: string;
    repairRows?: FacilityRepairRow[];
    additionRows?: FacilityAdditionRow[];
  };
}

export const DEFAULT_FACILITY_REPAIR_ROWS: FacilityRepairRow[] = [
  {
    namaFasilitas: 'Unit Chiller / Pendingin Bahan Segar',
    kondisiKerusakan: 'Suhu kurang stabil & karet pintu mulai longgar',
    usulanPerbaikan: 'Penggantian seal karet pintu & servis kompresor',
    tingkatUrgensitas: 'Mendesak',
  },
  {
    namaFasilitas: 'Exhaust Hood & Saluran Udara Dapur',
    kondisiKerusakan: 'Tarikan asap melemah saat memasak skala penuh',
    usulanPerbaikan: 'Pembersihan ducting & pengecekan motor kipas',
    tingkatUrgensitas: 'Penting',
  },
  {
    namaFasilitas: 'Kran & Bak Pencucian Ompreng Stainless',
    kondisiKerusakan: 'Beberapa kran bocor & saluran pembuangan lambat',
    usulanPerbaikan: 'Penggantian kran air panas/dingin & perbaikan trap',
    tingkatUrgensitas: 'Penunjang',
  },
];

export const DEFAULT_FACILITY_ADDITION_ROWS: FacilityAdditionRow[] = [
  {
    namaFasilitas: 'Rak Stainless Steel Penyimpanan Ompreng',
    jumlah: '4 Unit',
    alasanKebutuhan: 'Menambah kapasitas pengeringan & penyimpanan ompreng steril',
    tingkatUrgensitas: 'Penting',
  },
  {
    namaFasilitas: 'Termometer Digital Food Probe (TerKalibrasi)',
    jumlah: '3 Unit',
    alasanKebutuhan: 'Pemantauan suhu CCP di Divisi Pengolahan & Pemorsian',
    tingkatUrgensitas: 'Mendesak',
  },
  {
    namaFasilitas: 'Box Termal Pengiriman Makanan',
    jumlah: '5 Unit',
    alasanKebutuhan: 'Menjaga suhu makanan tetap >60°C selama distribusi ke sekolah',
    tingkatUrgensitas: 'Penunjang',
  },
];

const BLANK_REPAIR_ROWS: FacilityRepairRow[] = [
  { namaFasilitas: '', kondisiKerusakan: '', usulanPerbaikan: '', tingkatUrgensitas: '' },
  { namaFasilitas: '', kondisiKerusakan: '', usulanPerbaikan: '', tingkatUrgensitas: '' },
  { namaFasilitas: '', kondisiKerusakan: '', usulanPerbaikan: '', tingkatUrgensitas: '' },
];

const BLANK_ADDITION_ROWS: FacilityAdditionRow[] = [
  { namaFasilitas: '', jumlah: '', alasanKebutuhan: '', tingkatUrgensitas: '' },
  { namaFasilitas: '', jumlah: '', alasanKebutuhan: '', tingkatUrgensitas: '' },
  { namaFasilitas: '', jumlah: '', alasanKebutuhan: '', tingkatUrgensitas: '' },
];

const FACILITY_STOPWORDS = new Set([
  'unit',
  'buah',
  'set',
  'paket',
  'pasang',
  'lembar',
  'meter',
  'dan',
  'atau',
  'untuk',
  'yang',
  'dari',
  'pada',
  'dalam',
  'sppg',
  'dapur',
  'ruang',
  'utama',
]);

function normalizeItemSearchText(raw: string): string {
  return raw
    .replace(/\(\s*\d+(?:[.,]\d+)?\s*[a-zA-Z]+\s*\)/g, ' ')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeKeywords(raw: string): string[] {
  return normalizeItemSearchText(raw)
    .split(/\s+/)
    .filter(tok => tok.length >= 3 && !FACILITY_STOPWORDS.has(tok));
}

function pickPrioritizedFacilityTemps(
  date: string | undefined,
  prepRecords: PreparationInspectionRecord[],
  cookingRecords: CookingInspectionRecord[],
  portioningRecords: PortioningInspectionRecord[],
  washingWasteRecords: WashingWasteRecord[]
): FacilityTemperatures[] {
  const all = [
    ...prepRecords.map(r => ({ date: r.date, temps: r.facilityTemps })),
    ...cookingRecords.map(r => ({ date: r.date, temps: r.facilityTemps })),
    ...portioningRecords.map(r => ({ date: r.date, temps: r.facilityTemps })),
    ...washingWasteRecords.map(r => ({ date: r.date, temps: r.facilityTemps })),
  ].filter((x): x is { date: string; temps: FacilityTemperatures } => Boolean(x.temps));

  const dateMatches = date ? all.filter(x => x.date === date) : [];
  const rest = date ? all.filter(x => x.date !== date) : all;
  return [...dateMatches, ...rest].map(x => x.temps);
}

function findBestFacilityTempPhoto(
  tempsList: FacilityTemperatures[],
  keys: Array<keyof FacilityTemperatures>
): string | undefined {
  for (const key of keys) {
    for (const temps of tempsList) {
      const val = temps[key];
      if (typeof val === 'string' && val.startsWith('data:image/')) {
        return val;
      }
    }
  }
  for (const key of keys) {
    for (const temps of tempsList) {
      const val = temps[key];
      if (typeof val === 'string' && val.trim() !== '') {
        return val.trim();
      }
    }
  }
  return undefined;
}

export function resolveFacilityDocumentationPhoto(
  itemName: string,
  sources: FacilityDocumentationSources
): { photoUrl?: string; photoSource?: string } {
  const cleanName = normalizeItemSearchText(itemName);
  if (!cleanName || cleanName === '-') {
    return {};
  }

  const tokens = tokenizeKeywords(itemName);
  const {
    date,
    facilityInventoryItems = [],
    prepRecords = [],
    cookingRecords = [],
    portioningRecords = [],
    washingWasteRecords = [],
    distributionDeliveries = [],
    omprengReturns = [],
    fuelLogs = [],
    stockMutations = [],
    qualityControlRecords = [],
  } = sources;

  // 1. Modul Inventaris & Fasilitas (prioritas utama berdasarkan nama / kode barang)
  let bestInvMatch: { item: FacilityInventoryItem; score: number } | null = null;
  for (const inv of facilityInventoryItems) {
    const invPhoto = inv.photoUrl?.trim();
    if (!invPhoto) continue;
    const invNorm = normalizeItemSearchText(inv.name);
    const invCode = (inv.code || '').toLowerCase();
    let score = 0;

    if (invNorm === cleanName || (invCode && cleanName.includes(invCode))) {
      score = 100;
    } else if (invNorm.includes(cleanName) || cleanName.includes(invNorm)) {
      score = 50;
    } else if (tokens.length > 0) {
      const invTokens = new Set(tokenizeKeywords(`${inv.name} ${inv.category} ${inv.location}`));
      const overlap = tokens.filter(t => invTokens.has(t)).length;
      if (overlap > 0) {
        score = overlap * 10;
      }
    }

    if (score > 0 && (!bestInvMatch || score > bestInvMatch.score)) {
      bestInvMatch = { item: inv, score };
    }
  }
  if (bestInvMatch?.item.photoUrl) {
    return {
      photoUrl: bestInvMatch.item.photoUrl,
      photoSource: `Inventaris (${bestInvMatch.item.code})`,
    };
  }

  // 2. Modul Operasional: Suhu & Fasilitas Ruangan/Pendingin (Persiapan, Pengolahan, Pemorsian, Cuci Ompreng)
  const tempsList = pickPrioritizedFacilityTemps(
    date,
    prepRecords,
    cookingRecords,
    portioningRecords,
    washingWasteRecords
  );

  if (/\b(freezer|beku|meat freezer|chest freezer)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, ['freezer1Photo', 'freezer2Photo']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Pendingin (Freezer)' };
  }

  if (/\b(chiller|kulkas|pendingin|showcase|cooler)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, [
      'fridge1Photo',
      'fridge2Photo',
      'fridge3Photo',
      'fridge4Photo',
      'freezer1Photo',
    ]);
    if (p) return { photoUrl: p, photoSource: 'Operasional Pendingin (Chiller)' };
  }

  if (/\b(gudang basah|wet warehouse)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, ['wetWarehousePhoto']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Gudang Basah' };
  }

  if (/\b(gudang kering|dry warehouse|rak gudang)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, ['dryWarehousePhoto']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Gudang Kering' };
  }

  // Peralatan Memasak di Divisi Pengolahan
  const cookingPool = [
    ...(date ? cookingRecords.filter(c => c.date === date) : []),
    ...cookingRecords.filter(c => c.date !== date),
  ];
  for (const cook of cookingPool) {
    const entries = cook.itemEntries || [];
    for (const entry of entries) {
      const equipNorm = normalizeItemSearchText(entry.equipment || '');
      if (!equipNorm) continue;
      const entryTokens = tokenizeKeywords(equipNorm);
      const hasMatch =
        equipNorm.includes(cleanName) ||
        cleanName.includes(equipNorm) ||
        tokens.some(t => entryTokens.includes(t));
      if (hasMatch && entry.photoUrl?.trim()) {
        return { photoUrl: entry.photoUrl.trim(), photoSource: 'Operasional Pengolahan' };
      }
    }
    if (cook.cookedFoods) {
      for (const cf of Object.values(cook.cookedFoods)) {
        if (!cf || typeof cf !== 'object' || !('equipment' in cf)) continue;
        const equipNorm = normalizeItemSearchText((cf as { equipment?: string }).equipment || '');
        const cfPhoto = (cf as { photoUrl?: string }).photoUrl?.trim();
        if (equipNorm && cfPhoto) {
          const entryTokens = tokenizeKeywords(equipNorm);
          if (
            equipNorm.includes(cleanName) ||
            cleanName.includes(equipNorm) ||
            tokens.some(t => entryTokens.includes(t))
          ) {
            return { photoUrl: cfPhoto, photoSource: 'Operasional Pengolahan' };
          }
        }
      }
    }
  }

  if (
    /\b(kompor|exhaust|hood|ducting|steamer|rice steamer|wajan|kettle|masak|pengolahan|kuali|panci|oven)\b/i.test(
      cleanName
    )
  ) {
    const p = findBestFacilityTempPhoto(tempsList, ['cookingRoomPhoto']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Ruang Pengolahan' };
  }

  // Ompreng, Pencucian, Rak Stainless, Pemorsian & Termometer
  if (/\b(ompreng|cuci|pencucian|kran|bak|sink|wastafel|rak|drain|pengering)\b/i.test(cleanName)) {
    const wastePool = [
      ...(date ? washingWasteRecords.filter(w => w.date === date) : []),
      ...washingWasteRecords.filter(w => w.date !== date),
    ];
    for (const w of wastePool) {
      const wp =
        w.wasteRice?.photoUrl?.trim() ||
        w.wasteAnimalProtein?.photoUrl?.trim() ||
        w.wastePlantProtein?.photoUrl?.trim() ||
        w.wasteVegetable?.photoUrl?.trim() ||
        w.wasteFruit?.photoUrl?.trim();
      if (wp) return { photoUrl: wp, photoSource: 'Operasional Cuci Ompreng' };
    }
    const portPool = [
      ...(date ? portioningRecords.filter(p => p.date === date) : []),
      ...portioningRecords.filter(p => p.date !== date),
    ];
    for (const pr of portPool) {
      const pp = pr.largePortionPhoto?.trim() || pr.smallPortionPhoto?.trim();
      if (pp) return { photoUrl: pp, photoSource: 'Operasional Pemorsian' };
    }
    const roomP = findBestFacilityTempPhoto(tempsList, ['portioningRoomPhoto', 'cookingRoomPhoto']);
    if (roomP) return { photoUrl: roomP, photoSource: 'Operasional Ruang Pemorsian' };
  }

  if (/\b(termometer|probe|timbangan|pemorsian|meja steril|food grade)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, ['portioningRoomPhoto', 'prepRoomPhoto']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Ruang Pemorsian' };
  }

  if (/\b(persiapan|pisau|talenan|meja kerja|sayur|buah)\b/i.test(cleanName)) {
    const p = findBestFacilityTempPhoto(tempsList, ['prepRoomPhoto']);
    if (p) return { photoUrl: p, photoSource: 'Operasional Ruang Persiapan' };
  }

  // Distribusi, Box Termal, Armada Pengiriman
  if (/\b(box termal|termal|distribusi|armada|mobil|kendaraan|box|pengiriman)\b/i.test(cleanName)) {
    const distPool = [
      ...(date ? distributionDeliveries.filter(d => d.date === date) : []),
      ...distributionDeliveries.filter(d => d.date !== date),
    ];
    for (const d of distPool) {
      const dp = d.activityPhoto?.trim() || d.handoverPhoto?.trim() || d.locationPhoto?.trim();
      if (dp) return { photoUrl: dp, photoSource: 'Operasional Distribusi & Armada' };
    }
    for (const r of omprengReturns) {
      const rp = r.activityPhoto?.trim() || r.returnHandoverPhoto?.trim();
      if (rp) return { photoUrl: rp, photoSource: 'Operasional Pengembalian Ompreng' };
    }
    for (const f of fuelLogs) {
      const fp = f.activityPhoto?.trim();
      if (fp) return { photoUrl: fp, photoSource: 'Operasional Armada BBM' };
    }
  }

  // 3. Gudang & Stok / QC Bahan (StockMutation & QualityControlRecord)
  for (const mut of stockMutations) {
    if (!mut.photoUrl?.trim()) continue;
    const mutNorm = normalizeItemSearchText(mut.itemName || '');
    const mutTokens = tokenizeKeywords(mut.itemName || '');
    if (
      mutNorm &&
      (mutNorm.includes(cleanName) ||
        cleanName.includes(mutNorm) ||
        tokens.some(t => mutTokens.includes(t)))
    ) {
      return { photoUrl: mut.photoUrl.trim(), photoSource: 'Gudang & Stok Bahan' };
    }
  }

  for (const qc of qualityControlRecords) {
    const qPhoto = qc.photoUrl?.trim() || qc.photoUrls?.[0]?.trim();
    if (!qPhoto) continue;
    const qcNorm = normalizeItemSearchText(qc.itemName || '');
    const qcTokens = tokenizeKeywords(qc.itemName || '');
    if (
      qcNorm &&
      (qcNorm.includes(cleanName) ||
        cleanName.includes(qcNorm) ||
        tokens.some(t => qcTokens.includes(t)))
    ) {
      return { photoUrl: qPhoto, photoSource: 'Quality Control PLOK' };
    }
  }

  return {};
}

export function resolveFacilityRequestAutoFields(
  params: ResolveFacilityRequestParams
): FacilityRequestLetterData {
  const {
    sppgConfig,
    outgoingDocuments = [],
    date,
    blankMode = false,
    overrides,
    facilityInventoryItems,
    prepRecords,
    cookingRecords,
    portioningRecords,
    washingWasteRecords,
    distributionDeliveries,
    omprengReturns,
    fuelLogs,
    stockMutations,
    qualityControlRecords,
  } = params;

  const rawDate = date || new Date().toISOString().slice(0, 10);
  const rawSppgName = sppgConfig.sppgName || 'SPPG Probolinggo Krejengan Temenggungan 2';
  const strippedUnit =
    rawSppgName.replace(/^SPPG\s+/i, '').trim() || 'Probolinggo Krejengan Temenggungan 2';

  const fullAddress = `${
    sppgConfig.address || 'Dusun Krajan RT/RW 003/004 Desa Temenggungan'
  }, Kecamatan ${sppgConfig.district || 'Krejengan'}, ${
    sppgConfig.regency || 'Kabupaten Probolinggo'
  }, ${sppgConfig.province || 'Jawa Timur'}`;

  const contactParts = [
    sppgConfig.email ? `Email: ${sppgConfig.email}` : '',
    sppgConfig.phone ? `No. HP: ${sppgConfig.phone}` : '',
  ].filter(Boolean);
  const contactLine =
    contactParts.join(' | ') || 'sppgkrejengantemenggungan2@gmail.com';

  const foundationRaw = (sppgConfig.foundationName || 'Yayasan Hafshawaty').trim();
  const recipientDefault = /^yayasan\b/i.test(foundationRaw)
    ? `Ketua/Pengurus Mitra ${foundationRaw}`
    : `Ketua/Pengurus Mitra Yayasan ${foundationRaw}`;

  const defaultLetterNumber = generateFacilityRequestNumber(
    outgoingDocuments.length + 1,
    rawDate
  );

  const docSources: FacilityDocumentationSources = {
    date: rawDate,
    facilityInventoryItems,
    prepRecords,
    cookingRecords,
    portioningRecords,
    washingWasteRecords,
    distributionDeliveries,
    omprengReturns,
    fuelLogs,
    stockMutations,
    qualityControlRecords,
  };

  const rawRepairRows =
    overrides?.repairRows && overrides.repairRows.length > 0
      ? overrides.repairRows
      : blankMode
      ? BLANK_REPAIR_ROWS
      : DEFAULT_FACILITY_REPAIR_ROWS;

  const rawAdditionRows =
    overrides?.additionRows && overrides.additionRows.length > 0
      ? overrides.additionRows
      : blankMode
      ? BLANK_ADDITION_ROWS
      : DEFAULT_FACILITY_ADDITION_ROWS;

  const enrichRowPhoto = <T extends { namaFasilitas: string; photoUrl?: string; photoSource?: string }>(
    row: T
  ): T => {
    if (blankMode) return { ...row, photoUrl: '', photoSource: '' };
    if (row.photoUrl !== undefined) {
      return row;
    }
    const resolved = resolveFacilityDocumentationPhoto(row.namaFasilitas, docSources);
    return {
      ...row,
      photoUrl: resolved.photoUrl,
      photoSource: resolved.photoSource,
    };
  };

  return {
    sppgUnitName: strippedUnit,
    sppgUnitUpper: strippedUnit.toUpperCase(),
    addressLine: fullAddress,
    contactLine,
    letterNumber: overrides?.letterNumber?.trim() || defaultLetterNumber,
    lampiran:
      overrides?.lampiran !== undefined && overrides.lampiran.trim() !== ''
        ? overrides.lampiran
        : '1 (Satu) Berkas',
    perihal:
      overrides?.perihal?.trim() || 'Permohonan Perbaikan/Penambahan Fasilitas SPPG',
    recipientTitle: overrides?.recipientTitle?.trim() || recipientDefault,
    rawDate,
    placeDateLabel:
      overrides?.placeDateLabel?.trim() ||
      formatPlaceAndDate(sppgConfig.regency, rawDate),
    repairRows: rawRepairRows.map(enrichRowPhoto),
    additionRows: rawAdditionRows.map(enrichRowPhoto),
    kepalaSppgName:
      overrides?.kepalaSppgName?.trim() ||
      sppgConfig.headOfSppg ||
      'Rahtri Sephia Jayanti, S.Tr.Gz.',
    kepalaSppgNip: overrides?.kepalaSppgNip?.trim() || '',
  };
}

export const FacilityRequestLetterSheet: React.FC<{
  data: FacilityRequestLetterData;
  className?: string;
  onPreviewPhoto?: (photo: { label: string; url: string; caption?: string }) => void;
  signatures?: ReportSignatureEntry[];
  defaultCity?: string;
  fallbackSppgId?: string;
}> = ({ data, className = '', onPreviewPhoto, signatures, defaultCity, fallbackSppgId }) => {
  return (
    <div
      className={`bg-white text-black px-8 sm:px-14 py-8 sm:py-10 rounded-xl border border-slate-200 shadow-sm print:shadow-none print:border-none print:px-10 print:py-6 print:rounded-none font-serif leading-relaxed ${className}`}
    >
      {/* KOP SURAT SPPG */}
      <div className="flex items-start gap-4 pb-3 border-b-2 border-black">
        <div className="shrink-0 pt-0.5">
          <BGNLogo size="lg" />
        </div>
        <div className="flex-1 text-left">
          <h3 className="text-[11.5px] sm:text-[13px] font-bold uppercase tracking-wide text-[#1e3a8a] font-sans">
            BADAN GIZI NASIONAL (NATIONAL NUTRITION AGENCY)
          </h3>
          <h2 className="text-[12px] sm:text-[13.5px] font-bold uppercase tracking-wide text-black leading-tight font-sans">
            SATUAN PELAYANAN PEMENUHAN GIZI (SPPG) {data.sppgUnitUpper}
          </h2>
          <p className="text-[10.5px] sm:text-[11px] text-black mt-0.5 leading-snug font-sans">
            Alamat: {data.addressLine}
          </p>
          <p className="text-[10.5px] sm:text-[11px] text-black leading-snug font-sans">
            {data.contactLine}
          </p>
        </div>
      </div>

      {/* NOMOR, LAMPIRAN, PERIHAL */}
      <div className="mt-5 text-[12px] sm:text-[13px] space-y-0.5">
        <div className="grid grid-cols-12">
          <span className="col-span-3 sm:col-span-2">Nomor</span>
          <span className="col-span-9 sm:col-span-10">: {data.letterNumber}</span>
        </div>
        <div className="grid grid-cols-12">
          <span className="col-span-3 sm:col-span-2">Lampiran</span>
          <span className="col-span-9 sm:col-span-10">: {data.lampiran}</span>
        </div>
        <div className="grid grid-cols-12">
          <span className="col-span-3 sm:col-span-2">Perihal</span>
          <span className="col-span-9 sm:col-span-10">
            : <strong className="font-bold">{data.perihal}</strong>
          </span>
        </div>
      </div>

      {/* KEPADA YTH */}
      <div className="mt-5 text-[12px] sm:text-[13px] leading-snug">
        <p>Kepada Yth.</p>
        <p className="font-semibold">{data.recipientTitle}</p>
        <p>di Tempat</p>
      </div>

      {/* SALAM PEMBUKA & PARAGRAF PEMBUKA */}
      <div className="mt-5 text-[12px] sm:text-[13px] space-y-3 text-justify">
        <p>Dengan hormat,</p>
        <p>
          Sehubungan dengan pelaksanaan kegiatan operasional Satuan Pelayanan Pemenuhan Gizi (SPPG){' '}
          {data.sppgUnitName}, serta dalam rangka meningkatkan kelancaran, efektivitas, keamanan, dan
          kualitas pelayanan operasional, bersama ini kami mengajukan permohonan perbaikan dan/atau
          penambahan fasilitas pendukung operasional SPPG.
        </p>
        <p>Adapun fasilitas yang kami maksud adalah sebagai berikut:</p>
      </div>

      {/* A. DAFTAR PERMOHONAN PERBAIKAN FASILITAS */}
      <div className="mt-4">
        <h3 className="text-[12px] sm:text-[13px] font-bold mb-2">
          A. Daftar Permohonan Perbaikan Fasilitas
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-black text-[11px] sm:text-[12px] text-black">
            <thead>
              <tr className="bg-slate-100/90 print:bg-slate-100 font-bold text-center">
                <th className="border border-black px-2 py-1.5 w-9">No.</th>
                <th className="border border-black px-2 py-1.5 text-left">Nama Fasilitas</th>
                <th className="border border-black px-2 py-1.5 text-left">Kondisi/Kerusakan</th>
                <th className="border border-black px-2 py-1.5 text-left">Usulan Perbaikan</th>
                <th className="border border-black px-2 py-1.5 w-28 text-center">Tingkat Urgensitas</th>
                <th className="border border-black px-2 py-1.5 w-24 text-center">Dokumentasi</th>
              </tr>
            </thead>
            <tbody>
              {data.repairRows.map((row, idx) => (
                <tr key={`repair-${idx}`} className="h-10">
                  <td className="border border-black px-2 py-1.5 text-center align-top font-medium">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-left align-top">
                    {row.namaFasilitas}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-left align-top">
                    {row.kondisiKerusakan}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-left align-top">
                    {row.usulanPerbaikan}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center align-top font-semibold">
                    {row.tingkatUrgensitas ? (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-sans font-bold print:bg-transparent print:text-black print:p-0 print:font-serif ${
                          row.tingkatUrgensitas === 'Mendesak'
                            ? 'bg-rose-100 text-rose-800'
                            : row.tingkatUrgensitas === 'Penting'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {row.tingkatUrgensitas}
                      </span>
                    ) : (
                      ''
                    )}
                  </td>
                  <td className="border border-black p-1 text-center align-middle">
                    {row.photoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPhoto?.({
                            label: `Dokumentasi Fasilitas — ${row.namaFasilitas}`,
                            url: row.photoUrl!,
                            caption: row.photoSource
                              ? `Sumber: ${row.photoSource}${row.tingkatUrgensitas ? ` • Urgensitas: ${row.tingkatUrgensitas}` : ''}`
                              : row.kondisiKerusakan,
                          })
                        }
                        className="inline-block cursor-pointer group align-middle"
                        title={row.photoSource ? `Sumber: ${row.photoSource}` : 'Klik untuk memperbesar foto'}
                      >
                        <img
                          src={row.photoUrl}
                          alt={`Dokumentasi ${row.namaFasilitas}`}
                          className="w-16 h-12 object-cover border border-slate-300 mx-auto group-hover:scale-[1.03] transition"
                        />
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400 print:text-transparent">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* B. DAFTAR PERMOHONAN PENAMBAHAN FASILITAS */}
      <div className="mt-5">
        <h3 className="text-[12px] sm:text-[13px] font-bold mb-2">
          B. Daftar Permohonan Penambahan Fasilitas
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-black text-[11px] sm:text-[12px] text-black">
            <thead>
              <tr className="bg-slate-100/90 print:bg-slate-100 font-bold text-center">
                <th className="border border-black px-2 py-1.5 w-9">No.</th>
                <th className="border border-black px-2 py-1.5 text-left">Nama Fasilitas</th>
                <th className="border border-black px-2 py-1.5 w-20 text-center">Jumlah</th>
                <th className="border border-black px-2 py-1.5 text-left">Alasan/Kebutuhan</th>
                <th className="border border-black px-2 py-1.5 w-28 text-center">Tingkat Urgensitas</th>
                <th className="border border-black px-2 py-1.5 w-24 text-center">Dokumentasi</th>
              </tr>
            </thead>
            <tbody>
              {data.additionRows.map((row, idx) => (
                <tr key={`add-${idx}`} className="h-10">
                  <td className="border border-black px-2 py-1.5 text-center align-top font-medium">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-left align-top">
                    {row.namaFasilitas}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center align-top">
                    {row.jumlah}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-left align-top">
                    {row.alasanKebutuhan}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center align-top font-semibold">
                    {row.tingkatUrgensitas ? (
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-sans font-bold print:bg-transparent print:text-black print:p-0 print:font-serif ${
                          row.tingkatUrgensitas === 'Mendesak'
                            ? 'bg-rose-100 text-rose-800'
                            : row.tingkatUrgensitas === 'Penting'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {row.tingkatUrgensitas}
                      </span>
                    ) : (
                      ''
                    )}
                  </td>
                  <td className="border border-black p-1 text-center align-middle">
                    {row.photoUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPhoto?.({
                            label: `Dokumentasi Fasilitas — ${row.namaFasilitas}`,
                            url: row.photoUrl!,
                            caption: row.photoSource
                              ? `Sumber: ${row.photoSource}${row.tingkatUrgensitas ? ` • Urgensitas: ${row.tingkatUrgensitas}` : ''}`
                              : row.alasanKebutuhan,
                          })
                        }
                        className="inline-block cursor-pointer group align-middle"
                        title={row.photoSource ? `Sumber: ${row.photoSource}` : 'Klik untuk memperbesar foto'}
                      >
                        <img
                          src={row.photoUrl}
                          alt={`Dokumentasi ${row.namaFasilitas}`}
                          className="w-16 h-12 object-cover border border-slate-300 mx-auto group-hover:scale-[1.03] transition"
                        />
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400 print:text-transparent">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PARAGRAF PENUTUP */}
      <div className="mt-5 text-[12px] sm:text-[13px] space-y-3 text-justify">
        <p>
          Adapun permohonan tersebut kami ajukan berdasarkan hasil evaluasi kebutuhan operasional di
          lapangan. Perbaikan dan penambahan fasilitas ini diharapkan dapat menunjang kelancaran
          proses kerja, meningkatkan standar kebersihan dan keamanan, serta mendukung optimalisasi
          pelayanan SPPG.
        </p>
        <p>
          Besar harapan kami agar permohonan ini dapat dipertimbangkan dan ditindaklanjuti oleh pihak
          Mitra Yayasan sesuai dengan kebutuhan dan ketentuan yang berlaku.
        </p>
        <p>
          Demikian surat permohonan ini kami sampaikan. Atas perhatian, dukungan, dan kerja sama yang
          baik dari pihak Mitra Yayasan, kami mengucapkan terima kasih.
        </p>
      </div>

      {/* TANDA TANGAN & KOLOM PARAF PEJABAT */}
      {signatures && signatures.length > 0 ? (
        <OfficialSignatureGrid
          signatures={signatures}
          defaultLocationDate={defaultCity || data.placeDateLabel}
          fallbackSppgId={fallbackSppgId}
          variant="formal"
        />
      ) : (
        <div className="mt-8 flex justify-end text-[12px] sm:text-[13px]">
          <div className="text-center min-w-[240px] max-w-[320px] flex flex-col items-center">
            <p>{data.placeDateLabel}</p>
            <p className="mt-1">Hormat kami,</p>
            <p className="font-bold">Kepala SPPG {data.sppgUnitName}</p>
            <div className="my-2.5 w-32 h-14 border border-dashed border-slate-500 print:border-black rounded p-1 flex items-start">
              <span className="text-[8.5px] font-sans uppercase tracking-wider text-slate-500 print:text-black font-semibold">
                Paraf
              </span>
            </div>
            <p className="font-bold underline decoration-black underline-offset-2">
              {data.kepalaSppgName}
            </p>
            {data.kepalaSppgNip && (
              <p className="text-[11px] font-semibold mt-0.5">NIP. {data.kepalaSppgNip}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 160;
        canvas.height = img.naturalHeight || 160;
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

async function loadImageAsJpegDataUrl(url: string): Promise<string | null> {
  if (!url || typeof url !== 'string') return null;
  return new Promise(resolve => {
    let settled = false;
    const finish = (val: string | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const target = 240;
        const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 4 / 3;
        canvas.width = ratio >= 1 ? target : Math.max(60, Math.round(target * ratio));
        canvas.height = ratio >= 1 ? Math.max(60, Math.round(target / ratio)) : target;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL('image/jpeg', 0.85));
        } else {
          finish(url.startsWith('data:image/') ? url : null);
        }
      } catch {
        finish(url.startsWith('data:image/') ? url : null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(url.startsWith('data:image/') ? url : null);
    };
    img.src = url;
  });
}

export async function exportFacilityRequestPDF(
  data: FacilityRequestLetterData,
  options?: {
    orientation?: 'portrait' | 'landscape';
    signatures?: ReportSignatureEntry[];
    sppgId?: string;
    defaultCity?: string;
  }
) {
  const orientation = options?.orientation || 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const left = 18;
  const right = pageWidth - 18;
  const contentWidth = right - left;

  const uniquePhotoUrls = Array.from(
    new Set(
      [...data.repairRows, ...data.additionRows]
        .map(r => r.photoUrl)
        .filter((u): u is string => Boolean(u && u.trim() !== ''))
    )
  );
  const photoMap = new Map<string, string | null>();
  await Promise.all([
    loadImageAsDataUrl(
      '/assets/aistudio/Badan_Gizi_Nasional__BGN__Logo_-_Colored_-_zonalogo.com_5e10d066.png'
    ),
    ...uniquePhotoUrls.map(async u => {
      photoMap.set(u, await loadImageAsJpegDataUrl(u));
    }),
  ]).then(([logoDataUrl]) => {
    // KOP SURAT SPPG
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', left, 12, 17, 17);
    } else {
      doc.setFillColor(30, 58, 138);
      doc.circle(left + 8.5, 20.5, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text('BGN', left + 8.5, 21.5, { align: 'center' });
    }
  });

  const kopTextX = left + 21;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text('BADAN GIZI NASIONAL (NATIONAL NUTRITION AGENCY)', kopTextX, 15.5);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9.5);
  const sppgTitleLines = doc.splitTextToSize(
    `SATUAN PELAYANAN PEMENUHAN GIZI (SPPG) ${data.sppgUnitUpper}`,
    right - kopTextX
  );
  doc.text(sppgTitleLines, kopTextX, 20);

  let kopY = 20 + sppgTitleLines.length * 4.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const addrLines = doc.splitTextToSize(`Alamat: ${data.addressLine}`, right - kopTextX);
  doc.text(addrLines, kopTextX, kopY);
  kopY += addrLines.length * 3.5;

  const contactLines = doc.splitTextToSize(data.contactLine, right - kopTextX);
  doc.text(contactLines, kopTextX, kopY);
  kopY += contactLines.length * 3.5;

  const dividerY = Math.max(33, kopY + 2);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.6);
  doc.line(left, dividerY, right, dividerY);

  // NOMOR, LAMPIRAN, PERIHAL
  let y = dividerY + 7;
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);

  const metaRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Nomor', value: data.letterNumber },
    { label: 'Lampiran', value: data.lampiran },
    { label: 'Perihal', value: data.perihal, bold: true },
  ];

  metaRows.forEach(item => {
    doc.setFont('times', 'normal');
    doc.text(item.label, left, y);
    doc.text(':', left + 22, y);
    doc.setFont('times', item.bold ? 'bold' : 'normal');
    const wrapped = doc.splitTextToSize(item.value, contentWidth - 25);
    doc.text(wrapped, left + 25, y);
    y += Math.max(1, wrapped.length) * 4.8;
  });

  // KEPADA YTH
  y += 4;
  doc.setFont('times', 'normal');
  doc.text('Kepada Yth.', left, y);
  y += 4.8;
  doc.setFont('times', 'bold');
  const recLines = doc.splitTextToSize(data.recipientTitle, contentWidth);
  doc.text(recLines, left, y);
  y += recLines.length * 4.8;
  doc.setFont('times', 'normal');
  doc.text('di Tempat', left, y);

  // PEMBUKA
  y += 7;
  doc.text('Dengan hormat,', left, y);
  y += 6;

  const intro1 = doc.splitTextToSize(
    `Sehubungan dengan pelaksanaan kegiatan operasional Satuan Pelayanan Pemenuhan Gizi (SPPG) ${data.sppgUnitName}, serta dalam rangka meningkatkan kelancaran, efektivitas, keamanan, dan kualitas pelayanan operasional, bersama ini kami mengajukan permohonan perbaikan dan/atau penambahan fasilitas pendukung operasional SPPG.`,
    contentWidth
  );
  doc.text(intro1, left, y);
  y += intro1.length * 4.6 + 2.5;

  doc.text('Adapun fasilitas yang kami maksud adalah sebagai berikut:', left, y);
  y += 6;

  const drawCellImage = (hookData: any, imgData: string | null) => {
    if (!imgData) return;
    const pad = 1.2;
    const availW = hookData.cell.width - pad * 2;
    const availH = hookData.cell.height - pad * 2;
    let ratio = 4 / 3;
    try {
      const props = doc.getImageProperties(imgData);
      if (props?.width && props?.height) {
        ratio = props.width / props.height;
      }
    } catch {
      // fallback 4:3
    }
    let drawW = Math.min(availW, 20);
    let drawH = drawW / ratio;
    if (drawH > Math.min(availH, 13)) {
      drawH = Math.min(availH, 13);
      drawW = drawH * ratio;
    }
    const imgX = hookData.cell.x + (hookData.cell.width - drawW) / 2;
    const imgY = hookData.cell.y + (hookData.cell.height - drawH) / 2;
    try {
      doc.addImage(imgData, 'JPEG', imgX, imgY, drawW, drawH);
    } catch {
      // ignore invalid image frame
    }
  };

  // TABEL A: PERBAIKAN
  const repairPhotoList = data.repairRows.map(r => (r.photoUrl ? photoMap.get(r.photoUrl) || null : null));
  doc.setFont('times', 'bold');
  doc.text('A. Daftar Permohonan Perbaikan Fasilitas', left, y);
  y += 2;

  const scale = contentWidth / 174;
  const cw = (val: number) => Number((val * scale).toFixed(2));

  autoTable(doc, {
    startY: y,
    margin: { left, right: 18 },
    theme: 'grid',
    head: [['No.', 'Nama Fasilitas', 'Kondisi/Kerusakan', 'Usulan Perbaikan', 'Tingkat Urgensitas', 'Dokumentasi']],
    body: data.repairRows.map((row, idx) => [
      String(idx + 1),
      row.namaFasilitas,
      row.kondisiKerusakan,
      row.usulanPerbaikan,
      row.tingkatUrgensitas || '',
      repairPhotoList[idx] ? '' : '-',
    ]),
    styles: {
      font: 'times',
      fontSize: 9,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: 2,
      minCellHeight: 8,
      valign: 'top',
    },
    headStyles: {
      fillColor: [238, 241, 246],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: cw(9), halign: 'center' },
      1: { cellWidth: cw(34), halign: 'left' },
      2: { cellWidth: cw(40), halign: 'left' },
      3: { cellWidth: cw(40), halign: 'left' },
      4: { cellWidth: cw(25), halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: cw(26), halign: 'center', valign: 'middle' },
    },
    didParseCell: hookData => {
      if (hookData.section === 'body' && repairPhotoList[hookData.row.index]) {
        hookData.cell.styles.minCellHeight = Math.max(hookData.cell.styles.minCellHeight || 8, 16);
      }
    },
    didDrawCell: hookData => {
      if (hookData.section === 'body' && hookData.column.index === 5) {
        drawCellImage(hookData, repairPhotoList[hookData.row.index] || null);
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y + 32) + 6;

  // TABEL B: PENAMBAHAN
  const additionPhotoList = data.additionRows.map(r => (r.photoUrl ? photoMap.get(r.photoUrl) || null : null));
  if (y > pageHeight - 58) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text('B. Daftar Permohonan Penambahan Fasilitas', left, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left, right: 18 },
    theme: 'grid',
    head: [['No.', 'Nama Fasilitas', 'Jumlah', 'Alasan/Kebutuhan', 'Tingkat Urgensitas', 'Dokumentasi']],
    body: data.additionRows.map((row, idx) => [
      String(idx + 1),
      row.namaFasilitas,
      row.jumlah,
      row.alasanKebutuhan,
      row.tingkatUrgensitas || '',
      additionPhotoList[idx] ? '' : '-',
    ]),
    styles: {
      font: 'times',
      fontSize: 9,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: 2,
      minCellHeight: 8,
      valign: 'top',
    },
    headStyles: {
      fillColor: [238, 241, 246],
      textColor: [0, 0, 0],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: cw(9), halign: 'center' },
      1: { cellWidth: cw(38), halign: 'left' },
      2: { cellWidth: cw(20), halign: 'center' },
      3: { cellWidth: cw(56), halign: 'left' },
      4: { cellWidth: cw(25), halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: cw(26), halign: 'center', valign: 'middle' },
    },
    didParseCell: hookData => {
      if (hookData.section === 'body' && additionPhotoList[hookData.row.index]) {
        hookData.cell.styles.minCellHeight = Math.max(hookData.cell.styles.minCellHeight || 8, 16);
      }
    },
    didDrawCell: hookData => {
      if (hookData.section === 'body' && hookData.column.index === 5) {
        drawCellImage(hookData, additionPhotoList[hookData.row.index] || null);
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y + 32) + 6;

  // PENUTUP
  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);

  const closingParagraphs = [
    'Adapun permohonan tersebut kami ajukan berdasarkan hasil evaluasi kebutuhan operasional di lapangan. Perbaikan dan penambahan fasilitas ini diharapkan dapat menunjang kelancaran proses kerja, meningkatkan standar kebersihan dan keamanan, serta mendukung optimalisasi pelayanan SPPG.',
    'Besar harapan kami agar permohonan ini dapat dipertimbangkan dan ditindaklanjuti oleh pihak Mitra Yayasan sesuai dengan kebutuhan dan ketentuan yang berlaku.',
    'Demikian surat permohonan ini kami sampaikan. Atas perhatian, dukungan, dan kerja sama yang baik dari pihak Mitra Yayasan, kami mengucapkan terima kasih.',
  ];

  closingParagraphs.forEach(p => {
    const wrapped = doc.splitTextToSize(p, contentWidth);
    if (y + wrapped.length * 4.6 > pageHeight - 25) {
      doc.addPage();
      y = 22;
    }
    doc.text(wrapped, left, y);
    y += wrapped.length * 4.6 + 2.5;
  });

  // BLOK TANDA TANGAN & KOLOM PARAF PEJABAT
  const sigStartY = y + 4;
  if (options?.signatures && options.signatures.length > 0) {
    drawPdfSignaturesSection(doc, options.signatures, {
      startY: sigStartY,
      leftMargin: left,
      rightMargin: 18,
      sppgId: options.sppgId,
      defaultCity: options.defaultCity,
    });
  } else {
    y = sigStartY;
    if (y + 44 > pageHeight - 10) {
      doc.addPage();
      y = 24;
    }

    const sigCenterX = right - 38;
    doc.setFont('times', 'normal');
    doc.text(data.placeDateLabel, sigCenterX, y, { align: 'center' });
    y += 4.8;
    doc.text('Hormat kami,', sigCenterX, y, { align: 'center' });
    y += 4.8;
    doc.setFont('times', 'bold');
    const kepalaRoleLines = doc.splitTextToSize(`Kepala SPPG ${data.sppgUnitName}`, 74);
    doc.text(kepalaRoleLines, sigCenterX, y, { align: 'center' });
    y += kepalaRoleLines.length * 4.6 + 2;

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.rect(sigCenterX - 15, y, 30, 12, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text('Paraf', sigCenterX - 13.5, y + 3.2);
    doc.setTextColor(0, 0, 0);

    y += 16.5;
    doc.setFont('times', 'bold');
    doc.setFontSize(10.5);
    doc.text(data.kepalaSppgName, sigCenterX, y, { align: 'center' });
    const nameWidth = doc.getTextWidth(data.kepalaSppgName);
    doc.setLineWidth(0.3);
    doc.line(sigCenterX - nameWidth / 2, y + 0.8, sigCenterX + nameWidth / 2, y + 0.8);

    if (data.kepalaSppgNip) {
      y += 4.8;
      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      doc.text(`NIP. ${data.kepalaSppgNip}`, sigCenterX, y, { align: 'center' });
    }
  }

  const safeNum = data.letterNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Surat_Permohonan_Fasilitas_SPPG_${safeNum}.pdf`);
}
