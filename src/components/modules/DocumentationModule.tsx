import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { useApp } from '../../lib/store';
import { ModuleKey } from '../../types';
import { FACILITY_TEMP_UNITS, getFacilityPhotoUrl, getFacilityTempValue } from '../common/FacilityTempUploadSection';
import { formatIndonesianDate } from '../../lib/exportUtils';
import { Modal } from '../common/Modal';
import {
  Camera,
  Download,
  Search,
  Filter,
  ZoomIn,
  ChevronLeft,
  ChevronRight,
  PackageCheck,
  Flame,
  Thermometer,
  AlertTriangle,
  Scale,
  Truck,
  Fuel,
  Sparkles,
  Calendar,
  FolderOpen,
  LayoutGrid,
  Layers,
  ImageOff,
  Loader2,
  User,
  ExternalLink,
  X,
} from 'lucide-react';

export type DocumentationCategoryId =
  | 'quality_control'
  | 'bahan_rusak'
  | 'suhu_fasilitas'
  | 'pengolahan_masakan'
  | 'gramasi_pemorsian'
  | 'distribusi_serah_terima'
  | 'log_bbm'
  | 'food_waste';

export type DocumentationSource = 'Tugas Divisi' | 'Quality Control (QC)';

export interface DocumentationPhotoItem {
  id: string;
  url: string;
  title: string;
  subtitle: string;
  categoryId: DocumentationCategoryId;
  categoryLabel: string;
  source: DocumentationSource;
  divisionOrSubmenu: string;
  date: string;
  time?: string;
  officerName: string;
  notes?: string;
  fileSlug: string;
}

interface CategoryConfig {
  id: DocumentationCategoryId;
  label: string;
  description: string;
  sourceHint: string;
  icon: React.ReactNode;
  accentText: string;
  accentBg: string;
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    id: 'quality_control',
    label: 'Quality Control (QC)',
    description: 'Foto inspeksi fisik bahan pangan & barang masuk gudang dari Purchase Order',
    sourceHint: 'Tugas PLOK · Quality Control (QC)',
    icon: <PackageCheck className="w-4 h-4 shrink-0" />,
    accentText: 'text-teal-700 dark:text-teal-300',
    accentBg: 'bg-teal-50 dark:bg-teal-950/50',
  },
  {
    id: 'bahan_rusak',
    label: 'Inspeksi Bahan Rusak',
    description: 'Dokumentasi sortasi & penimbangan bahan rusak pada Divisi Persiapan',
    sourceHint: 'Tugas Divisi · Divisi Persiapan',
    icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
    accentText: 'text-amber-700 dark:text-amber-300',
    accentBg: 'bg-amber-50 dark:bg-amber-950/50',
  },
  {
    id: 'suhu_fasilitas',
    label: 'Suhu Ruang & Pendingin',
    description: 'Foto termometer ruang dapur, gudang, freezer, dan chiller seluruh divisi',
    sourceHint: 'Tugas Divisi · Monitoring CCP Ruang & Pendingin',
    icon: <Thermometer className="w-4 h-4 shrink-0" />,
    accentText: 'text-sky-700 dark:text-sky-300',
    accentBg: 'bg-sky-50 dark:bg-sky-950/50',
  },
  {
    id: 'pengolahan_masakan',
    label: 'Pengolahan & Masakan',
    description: 'Foto suhu matang masakan per sesi (Sesi 1–3) serta ompreng masakan',
    sourceHint: 'Tugas Divisi · Divisi Pengolahan',
    icon: <Flame className="w-4 h-4 shrink-0" />,
    accentText: 'text-orange-700 dark:text-orange-300',
    accentBg: 'bg-orange-50 dark:bg-orange-950/50',
  },
  {
    id: 'gramasi_pemorsian',
    label: 'Gramasi & Pemorsian',
    description: 'Foto penimbangan gramasi item menu serta sampel Porsi Kecil & Porsi Besar',
    sourceHint: 'Tugas Divisi · Pengolahan & Pemorsian',
    icon: <Scale className="w-4 h-4 shrink-0" />,
    accentText: 'text-indigo-700 dark:text-indigo-300',
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/50',
  },
  {
    id: 'distribusi_serah_terima',
    label: 'Distribusi & Serah Terima',
    description: 'Foto loading armada, uji organoleptik PIC, BAST sekolah, lokasi & pengembalian ompreng',
    sourceHint: 'Tugas Divisi · Divisi Distribusi',
    icon: <Truck className="w-4 h-4 shrink-0" />,
    accentText: 'text-blue-700 dark:text-blue-300',
    accentBg: 'bg-blue-50 dark:bg-blue-950/50',
  },
  {
    id: 'log_bbm',
    label: 'Log BBM Armada',
    description: 'Foto odometer, pengisian BBM armada distribusi, serta struk/nota pembelian BBM',
    sourceHint: 'Tugas Divisi · Divisi Distribusi (BBM)',
    icon: <Fuel className="w-4 h-4 shrink-0" />,
    accentText: 'text-cyan-700 dark:text-cyan-300',
    accentBg: 'bg-cyan-50 dark:bg-cyan-950/50',
  },
  {
    id: 'food_waste',
    label: 'Food Waste & Sanitasi',
    description: 'Foto penimbangan sisa makanan (nasi, hewani, nabati, sayur, buah) & sterilisasi ompreng',
    sourceHint: 'Tugas Divisi · Divisi Cuci Ompreng',
    icon: <Sparkles className="w-4 h-4 shrink-0" />,
    accentText: 'text-emerald-700 dark:text-emerald-300',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
  },
];

const CATEGORY_MAP: Record<DocumentationCategoryId, CategoryConfig> = CATEGORY_CONFIGS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DocumentationCategoryId, CategoryConfig>
);

const isValidImageUrl = (val: unknown): val is string => {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/')
  );
};

const sanitizeFilenameSlug = (raw: string): string => {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'dokumentasi-sppg';
};

const extractDatePart = (dateStr?: string): string => {
  if (!dateStr) return new Date().toISOString().slice(0, 10);
  const match = dateStr.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : dateStr.slice(0, 10);
};

const extractTimePart = (dateStr?: string): string | undefined => {
  if (!dateStr) return undefined;
  const match = dateStr.match(/(\d{2}:\d{2})/);
  return match ? `${match[1]} WIB` : undefined;
};

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
};

const convertImageElementToJpgBlob = (img: HTMLImageElement): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    try {
      const width = img.naturalWidth || img.width || 1200;
      const height = img.naturalHeight || img.height || 900;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      // Fill solid white background so transparent PNG/WebP renders cleanly in JPG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        blob => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Gagal mengonversi gambar ke JPG'));
          }
        },
        'image/jpeg',
        0.92
      );
    } catch (err) {
      reject(err);
    }
  });
};

const loadImageElement = (src: string, useCors: boolean): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar'));
    img.src = src;
  });
};

async function convertUrlToJpgBlob(url: string): Promise<Blob> {
  const trimmed = url.trim();

  // Direct base64 JPEG data URL -> convert straight to JPEG Blob without quality loss
  if (trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/jpg')) {
    const res = await fetch(trimmed);
    return await res.blob();
  }

  // Other data URLs (PNG, WebP, GIF, etc.) or blob URLs -> render via white-backed canvas to JPG
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) {
    const img = await loadImageElement(trimmed, false);
    return await convertImageElementToJpgBlob(img);
  }

  // Remote HTTP/HTTPS or relative URL -> try CORS fetch first, then canvas conversion
  try {
    const response = await fetch(trimmed, { mode: 'cors' });
    if (response.ok) {
      const fetchedBlob = await response.blob();
      const tempObjUrl = URL.createObjectURL(fetchedBlob);
      try {
        const img = await loadImageElement(tempObjUrl, false);
        return await convertImageElementToJpgBlob(img);
      } finally {
        URL.revokeObjectURL(tempObjUrl);
      }
    }
  } catch {
    // Fallback to Image with crossOrigin="anonymous"
  }

  const img = await loadImageElement(trimmed, true);
  return await convertImageElementToJpgBlob(img);
}

interface DocumentationModuleProps {
  onNavigate?: (module: ModuleKey) => void;
}

export const DocumentationModule: React.FC<DocumentationModuleProps> = ({ onNavigate }) => {
  const {
    prepRecords,
    cookingRecords,
    portioningRecords,
    distributionDeliveries,
    omprengReturns,
    fuelLogs,
    washingWasteRecords,
    qualityControlRecords,
    menuItems,
    addToast,
    logAudit,
  } = useApp();

  const [selectedCategory, setSelectedCategory] = useState<'ALL' | DocumentationCategoryId>('ALL');
  const [selectedSource, setSelectedSource] = useState<'ALL' | DocumentationSource>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [isBatchDownloading, setIsBatchDownloading] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('sppg-subtab-change', {
        detail: {
          module: 'documentation',
          title:
            selectedCategory === 'ALL'
              ? 'Galeri Foto Divisi & QC'
              : CATEGORY_MAP[selectedCategory].label,
        },
      })
    );
  }, [selectedCategory]);

  // Aggregate & categorize all photos from Tugas Divisi + Sub menu Quality Control (QC)
  const allPhotos = useMemo<DocumentationPhotoItem[]>(() => {
    const items: DocumentationPhotoItem[] = [];
    const seenFacilityKeys = new Set<string>();

    const pushFacilityTemps = (
      temps: any,
      date: string,
      time: string | undefined,
      officerName: string,
      divisionLabel: string,
      recordId: string
    ) => {
      if (!temps) return;
      for (const unit of FACILITY_TEMP_UNITS) {
        const photoUrl = getFacilityPhotoUrl(temps, unit.photoKey);
        if (!isValidImageUrl(photoUrl)) continue;
        const dedupKey = `${date}::${unit.id}::${photoUrl}`;
        if (seenFacilityKeys.has(dedupKey)) continue;
        seenFacilityKeys.add(dedupKey);
        const tempVal = getFacilityTempValue(temps, unit.tempKey);
        items.push({
          id: `fac-${recordId}-${unit.id}`,
          url: photoUrl,
          title: `${unit.label} (${tempVal}°C)`,
          subtitle: `Standar ${unit.standard} · ${unit.isOk(tempVal) ? 'Sesuai Standar' : 'Perlu Perhatian'}`,
          categoryId: 'suhu_fasilitas',
          categoryLabel: CATEGORY_MAP.suhu_fasilitas.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: divisionLabel,
          date,
          time: temps.timeMap?.[unit.id] || time,
          officerName,
          notes: `Pengukuran suhu ${unit.label} tercatat ${tempVal}°C (${unit.standard}).`,
          fileSlug: sanitizeFilenameSlug(`suhu-${unit.shortLabel}-${date}`),
        });
      }
    };

    // 1. Quality Control (QC) - Tugas PLOK
    for (const qc of qualityControlRecords) {
      const urls =
        qc.photoUrls && qc.photoUrls.length > 0
          ? qc.photoUrls.filter(isValidImageUrl)
          : isValidImageUrl(qc.photoUrl)
          ? [qc.photoUrl]
          : [];
      const qcDate = extractDatePart(qc.inspectedAt);
      const qcTime = extractTimePart(qc.inspectedAt);
      urls.forEach((url, idx) => {
        items.push({
          id: `qc-${qc.id}-${idx}`,
          url,
          title: `${qc.itemName}${urls.length > 1 ? ` (Foto ${idx + 1})` : ''}`,
          subtitle: `${qc.poNumber} · ${qc.supplierName}`,
          categoryId: 'quality_control',
          categoryLabel: CATEGORY_MAP.quality_control.label,
          source: 'Quality Control (QC)',
          divisionOrSubmenu: 'Quality Control (QC)',
          date: qcDate,
          time: qcTime,
          officerName: qc.inspectorName,
          notes: `Dipesan ${qc.orderedQuantity} ${qc.unit}, diterima ${qc.receivedQuantity} ${qc.unit} · Kondisi: ${qc.condition} · ${qc.qualityGrade} · Status: ${qc.status}${qc.notes ? ` · ${qc.notes}` : ''}`,
          fileSlug: sanitizeFilenameSlug(`qc-${qc.poNumber}-${qc.itemName}-${idx + 1}-${qcDate}`),
        });
      });
    }

    // 2. Divisi Persiapan
    for (const prep of prepRecords) {
      const damagedList = [
        { key: 'veg', label: 'Sayuran / Nabati Rusak', item: prep.damagedVegetable },
        { key: 'animal', label: 'Protein Hewani Rusak', item: prep.damagedAnimal },
        { key: 'fruit', label: 'Buah Rusak', item: prep.damagedFruit },
        ...(prep.additionalDamagedItems || []).map((extra, idx) => ({
          key: `extra-${idx}`,
          label: `Bahan Tambahan Rusak #${idx + 1}`,
          item: extra,
        })),
      ];
      for (const entry of damagedList) {
        if (!entry.item || !isValidImageUrl(entry.item.photoUrl)) continue;
        items.push({
          id: `prep-${prep.id}-${entry.key}`,
          url: entry.item.photoUrl,
          title: entry.item.name || entry.label,
          subtitle: `${entry.label} · ${entry.item.quantity} ${entry.item.unit} (${entry.item.temp}°C)`,
          categoryId: 'bahan_rusak',
          categoryLabel: CATEGORY_MAP.bahan_rusak.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Persiapan',
          date: prep.date,
          time: prep.time,
          officerName: prep.officerName,
          notes: prep.notes,
          fileSlug: sanitizeFilenameSlug(`bahan-rusak-${entry.item.name || entry.key}-${prep.date}`),
        });
      }
      pushFacilityTemps(
        prep.facilityTemps,
        prep.date,
        prep.time,
        prep.officerName,
        'Divisi Persiapan',
        `prep-${prep.id}`
      );
    }

    // 3. Divisi Pengolahan
    for (const cook of cookingRecords) {
      const linkedMenu = menuItems.find(m => m.id === cook.menuId);
      const menuTag = linkedMenu ? `${linkedMenu.menuCode} · ` : '';
      const components: Array<{ key: string; label: string; data: any }> = [
        { key: 'rice', label: 'Nasi / Karbohidrat', data: cook.cookedFoods?.rice },
        { key: 'animalProtein', label: 'Protein Hewani', data: cook.cookedFoods?.animalProtein },
        { key: 'plantProtein', label: 'Protein Nabati', data: cook.cookedFoods?.plantProtein },
        { key: 'vegetable', label: 'Sayuran', data: cook.cookedFoods?.vegetable },
        { key: 'fruit', label: 'Buah', data: cook.cookedFoods?.fruit },
      ];
      for (const comp of components) {
        if (!comp.data) continue;
        const sessions = [
          { suf: 's1', label: 'Sesi 1 (Porsi Besar)', url: comp.data.photoUrl, temp: comp.data.temp },
          { suf: 's2', label: 'Sesi 2 (Porsi Besar)', url: comp.data.session2PhotoUrl, temp: comp.data.session2Temp },
          { suf: 's3', label: 'Sesi 3 (Porsi Besar)', url: comp.data.session3PhotoUrl, temp: comp.data.session3Temp },
          { suf: 'k1', label: 'Sesi 1 (Porsi Kecil)', url: comp.data.smallPortionSession1PhotoUrl, temp: comp.data.smallPortionSession1Temp },
          { suf: 'k2', label: 'Sesi 2 (Porsi Kecil)', url: comp.data.smallPortionSession2PhotoUrl, temp: comp.data.smallPortionSession2Temp },
          { suf: 'k3', label: 'Sesi 3 (Porsi Kecil)', url: comp.data.smallPortionSession3PhotoUrl, temp: comp.data.smallPortionSession3Temp },
        ];
        for (const s of sessions) {
          if (!isValidImageUrl(s.url)) continue;
          items.push({
            id: `cook-${cook.id}-${comp.key}-${s.suf}`,
            url: s.url,
            title: `${comp.label} — ${s.label}`,
            subtitle: `${menuTag}${typeof s.temp === 'number' ? `Suhu ${s.temp}°C` : 'Masakan Matang'}${comp.data.equipment ? ` · ${comp.data.equipment}` : ''}`,
            categoryId: 'pengolahan_masakan',
            categoryLabel: CATEGORY_MAP.pengolahan_masakan.label,
            source: 'Tugas Divisi',
            divisionOrSubmenu: 'Divisi Pengolahan',
            date: cook.date,
            time: cook.time,
            officerName: cook.officerName,
            notes: comp.data.notes || cook.notes,
            fileSlug: sanitizeFilenameSlug(`pengolahan-${comp.label}-${s.suf}-${cook.date}`),
          });
        }
      }

      if (isValidImageUrl(cook.smallPortionOmprengPhoto)) {
        items.push({
          id: `cook-${cook.id}-ompreng-small`,
          url: cook.smallPortionOmprengPhoto,
          title: 'Ompreng Masakan Porsi Kecil',
          subtitle: `${menuTag}Dokumentasi Penyajian Porsi Kecil (TK/SD 1-3)`,
          categoryId: 'pengolahan_masakan',
          categoryLabel: CATEGORY_MAP.pengolahan_masakan.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Pengolahan',
          date: cook.date,
          time: cook.time,
          officerName: cook.officerName,
          notes: cook.notes,
          fileSlug: sanitizeFilenameSlug(`ompreng-porsi-kecil-${cook.date}`),
        });
      }
      if (isValidImageUrl(cook.largePortionOmprengPhoto)) {
        items.push({
          id: `cook-${cook.id}-ompreng-large`,
          url: cook.largePortionOmprengPhoto,
          title: 'Ompreng Masakan Porsi Besar',
          subtitle: `${menuTag}Dokumentasi Penyajian Porsi Besar (SD 4-6/SMP/SMA)`,
          categoryId: 'pengolahan_masakan',
          categoryLabel: CATEGORY_MAP.pengolahan_masakan.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Pengolahan',
          date: cook.date,
          time: cook.time,
          officerName: cook.officerName,
          notes: cook.notes,
          fileSlug: sanitizeFilenameSlug(`ompreng-porsi-besar-${cook.date}`),
        });
      }

      // Item entries (grammage + cooked sessions)
      for (const entry of cook.itemEntries || []) {
        const gramPhotos = [
          { suf: 'gram-umum', label: 'Penimbangan Gramasi Menu', url: entry.grammagePhotoUrl },
          { suf: 'gram-kecil', label: `Gramasi Porsi Kecil (${entry.smallGrams}g)`, url: entry.grammageSmallPhotoUrl },
          { suf: 'gram-besar', label: `Gramasi Porsi Besar (${entry.largeGrams}g)`, url: entry.grammageLargePhotoUrl },
        ];
        for (const gp of gramPhotos) {
          if (!isValidImageUrl(gp.url)) continue;
          items.push({
            id: `cook-gram-${cook.id}-${entry.id}-${gp.suf}`,
            url: gp.url,
            title: `${entry.itemName} — ${gp.label}`,
            subtitle: `${entry.categoryLabel} · Kecil ${entry.smallGrams}g / Besar ${entry.largeGrams}g`,
            categoryId: 'gramasi_pemorsian',
            categoryLabel: CATEGORY_MAP.gramasi_pemorsian.label,
            source: 'Tugas Divisi',
            divisionOrSubmenu: 'Divisi Pengolahan',
            date: cook.date,
            time: cook.time,
            officerName: cook.officerName,
            notes: entry.notes || cook.notes,
            fileSlug: sanitizeFilenameSlug(`gramasi-${entry.itemName}-${gp.suf}-${cook.date}`),
          });
        }

        const itemCookSessions = [
          { suf: 's1', label: 'Matang Sesi 1', url: entry.photoUrl, temp: entry.temp },
          { suf: 's2', label: 'Matang Sesi 2', url: entry.session2PhotoUrl, temp: entry.session2Temp },
          { suf: 's3', label: 'Matang Sesi 3', url: entry.session3PhotoUrl, temp: entry.session3Temp },
        ];
        for (const is of itemCookSessions) {
          if (!isValidImageUrl(is.url)) continue;
          items.push({
            id: `cook-item-${cook.id}-${entry.id}-${is.suf}`,
            url: is.url,
            title: `${entry.itemName} (${is.label})`,
            subtitle: `${entry.categoryLabel}${typeof is.temp === 'number' ? ` · Suhu ${is.temp}°C` : ''}`,
            categoryId: 'pengolahan_masakan',
            categoryLabel: CATEGORY_MAP.pengolahan_masakan.label,
            source: 'Tugas Divisi',
            divisionOrSubmenu: 'Divisi Pengolahan',
            date: cook.date,
            time: cook.time,
            officerName: cook.officerName,
            notes: entry.notes || cook.notes,
            fileSlug: sanitizeFilenameSlug(`masak-item-${entry.itemName}-${is.suf}-${cook.date}`),
          });
        }
      }

      pushFacilityTemps(
        cook.facilityTemps,
        cook.date,
        cook.time,
        cook.officerName,
        'Divisi Pengolahan',
        `cook-${cook.id}`
      );
    }

    // 4. Divisi Pemorsian
    for (const port of portioningRecords) {
      if (isValidImageUrl(port.smallPortionPhoto)) {
        items.push({
          id: `port-${port.id}-small`,
          url: port.smallPortionPhoto,
          title: `Sampel Porsi Kecil (${port.smallPortionWeightGrams}g)`,
          subtitle: `Pemorsian Pukul ${port.portioningTime || port.time}`,
          categoryId: 'gramasi_pemorsian',
          categoryLabel: CATEGORY_MAP.gramasi_pemorsian.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Pemorsian',
          date: port.date,
          time: port.portioningTime || port.time,
          officerName: port.officerName,
          notes: port.notes,
          fileSlug: sanitizeFilenameSlug(`pemorsian-porsi-kecil-${port.date}`),
        });
      }
      if (isValidImageUrl(port.largePortionPhoto)) {
        items.push({
          id: `port-${port.id}-large`,
          url: port.largePortionPhoto,
          title: `Sampel Porsi Besar (${port.largePortionWeightGrams}g)`,
          subtitle: `Pemorsian Pukul ${port.portioningTime || port.time}`,
          categoryId: 'gramasi_pemorsian',
          categoryLabel: CATEGORY_MAP.gramasi_pemorsian.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Pemorsian',
          date: port.date,
          time: port.portioningTime || port.time,
          officerName: port.officerName,
          notes: port.notes,
          fileSlug: sanitizeFilenameSlug(`pemorsian-porsi-besar-${port.date}`),
        });
      }

      const portFoods: Array<{ key: string; label: string; data: any }> = [
        { key: 'rice', label: 'Nasi / Karbohidrat', data: port.foodTemps?.rice },
        { key: 'animalProtein', label: 'Protein Hewani', data: port.foodTemps?.animalProtein },
        { key: 'plantProtein', label: 'Protein Nabati', data: port.foodTemps?.plantProtein },
        { key: 'vegetable', label: 'Sayuran', data: port.foodTemps?.vegetable },
        { key: 'fruit', label: 'Buah', data: port.foodTemps?.fruit },
      ];
      for (const pf of portFoods) {
        if (!pf.data) continue;
        const pSessions = [
          { suf: 's1', label: 'Suhu Pemorsian Sesi 1', url: pf.data.photoUrl, temp: pf.data.temp },
          { suf: 's2', label: 'Suhu Pemorsian Sesi 2', url: pf.data.session2PhotoUrl, temp: pf.data.session2Temp },
          { suf: 's3', label: 'Suhu Pemorsian Sesi 3', url: pf.data.session3PhotoUrl, temp: pf.data.session3Temp },
          { suf: 'k1', label: 'Porsi Kecil Sesi 1', url: pf.data.smallPortionSession1PhotoUrl, temp: pf.data.smallPortionSession1Temp },
          { suf: 'k2', label: 'Porsi Kecil Sesi 2', url: pf.data.smallPortionSession2PhotoUrl, temp: pf.data.smallPortionSession2Temp },
          { suf: 'k3', label: 'Porsi Kecil Sesi 3', url: pf.data.smallPortionSession3PhotoUrl, temp: pf.data.smallPortionSession3Temp },
        ];
        for (const ps of pSessions) {
          if (!isValidImageUrl(ps.url)) continue;
          items.push({
            id: `port-food-${port.id}-${pf.key}-${ps.suf}`,
            url: ps.url,
            title: `${pf.label} — ${ps.label}`,
            subtitle: `${typeof ps.temp === 'number' ? `Suhu ${ps.temp}°C` : 'Pemorsian'}`,
            categoryId: 'gramasi_pemorsian',
            categoryLabel: CATEGORY_MAP.gramasi_pemorsian.label,
            source: 'Tugas Divisi',
            divisionOrSubmenu: 'Divisi Pemorsian',
            date: port.date,
            time: port.portioningTime || port.time,
            officerName: port.officerName,
            notes: pf.data.notes || port.notes,
            fileSlug: sanitizeFilenameSlug(`pemorsian-${pf.label}-${ps.suf}-${port.date}`),
          });
        }
      }

      pushFacilityTemps(
        port.facilityTemps,
        port.date,
        port.time,
        port.officerName,
        'Divisi Pemorsian',
        `port-${port.id}`
      );
    }

    // 5. Divisi Distribusi (Pengiriman, Pengembalian Ompreng, Log BBM)
    for (const del of distributionDeliveries) {
      const delPhotos = [
        { suf: 'activity', label: 'Aktivitas Loading & Pengiriman', url: del.activityPhoto },
        { suf: 'organoleptic', label: 'Uji Organoleptik PIC Sekolah', url: del.picOrganolepticPhoto },
        { suf: 'handover', label: 'Serah Terima BAST Sekolah', url: del.handoverPhoto },
        { suf: 'location', label: 'Foto Lokasi Pengiriman', url: del.locationPhoto },
      ];
      for (const dp of delPhotos) {
        if (!isValidImageUrl(dp.url)) continue;
        items.push({
          id: `del-${del.id}-${dp.suf}`,
          url: dp.url,
          title: `${dp.label} — ${del.institutionName}`,
          subtitle: `${del.bastNumber} · ${del.totalPortions} Porsi · ${del.vehicleNumber}`,
          categoryId: 'distribusi_serah_terima',
          categoryLabel: CATEGORY_MAP.distribusi_serah_terima.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Distribusi',
          date: del.date,
          time: del.arrivalTime || del.departureTime,
          officerName: `${del.driverName} / PIC ${del.picName}`,
          notes: `${del.status}${del.notes ? ` · ${del.notes}` : ''}`,
          fileSlug: sanitizeFilenameSlug(`distribusi-${dp.suf}-${del.institutionName}-${del.date}`),
        });
      }
      if (del.customFields) {
        Object.entries(del.customFields).forEach(([cfKey, cfVal]) => {
          if (isValidImageUrl(cfVal)) {
            items.push({
              id: `del-cf-${del.id}-${cfKey}`,
              url: cfVal,
              title: `Lampiran Distribusi (${cfKey}) — ${del.institutionName}`,
              subtitle: `${del.bastNumber} · ${del.vehicleNumber}`,
              categoryId: 'distribusi_serah_terima',
              categoryLabel: CATEGORY_MAP.distribusi_serah_terima.label,
              source: 'Tugas Divisi',
              divisionOrSubmenu: 'Divisi Distribusi',
              date: del.date,
              time: del.arrivalTime || del.departureTime,
              officerName: del.driverName,
              notes: del.notes,
              fileSlug: sanitizeFilenameSlug(`distribusi-${cfKey}-${del.institutionName}-${del.date}`),
            });
          }
        });
      }
      pushFacilityTemps(
        del.facilityTemps,
        del.date,
        del.departureTime,
        del.driverName,
        'Divisi Distribusi',
        `del-${del.id}`
      );
    }

    for (const ret of omprengReturns) {
      const retPhotos = [
        { suf: 'activity', label: 'Penjemputan Ompreng Kembali', url: ret.activityPhoto },
        { suf: 'handover', label: 'Serah Terima Pengembalian Ompreng', url: ret.returnHandoverPhoto },
        { suf: 'location', label: 'Foto Lokasi Penjemputan Ompreng', url: ret.locationPhoto },
      ];
      for (const rp of retPhotos) {
        if (!isValidImageUrl(rp.url)) continue;
        items.push({
          id: `ret-${ret.id}-${rp.suf}`,
          url: rp.url,
          title: `${rp.label} — ${ret.institutionName}`,
          subtitle: `${ret.totalPortions} Ompreng · ${ret.conditionStatus} · ${ret.vehicleNumber}`,
          categoryId: 'distribusi_serah_terima',
          categoryLabel: CATEGORY_MAP.distribusi_serah_terima.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Distribusi',
          date: ret.date,
          time: ret.arrivalTime || ret.departureTime,
          officerName: `${ret.driverName} / ${ret.receivedByOfficer}`,
          notes: ret.notes,
          fileSlug: sanitizeFilenameSlug(`pengembalian-ompreng-${rp.suf}-${ret.institutionName}-${ret.date}`),
        });
      }
    }

    for (const fuel of fuelLogs) {
      const fuelPhotos = [
        { suf: 'activity', label: 'Foto Pengisian BBM & Odometer', url: fuel.activityPhoto },
        { suf: 'receipt', label: 'Foto Struk / Nota BBM', url: fuel.receiptPhoto },
      ];
      for (const fp of fuelPhotos) {
        if (!isValidImageUrl(fp.url)) continue;
        items.push({
          id: `fuel-${fuel.id}-${fp.suf}`,
          url: fp.url,
          title: `${fp.label} (${fuel.vehicleNumber})`,
          subtitle: `${fuel.fuelType} ${fuel.volumeLiters} L · ${fuel.gasStationName} · ${fuel.odometerKm} km`,
          categoryId: 'log_bbm',
          categoryLabel: CATEGORY_MAP.log_bbm.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Distribusi',
          date: fuel.date,
          time: fuel.time,
          officerName: fuel.driverName,
          notes: fuel.notes,
          fileSlug: sanitizeFilenameSlug(`bbm-${fuel.vehicleNumber}-${fp.suf}-${fuel.date}`),
        });
      }
    }

    // 6. Divisi Cuci Ompreng & Food Waste
    for (const waste of washingWasteRecords) {
      const wasteItems = [
        { key: 'rice', label: 'Sisa Nasi / Karbohidrat', data: waste.wasteRice },
        { key: 'animal', label: 'Sisa Protein Hewani', data: waste.wasteAnimalProtein },
        { key: 'plant', label: 'Sisa Protein Nabati', data: waste.wastePlantProtein },
        { key: 'veg', label: 'Sisa Sayuran', data: waste.wasteVegetable },
        { key: 'fruit', label: 'Sisa Buah', data: waste.wasteFruit },
      ];
      for (const wi of wasteItems) {
        if (!wi.data || !isValidImageUrl(wi.data.photoUrl)) continue;
        items.push({
          id: `waste-${waste.id}-${wi.key}`,
          url: wi.data.photoUrl,
          title: wi.label,
          subtitle: `Berat ${wi.data.weight} ${wi.data.unit} · Total Harian ${waste.totalWasteWeight} ${waste.unit}`,
          categoryId: 'food_waste',
          categoryLabel: CATEGORY_MAP.food_waste.label,
          source: 'Tugas Divisi',
          divisionOrSubmenu: 'Divisi Cuci Ompreng',
          date: waste.date,
          time: waste.time,
          officerName: waste.officerName,
          notes: waste.notes,
          fileSlug: sanitizeFilenameSlug(`food-waste-${wi.key}-${waste.date}`),
        });
      }
      if (waste.customFields) {
        Object.entries(waste.customFields).forEach(([cfKey, cfVal]) => {
          if (isValidImageUrl(cfVal)) {
            items.push({
              id: `waste-cf-${waste.id}-${cfKey}`,
              url: cfVal,
              title: `Sanitasi & Cuci Ompreng (${cfKey})`,
              subtitle: `Total Food Waste ${waste.totalWasteWeight} ${waste.unit}`,
              categoryId: 'food_waste',
              categoryLabel: CATEGORY_MAP.food_waste.label,
              source: 'Tugas Divisi',
              divisionOrSubmenu: 'Divisi Cuci Ompreng',
              date: waste.date,
              time: waste.time,
              officerName: waste.officerName,
              notes: waste.notes,
              fileSlug: sanitizeFilenameSlug(`cuci-ompreng-${cfKey}-${waste.date}`),
            });
          }
        });
      }
      pushFacilityTemps(
        waste.facilityTemps,
        waste.date,
        waste.time,
        waste.officerName,
        'Divisi Cuci Ompreng',
        `waste-${waste.id}`
      );
    }

    // Sort newest date first
    return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [
    qualityControlRecords,
    prepRecords,
    cookingRecords,
    portioningRecords,
    distributionDeliveries,
    omprengReturns,
    fuelLogs,
    washingWasteRecords,
    menuItems,
  ]);

  // Count per category
  const categoryCounts = useMemo(() => {
    const counts: Record<DocumentationCategoryId, number> = {
      quality_control: 0,
      bahan_rusak: 0,
      suhu_fasilitas: 0,
      pengolahan_masakan: 0,
      gramasi_pemorsian: 0,
      distribusi_serah_terima: 0,
      log_bbm: 0,
      food_waste: 0,
    };
    for (const p of allPhotos) {
      if (selectedSource !== 'ALL' && p.source !== selectedSource) continue;
      if (selectedDate && p.date !== selectedDate) continue;
      counts[p.categoryId] += 1;
    }
    return counts;
  }, [allPhotos, selectedSource, selectedDate]);

  const totalBySource = useMemo(() => {
    let divisi = 0;
    let qc = 0;
    for (const p of allPhotos) {
      if (p.source === 'Tugas Divisi') divisi += 1;
      else qc += 1;
    }
    return { divisi, qc, total: allPhotos.length };
  }, [allPhotos]);

  const filteredPhotos = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return allPhotos.filter(item => {
      if (selectedCategory !== 'ALL' && item.categoryId !== selectedCategory) return false;
      if (selectedSource !== 'ALL' && item.source !== selectedSource) return false;
      if (selectedDate && item.date !== selectedDate) return false;
      if (kw) {
        const haystack = `${item.title} ${item.subtitle} ${item.categoryLabel} ${item.divisionOrSubmenu} ${item.officerName} ${item.date} ${item.notes || ''}`.toLowerCase();
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });
  }, [allPhotos, selectedCategory, selectedSource, selectedDate, searchQuery]);

  const groupedSections = useMemo(() => {
    return CATEGORY_CONFIGS.map(cfg => ({
      config: cfg,
      photos: filteredPhotos.filter(p => p.categoryId === cfg.id),
    })).filter(group => group.photos.length > 0);
  }, [filteredPhotos]);

  const activeLightboxItem =
    lightboxIndex !== null && filteredPhotos[lightboxIndex] ? filteredPhotos[lightboxIndex] : null;

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex(prev =>
          prev === null ? null : Math.min(filteredPhotos.length - 1, prev + 1)
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex(prev => (prev === null ? null : Math.max(0, prev - 1)));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, filteredPhotos.length]);

  const handleDownloadJpg = useCallback(
    async (item: DocumentationPhotoItem, silentToast = false) => {
      const filename = `${item.fileSlug || 'dokumentasi-sppg'}.jpg`;
      setDownloadingId(item.id);
      try {
        const jpgBlob = await convertUrlToJpgBlob(item.url);
        triggerBlobDownload(jpgBlob, filename);
        if (!silentToast) {
          addToast('success', 'Foto Berhasil Diunduh (JPG)', `File ${filename} berhasil diunduh.`);
          void logAudit('EXPORT', 'documentation', `Download foto JPG: ${filename}`);
        }
      } catch {
        // Fallback direct download if remote host forbids CORS canvas conversion
        try {
          const a = document.createElement('a');
          a.href = item.url;
          a.download = filename;
          a.rel = 'noopener noreferrer';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          if (!silentToast) {
            addToast(
              'info',
              'Unduhan Dimulai',
              `Mengunduh ${filename}. Jika browser membatasi konversi lintas domain, simpan gambar secara langsung.`
            );
          }
        } catch {
          if (!silentToast) {
            addToast('error', 'Gagal Mengunduh Foto', 'Gambar tidak dapat dikonversi ke format JPG.');
          }
        }
      } finally {
        setDownloadingId(null);
      }
    },
    [addToast, logAudit]
  );

  const handleBatchDownloadJpg = async () => {
    if (filteredPhotos.length === 0 || isBatchDownloading) return;
    const targets = filteredPhotos.slice(0, 20);
    setIsBatchDownloading(true);
    let successCount = 0;
    try {
      for (const item of targets) {
        try {
          const jpgBlob = await convertUrlToJpgBlob(item.url);
          triggerBlobDownload(jpgBlob, `${item.fileSlug}.jpg`);
          successCount += 1;
        } catch {
          // continue remaining photos
        }
        await new Promise(resolve => setTimeout(resolve, 220));
      }
      addToast(
        'success',
        'Batch Download JPG Selesai',
        `${successCount} dari ${targets.length} foto berhasil diunduh dalam format .jpg.${
          filteredPhotos.length > 20 ? ' (Maksimal 20 foto per batch, gunakan filter kategori untuk sisa foto.)' : ''
        }`
      );
      void logAudit(
        'EXPORT',
        'documentation',
        `Batch download ${successCount} foto dokumentasi JPG`
      );
    } finally {
      setIsBatchDownloading(false);
    }
  };

  const renderPhotoCard = (item: DocumentationPhotoItem) => {
    const idx = filteredPhotos.findIndex(p => p.id === item.id);
    const catCfg = CATEGORY_MAP[item.categoryId];
    const isBroken = !!brokenImageIds[item.id];
    const isDownloading = downloadingId === item.id;

    return (
      <article
        key={item.id}
        className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between"
      >
        {/* Image Frame */}
        <div>
          <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
            {!isBroken ? (
              <img
                src={item.url}
                alt={item.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={() =>
                  setBrokenImageIds(prev => ({
                    ...prev,
                    [item.id]: true,
                  }))
                }
                onClick={() => idx >= 0 && setLightboxIndex(idx)}
                className="w-full h-full object-cover cursor-pointer transition-transform duration-300 group-hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500 p-4 text-center">
                <ImageOff className="w-7 h-7" />
                <span className="text-[11px] font-semibold">Pratinjau tidak tersedia</span>
              </div>
            )}

            {/* Quick Zoom Overlay Button */}
            {!isBroken && (
              <button
                type="button"
                onClick={() => idx >= 0 && setLightboxIndex(idx)}
                aria-label={`Perbesar foto ${item.title}`}
                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-slate-900/65 hover:bg-slate-900/85 text-white backdrop-blur-xs flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            )}

            <div className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold backdrop-blur-xs">
              JPG
            </div>
          </div>

          {/* Card Content */}
          <div className="p-3.5 space-y-2">
            <div className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${catCfg.accentText}`}>
              {catCfg.icon}
              <span>{item.categoryLabel}</span>
            </div>

            <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
              {item.title}
            </h4>

            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
              {item.subtitle}
            </p>

            <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {item.divisionOrSubmenu}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatIndonesianDate(item.date)}
                {item.time ? `, ${item.time}` : ''}
              </span>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
              <User className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{item.officerName}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => idx >= 0 && setLightboxIndex(idx)}
            className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Detail</span>
          </button>
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownloadJpg(item)}
            className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {isDownloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Download JPG</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Container */}
      <div className="rounded-[20px] bg-gradient-to-br from-[#0F1E4A] via-[#172C6B] to-[#1E3A8A] text-white border border-blue-800/70 shadow-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5 text-[#2DD4BF]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-200/90">
                <span className="font-bold tracking-wider text-[#2DD4BF]">ARSIP VISUAL OPERASIONAL</span>
                <span aria-hidden="true">·</span>
                <span>TUGAS DIVISI &amp; QUALITY CONTROL</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate">
                Dokumentasi Foto Operasional
              </h2>
              <p className="text-xs text-blue-100/80 truncate">
                Kumpulan foto terunggah dari 5 Divisi Dapur dan Sub Menu Quality Control (QC) dengan kategori jenis &amp; unduhan JPG
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigate && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('production')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Tugas Divisi</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('procurement')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Quality Control (QC)</span>
                </button>
              </>
            )}
            <button
              type="button"
              disabled={filteredPhotos.length === 0 || isBatchDownloading}
              onClick={handleBatchDownloadJpg}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBatchDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                Download JPG ({Math.min(filteredPhotos.length, 20)})
              </span>
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/15">
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
            <div className="text-[11px] font-semibold text-blue-100/80">Total Dokumentasi</div>
            <div className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {totalBySource.total} <span className="text-xs font-semibold text-blue-200">Foto</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
            <div className="text-[11px] font-semibold text-blue-100/80">Dari Tugas Divisi</div>
            <div className="text-2xl font-extrabold text-[#2DD4BF] tabular-nums mt-1">
              {totalBySource.divisi} <span className="text-xs font-semibold text-blue-200">Foto</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
            <div className="text-[11px] font-semibold text-blue-100/80">Dari Quality Control (QC)</div>
            <div className="text-2xl font-extrabold text-sky-300 tabular-nums mt-1">
              {totalBySource.qc} <span className="text-xs font-semibold text-blue-200">Foto</span>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
            <div className="text-[11px] font-semibold text-blue-100/80">Hasil Filter Aktif</div>
            <div className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {filteredPhotos.length}{' '}
              <span className="text-xs font-semibold text-blue-200">
                ({groupedSections.length} Jenis)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Category Navigation & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-4 space-y-3.5">
        {/* Category Tabs */}
        <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-[#1E3A8A] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span>Semua Jenis</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                selectedCategory === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
              }`}
            >
              {Object.values(categoryCounts).reduce((a, b) => a + b, 0)}
            </span>
          </button>

          {CATEGORY_CONFIGS.map(cfg => {
            const isActive = selectedCategory === cfg.id;
            const count = categoryCounts[cfg.id];
            return (
              <button
                key={cfg.id}
                type="button"
                onClick={() => setSelectedCategory(cfg.id)}
                className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#1E3A8A] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cfg.icon}
                <span>{cfg.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Source, Date & View Mode Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari nama item, bahan, PO, sekolah, atau petugas..."
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedSource}
                onChange={e => setSelectedSource(e.target.value as 'ALL' | DocumentationSource)}
                aria-label="Filter Sumber Foto"
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="ALL">Semua Sumber</option>
                <option value="Tugas Divisi">Tugas Divisi</option>
                <option value="Quality Control (QC)">Quality Control (QC)</option>
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                aria-label="Filter Tanggal"
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
              />
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="px-2 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Grouping Mode Toggle */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'grouped'
                  ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Per Kategori</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-[#1E3A8A] dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Semua Grid</span>
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredPhotos.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
            <Camera className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Belum Ada Foto Sesuai Filter
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Foto yang diunggah melalui form Tugas Divisi (Persiapan, Pengolahan, Pemorsian, Distribusi, Cuci Ompreng) maupun Sub Menu Quality Control (QC) akan otomatis terkumpul di sini.
          </p>
          {(selectedCategory !== 'ALL' || selectedSource !== 'ALL' || selectedDate || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                setSelectedSource('ALL');
                setSelectedDate('');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
            >
              Reset Semua Filter
            </button>
          )}
        </div>
      ) : viewMode === 'grouped' && selectedCategory === 'ALL' ? (
        <div className="space-y-6">
          {groupedSections.map(({ config, photos }) => (
            <section
              key={config.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl ${config.accentBg} ${config.accentText} flex items-center justify-center shrink-0`}
                  >
                    {config.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                        {config.label}
                      </h3>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        · {photos.length} Foto
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {config.description}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(config.id)}
                  className="text-xs font-bold text-[#1E3A8A] dark:text-sky-400 hover:underline self-start sm:self-center shrink-0 cursor-pointer"
                >
                  Fokus Kategori Ini →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {photos.map(item => renderPhotoCard(item))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredPhotos.map(item => renderPhotoCard(item))}
        </div>
      )}

      {/* Lightbox Detail Modal */}
      {activeLightboxItem && (
        <Modal
          isOpen={true}
          onClose={() => setLightboxIndex(null)}
          title={activeLightboxItem.title}
          subtitle={`${activeLightboxItem.categoryLabel} · ${activeLightboxItem.divisionOrSubmenu}`}
          maxWidth="2xl"
        >
          <div className="space-y-4">
            <div className="relative rounded-2xl bg-slate-950 overflow-hidden flex items-center justify-center min-h-[280px] max-h-[62vh]">
              {!brokenImageIds[activeLightboxItem.id] ? (
                <img
                  src={activeLightboxItem.url}
                  alt={activeLightboxItem.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[60vh] w-auto object-contain"
                />
              ) : (
                <div className="py-16 flex flex-col items-center gap-2 text-slate-400">
                  <ImageOff className="w-10 h-10" />
                  <span className="text-xs font-semibold">Gambar tidak dapat ditampilkan</span>
                </div>
              )}

              {lightboxIndex !== null && lightboxIndex > 0 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(lightboxIndex - 1)}
                  aria-label="Foto sebelumnya"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              {lightboxIndex !== null && lightboxIndex < filteredPhotos.length - 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(lightboxIndex + 1)}
                  aria-label="Foto berikutnya"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700">
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Sumber &amp; Jenis Foto</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {activeLightboxItem.source} — {activeLightboxItem.categoryLabel}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Tanggal &amp; Petugas</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {formatIndonesianDate(activeLightboxItem.date)}
                  {activeLightboxItem.time ? ` · ${activeLightboxItem.time}` : ''} · {activeLightboxItem.officerName}
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Rincian Dokumentasi</div>
                <div className="text-slate-700 dark:text-slate-200 mt-0.5 leading-relaxed">
                  {activeLightboxItem.subtitle}
                  {activeLightboxItem.notes ? ` — ${activeLightboxItem.notes}` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                Foto {(lightboxIndex ?? 0) + 1} dari {filteredPhotos.length} · Format unduhan: .jpg
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="min-h-[38px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={downloadingId === activeLightboxItem.id}
                  onClick={() => void handleDownloadJpg(activeLightboxItem)}
                  className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  {downloadingId === activeLightboxItem.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Download Foto (.JPG)</span>
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
