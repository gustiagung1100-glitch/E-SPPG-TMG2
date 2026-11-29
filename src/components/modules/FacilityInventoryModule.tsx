import React, { useMemo, useState } from 'react';
import { useApp } from '../../lib/store';
import { DataTable, Column } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PrintHeader } from '../common/PrintHeader';
import { NumericInput } from '../common/NumericInput';
import {
  exportTableToPDF,
  exportToExcel,
  formatIndonesianDate,
  formatNumber,
  triggerPrint,
} from '../../lib/exportUtils';
import {
  FACILITY_INVENTORY_CATEGORIES,
  FACILITY_INVENTORY_UNITS,
} from '../../lib/facilityInventoryData';
import { FacilityInventoryItem, ModuleKey } from '../../types';
import { toNonNegativeNumber } from '../../lib/numberUtils';
import {
  Wrench,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Boxes,
  Calendar,
  MapPin,
  FileSpreadsheet,
  Download,
  Printer,
  FileText,
  Layers,
  Camera,
  Upload,
  Eye,
  X,
} from 'lucide-react';
import { processFacilityImageUpload } from '../common/FacilityTempUploadSection';

interface FacilityInventoryModuleProps {
  onNavigate?: (module: ModuleKey) => void;
}

type ConditionFilter = 'ALL' | 'ISSUES' | 'GOOD_ONLY' | 'NEEDS_REPAIR' | 'TOTAL_DAMAGED';

interface FacilityFormState {
  code: string;
  name: string;
  category: string;
  location: string;
  unit: string;
  procurementDate: string;
  goodQuantity: number;
  needsRepairQuantity: number;
  totalDamagedQuantity: number;
  notes: string;
  photoUrl: string;
}

const getTodayIso = () => new Date().toISOString().slice(0, 10);

export const FacilityInventoryModule: React.FC<FacilityInventoryModuleProps> = ({ onNavigate }) => {
  const {
    facilityInventoryItems,
    addFacilityInventoryItem,
    updateFacilityInventoryItem,
    deleteFacilityInventoryItem,
    sppgConfig,
    hasPermission,
  } = useApp();

  const canCreate = hasPermission('facility_inventory', 'create');
  const canEdit = hasPermission('facility_inventory', 'edit');
  const canDelete = hasPermission('facility_inventory', 'delete');

  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [conditionFilter, setConditionFilter] = useState<ConditionFilter>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FacilityInventoryItem | null>(null);
  const [formError, setFormError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FacilityInventoryItem | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ title: string; url: string } | null>(null);

  const suggestNextCode = () => {
    const existingNums = facilityInventoryItems
      .map(item => {
        const m = /(\d+)$/.exec(item.code || '');
        return m ? Number(m[1]) : 0;
      })
      .filter(n => Number.isFinite(n));
    const maxNum = existingNums.length > 0 ? Math.max(...existingNums) : 0;
    return `INV-FAS-${String(maxNum + 1).padStart(3, '0')}`;
  };

  const [formState, setFormState] = useState<FacilityFormState>({
    code: suggestNextCode(),
    name: '',
    category: FACILITY_INVENTORY_CATEGORIES[0],
    location: 'Ruang Pengolahan Utama',
    unit: FACILITY_INVENTORY_UNITS[0],
    procurementDate: getTodayIso(),
    goodQuantity: 1,
    needsRepairQuantity: 0,
    totalDamagedQuantity: 0,
    notes: '',
    photoUrl: '',
  });

  // All available categories (preset + any custom categories from existing items)
  const categoryOptions = useMemo(() => {
    const set = new Set<string>(FACILITY_INVENTORY_CATEGORIES);
    facilityInventoryItems.forEach(item => {
      if (item.category?.trim()) set.add(item.category.trim());
    });
    return Array.from(set);
  }, [facilityInventoryItems]);

  // Aggregate KPI metrics across all facility inventory items
  const summaryStats = useMemo(() => {
    let totalUnits = 0;
    let totalGood = 0;
    let totalNeedsRepair = 0;
    let totalDamaged = 0;
    let itemsWithIssues = 0;
    let itemsWithRepair = 0;
    let itemsWithDamaged = 0;

    facilityInventoryItems.forEach(item => {
      const good = Math.max(0, Math.round(toNonNegativeNumber(item.goodQuantity)));
      const repair = Math.max(0, Math.round(toNonNegativeNumber(item.needsRepairQuantity)));
      const damaged = Math.max(0, Math.round(toNonNegativeNumber(item.totalDamagedQuantity)));
      const rowTotal = good + repair + damaged;

      totalUnits += rowTotal;
      totalGood += good;
      totalNeedsRepair += repair;
      totalDamaged += damaged;
      if (repair > 0 || damaged > 0) itemsWithIssues += 1;
      if (repair > 0) itemsWithRepair += 1;
      if (damaged > 0) itemsWithDamaged += 1;
    });

    const goodPercent = totalUnits > 0 ? Math.round((totalGood / totalUnits) * 100) : 100;

    return {
      totalJenis: facilityInventoryItems.length,
      totalUnits,
      totalGood,
      totalNeedsRepair,
      totalDamaged,
      goodPercent,
      itemsWithIssues,
      itemsWithRepair,
      itemsWithDamaged,
    };
  }, [facilityInventoryItems]);

  // Filtered dataset
  const filteredItems = useMemo(() => {
    return facilityInventoryItems.filter(item => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (conditionFilter === 'ISSUES') {
        return item.needsRepairQuantity > 0 || item.totalDamagedQuantity > 0;
      }
      if (conditionFilter === 'GOOD_ONLY') {
        return item.needsRepairQuantity === 0 && item.totalDamagedQuantity === 0 && item.goodQuantity > 0;
      }
      if (conditionFilter === 'NEEDS_REPAIR') {
        return item.needsRepairQuantity > 0;
      }
      if (conditionFilter === 'TOTAL_DAMAGED') {
        return item.totalDamagedQuantity > 0;
      }
      return true;
    });
  }, [facilityInventoryItems, categoryFilter, conditionFilter]);

  const openAddModal = () => {
    setEditingItem(null);
    setFormError('');
    setFormState({
      code: suggestNextCode(),
      name: '',
      category: FACILITY_INVENTORY_CATEGORIES[0],
      location: 'Ruang Pengolahan Utama',
      unit: FACILITY_INVENTORY_UNITS[0],
      procurementDate: getTodayIso(),
      goodQuantity: 1,
      needsRepairQuantity: 0,
      totalDamagedQuantity: 0,
      notes: '',
      photoUrl: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: FacilityInventoryItem) => {
    setEditingItem(item);
    setFormError('');
    setFormState({
      code: item.code,
      name: item.name,
      category: item.category,
      location: item.location,
      unit: item.unit,
      procurementDate: item.procurementDate || getTodayIso(),
      goodQuantity: Math.max(0, Math.round(toNonNegativeNumber(item.goodQuantity))),
      needsRepairQuantity: Math.max(0, Math.round(toNonNegativeNumber(item.needsRepairQuantity))),
      totalDamagedQuantity: Math.max(0, Math.round(toNonNegativeNumber(item.totalDamagedQuantity))),
      notes: item.notes || '',
      photoUrl: item.photoUrl || '',
    });
    setIsModalOpen(true);
  };

  const formTotalQuantity =
    Math.max(0, Math.round(toNonNegativeNumber(formState.goodQuantity))) +
    Math.max(0, Math.round(toNonNegativeNumber(formState.needsRepairQuantity))) +
    Math.max(0, Math.round(toNonNegativeNumber(formState.totalDamagedQuantity)));

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const codeTrimmed = formState.code.trim();
    const nameTrimmed = formState.name.trim();
    const locationTrimmed = formState.location.trim();
    const categoryTrimmed = formState.category.trim();
    const unitTrimmed = formState.unit.trim() || 'Unit';
    const procurementDateTrimmed = formState.procurementDate.trim();

    if (!codeTrimmed) {
      setFormError('Kode barang/fasilitas wajib diisi.');
      return;
    }
    if (!nameTrimmed) {
      setFormError('Nama barang / fasilitas wajib diisi.');
      return;
    }
    if (!procurementDateTrimmed || !/^\d{4}-\d{2}-\d{2}$/.test(procurementDateTrimmed)) {
      setFormError('Waktu pengadaan wajib diisi dengan tanggal yang valid.');
      return;
    }

    const goodQty = Math.max(0, Math.round(toNonNegativeNumber(formState.goodQuantity)));
    const repairQty = Math.max(0, Math.round(toNonNegativeNumber(formState.needsRepairQuantity)));
    const damagedQty = Math.max(0, Math.round(toNonNegativeNumber(formState.totalDamagedQuantity)));
    const totalQty = goodQty + repairQty + damagedQty;

    if (totalQty <= 0) {
      setFormError(
        'Jumlah total barang minimal 1 (total penjumlahan Berfungsi Baik + Perlu Perbaikan + Rusak Total).'
      );
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        code: codeTrimmed,
        name: nameTrimmed,
        category: categoryTrimmed || 'Peralatan Masak & Dapur',
        location: locationTrimmed || 'SPPG Temenggungan 2',
        unit: unitTrimmed,
        procurementDate: procurementDateTrimmed,
        totalQuantity: totalQty,
        goodQuantity: goodQty,
        needsRepairQuantity: repairQty,
        totalDamagedQuantity: damagedQty,
        notes: formState.notes.trim(),
        photoUrl: formState.photoUrl.trim(),
      };

      const res = editingItem
        ? await updateFacilityInventoryItem(editingItem.id, payload)
        : await addFacilityInventoryItem(payload);

      if (!res.ok) {
        setFormError(res.error || 'Gagal menyimpan data inventaris.');
        return;
      }

      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteFacilityInventoryItem(deleteTarget.id);
    setDeleteTarget(null);
  };

  const handleOpenFacilityRequestLetter = () => {
    try {
      sessionStorage.setItem('sppg_reports_target_key', 'permohonan_fasilitas');
    } catch {
      // ignore storage errors
    }
    if (onNavigate) {
      onNavigate('reports');
    }
  };

  const handleExportExcel = () => {
    const rows = filteredItems.map((item, idx) => ({
      No: idx + 1,
      'Kode Barang': item.code,
      'Nama Barang & Fasilitas': item.name,
      Kategori: item.category,
      Lokasi: item.location,
      'Waktu Pengadaan': item.procurementDate,
      Satuan: item.unit,
      'Jumlah Total': item.totalQuantity,
      'Berfungsi Baik': item.goodQuantity,
      'Perlu Perbaikan': item.needsRepairQuantity,
      'Rusak Total': item.totalDamagedQuantity,
      Catatan: item.notes || '-',
    }));
    exportToExcel(rows, 'Inventaris_Fasilitas_SPPG', 'Inventaris Fasilitas');
  };

  const handleExportPDF = async () => {
    await exportTableToPDF({
      title: 'LAPORAN DATA INVENTARIS BARANG & FASILITAS SPPG',
      subtitle: 'Rekapitulasi Aset Operasional, Waktu Pengadaan, dan Status Kelayakan Kondisi',
      orientation: 'landscape',
      fileName: 'Laporan_Inventaris_Fasilitas_SPPG',
      sppgConfig,
      metaFields: [
        { label: 'Total Jenis Aset', value: `${summaryStats.totalJenis} Item` },
        { label: 'Total Unit', value: `${formatNumber(summaryStats.totalUnits)} Unit` },
        { label: 'Berfungsi Baik', value: `${formatNumber(summaryStats.totalGood)}` },
        { label: 'Perlu Perbaikan', value: `${formatNumber(summaryStats.totalNeedsRepair)}` },
        { label: 'Rusak Total', value: `${formatNumber(summaryStats.totalDamaged)}` },
      ],
      headers: [
        'No',
        'Kode',
        'Nama Barang & Fasilitas',
        'Kategori',
        'Lokasi',
        'Waktu Pengadaan',
        'Jumlah',
        'Berfungsi Baik',
        'Perlu Perbaikan',
        'Rusak Total',
      ],
      rows: filteredItems.map((item, idx) => [
        idx + 1,
        item.code,
        item.name,
        item.category,
        item.location,
        item.procurementDate,
        `${formatNumber(item.totalQuantity)} ${item.unit}`,
        formatNumber(item.goodQuantity),
        formatNumber(item.needsRepairQuantity),
        formatNumber(item.totalDamagedQuantity),
      ]),
      notes: `Ringkasan kondisi: ${formatNumber(summaryStats.totalGood)} berfungsi baik (${summaryStats.goodPercent}%), ${formatNumber(summaryStats.totalNeedsRepair)} perlu perbaikan, dan ${formatNumber(summaryStats.totalDamaged)} rusak total.`,
    });
  };

  const columns: Column<FacilityInventoryItem>[] = [
    {
      key: 'code',
      header: 'Kode & Kategori',
      render: row => (
        <div className="space-y-1 min-w-[140px]">
          <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            {row.code}
          </span>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight">
            {row.category}
          </div>
        </div>
      ),
    },
    {
      key: 'name',
      header: 'Nama Barang & Fasilitas',
      render: row => (
        <div className="space-y-1 min-w-[220px] max-w-xs">
          <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-[13px] leading-snug">
            {row.name}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <MapPin className="w-3 h-3 shrink-0 text-blue-600 dark:text-sky-400" />
            <span className="truncate">{row.location || '-'}</span>
          </div>
          {row.notes && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-2">
              {row.notes}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'procurementDate',
      header: 'Waktu Pengadaan',
      align: 'center',
      render: row => (
        <div className="inline-flex flex-col items-center gap-0.5 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            {row.procurementDate || '-'}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {row.procurementDate ? formatIndonesianDate(row.procurementDate).split(',')[0] : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'totalQuantity',
      header: 'Jumlah Total',
      align: 'center',
      render: row => (
        <div className="inline-flex items-baseline gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/70">
          <span className="text-sm font-extrabold text-[#1E3A8A] dark:text-sky-300 tabular-nums">
            {formatNumber(row.totalQuantity)}
          </span>
          <span className="text-[11px] font-medium text-blue-700 dark:text-sky-400">
            {row.unit}
          </span>
        </div>
      ),
    },
    {
      key: 'goodQuantity',
      header: 'Berfungsi Baik',
      align: 'center',
      render: row => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums ${
            row.goodQuantity > 0
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {formatNumber(row.goodQuantity)}
        </span>
      ),
    },
    {
      key: 'needsRepairQuantity',
      header: 'Perlu Perbaikan',
      align: 'center',
      render: row => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums ${
            row.needsRepairQuantity > 0
              ? 'bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {formatNumber(row.needsRepairQuantity)}
        </span>
      ),
    },
    {
      key: 'totalDamagedQuantity',
      header: 'Rusak Total',
      align: 'center',
      render: row => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums ${
            row.totalDamagedQuantity > 0
              ? 'bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
          }`}
        >
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          {formatNumber(row.totalDamagedQuantity)}
        </span>
      ),
    },
    {
      key: 'conditionRatio',
      header: 'Ringkasan Kondisi',
      sortable: false,
      render: row => {
        const total = Math.max(1, row.totalQuantity);
        const goodPct = Math.round((row.goodQuantity / total) * 100);
        const repairPct = Math.round((row.needsRepairQuantity / total) * 100);
        const damagedPct = Math.max(0, 100 - goodPct - repairPct);
        const allGood = row.needsRepairQuantity === 0 && row.totalDamagedQuantity === 0;

        return (
          <div className="min-w-[130px] space-y-1.5">
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              {goodPct > 0 && (
                <div
                  className="bg-emerald-500 h-full"
                  style={{ width: `${goodPct}%` }}
                  title={`Berfungsi Baik: ${row.goodQuantity}`}
                />
              )}
              {repairPct > 0 && (
                <div
                  className="bg-amber-500 h-full"
                  style={{ width: `${repairPct}%` }}
                  title={`Perlu Perbaikan: ${row.needsRepairQuantity}`}
                />
              )}
              {damagedPct > 0 && (
                <div
                  className="bg-rose-500 h-full"
                  style={{ width: `${damagedPct}%` }}
                  title={`Rusak Total: ${row.totalDamagedQuantity}`}
                />
              )}
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span
                className={
                  allGood
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : row.totalDamagedQuantity > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }
              >
                {allGood
                  ? '100% Layak Pakai'
                  : `${goodPct}% Baik · ${row.needsRepairQuantity + row.totalDamagedQuantity} Bermasalah`}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'photoUrl',
      header: 'Dokumentasi',
      align: 'center',
      sortable: false,
      render: row => (
        <div className="flex items-center justify-center gap-1.5">
          {row.photoUrl ? (
            <button
              type="button"
              onClick={() => setPreviewPhoto({ title: `${row.code} — ${row.name}`, url: row.photoUrl! })}
              className="group relative inline-flex items-center justify-center rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
              title="Lihat foto dokumentasi barang"
            >
              <img
                src={row.photoUrl}
                alt={row.name}
                className="w-11 h-9 object-cover group-hover:scale-105 transition"
              />
              <span className="absolute inset-0 bg-slate-900/35 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                <Eye className="w-3.5 h-3.5" />
              </span>
            </button>
          ) : canEdit ? (
            <label
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold cursor-pointer transition"
              title="Unggah foto dokumentasi barang/fasilitas"
            >
              <Camera className="w-3 h-3" />
              <span>Foto</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e =>
                  processFacilityImageUpload(
                    e,
                    url => {
                      void updateFacilityInventoryItem(row.id, { photoUrl: url });
                    },
                    errMsg => setFormError(errMsg)
                  )
                }
              />
            </label>
          ) : (
            <span className="text-[10px] text-slate-400">-</span>
          )}
        </div>
      ),
    },
    ...(canEdit || canDelete
      ? [
          {
            key: 'actions',
            header: 'Aksi',
            align: 'center' as const,
            sortable: false,
            className: 'print:hidden',
            render: (row: FacilityInventoryItem) => (
              <div className="inline-flex items-center justify-center gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEditModal(row)}
                    className="p-1.5 rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/70 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800/70 dark:hover:bg-blue-900/60 transition cursor-pointer"
                    title="Ubah data & kondisi barang"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row)}
                    className="p-1.5 rounded-lg text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70 dark:hover:bg-rose-900/60 transition cursor-pointer"
                    title="Hapus barang/fasilitas"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="hidden print:block">
        <PrintHeader
          title="Laporan Inventaris Barang & Fasilitas SPPG"
          subtitle="Pendataan Aset Operasional, Waktu Pengadaan, dan Kondisi Kelayakan"
        />
      </div>

      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-sky-400">
              <Wrench className="w-3.5 h-3.5" />
              <span>Manajemen Aset &amp; Sarana Prasarana SPPG</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Inventaris Barang &amp; Fasilitas Operasional
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Pendataan jumlah barang dan fasilitas, waktu pengadaan, serta pemantauan kondisi{' '}
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Berfungsi Baik</span>,{' '}
              <span className="font-semibold text-amber-700 dark:text-amber-400">Perlu Perbaikan</span>, dan{' '}
              <span className="font-semibold text-rose-700 dark:text-rose-400">Rusak Total</span> secara terstruktur.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigate && (
              <button
                type="button"
                onClick={handleOpenFacilityRequestLetter}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 dark:hover:bg-amber-900/50 transition cursor-pointer"
                title="Buat Surat Permohonan Perbaikan/Penambahan Fasilitas berdasarkan data inventaris"
              >
                <FileText className="w-4 h-4" />
                <span>Ajukan Perbaikan / Penambahan</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#1E3A8A] hover:bg-blue-900 text-white shadow-sm transition active:scale-[0.99] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Barang / Fasilitas</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Jenis Barang
            </span>
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatNumber(summaryStats.totalJenis)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {summaryStats.itemsWithIssues} jenis perlu atensi
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-blue-200/80 dark:border-blue-900/60 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-sky-400">
              Jumlah Total Unit
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-sky-400 flex items-center justify-center">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E3A8A] dark:text-sky-300 tabular-nums">
            {formatNumber(summaryStats.totalUnits)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Akumulasi seluruh sarana aktif
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Berfungsi Baik
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {formatNumber(summaryStats.totalGood)}
            </span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              ({summaryStats.goodPercent}%)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Siap &amp; layak operasional harian
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-amber-200/80 dark:border-amber-900/60 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Perlu Perbaikan
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
            {formatNumber(summaryStats.totalNeedsRepair)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Pada {summaryStats.itemsWithRepair} jenis barang/fasilitas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-rose-200/80 dark:border-rose-900/60 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Rusak Total
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-rose-700 dark:text-rose-300 tabular-nums">
            {formatNumber(summaryStats.totalDamaged)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Pada {summaryStats.itemsWithDamaged} jenis (butuh penggantian)
          </p>
        </div>
      </div>

      {/* Main Inventory Table */}
      <DataTable
        data={filteredItems}
        columns={columns}
        keyExtractor={item => item.id}
        title="Daftar Inventaris Barang & Fasilitas"
        subtitle={`Menampilkan ${filteredItems.length} dari ${facilityInventoryItems.length} jenis barang & fasilitas SPPG`}
        searchPlaceholder="Cari kode, nama barang/fasilitas, lokasi, atau catatan..."
        searchKeys={['code', 'name', 'category', 'location', 'procurementDate', 'notes']}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        onPrint={() =>
          triggerPrint({
            title: 'Daftar Inventaris Barang dan Fasilitas SPPG',
            fileName: 'Cetak_Inventaris_Fasilitas_SPPG',
            orientation: 'landscape',
          })
        }
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              aria-label="Filter kategori inventaris"
              className="h-10 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">Semua Kategori</option>
              {categoryOptions.map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={conditionFilter}
              onChange={e => setConditionFilter(e.target.value as ConditionFilter)}
              aria-label="Filter kondisi barang"
              className="h-10 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="ALL">Semua Kondisi</option>
              <option value="ISSUES">Butuh Perhatian (Perbaikan / Rusak)</option>
              <option value="GOOD_ONLY">100% Berfungsi Baik</option>
              <option value="NEEDS_REPAIR">Ada Perlu Perbaikan</option>
              <option value="TOTAL_DAMAGED">Ada Rusak Total</option>
            </select>
          </div>
        }
      />

      {/* Quick Export Footnote for Print / Report Context */}
      <div className="hidden print:flex items-center justify-between text-[11px] text-slate-700 pt-2 border-t border-slate-300">
        <span>
          Total: {formatNumber(summaryStats.totalUnits)} Unit ({formatNumber(summaryStats.totalGood)} Baik ·{' '}
          {formatNumber(summaryStats.totalNeedsRepair)} Perlu Perbaikan ·{' '}
          {formatNumber(summaryStats.totalDamaged)} Rusak Total)
        </span>
        <span>Dicetak dari E-SPPG TMG2</span>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => !isSaving && setIsModalOpen(false)}
        title={editingItem ? 'Edit Barang & Fasilitas Inventaris' : 'Tambah Barang / Fasilitas Baru'}
        subtitle="Lengkapi identitas barang, waktu pengadaan, serta rincian jumlah kondisi fisik saat ini."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kode Inventaris <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formState.code}
                onChange={e => setFormState(prev => ({ ...prev, code: e.target.value }))}
                placeholder="INV-FAS-011"
                required
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Nama Barang / Fasilitas <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formState.name}
                onChange={e => setFormState(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Contoh: Kompor Gas Industri 2 Tungku / Exhaust Fan Dapur"
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kategori
              </label>
              <select
                value={formState.category}
                onChange={e => setFormState(prev => ({ ...prev, category: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                {categoryOptions.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Lokasi Penempatan
              </label>
              <input
                type="text"
                value={formState.location}
                onChange={e => setFormState(prev => ({ ...prev, location: e.target.value }))}
                placeholder="Contoh: Ruang Pengolahan Utama"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Waktu Pengadaan <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={formState.procurementDate}
                onChange={e => setFormState(prev => ({ ...prev, procurementDate: e.target.value }))}
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Condition Breakdown Section */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wide">
                  Rincian Jumlah &amp; Kondisi Barang
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Jumlah total otomatis dihitung dari penjumlahan 3 status kondisi di bawah ini.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold shadow-xs shrink-0">
                <span>Jumlah Total:</span>
                <span className="text-sm tabular-nums">{formatNumber(formTotalQuantity)}</span>
                <span className="font-normal opacity-90">{formState.unit}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                  Berfungsi Baik
                </label>
                <NumericInput
                  value={formState.goodQuantity}
                  min={0}
                  onValueChange={val =>
                    setFormState(prev => ({ ...prev, goodQuantity: Math.max(0, Math.round(val)) }))
                  }
                  className="w-full px-3 py-2 text-xs font-bold rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1">
                  Perlu Perbaikan
                </label>
                <NumericInput
                  value={formState.needsRepairQuantity}
                  min={0}
                  onValueChange={val =>
                    setFormState(prev => ({
                      ...prev,
                      needsRepairQuantity: Math.max(0, Math.round(val)),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-bold rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-rose-700 dark:text-rose-400 mb-1">
                  Rusak Total
                </label>
                <NumericInput
                  value={formState.totalDamagedQuantity}
                  min={0}
                  onValueChange={val =>
                    setFormState(prev => ({
                      ...prev,
                      totalDamagedQuantity: Math.max(0, Math.round(val)),
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-bold rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-300 focus:outline-hidden focus:ring-2 focus:ring-rose-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Satuan
                </label>
                <select
                  value={formState.unit}
                  onChange={e => setFormState(prev => ({ ...prev, unit: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20"
                >
                  {FACILITY_INVENTORY_UNITS.map(u => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Catatan Kondisi / Spesifikasi (Opsional)
            </label>
            <textarea
              rows={2}
              value={formState.notes}
              onChange={e => setFormState(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Contoh: 1 unit perlu penggantian selang regulator, kondisi lainnya berfungsi optimal."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Foto Dokumentasi Barang / Fasilitas */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-blue-700 dark:text-sky-400" />
                  <span>Foto Dokumentasi Kondisi Barang / Fasilitas (Opsional)</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Foto akan otomatis tampil di kolom dokumentasi Surat Permohonan Perbaikan/Penambahan Fasilitas.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{formState.photoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e =>
                      processFacilityImageUpload(
                        e,
                        url => setFormState(prev => ({ ...prev, photoUrl: url })),
                        errMsg => setFormError(errMsg)
                      )
                    }
                  />
                </label>
                {formState.photoUrl && (
                  <button
                    type="button"
                    onClick={() => setFormState(prev => ({ ...prev, photoUrl: '' }))}
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                    title="Hapus Foto"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {formState.photoUrl && (
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={formState.photoUrl}
                  alt="Pratinjau foto barang"
                  onClick={() =>
                    setPreviewPhoto({
                      title: formState.name || 'Foto Dokumentasi Barang',
                      url: formState.photoUrl,
                    })
                  }
                  className="w-24 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                  Foto siap disimpan &amp; ditautkan ke laporan surat permohonan.
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#1E3A8A] hover:bg-blue-900 text-white shadow-sm disabled:opacity-60 transition cursor-pointer"
            >
              {isSaving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Barang'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal
        isOpen={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        title={previewPhoto?.title || 'Dokumentasi Foto Barang & Fasilitas'}
        maxWidth="lg"
      >
        {previewPhoto && (
          <div className="space-y-3 text-center">
            <img
              src={previewPhoto.url}
              alt={previewPhoto.title}
              className="w-full max-h-[65vh] object-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 mx-auto"
            />
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Barang / Fasilitas Inventaris?"
        message={
          deleteTarget
            ? `Apakah Anda yakin ingin menghapus "${deleteTarget.name}" (${deleteTarget.code}) beserta catatan kondisinya? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        isDestructive
      />
    </div>
  );
};
