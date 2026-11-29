import {
  DirectWhatsAppContact,
  DirectWhatsAppRecipientCategory,
  DirectWhatsAppSender,
  Institution,
  MasterSupplier,
  MasterVolunteer,
  SPPGConfig,
} from '../types';

export interface DirectWhatsAppCategoryMeta {
  key: DirectWhatsAppRecipientCategory;
  label: string;
  shortLabel: string;
  description: string;
  rolePlaceholder: string;
  orgPlaceholder: string;
}

export const DIRECT_WHATSAPP_CATEGORIES: readonly DirectWhatsAppCategoryMeta[] = [
  {
    key: 'internal_sppg',
    label: 'Petugas Internal SPPG',
    shortLabel: 'Internal SPPG',
    description: 'Kepala SPPG, Ahli Gizi, Keuangan, Aslap, Gudang, Chef, dan Koordinator Divisi.',
    rolePlaceholder: 'Contoh: Kepala SPPG / Ahli Gizi / Aslap / Admin Gudang',
    orgPlaceholder: 'Contoh: SPPG Probolinggo Krejengan Temenggungan 2',
  },
  {
    key: 'yayasan',
    label: 'Yayasan',
    shortLabel: 'Yayasan',
    description: 'Ketua, Pengurus, Bendahara, dan Pembina Mitra Yayasan pengelola SPPG.',
    rolePlaceholder: 'Contoh: Ketua Yayasan / Bendahara Yayasan',
    orgPlaceholder: 'Contoh: Yayasan Hafshawaty',
  },
  {
    key: 'pic_lembaga',
    label: 'PIC Lembaga Penerima Manfaat',
    shortLabel: 'PIC Lembaga',
    description: 'Penanggung jawab (PIC) sekolah, madrasah, pesantren, posyandu, dan lembaga penerima MBG.',
    rolePlaceholder: 'Contoh: PIC MBG Sekolah / Kepala Sekolah / Kader Posyandu',
    orgPlaceholder: 'Contoh: SDN Temenggungan 1 / MI Miftahul Ulum',
  },
  {
    key: 'mitra_supplier',
    label: 'Mitra Suplier',
    shortLabel: 'Mitra Suplier',
    description: 'Pemasok bahan pangan segar, sembako, buah, telur, daging, dan vendor operasional SPPG.',
    rolePlaceholder: 'Contoh: Pemasok Ayam / PIC Pengiriman Sembako',
    orgPlaceholder: 'Contoh: PT Unggas Barokah Probolinggo',
  },
];

export const DIRECT_WHATSAPP_CATEGORY_LABEL: Record<DirectWhatsAppRecipientCategory, string> = {
  internal_sppg: 'Petugas Internal SPPG',
  yayasan: 'Yayasan',
  pic_lembaga: 'PIC Lembaga Penerima Manfaat',
  mitra_supplier: 'Mitra Suplier',
};

/**
 * Normalizes Indonesian/international phone number into digits-only format suitable for wa.me links.
 * Example: "0812-3456-7890" -> "6281234567890", "+62 813 1122 3344" -> "6281311223344"
 */
export function normalizeWhatsAppNumber(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('620')) {
    return `62${digits.slice(3)}`;
  }
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function isValidWhatsAppNumber(rawPhone: string): boolean {
  const normalized = normalizeWhatsAppNumber(rawPhone);
  return /^[1-9][0-9]{7,15}$/.test(normalized);
}

export function formatWhatsAppDisplay(rawPhone: string): string {
  const normalized = normalizeWhatsAppNumber(rawPhone);
  if (!normalized) return '-';
  if (normalized.startsWith('62') && normalized.length >= 10) {
    const local = normalized.slice(2);
    const p1 = local.slice(0, 3);
    const p2 = local.slice(3, 7);
    const p3 = local.slice(7);
    return `+62 ${[p1, p2, p3].filter(Boolean).join('-')}`;
  }
  return `+${normalized}`;
}

export function buildWhatsAppDirectUrl(rawPhone: string, message?: string): string {
  const normalized = normalizeWhatsAppNumber(rawPhone);
  if (!normalized) return '#';
  const base = `https://wa.me/${normalized}`;
  const trimmed = (message || '').trim();
  if (!trimmed) return base;
  return `${base}?text=${encodeURIComponent(trimmed)}`;
}

export function composeDirectWhatsAppMessage(params: {
  body: string;
  sender?: DirectWhatsAppSender;
  recipient?: Pick<DirectWhatsAppContact, 'name' | 'organizationName' | 'roleOrUnit'>;
}): string {
  const cleanBody = (params.body || '').trim();
  const sender = params.sender;
  const shouldAppendSignature =
    sender?.includeSignature !== false && Boolean(sender?.name?.trim() || sender?.phone?.trim());

  if (!shouldAppendSignature) {
    return cleanBody;
  }

  const senderLines: string[] = [];
  if (sender?.name?.trim()) {
    const roleSuffix = sender.position?.trim() ? ` (${sender.position.trim()})` : '';
    senderLines.push(`Pengirim: ${sender.name.trim()}${roleSuffix}`);
  }
  if (sender?.phone?.trim()) {
    senderLines.push(`No. WA Pengirim: ${formatWhatsAppDisplay(sender.phone.trim())}`);
  }

  if (senderLines.length === 0) {
    return cleanBody;
  }

  return cleanBody
    ? `${cleanBody}\n\n---\n${senderLines.join('\n')}`
    : senderLines.join('\n');
}

export function extractPrimaryPhoneCandidate(rawPhone: string): string {
  const firstSegment = String(rawPhone || '').split('/')[0]?.trim() || '';
  return firstSegment || '0812-3456-7890';
}

export function buildInitialDirectWhatsAppSender(sppgConfig: SPPGConfig): DirectWhatsAppSender {
  return {
    name: sppgConfig.headOfSppg || 'Admin SPPG TMG2',
    phone: extractPrimaryPhoneCandidate(sppgConfig.phone),
    position: `Kepala ${sppgConfig.sppgName || 'SPPG TMG2'}`,
    includeSignature: true,
    defaultGreeting: `Assalamu'alaikum Wr. Wb. / Salam Sejahtera dari ${sppgConfig.sppgName || 'SPPG TMG2'}.`,
    updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    updatedBy: 'Sistem',
  };
}

export function buildInitialDirectWhatsAppContacts(params: {
  sppgConfig: SPPGConfig;
  volunteers: MasterVolunteer[];
  institutions: Institution[];
  suppliers: MasterSupplier[];
}): DirectWhatsAppContact[] {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const contacts: DirectWhatsAppContact[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: DirectWhatsAppContact) => {
    const norm = normalizeWhatsAppNumber(item.phone);
    const dedupeKey = `${item.category}:${norm || item.name.toLowerCase()}`;
    if (!item.name.trim() || !norm || seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    contacts.push(item);
  };

  // 1. Petugas Internal SPPG (from Master Relawan & SPPG key officers)
  params.volunteers.slice(0, 8).forEach((v, idx) => {
    if (!v.phone) return;
    pushUnique({
      id: `wa-internal-${v.id || idx + 1}`,
      category: 'internal_sppg',
      name: v.name,
      phone: v.phone,
      roleOrUnit: `${v.position}${v.division ? ` · Div. ${v.division}` : ''}`,
      organizationName: params.sppgConfig.sppgName,
      notes: 'Petugas operasional internal SPPG',
      isActive: v.isActive !== false,
      sourceType: 'master_sync',
      sourceRefId: v.id,
      createdAt: now,
      updatedAt: now,
      updatedBy: 'Sistem',
    });
  });

  // Ensure default Kepala/Gizi/Keuangan entries if not already present
  pushUnique({
    id: 'wa-internal-kepala',
    category: 'internal_sppg',
    name: params.sppgConfig.headOfSppg || 'Kepala SPPG TMG2',
    phone: extractPrimaryPhoneCandidate(params.sppgConfig.phone),
    roleOrUnit: 'Kepala SPPG',
    organizationName: params.sppgConfig.sppgName,
    notes: 'Penanggung jawab utama operasional SPPG',
    isActive: true,
    sourceType: 'master_sync',
    createdAt: now,
    updatedAt: now,
    updatedBy: 'Sistem',
  });

  // 2. Yayasan
  pushUnique({
    id: 'wa-yayasan-ketua',
    category: 'yayasan',
    name: `Ketua / Pengurus ${params.sppgConfig.foundationName || 'Yayasan Hafshawaty'}`,
    phone: '0812-3000-4455',
    roleOrUnit: 'Ketua / Pengurus Mitra Yayasan',
    organizationName: params.sppgConfig.foundationName || 'Yayasan Hafshawaty',
    notes: 'Koordinasi persetujuan fasilitas, laporan BGN & kelembagaan yayasan',
    isActive: true,
    sourceType: 'manual',
    createdAt: now,
    updatedAt: now,
    updatedBy: 'Sistem',
  });
  pushUnique({
    id: 'wa-yayasan-bendahara',
    category: 'yayasan',
    name: `Bendahara ${params.sppgConfig.foundationName || 'Yayasan Hafshawaty'}`,
    phone: '0813-3100-5566',
    roleOrUnit: 'Bendahara Mitra Yayasan',
    organizationName: params.sppgConfig.foundationName || 'Yayasan Hafshawaty',
    notes: 'Koordinasi anggaran, pengadaan fasilitas & petty cash yayasan',
    isActive: true,
    sourceType: 'manual',
    createdAt: now,
    updatedAt: now,
    updatedBy: 'Sistem',
  });

  // 3. PIC Lembaga Penerima Manfaat
  params.institutions.forEach((inst, idx) => {
    const phone = inst.picPhone || inst.phone;
    if (!phone) return;
    pushUnique({
      id: `wa-pic-${inst.id || idx + 1}`,
      category: 'pic_lembaga',
      name: inst.picName || `PIC ${inst.name}`,
      phone,
      roleOrUnit: `PIC Lembaga (${inst.institutionType})`,
      organizationName: inst.name,
      notes: `Kuota ${inst.totalPortions} porsi · ${inst.address}`,
      isActive: inst.isActive !== false,
      sourceType: 'master_sync',
      sourceRefId: inst.id,
      createdAt: now,
      updatedAt: now,
      updatedBy: 'Sistem',
    });
  });

  // 4. Mitra Suplier
  params.suppliers.forEach((sup, idx) => {
    if (!sup.phone) return;
    pushUnique({
      id: `wa-supplier-${sup.id || idx + 1}`,
      category: 'mitra_supplier',
      name: sup.contactPerson || sup.name,
      phone: sup.phone,
      roleOrUnit: `Mitra Suplier${sup.suppliedCategories?.[0] ? ` (${sup.suppliedCategories.slice(0, 2).join(', ')})` : ''}`,
      organizationName: sup.name,
      notes: sup.address || 'Mitra pemasok bahan pangan SPPG',
      isActive: sup.isActive !== false,
      sourceType: 'master_sync',
      sourceRefId: sup.id,
      createdAt: now,
      updatedAt: now,
      updatedBy: 'Sistem',
    });
  });

  return contacts;
}

export interface WhatsAppMessageTemplate {
  id: string;
  title: string;
  targetCategory: DirectWhatsAppRecipientCategory | 'all';
  body: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: readonly WhatsAppMessageTemplate[] = [
  {
    id: 'tpl-internal-coord',
    title: 'Koordinasi Operasional Harian SPPG',
    targetCategory: 'internal_sppg',
    body: 'Yth. Rekan Petugas SPPG,\nMohon koordinasi kesiapan operasional dapur hari ini (persiapan bahan, pengolahan, pemorsian, dan ketepatan waktu distribusi). Terima kasih.',
  },
  {
    id: 'tpl-yayasan-facility',
    title: 'Konfirmasi Surat / Permohonan Fasilitas ke Yayasan',
    targetCategory: 'yayasan',
    body: 'Yth. Pengurus Mitra Yayasan,\nKami informasikan surat permohonan perbaikan/penambahan fasilitas operasional SPPG telah kami siapkan dan kirimkan untuk mohon tinjauan serta tindak lanjut. Terima kasih atas dukungannya.',
  },
  {
    id: 'tpl-pic-delivery',
    title: 'Konfirmasi Pengantaran Ompreng & Porsi MBG',
    targetCategory: 'pic_lembaga',
    body: 'Yth. Bapak/Ibu PIC Lembaga Penerima Manfaat,\nArmada SPPG sedang menjadwalkan pengantaran paket Makanan Bergizi Gratis (MBG) hari ini. Mohon kesiapan penerimaan dan penandatanganan BAST di lokasi.',
  },
  {
    id: 'tpl-supplier-po',
    title: 'Konfirmasi Purchase Order (PO) Mitra Suplier',
    targetCategory: 'mitra_supplier',
    body: 'Yth. Mitra Suplier SPPG,\nMohon konfirmasi kesiapan dan ketepatan waktu pengiriman pesanan bahan pangan sesuai Purchase Order (PO) terbaru agar proses Quality Control gudang berjalan lancar.',
  },
];
