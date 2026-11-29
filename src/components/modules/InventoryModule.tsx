import React, { useState, useMemo } from 'react';
import { useApp } from '../../lib/store';
import { DataTable, Column } from '../common/DataTable';
import { EmptyState } from '../common/EmptyState';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { NumericInput } from '../common/NumericInput';
import {
  exportTableToPDF,
  exportToExcel,
  formatRupiah,
  formatNumber,
  triggerPrint,
  formatIndonesianDate,
} from '../../lib/exportUtils';
import { toNonNegativeNumber } from '../../lib/numberUtils';
import {
  InventoryItem,
  StockMutation,
  StockOpnameRecord,
  StockBatch,
  MutationType,
  DynamicFormId,
} from '../../types';
import {
  DynamicFormEditToggleBar,
  DynamicFormBuilderPanel,
  DynamicFormRenderer,
  validateDynamicFormFields,
} from '../common/DynamicFormBuilder';
import {
  appendDynamicExcelFields,
  appendDynamicExportColumns,
  buildDynamicTableColumns,
  getInitialCustomFieldValues,
} from '../../lib/dynamicFormSchemas';
import {
  Boxes,
  Plus,
  Edit,
  Trash2,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  Warehouse,
  CheckCircle,
  Package,
  Calendar,
  Clock,
  Printer,
  FileSpreadsheet,
  Search,
  ArrowRightLeft,
  RotateCcw,
  ClipboardList,
  History,
  TrendingDown,
  TrendingUp,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileText,
  BadgeAlert,
  Layers,
  Sparkles,
  Info,
  Scale,
  DollarSign,
  UserCheck,
  Check,
  Camera,
  Upload,
  Eye,
  X,
  Calculator,
  Link2,
} from 'lucide-react';
import { RefreshCw } from 'lucide-react';
import { processFacilityImageUpload } from '../common/FacilityTempUploadSection';
import { defaultFoodCompositions } from '../../lib/plogData';
import {
  buildMasterUnitSelectOptions,
  resolveAutoUnitForItem,
} from '../../lib/unitResolver';

type InventoryTab =
  | 'stok_gudang'
  | 'mutasi_barang'
  | 'kartu_stok'
  | 'stok_opname'
  | 'rekap_penggunaan';

export const InventoryModule: React.FC = () => {
  const {
    inventory: items,
    stockMutations: mutations,
    stockOpnames: opnameList,
    menuItems,
    institutions,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    addStockMutation,
    updateStockMutation,
    recordStockOpname,
    masterSuppliers,
    masterUnits,
    materialConversions,
    masterBahan,
    currentUser,
    hasPermission,
    sppgConfig,
    addToast,
    syncInventoryFromQualityControl,
    qualityControlRecords,
    dynamicFormSchemas,
  } = useApp();

  // Dynamic Form Builder States
  const [isEditingInvSchema, setIsEditingInvSchema] = useState(false);
  const [builderInvFormId, setBuilderInvFormId] = useState<DynamicFormId>('inventory_item_form');
  const [isModalItemSchemaEdit, setIsModalItemSchemaEdit] = useState(false);
  const [isModalMutSchemaEdit, setIsModalMutSchemaEdit] = useState(false);

  // Active Sub-Tab
  const [activeTab, setActiveTab] = useState<InventoryTab>('stok_gudang');

  React.useEffect(() => {
    const labels: Record<InventoryTab, string> = {
      stok_gudang: '1. Inventaris Stok & FEFO',
      mutasi_barang: '2. Riwayat Mutasi (Masuk, Keluar, Retur)',
      kartu_stok: '3. Buku Kartu Stok (Stock Card)',
      stok_opname: '4. Stok Opname (Fisik vs Sistem)',
      rekap_penggunaan: '5. Rekap Penggunaan Bahan MBG',
    };
    window.dispatchEvent(
      new CustomEvent('sppg-subtab-change', {
        detail: { module: 'inventory', title: labels[activeTab] },
      })
    );
  }, [activeTab]);

  // Selected Item for Stock Card Ledger
  const [selectedStockCardItemId, setSelectedStockCardItemId] = useState<string>(items[0]?.id || 'inv-1');

  // Filter States for Inventory Tab
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStockStatus, setFilterStockStatus] = useState<'ALL' | 'CRITICAL' | 'SAFE'>('ALL');

  // Filter Mutation Type
  const [filterMutationType, setFilterMutationType] = useState<string>('ALL');

  // Modal: Create / Edit Inventory Item
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemFormData, setItemFormData] = useState<Omit<InventoryItem, 'id'>>({
    code: 'BHK-011',
    name: '',
    category: 'Bahan Segar',
    initialStock: 100,
    currentStock: 100,
    minimumStock: 50,
    unit: 'kg',
    pricePerUnit: 25000,
    storageLocation: 'Cold Storage 1',
    supplierName: masterSuppliers[0]?.name || 'Supplier Mitra',
    lastRestocked: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10),
    qualityStatus: 'Baik',
    customFields: {},
  });
  const [isItemUnitManual, setIsItemUnitManual] = useState(false);

  const unitOptions = useMemo(
    () =>
      buildMasterUnitSelectOptions({
        masterUnits,
        materialConversions,
        extraUnits: [...items.map(i => i.unit), itemFormData.unit],
      }),
    [masterUnits, materialConversions, items, itemFormData.unit]
  );

  // Modal: Quick Transaction (Barang Keluar / Retur Keluar — Barang Masuk otomatis dari QC)
  const [isMutationModalOpen, setIsMutationModalOpen] = useState(false);
  const [mutationForm, setMutationForm] = useState({
    itemId: items[0]?.id || 'inv-1',
    type: 'Barang Keluar' as MutationType,
    orderedQuantity: 50,
    quantity: 30,
    referenceNumber: `OUT-PRD-26110${mutations.length + 1}`,
    batchNumber: `BATCH-261108-${Math.floor(Math.random() * 80) + 10}`,
    expiryDate: new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10),
    supplierName: masterSuppliers[0]?.name || 'Koperasi Pasar Krejengan',
    recipientOrDepartment: 'Div. Pengolahan / Dapur Utama',
    photoUrl: '',
    notes: 'Pengeluaran bahan pangan untuk produksi dapur SPPG',
    operatorName: currentUser.name,
    customFields: {} as Record<string, any>,
  });
  const [viewMutationPhotoUrl, setViewMutationPhotoUrl] = useState<string | null>(null);

  // Modal: Stok Opname
  const [isOpnameModalOpen, setIsOpnameModalOpen] = useState(false);
  const [opnameForm, setOpnameForm] = useState({
    itemId: items[0]?.id || 'inv-1',
    physicalStock: 100,
    reason: 'Penghitungan fisik berkala mingguan.',
    inspectorName: currentUser.name,
  });

  // Delete Item Confirmation
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);

  // ---------------------------------------------------------------------------
  // COMPUTED VALUES & KPI SUMMARY
  // ---------------------------------------------------------------------------
  // Selected Item for Stock Card
  const selectedStockCardItem = useMemo(() => {
    return items.find(i => i.id === selectedStockCardItemId) || items[0];
  }, [items, selectedStockCardItemId]);

  // Mutations filtered for the selected Stock Card
  const stockCardMutations = useMemo(() => {
    return mutations
      .filter(m => m.itemId === selectedStockCardItemId)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [mutations, selectedStockCardItemId]);

  // Filtered Inventory List
  const filteredInventory = useMemo(() => {
    return items.filter(item => {
      const matchCat = filterCategory === 'ALL' || item.category === filterCategory;
      const isCritical = item.currentStock <= item.minimumStock;
      const matchStatus =
        filterStockStatus === 'ALL'
          ? true
          : filterStockStatus === 'CRITICAL'
          ? isCritical
          : !isCritical;
      return matchCat && matchStatus;
    });
  }, [items, filterCategory, filterStockStatus]);

  // Filtered Mutations List
  const filteredMutations = useMemo(() => {
    if (filterMutationType === 'ALL') return mutations;
    return mutations.filter(m => m.type === filterMutationType);
  }, [mutations, filterMutationType]);

  // Overall KPI Metrics
  const kpiData = useMemo(() => {
    const totalItems = items.length;
    const criticalItems = items.filter(i => i.currentStock <= i.minimumStock);
    const criticalCount = criticalItems.length;

    // Total valuation
    const totalValuation = items.reduce((acc, i) => acc + i.currentStock * i.pricePerUnit, 0);

    // Items with expiry within 5 days (FEFO alerts)
    const now = new Date().getTime();
    const expiringSoonItems = items.filter(i => {
      const exp = new Date(i.expiryDate).getTime();
      const diffDays = (exp - now) / (1000 * 3600 * 24);
      return diffDays >= 0 && diffDays <= 5;
    });

    return {
      totalItems,
      criticalCount,
      criticalItems,
      totalValuation,
      expiringSoonItems,
    };
  }, [items]);

  // Selected item in mutation form
  const selectedItemForMutation = useMemo(() => {
    return items.find(i => i.id === mutationForm.itemId) || items[0];
  }, [items, mutationForm.itemId]);

  // Selected item in opname form
  const selectedItemForOpname = useMemo(() => {
    return items.find(i => i.id === opnameForm.itemId) || items[0];
  }, [items, opnameForm.itemId]);

  // ---------------------------------------------------------------------------
  // HANDLERS: ITEM CRUD
  // ---------------------------------------------------------------------------
  const handleOpenCreateItem = () => {
    setEditingItem(null);
    setIsItemUnitManual(false);
    setItemFormData({
      code: `BHK-0${items.length + 1}`,
      name: '',
      category: 'Bahan Segar',
      initialStock: 100,
      currentStock: 100,
      minimumStock: 40,
      unit: masterUnits[0]?.code || 'kg',
      pricePerUnit: 25000,
      storageLocation: 'Chiller Dapur',
      supplierName: masterSuppliers[0]?.name || 'Koperasi Pasar Krejengan',
      lastRestocked: new Date().toISOString().slice(0, 10),
      expiryDate: new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10),
      qualityStatus: 'Baik',
      customFields: getInitialCustomFieldValues(dynamicFormSchemas.inventory_item_form),
    });
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setIsItemUnitManual(false);
    setItemFormData({
      ...item,
      customFields: getInitialCustomFieldValues(dynamicFormSchemas.inventory_item_form, item.customFields),
    });
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateDynamicFormFields(dynamicFormSchemas.inventory_item_form, {
      ...itemFormData,
      ...(itemFormData.customFields || {}),
    });
    if (validationErr) {
      addToast('error', 'Validasi Form Item', validationErr);
      return;
    }
    if (editingItem) {
      await updateInventoryItem(editingItem.id, {
        ...itemFormData,
        initialStock: Number(itemFormData.initialStock),
        currentStock: Number(itemFormData.currentStock),
        minimumStock: Number(itemFormData.minimumStock),
        pricePerUnit: Number(itemFormData.pricePerUnit),
        customFields: itemFormData.customFields || {},
      });
    } else {
      const stockVal = Number(itemFormData.currentStock);
      await addInventoryItem({
        ...itemFormData,
        initialStock: stockVal,
        currentStock: stockVal,
        minimumStock: Number(itemFormData.minimumStock),
        pricePerUnit: Number(itemFormData.pricePerUnit),
        customFields: itemFormData.customFields || {},
      });
    }
    setIsItemModalOpen(false);
  };

  const handleDeleteItem = async (id: string) => {
    await deleteInventoryItem(id);
    setDeleteItemId(null);
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: MUTASI BARANG (BARANG KELUAR / RETUR — BARANG MASUK OTOMATIS DARI QC)
  // ---------------------------------------------------------------------------
  const handleOpenQuickMutation = (
    item: InventoryItem,
    type: MutationType = 'Barang Keluar'
  ) => {
    const safeType: MutationType = type === 'Barang Masuk' ? 'Barang Keluar' : type;
    setMutationForm({
      itemId: item.id,
      type: safeType,
      orderedQuantity: 0,
      quantity: safeType === 'Barang Keluar' ? Math.min(item.currentStock, 30) : Math.min(item.currentStock, 10),
      referenceNumber:
        safeType === 'Barang Keluar'
          ? `OUT-PRD-26110${mutations.length + 1}`
          : `RET-SUP-26110${mutations.length + 1}`,
      batchNumber: `BATCH-${item.code.slice(-3)}-${Date.now().toString().slice(-4)}`,
      expiryDate: new Date(Date.now() + 86400000 * 8).toISOString().slice(0, 10),
      supplierName: item.supplierName,
      recipientOrDepartment: safeType === 'Barang Keluar' ? 'Div. Pengolahan' : item.supplierName,
      photoUrl: '',
      notes:
        safeType === 'Barang Keluar'
          ? 'Pengeluaran untuk produksi makan siang MBG'
          : 'Retur ke supplier karena bahan tidak sesuai standar mutu',
      operatorName: currentUser.name,
      customFields: getInitialCustomFieldValues(dynamicFormSchemas.inventory_mutation_form),
    });
    setIsMutationModalOpen(true);
  };

  const handleSaveMutation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForMutation) return;

    const mutErr = validateDynamicFormFields(
      dynamicFormSchemas.inventory_mutation_form,
      { ...mutationForm, ...(mutationForm.customFields || {}) },
      mutationForm.type !== 'Barang Masuk' ? ['orderedQuantity'] : []
    );
    if (mutErr) {
      addToast('error', 'Validasi Form Mutasi', mutErr);
      return;
    }

    const qty = toNonNegativeNumber(mutationForm.quantity, 0);
    if (qty <= 0) {
      addToast('error', 'Kuantitas Tidak Valid', 'Jumlah mutasi harus lebih besar dari 0.');
      return;
    }

    const isOutflow =
      mutationForm.type === 'Barang Keluar' || mutationForm.type === 'Retur Keluar';
    if (isOutflow && qty > selectedItemForMutation.currentStock) {
      addToast(
        'error',
        'Stok Tidak Cukup',
        `Kuantitas pengeluaran (${qty} ${selectedItemForMutation.unit}) melebihi stok tersedia (${selectedItemForMutation.currentStock} ${selectedItemForMutation.unit}).`
      );
      return;
    }

    const qtyIn = isOutflow ? 0 : qty;
    const qtyOut = isOutflow ? qty : 0;
    const orderedQty =
      mutationForm.type === 'Barang Masuk'
        ? toNonNegativeNumber(mutationForm.orderedQuantity, qty) || qty
        : undefined;
    const diffQty = orderedQty !== undefined ? qty - orderedQty : undefined;

    const created = await addStockMutation({
      itemId: selectedItemForMutation.id,
      itemCode: selectedItemForMutation.code,
      itemName: selectedItemForMutation.name,
      date: new Date().toISOString().slice(0, 10),
      type: mutationForm.type,
      referenceNumber: mutationForm.referenceNumber,
      batchNumber: mutationForm.batchNumber,
      expiryDate: mutationForm.expiryDate,
      supplierName:
        mutationForm.type === 'Barang Masuk' || mutationForm.type === 'Retur Keluar'
          ? mutationForm.supplierName
          : undefined,
      unit: selectedItemForMutation.unit,
      orderedQuantity: orderedQty,
      quantityIn: qtyIn,
      quantityOut: qtyOut,
      differenceQuantity: diffQty,
      unitPrice: selectedItemForMutation.pricePerUnit,
      totalPrice: qty * selectedItemForMutation.pricePerUnit,
      photoUrl: mutationForm.photoUrl || undefined,
      notes: mutationForm.notes,
      operatorName: mutationForm.operatorName,
      recipientOrDepartment: mutationForm.recipientOrDepartment,
      customFields: mutationForm.customFields || {},
    });

    if (created) {
      setIsMutationModalOpen(false);
    }
  };

  // ---------------------------------------------------------------------------
  // HANDLERS: STOK OPNAME
  // ---------------------------------------------------------------------------
  const handleOpenOpnameModal = (item?: InventoryItem) => {
    const targetItem = item || items[0];
    setOpnameForm({
      itemId: targetItem.id,
      physicalStock: targetItem.currentStock,
      reason: 'Penghitungan fisik mingguan timbangan gudang.',
      inspectorName: currentUser.name,
    });
    setIsOpnameModalOpen(true);
  };

  const handleSaveOpname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForOpname) return;

    const created = await recordStockOpname({
      itemId: selectedItemForOpname.id,
      physicalStock: toNonNegativeNumber(opnameForm.physicalStock, 0),
      reason: opnameForm.reason,
      inspectorName: opnameForm.inspectorName,
    });

    if (created) {
      setIsOpnameModalOpen(false);
    }
  };

  // ---------------------------------------------------------------------------
  // EXPORTS
  // ---------------------------------------------------------------------------
  const handleExportInventoryPDF = () => {
    const baseHeaders = ['Kode', 'Nama Bahan', 'Kategori', 'Stok Saat Ini', 'Batas Min', 'Harga Satuan', 'Total Nilai (Rp)', 'Status Stok', 'Kadaluarsa (FEFO)'];
    const baseRows = filteredInventory.map(i => [
      i.code,
      i.name,
      i.category,
      `${formatNumber(i.currentStock)} ${i.unit}`,
      `${formatNumber(i.minimumStock)} ${i.unit}`,
      formatRupiah(i.pricePerUnit),
      formatRupiah(i.currentStock * i.pricePerUnit),
      i.currentStock <= i.minimumStock ? 'KRITIS' : 'Aman',
      formatIndonesianDate(i.expiryDate),
    ]);
    const { headers, rows } = appendDynamicExportColumns(
      dynamicFormSchemas.inventory_item_form,
      baseHeaders,
      baseRows,
      filteredInventory
    );
    exportTableToPDF({
      title: 'Laporan Inventaris Stok Gudang & Metode FEFO',
      subtitle: 'Satuan Pelayanan Pemenuhan Gizi - SPPG Probolinggo Krejengan Temenggungan 2',
      headers,
      rows,
      fileName: 'Inventaris_Stok_Gudang_SPPG_TMG2',
      sppgConfig,
      signerName: sppgConfig.headOfSppg,
      signerRole: 'Kepala SPPG Temenggungan 2',
    });
  };

  const handleExportInventoryExcel = () => {
    const data = filteredInventory.map(i =>
      appendDynamicExcelFields(
        dynamicFormSchemas.inventory_item_form,
        {
          Kode: i.code,
          'Nama Bahan': i.name,
          Kategori: i.category,
          'Stok Saat Ini': i.currentStock,
          'Stok Minimum': i.minimumStock,
          Satuan: i.unit,
          'Harga Satuan (Rp)': i.pricePerUnit,
          'Valuasi Total (Rp)': i.currentStock * i.pricePerUnit,
          'Lokasi Simpan': i.storageLocation,
          Status: i.currentStock <= i.minimumStock ? 'KRITIS' : 'Aman',
          'Kadaluarsa (FEFO)': i.expiryDate,
        },
        i
      )
    );
    exportToExcel(data, 'Inventaris_Stok_Gudang_SPPG_TMG2', 'Stok Gudang');
  };

  const handleExportMutationsPDF = () => {
    const baseHeaders = ['Waktu', 'No. Referensi', 'Jenis Mutasi', 'Bahan Pangan', 'Masuk (+)', 'Keluar (-)', 'Sisa Saldo', 'Petugas', 'Keterangan'];
    const baseRows = filteredMutations.map(m => [
      m.timestamp,
      m.referenceNumber,
      m.type,
      m.itemName,
      m.quantityIn > 0 ? `+${formatNumber(m.quantityIn)} ${m.unit}` : '-',
      m.quantityOut > 0 ? `-${formatNumber(m.quantityOut)} ${m.unit}` : '-',
      `${formatNumber(m.balance)} ${m.unit}`,
      m.operatorName,
      m.notes || '-',
    ]);
    const { headers, rows } = appendDynamicExportColumns(
      dynamicFormSchemas.inventory_mutation_form,
      baseHeaders,
      baseRows,
      filteredMutations
    );
    exportTableToPDF({
      title: 'Laporan Riwayat Mutasi Barang Gudang',
      subtitle: 'Satuan Pelayanan Pemenuhan Gizi - SPPG Probolinggo Krejengan Temenggungan 2',
      headers,
      rows,
      fileName: 'Riwayat_Mutasi_Gudang_SPPG_TMG2',
      sppgConfig,
      signerName: sppgConfig.headOfSppg,
      signerRole: 'Kepala SPPG Temenggungan 2',
    });
  };

  const handleExportMutationsExcel = () => {
    const data = filteredMutations.map(m =>
      appendDynamicExcelFields(
        dynamicFormSchemas.inventory_mutation_form,
        {
          Waktu: m.timestamp,
          'No. Referensi': m.referenceNumber,
          'Jenis Mutasi': m.type,
          'Bahan Pangan': m.itemName,
          Dipesan: m.orderedQuantity ?? '-',
          'Masuk (+)': m.quantityIn,
          'Keluar (-)': m.quantityOut,
          'Sisa Saldo': m.balance,
          Satuan: m.unit,
          Keterangan: m.notes || '-',
          Operator: m.operatorName,
        },
        m
      )
    );
    exportToExcel(data, 'Riwayat_Mutasi_Gudang_SPPG_TMG2', 'Mutasi Gudang');
  };

  const handleExportStockCardPDF = () => {
    exportTableToPDF({
      title: `BUKU KARTU STOK GUDANG: ${selectedStockCardItem.name}`,
      subtitle: `Kode: ${selectedStockCardItem.code} • Satuan: ${selectedStockCardItem.unit} • Lokasi: ${selectedStockCardItem.storageLocation}`,
      headers: ['Tanggal & Jam', 'No. Referensi', 'Tipe Mutasi', 'Masuk (+)', 'Keluar (-)', 'Sisa Saldo Stok', 'Uraian / Keterangan', 'Petugas'],
      rows: stockCardMutations.map(m => [
        m.timestamp,
        m.referenceNumber,
        m.type,
        m.quantityIn > 0 ? `+${formatNumber(m.quantityIn)}` : '-',
        m.quantityOut > 0 ? `-${formatNumber(m.quantityOut)}` : '-',
        `${formatNumber(m.balance)} ${m.unit}`,
        m.notes,
        m.operatorName,
      ]),
      fileName: `Kartu_Stok_${selectedStockCardItem.code}_${selectedStockCardItem.name.replace(/\s+/g, '_')}`,
      sppgConfig,
      signerName: sppgConfig.headOfSppg,
      signerRole: 'Kepala SPPG Temenggungan 2',
    });
  };

  // Dynamic Weekly / Daily Usage Summary computed directly from live Barang Keluar mutations + Menu + Institutions
  const totalRegisteredPortions = useMemo(
    () => institutions.reduce((sum, inst) => sum + (inst.totalPortions || 0), 0) || 2850,
    [institutions]
  );

  const usageSummary = useMemo(() => {
    const outMutations = mutations.filter(m => m.type === 'Barang Keluar');
    const groupedByDate = new Map<string, StockMutation[]>();
    outMutations.forEach(m => {
      const dateKey = m.date || m.timestamp.slice(0, 10);
      const list = groupedByDate.get(dateKey) || [];
      list.push(m);
      groupedByDate.set(dateKey, list);
    });

    const sortedDates = Array.from(groupedByDate.keys()).sort((a, b) => a.localeCompare(b));
    return sortedDates.map(dateKey => {
      const dayMutations = groupedByDate.get(dateKey) || [];
      const matchedMenu = menuItems.find(m => m.date === dateKey);
      const menuLabel = matchedMenu
        ? `${matchedMenu.stapleFood}, ${matchedMenu.animalProtein}, ${matchedMenu.vegetable}`
        : dayMutations[0]?.notes || 'Produksi Harian Dapur SPPG';

      let riceKg = 0;
      let chickenKg = 0;
      let vegKg = 0;
      let fruitKg = 0;
      let totalCost = 0;

      dayMutations.forEach(m => {
        const lower = m.itemName.toLowerCase();
        const qty = Number(m.quantityOut || 0);
        if (lower.includes('beras')) riceKg += qty;
        else if (lower.includes('ayam') || lower.includes('daging') || lower.includes('telur') || lower.includes('ikan')) {
          chickenKg += qty;
        } else if (lower.includes('sayur') || lower.includes('wortel') || lower.includes('buncis') || lower.includes('labu')) {
          vegKg += qty;
        } else if (lower.includes('pisang') || lower.includes('jeruk') || lower.includes('semangka') || lower.includes('apel') || lower.includes('buah')) {
          fruitKg += qty;
        }
        totalCost += Number(m.totalPrice || qty * (m.unitPrice || 0));
      });

      return {
        dateKey,
        day: formatIndonesianDate(dateKey),
        menu: menuLabel,
        portions: matchedMenu?.targetPortions || totalRegisteredPortions,
        riceKg,
        chickenKg,
        vegKg,
        fruitKg,
        totalCost,
        mutationCount: dayMutations.length,
      };
    });
  }, [mutations, menuItems, totalRegisteredPortions]);

  const usageTotals = useMemo(
    () =>
      usageSummary.reduce(
        (acc, u) => ({
          portions: acc.portions + u.portions,
          riceKg: acc.riceKg + u.riceKg,
          chickenKg: acc.chickenKg + u.chickenKg,
          vegKg: acc.vegKg + u.vegKg,
          fruitKg: acc.fruitKg + u.fruitKg,
          totalCost: acc.totalCost + u.totalCost,
        }),
        { portions: 0, riceKg: 0, chickenKg: 0, vegKg: 0, fruitKg: 0, totalCost: 0 }
      ),
    [usageSummary]
  );

  return (
    <div className="space-y-6">
      {/* Integrated Header & 2-Row Glassmorphism Navigation Container */}
      <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0F1E4A] via-[#172C6B] to-[#1E3A8A] text-white border border-blue-800/70 shadow-lg p-4 sm:p-5 space-y-4">
        {/* Baris 1: Identitas Modul & Kontrol Aksi Utama */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-white flex items-center justify-center shadow-sm shrink-0">
              <Boxes className="w-5 h-5 text-[#2DD4BF]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-200/90">
                <span className="font-bold tracking-wider text-[#2DD4BF]">GUDANG &amp; LOGISTIK MBG</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-teal-200">
                  <Link2 className="w-3 h-3 shrink-0" />
                  Stok Gudang Diambil Otomatis dari Hasil Input Quality Control ({qualityControlRecords.length} QC)
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight mt-0.5 truncate">
                Modul Pengadaan dan Gudang (Inventory Control)
              </h2>
              <p className="text-xs text-blue-100/80 truncate">
                Alur Terhubung: Perencanaan Menu → RAB → Purchase Order → Quality Control → Stok Gudang &amp; Kartu Stok
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <DynamicFormEditToggleBar
              formId={builderInvFormId}
              isEditing={isEditingInvSchema}
              onToggleEdit={() => setIsEditingInvSchema(v => !v)}
              extraSelector={
                <select
                  value={builderInvFormId}
                  onChange={e => setBuilderInvFormId(e.target.value as DynamicFormId)}
                  aria-label="Pilih Form Gudang untuk Diedit"
                  className="min-h-[38px] px-2.5 py-2 rounded-xl border border-white/20 bg-white/10 backdrop-blur-md text-xs font-bold text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2DD4BF]/70"
                >
                  <option value="inventory_item_form" className="bg-slate-900 text-white">Form Data Barang Gudang</option>
                  <option value="inventory_mutation_form" className="bg-slate-900 text-white">Form Mutasi Barang Masuk/Keluar</option>
                </select>
              }
            />
            <button
              type="button"
              onClick={() => syncInventoryFromQualityControl()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D9488] hover:bg-teal-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
              title="Sinkronkan ulang seluruh penerimaan stok gudang langsung dari hasil Quality Control (QC)"
            >
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span>Sinkron Ulang dari Hasil QC</span>
            </button>

            <button
              type="button"
              onClick={() => items[0] && handleOpenQuickMutation(items[0], 'Barang Keluar')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-blue-500 text-white border border-blue-400/40 rounded-xl text-xs font-bold shadow-sm transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowDownRight className="w-4 h-4 shrink-0" />
              <span>Catat Barang Keluar / Retur</span>
            </button>
          </div>
        </div>

        {/* Baris 2: Segmented Glassmorphism Sub-Menu Navigation (1 - 5) */}
        {hasPermission('inventory', 'view') && (
          <nav
            aria-label="Navigasi Submenu Gudang & Stok Bahan"
            className="pt-3 border-t border-white/15"
          >
            <div className="p-1.5 rounded-2xl bg-[#0B1739]/55 backdrop-blur-md border border-white/15 flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                {
                  key: 'stok_gudang' as InventoryTab,
                  label: '1. Inventaris Stok & FEFO',
                  icon: <Warehouse className="w-4 h-4 shrink-0" />,
                  badge: `${items.length} Item`,
                },
                {
                  key: 'mutasi_barang' as InventoryTab,
                  label: '2. Riwayat Mutasi (Masuk, Keluar, Retur)',
                  icon: <ArrowRightLeft className="w-4 h-4 shrink-0" />,
                  badge: `${mutations.length} Transaksi`,
                },
                {
                  key: 'kartu_stok' as InventoryTab,
                  label: '3. Buku Kartu Stok (Stock Card)',
                  icon: <ClipboardList className="w-4 h-4 shrink-0" />,
                },
                {
                  key: 'stok_opname' as InventoryTab,
                  label: '4. Stok Opname (Fisik vs Sistem)',
                  icon: <Scale className="w-4 h-4 shrink-0" />,
                  badge: `${opnameList.length} Opname`,
                },
                {
                  key: 'rekap_penggunaan' as InventoryTab,
                  label: '5. Rekap Penggunaan Bahan MBG',
                  icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
                },
              ].map(tab => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative min-h-[42px] inline-flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#2563EB] text-white shadow-md shadow-blue-950/40 border border-blue-400/50'
                        : 'bg-[#10214F]/45 text-slate-200/85 hover:bg-white/10 hover:text-white border border-white/15'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span className={isActive ? 'text-[#2DD4BF]' : 'text-blue-200/80'}>
                        {tab.icon}
                      </span>
                      <span>{tab.label}</span>
                    </span>
                    {tab.badge && (
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold tabular-nums shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-white/10 text-blue-100/90 border border-white/10'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-[#2DD4BF]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {isEditingInvSchema && (
        <DynamicFormBuilderPanel
          formId={builderInvFormId}
          onClose={() => setIsEditingInvSchema(false)}
        />
      )}

      {/* KPI Summary Cards (Redesigned 20px Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 items-stretch">
        <div className="group bg-white dark:bg-slate-900 p-5 rounded-[20px] border border-blue-100/90 dark:border-slate-800 shadow-[0_8px_24px_-6px_rgba(30,58,138,0.08)] hover:shadow-[0_14px_30px_-8px_rgba(30,58,138,0.14)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between h-full min-w-0">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                Komoditas Gudang
              </span>
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-sky-400 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <Warehouse className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl xl:text-[26px] font-extrabold tracking-tight text-[#1E3A8A] dark:text-sky-300 font-mono tabular-nums mt-3 leading-tight break-words">
              {kpiData.totalItems}{' '}
              <span className="text-sm font-sans font-bold text-slate-500 dark:text-slate-400">Komoditas</span>
            </div>
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            Bahan Basah &amp; Kering
          </div>
        </div>

        <div className="group bg-gradient-to-br from-white to-sky-50/70 dark:from-slate-900 dark:to-slate-900 p-5 rounded-[20px] border border-sky-100/90 dark:border-slate-800 shadow-[0_8px_24px_-6px_rgba(30,58,138,0.08)] hover:shadow-[0_14px_30px_-8px_rgba(30,58,138,0.14)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between h-full min-w-0">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                Stok Minimum
              </span>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  kpiData.criticalCount > 0
                    ? 'bg-rose-50 text-[#E11D48] dark:bg-rose-950/60 dark:text-rose-400'
                    : 'bg-teal-50 text-[#0D9488] dark:bg-teal-950/60 dark:text-teal-400'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>
            <div
              className={`text-xl sm:text-2xl xl:text-[26px] font-extrabold tracking-tight font-mono tabular-nums mt-3 leading-tight break-words ${
                kpiData.criticalCount > 0 ? 'text-[#E11D48]' : 'text-slate-900 dark:text-white'
              }`}
            >
              {kpiData.criticalCount}{' '}
              <span className="text-sm font-sans font-bold text-slate-500 dark:text-slate-400">Item Kritis</span>
            </div>
          </div>
          <div
            className={`text-[11px] font-bold mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 ${
              kpiData.criticalCount > 0 ? 'text-[#E11D48]' : 'text-[#0D9488]'
            }`}
          >
            {kpiData.criticalCount > 0 ? 'Wajib terbitkan PO segera' : 'Seluruh stok di atas batas aman'}
          </div>
        </div>

        <div className="group bg-gradient-to-br from-white to-blue-50/70 dark:from-slate-900 dark:to-slate-900 p-5 rounded-[20px] border border-blue-100/90 dark:border-slate-800 shadow-[0_8px_24px_-6px_rgba(13,148,136,0.08)] hover:shadow-[0_14px_30px_-8px_rgba(13,148,136,0.15)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between h-full min-w-0">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                Valuasi Nilai Stok
              </span>
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#0D9488] dark:bg-teal-950/60 dark:text-teal-400 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div
              className="text-lg sm:text-xl xl:text-[23px] font-extrabold tracking-tight text-[#0D9488] dark:text-teal-300 font-mono tabular-nums mt-3 leading-tight break-words"
              title={formatRupiah(kpiData.totalValuation)}
            >
              {formatRupiah(kpiData.totalValuation)}
            </div>
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            Aset Bahan Pangan Tersimpan
          </div>
        </div>

        <div className="group bg-white dark:bg-slate-900 p-5 rounded-[20px] border border-blue-100/90 dark:border-slate-800 shadow-[0_8px_24px_-6px_rgba(217,119,6,0.08)] hover:shadow-[0_14px_30px_-8px_rgba(217,119,6,0.15)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between h-full min-w-0">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                FEFO Mendekati Expired
              </span>
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-[#D97706] dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl xl:text-[26px] font-extrabold tracking-tight text-[#D97706] dark:text-amber-400 font-mono tabular-nums mt-3 leading-tight break-words">
              {kpiData.expiringSoonItems.length}{' '}
              <span className="text-sm font-sans font-bold text-slate-500 dark:text-slate-400">Batch</span>
            </div>
          </div>
          <div className="text-[11px] font-bold text-[#D97706] dark:text-amber-400 mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            Kadaluarsa dalam &le; 5 Hari
          </div>
        </div>
      </div>

      {/* Critical Stock Alert Bar (If any critical item exists) */}
      {kpiData.criticalCount > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/40 p-4 rounded-xl border border-rose-200 dark:border-rose-900 flex items-start gap-3 text-xs text-rose-900 dark:text-rose-200 shadow-sm">
          <BadgeAlert className="w-5 h-5 text-[#E11D48] shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <div className="font-bold flex items-center gap-2">
              <span>PERINGATAN STOK MINIMUM (SAFETY STOCK BREACH)</span>
              <span className="px-1.5 py-0.2 rounded text-[10px] bg-rose-200 text-rose-900 font-mono font-black">
                {kpiData.criticalCount} Item Membutuhkan Restock
              </span>
            </div>
            <p className="leading-relaxed">
              Bahan berikut berada pada atau di bawah batas minimum:
              {kpiData.criticalItems.map((c, idx) => (
                <span key={c.id} className="font-bold ml-1">
                  {c.name} ({formatNumber(c.currentStock)}/{formatNumber(c.minimumStock)} {c.unit})
                  {idx < kpiData.criticalItems.length - 1 ? ',' : '.'}
                </span>
              ))}
            </p>
          </div>
          <button
            onClick={() => {
              setFilterStockStatus('CRITICAL');
              setActiveTab('stok_gudang');
            }}
            className="px-3 py-1.5 bg-[#E11D48] hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition shrink-0"
          >
            Lihat Bahan Kritis
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: INVENTARIS STOK GUDANG & METODE FEFO */}
      {/* ========================================================================= */}
      {activeTab === 'stok_gudang' && (
        <div key="stok_gudang" className="space-y-4 animate-fadeIn">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-600 dark:text-slate-400 uppercase text-[10px]">Kategori:</span>
              {['ALL', 'Bahan Segar', 'Bahan Kering', 'Bumbu & Rempah', 'Kemasan & Higiene'].map(cat => (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all duration-200 ease-in-out ${
                    filterCategory === cat
                      ? 'bg-[#1E3A8A] text-white dark:bg-sky-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {cat === 'ALL' ? 'Semua' : cat}
                </button>
              ))}

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block" />

              <span className="font-bold text-slate-600 dark:text-slate-400 uppercase text-[10px]">Status:</span>
              <button
                onClick={() => setFilterStockStatus(filterStockStatus === 'CRITICAL' ? 'ALL' : 'CRITICAL')}
                className={`px-2.5 py-1.5 rounded-lg font-bold transition-all duration-200 ease-in-out text-xs flex items-center gap-1 ${
                  filterStockStatus === 'CRITICAL'
                    ? 'bg-[#E11D48] text-white'
                    : 'bg-slate-100 text-[#E11D48] dark:bg-slate-800 dark:text-rose-400'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Hanya Stok Kritis ({kpiData.criticalCount})</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportInventoryExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0D9488] hover:bg-teal-700 text-white rounded-lg text-xs font-bold transition-all duration-200 ease-in-out shadow-2xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={handleExportInventoryPDF}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-lg text-xs font-bold transition-all duration-200 ease-in-out shadow-2xs"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Stok</span>
              </button>
              <button
                onClick={() =>
                  triggerPrint({
                    targetSelector: '#print-inventory-stock-table',
                    title: 'Daftar Inventaris Bahan Pangan & Gudang',
                    fileName: 'Cetak_Inventaris_Bahan_Gudang',
                    orientation: 'landscape',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold transition-all duration-200 ease-in-out"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak</span>
              </button>
            </div>
          </div>

          {/* DataTable Inventaris */}
          <DataTable
            id="print-inventory-stock-table"
            title="Daftar Inventaris Bahan Pangan & Gudang"
            subtitle="Formula: Stok Akhir = Stok Awal + Barang Masuk - Barang Keluar • Pengendalian FEFO"
            data={filteredInventory}
            keyExtractor={item => item.id}
            searchPlaceholder="Cari kode bahan, nama, lokasi simpan, atau supplier..."
            searchKeys={['code', 'name', 'category', 'storageLocation', 'supplierName']}
            onPrint={triggerPrint}
            stickyFirstColumn
            columns={[
              {
                key: 'code',
                header: 'Kode & Bahan',
                render: row => (
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                      <span>{row.name}</span>
                      {row.currentStock <= row.minimumStock && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-rose-100 text-[#E11D48] dark:bg-rose-950 dark:text-rose-300">
                          KRITIS
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                      Kode: <strong>{row.code}</strong> • {row.category}
                    </div>
                  </div>
                ),
              },
              {
                key: 'stockFormula',
                header: 'Saldo Stok (Awal / Akhir)',
                render: row => {
                  const isCrit = row.currentStock <= row.minimumStock;
                  return (
                    <div className="font-mono text-xs space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-black ${isCrit ? 'text-rose-600' : 'text-slate-900 dark:text-white'}`}>
                          {formatNumber(row.currentStock)} {row.unit}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <span>Awal: {formatNumber(row.initialStock)}</span>
                        <span>•</span>
                        <span>Min: {formatNumber(row.minimumStock)}</span>
                      </div>
                    </div>
                  );
                },
              },
              {
                key: 'pricing',
                header: 'Harga & Valuasi',
                render: row => (
                  <div className="font-mono text-xs space-y-0.5">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      {formatRupiah(row.pricePerUnit)} <span className="text-[10px] text-slate-400 font-normal">/{row.unit}</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      Total: {formatRupiah(row.currentStock * row.pricePerUnit)}
                    </div>
                  </div>
                ),
              },
              {
                key: 'storage',
                header: 'Lokasi, Supplier & Sumber QC',
                render: row => (
                  <div className="text-xs space-y-0.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <Warehouse className="w-3.5 h-3.5 text-sky-600" />
                      <span>{row.storageLocation}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
                      {row.supplierName}
                    </div>
                    {row.latestPoNumber ? (
                      <div className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[9px] font-mono font-bold">
                        <Link2 className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          QC: {row.latestPoNumber} ({row.qcRecordIds?.length || 1} batch • +{formatNumber(row.qcTotalReceived || 0)} {row.unit})
                        </span>
                      </div>
                    ) : (
                      <div className="text-[9px] text-slate-400 italic">
                        Sumber: Quality Control
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: 'fefo',
                header: 'Metode FEFO (Kadaluarsa)',
                render: row => {
                  const now = new Date().getTime();
                  const exp = new Date(row.expiryDate).getTime();
                  const diffDays = Math.ceil((exp - now) / (1000 * 3600 * 24));
                  const isExpiring = diffDays <= 5;
                  return (
                    <div className="text-xs font-mono space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>{formatIndonesianDate(row.expiryDate)}</span>
                      </div>
                      <span
                        className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          diffDays < 0
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : isExpiring
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}
                      >
                        {diffDays < 0 ? 'KADALUARSA' : `Sisa ${diffDays} Hari (FEFO)`}
                      </span>
                    </div>
                  );
                },
              },
              ...buildDynamicTableColumns<InventoryItem>(
                dynamicFormSchemas.inventory_item_form,
                url => setViewMutationPhotoUrl(url)
              ),
              {
                key: 'actions',
                header: 'Aksi & Mutasi',
                align: 'right',
                render: row => (
                  <div className="flex items-center justify-end gap-1.5">
                    {/* Buka Kartu Stok */}
                    <button
                      onClick={() => {
                        setSelectedStockCardItemId(row.id);
                        setActiveTab('kartu_stok');
                      }}
                      className="px-2 py-1 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 rounded text-[10px] font-bold flex items-center gap-1 border border-sky-200 dark:border-sky-800 transition"
                      title="Buka Buku Kartu Stok"
                    >
                      <ClipboardList className="w-3 h-3" />
                      <span>Kartu Stok</span>
                    </button>

                    {/* Quick Barang Keluar */}
                    <button
                      onClick={() => handleOpenQuickMutation(row, 'Barang Keluar')}
                      className="p-1.5 text-rose-600 hover:text-rose-800 rounded hover:bg-rose-50 dark:hover:bg-rose-950 transition"
                      title="Catat Barang Keluar Dapur (-)"
                    >
                      <ArrowDownRight className="w-4 h-4" />
                    </button>

                    {/* Quick Retur */}
                    <button
                      onClick={() => handleOpenQuickMutation(row, 'Retur Keluar')}
                      className="p-1.5 text-amber-600 hover:text-amber-800 rounded hover:bg-amber-50 dark:hover:bg-amber-950 transition"
                      title="Retur ke Supplier"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    {/* Edit item */}
                    {hasPermission('inventory', 'edit') && (
                      <button
                        onClick={() => handleOpenEditItem(row)}
                        className="p-1.5 text-blue-600 hover:text-blue-800 rounded hover:bg-blue-50 dark:hover:bg-blue-950 transition"
                        title="Edit Data Item"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: RIWAYAT MUTASI BARANG (AUDIT TRAIL) */}
      {/* ========================================================================= */}
      {activeTab === 'mutasi_barang' && (
        <div key="mutasi_barang" className="space-y-4 animate-fadeIn">
          <div className="bg-sky-50 dark:bg-sky-950/40 p-4 rounded-xl border border-sky-200 dark:border-sky-800 flex items-start gap-3 text-xs text-sky-900 dark:text-sky-200">
            <Info className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                Pencatatan Mutasi Barang Tervalidasi & Tidak Dapat Dihapus Diam-Diam:
              </div>
              <p className="leading-relaxed">
                Setiap mutasi (Barang Masuk, Barang Keluar Dapur, Retur ke Supplier, dan Penyesuaian Opname)
                terekam permanen dengan nomor bukti referensi, kuantitas masuk/keluar, dan saldo akhir stok terhitung.
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs overflow-x-auto pb-1">
              <span className="font-bold text-slate-400 uppercase text-[10px]">Filter Jenis Mutasi:</span>
              {[
                'ALL',
                'Barang Masuk',
                'Barang Keluar',
                'Retur Keluar',
                'Stok Opname',
                'Stok Awal',
              ].map(t => (
                <button
                  key={t}
                  onClick={() => setFilterMutationType(t)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition whitespace-nowrap ${
                    filterMutationType === t
                      ? 'bg-blue-900 text-white dark:bg-sky-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {t === 'ALL' ? 'Semua Mutasi' : t}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportMutationsExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                onClick={handleExportMutationsPDF}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>PDF Mutasi</span>
              </button>
              <button
                onClick={() =>
                  triggerPrint({
                    targetSelector: '#print-inventory-mutation-table',
                    title: 'Buku Riwayat Mutasi Barang Gudang',
                    fileName: 'Cetak_Log_Mutasi_Gudang',
                    orientation: 'landscape',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Log Mutasi</span>
              </button>
            </div>
          </div>

          {/* DataTable Mutasi */}
          <DataTable
            id="print-inventory-mutation-table"
            title="Buku Riwayat Mutasi Barang Gudang"
            subtitle="Rekam jejak kronologis pergerakan bahan masuk, keluar dapur, dan retur"
            data={filteredMutations}
            keyExtractor={item => item.id}
            searchPlaceholder="Cari no referensi, bahan, operator, keterangan..."
            searchKeys={['referenceNumber', 'itemName', 'type', 'notes', 'operatorName', 'recipientOrDepartment']}
            onExportExcel={handleExportMutationsExcel}
            onExportPDF={handleExportMutationsPDF}
            onPrint={triggerPrint}
            stickyFirstColumn
            columns={[
              {
                key: 'timestamp',
                header: 'Waktu & No. Bukti',
                render: row => (
                  <div className="font-mono text-xs">
                    <span className="font-bold text-blue-900 dark:text-sky-300">
                      {row.referenceNumber}
                    </span>
                    <div className="text-[10px] text-slate-400">{row.timestamp}</div>
                  </div>
                ),
              },
              {
                key: 'type',
                header: 'Jenis Mutasi',
                render: row => (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                      row.type === 'Barang Masuk'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : row.type === 'Barang Keluar'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : row.type === 'Retur Keluar'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                    }`}
                  >
                    {row.type === 'Barang Masuk' && <ArrowUpRight className="w-3 h-3" />}
                    {row.type === 'Barang Keluar' && <ArrowDownRight className="w-3 h-3" />}
                    {row.type === 'Retur Keluar' && <RotateCcw className="w-3 h-3" />}
                    <span>{row.type}</span>
                  </span>
                ),
              },
              {
                key: 'itemName',
                header: 'Bahan Pangan',
                render: row => (
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-xs">
                      {row.itemName}
                    </div>
                    {row.batchNumber && (
                      <div className="text-[10px] text-slate-400 font-mono">
                        Batch: {row.batchNumber}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: 'movement',
                header: 'Dipesan vs Diterima / Keluar',
                render: row => {
                  const ordered = row.orderedQuantity;
                  const diff =
                    ordered !== undefined
                      ? row.quantityIn - ordered
                      : undefined;
                  return (
                    <div className="font-mono text-xs space-y-0.5">
                      {ordered !== undefined && (
                        <div className="text-[11px] text-slate-500">
                          Pesan: <strong>{formatNumber(ordered)} {row.unit}</strong>
                        </div>
                      )}
                      {row.quantityIn > 0 && (
                        <span className="text-emerald-600 font-bold block">
                          Terima: +{formatNumber(row.quantityIn)} {row.unit}
                        </span>
                      )}
                      {row.quantityOut > 0 && (
                        <span className="text-rose-600 font-bold block">
                          Keluar: -{formatNumber(row.quantityOut)} {row.unit}
                        </span>
                      )}
                      {diff !== undefined && (
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-black ${
                            diff === 0
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : diff < 0
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          }`}
                        >
                          Selisih: {diff > 0 ? `+${diff}` : diff} {row.unit}
                        </span>
                      )}
                    </div>
                  );
                },
              },
              {
                key: 'balance',
                header: 'Saldo Akhir Stok',
                render: row => (
                  <div className="font-mono text-xs font-black text-slate-900 dark:text-white">
                    {formatNumber(row.balance)} {row.unit}
                  </div>
                ),
              },
              {
                key: 'photoUrl',
                header: 'Foto Bukti Barang',
                render: row => (
                  <div className="flex flex-col gap-1 min-w-[95px]">
                    {row.photoUrl && (
                      <div className="relative group w-16 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                        <img
                          src={row.photoUrl}
                          alt={row.itemName}
                          onClick={() => setViewMutationPhotoUrl(row.photoUrl || null)}
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => setViewMutationPhotoUrl(row.photoUrl || null)}
                          className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded bg-slate-900/75 text-white text-[9px] font-bold"
                        >
                          <Eye className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    )}
                    <label className="print:hidden inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-blue-900 hover:bg-blue-800 text-white text-[10px] font-bold cursor-pointer w-fit">
                      <Upload className="w-3 h-3" />
                      <span>{row.photoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e =>
                          processFacilityImageUpload(
                            e,
                            url => {
                              updateStockMutation(row.id, { photoUrl: url });
                              addToast('success', 'Foto Terunggah', `Foto untuk ${row.itemName} tersimpan.`);
                            },
                            msg => addToast('error', 'Upload Gagal', msg)
                          )
                        }
                      />
                    </label>
                  </div>
                ),
              },
              {
                key: 'notes',
                header: 'Keterangan Manual',
                render: row => (
                  <div className="text-xs text-slate-600 dark:text-slate-300 min-w-[170px] max-w-xs space-y-1">
                    <textarea
                      rows={2}
                      value={row.notes}
                      onChange={e => {
                        const val = e.target.value;
                        updateStockMutation(row.id, { notes: val });
                      }}
                      placeholder="Isi keterangan manual..."
                      className="w-full px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                    />
                    {row.recipientOrDepartment && (
                      <div className="text-[10px] text-slate-400 font-semibold">
                        Tujuan/Rekanan: {row.recipientOrDepartment}
                      </div>
                    )}
                  </div>
                ),
              },
              ...buildDynamicTableColumns<StockMutation>(
                dynamicFormSchemas.inventory_mutation_form,
                url => setViewMutationPhotoUrl(url)
              ),
              {
                key: 'operatorName',
                header: 'Petugas Operator',
                render: row => (
                  <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                    {row.operatorName}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: BUKU KARTU STOK (STOCK CARD LEDGER) */}
      {/* ========================================================================= */}
      {activeTab === 'kartu_stok' && (
        <div key="kartu_stok" className="space-y-4 animate-fadeIn">
          {/* Item Selector & Profile Card */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center font-black">
                <ClipboardList className="w-6 h-6 text-sky-400" />
              </div>
              <div>
                <div className="text-[10px] text-slate-500 font-bold uppercase">Buku Kartu Stok Bahan:</div>
                <div className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{selectedStockCardItem.name}</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] dark:bg-blue-950 dark:text-sky-300">
                    {selectedStockCardItem.code}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                  <span>Lokasi: <strong>{selectedStockCardItem.storageLocation}</strong></span>
                  <span>•</span>
                  <span>Satuan: <strong>{selectedStockCardItem.unit}</strong></span>
                  <span>•</span>
                  <span>Harga: <strong>{formatRupiah(selectedStockCardItem.pricePerUnit)}</strong></span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={selectedStockCardItemId}
                onChange={e => setSelectedStockCardItemId(e.target.value)}
                className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {items.map(i => (
                  <option key={i.id} value={i.id}>
                    {i.code} - {i.name} (Stok: {formatNumber(i.currentStock)} {i.unit})
                  </option>
                ))}
              </select>

              <button
                onClick={handleExportStockCardPDF}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-xl text-xs font-bold shadow-xs transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Kartu Stok</span>
              </button>
            </div>
          </div>

          {/* Quick Ledger Table for Selected Item */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 p-3 min-w-[140px] shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">Tanggal & Jam</th>
                    <th className="p-3">No. Dokumen / Reff</th>
                    <th className="p-3">Uraian Mutasi</th>
                    <th className="p-3">Batch & Expired</th>
                    <th className="p-3 text-center text-[#0D9488]">Masuk (+)</th>
                    <th className="p-3 text-center text-[#E11D48]">Keluar (-)</th>
                    <th className="p-3 text-center font-black text-[#1E3A8A] dark:text-sky-300">Sisa Saldo Stok</th>
                    <th className="p-3">Paraf Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {stockCardMutations.map(m => (
                    <tr key={m.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 dark:bg-slate-900 dark:group-hover:bg-slate-800 p-3 font-sans text-slate-600 dark:text-slate-400 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">{m.timestamp}</td>
                      <td className="p-3 font-bold text-[#1E3A8A] dark:text-sky-300">{m.referenceNumber}</td>
                      <td className="p-3 font-sans">
                        <div className="font-semibold text-slate-900 dark:text-white">{m.type}</div>
                        <div className="text-[10px] text-slate-500">{m.notes}</div>
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">
                        {m.batchNumber ? `${m.batchNumber}` : '-'}
                        {m.expiryDate && <div className="text-[9px] text-slate-400">Exp: {m.expiryDate}</div>}
                      </td>
                      <td className="p-3 text-center text-emerald-600 font-bold">
                        {m.quantityIn > 0 ? `+${formatNumber(m.quantityIn)}` : '-'}
                      </td>
                      <td className="p-3 text-center text-rose-600 font-bold">
                        {m.quantityOut > 0 ? `-${formatNumber(m.quantityOut)}` : '-'}
                      </td>
                      <td className="p-3 text-center font-black text-sm text-slate-900 dark:text-white bg-slate-50/50 dark:bg-slate-800/30">
                        {formatNumber(m.balance)} {m.unit}
                      </td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-400">{m.operatorName}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 dark:bg-slate-800 font-bold font-mono border-t border-slate-300 dark:border-slate-700">
                    <td colSpan={4} className="p-3 font-sans text-right uppercase">
                      SALDO AKHIR FISIK GUDANG SAAT INI:
                    </td>
                    <td colSpan={2}></td>
                    <td className="p-3 text-center text-base font-black text-blue-900 dark:text-sky-400">
                      {formatNumber(selectedStockCardItem.currentStock)} {selectedStockCardItem.unit}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: STOK OPNAME (FISIK VS SISTEM) */}
      {/* ========================================================================= */}
      {activeTab === 'stok_opname' && (
        <div key="stok_opname" className="space-y-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400" />
                Stok Opname Fisik vs Sistem
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Verifikasi kesesuaian kuantitas fisik di rak/chiller dengan saldo pencatatan sistem, mencatat selisih & BAP
              </p>
            </div>

            <button
              onClick={() => handleOpenOpnameModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1E3A8A] hover:bg-blue-900 dark:bg-sky-600 dark:hover:bg-sky-500 text-white rounded-xl text-xs font-bold shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              <span>Input Hasil Stok Opname</span>
            </button>
          </div>

          <DataTable
            title="Riwayat Berita Acara Stok Opname"
            subtitle="Pencatatan selisih fisik (+ / -) dan penyesuaian nilai buku secara transparan"
            data={opnameList}
            keyExtractor={item => item.id}
            searchPlaceholder="Cari no opname, barang, pemeriksa..."
            searchKeys={['opnameNumber', 'itemName', 'reason', 'inspectorName']}
            onPrint={triggerPrint}
            stickyFirstColumn
            columns={[
              {
                key: 'opnameNumber',
                header: 'No. Opname & Tanggal',
                render: row => (
                  <div className="font-mono text-xs">
                    <span className="font-bold text-blue-900 dark:text-sky-300">
                      {row.opnameNumber}
                    </span>
                    <div className="text-[10px] text-slate-400">
                      {formatIndonesianDate(row.date)}
                    </div>
                  </div>
                ),
              },
              {
                key: 'itemName',
                header: 'Nama Bahan',
                render: row => (
                  <div className="font-bold text-slate-900 dark:text-white text-xs">
                    {row.itemName}
                  </div>
                ),
              },
              {
                key: 'systemStock',
                header: 'Stok Sistem',
                render: row => (
                  <div className="font-mono text-xs text-slate-700 dark:text-slate-300">
                    {formatNumber(row.systemStock)} {row.unit}
                  </div>
                ),
              },
              {
                key: 'physicalStock',
                header: 'Stok Fisik',
                render: row => (
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {formatNumber(row.physicalStock)} {row.unit}
                  </div>
                ),
              },
              {
                key: 'difference',
                header: 'Selisih (+/-)',
                render: row => {
                  const isMatch = row.difference === 0;
                  const isPlus = row.difference > 0;
                  return (
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-mono font-black ${
                        isMatch
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : isPlus
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      }`}
                    >
                      {isMatch ? '0 (Cocok)' : `${isPlus ? '+' : ''}${row.difference} ${row.unit}`}
                    </span>
                  );
                },
              },
              {
                key: 'reason',
                header: 'Alasan Selisih / BAP',
                render: row => (
                  <div className="text-xs text-slate-600 dark:text-slate-400 max-w-xs italic">
                    "{row.reason}"
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status & Otorisasi',
                render: row => (
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {row.status}
                    </span>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Oleh: {row.verifiedBy || row.inspectorName}
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: REKAP PENGGUNAAN BAHAN MBG */}
      {/* ========================================================================= */}
      {activeTab === 'rekap_penggunaan' && (
        <div key="rekap_penggunaan" className="space-y-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#1E3A8A] dark:text-sky-400" />
                Rekapitulasi Penggunaan Bahan Baku Dapur MBG (Terhubung Mutasi Keluar)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                Dihitung otomatis secara real-time dari catatan transaksi Barang Keluar gudang dan kuota {formatNumber(totalRegisteredPortions)} porsi harian
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                      <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 p-3 min-w-[140px] shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">Hari & Tanggal</th>
                      <th className="p-3">Menu / Keterangan Mutasi</th>
                      <th className="p-3 text-center">Porsi MBG</th>
                      <th className="p-3 text-center">Beras</th>
                      <th className="p-3 text-center">Protein Hewani</th>
                      <th className="p-3 text-center">Sayur</th>
                      <th className="p-3 text-center">Buah</th>
                      <th className="p-3 text-right">Valuasi Biaya Bahan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {usageSummary.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-4 font-sans">
                          <EmptyState
                            variant="data"
                            compact
                            title="Belum ada transaksi Barang Keluar tercatat"
                            description="Catat mutasi Barang Keluar agar rekap pemakaian bahan baku dapur muncul otomatis."
                          />
                        </td>
                      </tr>
                    ) : (
                      usageSummary.map(u => (
                        <tr key={u.dateKey} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 dark:bg-slate-900 dark:group-hover:bg-slate-800 p-3 font-sans font-bold text-slate-900 dark:text-white shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">{u.day}</td>
                          <td className="p-3 font-sans text-slate-700 dark:text-slate-300">
                            <div>{u.menu}</div>
                            <div className="text-[10px] text-slate-400">{u.mutationCount} transaksi barang keluar</div>
                          </td>
                          <td className="p-3 text-center font-bold text-blue-900 dark:text-sky-300">{formatNumber(u.portions)}</td>
                          <td className="p-3 text-center">{u.riceKg > 0 ? `${formatNumber(u.riceKg)} kg` : '-'}</td>
                          <td className="p-3 text-center">{u.chickenKg > 0 ? `${formatNumber(u.chickenKg)} kg` : '-'}</td>
                          <td className="p-3 text-center">{u.vegKg > 0 ? `${formatNumber(u.vegKg)} kg` : '-'}</td>
                          <td className="p-3 text-center">{u.fruitKg > 0 ? `${formatNumber(u.fruitKg)} kg` : '-'}</td>
                          <td className="p-3 text-right font-black text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(u.totalCost)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 dark:bg-slate-800 font-bold font-mono border-t border-slate-300 dark:border-slate-700 text-xs">
                      <td colSpan={2} className="p-3 font-sans uppercase">TOTAL AKUMULASI BARANG KELUAR:</td>
                      <td className="p-3 text-center">{formatNumber(usageTotals.portions)} porsi</td>
                      <td className="p-3 text-center">{formatNumber(usageTotals.riceKg)} kg</td>
                      <td className="p-3 text-center">{formatNumber(usageTotals.chickenKg)} kg</td>
                      <td className="p-3 text-center">{formatNumber(usageTotals.vegKg)} kg</td>
                      <td className="p-3 text-center">{formatNumber(usageTotals.fruitKg)} kg</td>
                      <td className="p-3 text-right text-emerald-700 dark:text-emerald-400 text-sm font-black">
                        {formatRupiah(usageTotals.totalCost)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: TRANSAKSI MUTASI CEPAT (MASUK / KELUAR / RETUR) */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isMutationModalOpen}
        onClose={() => {
          setIsMutationModalOpen(false);
          setIsModalMutSchemaEdit(false);
        }}
        title="Catat Mutasi Stok Gudang (Buku Kartu Stok)"
        subtitle="Merekam barang masuk, pengeluaran dapur, atau retur secara permanen"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveMutation} className="space-y-4">
          <DynamicFormEditToggleBar
            formId="inventory_mutation_form"
            isEditing={isModalMutSchemaEdit}
            onToggleEdit={() => setIsModalMutSchemaEdit(v => !v)}
            compact
          />
          {isModalMutSchemaEdit && (
            <DynamicFormBuilderPanel
              formId="inventory_mutation_form"
              onClose={() => setIsModalMutSchemaEdit(false)}
            />
          )}

          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Barang Masuk Gudang</strong> otomatis dicatat dari hasil input <strong>Quality Control (Tugas PLOK)</strong>. Gunakan form ini untuk mencatat <strong>Barang Keluar</strong> ke dapur atau <strong>Retur Keluar</strong> ke supplier.
            </span>
          </div>

          <DynamicFormRenderer
            schema={dynamicFormSchemas.inventory_mutation_form}
            values={{
              ...mutationForm,
              ...(mutationForm.customFields || {}),
            }}
            dynamicOptions={{
              itemId: items.map(i => ({
                value: i.id,
                label: `${i.code} - ${i.name} (Stok: ${formatNumber(i.currentStock)} ${i.unit})`,
              })),
            }}
            excludeKeys={mutationForm.type !== 'Barang Masuk' ? ['orderedQuantity'] : []}
            customRenderField={field => {
              if (field.key === 'type') {
                return (
                  <div>
                    <label className="block font-bold mb-1.5 text-slate-700 dark:text-slate-300">
                      {field.label}
                      <span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      required
                      value={mutationForm.type === 'Barang Masuk' ? 'Barang Keluar' : mutationForm.type}
                      onChange={e =>
                        setMutationForm(prev => ({
                          ...prev,
                          type: e.target.value as MutationType,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                    >
                      <option value="Barang Keluar">Barang Keluar (Pemakaian Dapur)</option>
                      <option value="Retur Keluar">Retur Keluar (Pengembalian ke Supplier)</option>
                    </select>
                  </div>
                );
              }
              return undefined;
            }}
            onChange={(key, value, field) => {
              if (field.isSystem) {
                setMutationForm(prev => ({
                  ...prev,
                  [key]: value,
                }));
              } else {
                setMutationForm(prev => ({
                  ...prev,
                  customFields: {
                    ...(prev.customFields || {}),
                    [key]: value,
                  },
                }));
              }
            }}
            onPreviewPhoto={url => setViewMutationPhotoUrl(url)}
            onUploadError={msg => addToast('error', 'Upload Gagal', msg)}
            afterFieldRender={field => {
              if (field.key === 'quantity' && mutationForm.type === 'Barang Masuk') {
                const ordered = Number(mutationForm.orderedQuantity) || 0;
                const received = Number(mutationForm.quantity) || 0;
                const diff = received - ordered;
                const pct = ordered > 0 ? Math.round((received / ordered) * 100) : 0;
                return (
                  <div className="md:col-span-2 p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                    <div className="flex items-center gap-1.5 text-blue-900 dark:text-sky-300 font-bold">
                      <Calculator className="w-4 h-4" />
                      <span>Perhitungan Dipesan vs Diterima:</span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg font-black ${
                        diff === 0
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : diff < 0
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                      }`}
                    >
                      Selisih: {diff > 0 ? `+${diff}` : diff} {selectedItemForMutation?.unit} ({pct}% terpenuhi)
                    </span>
                  </div>
                );
              }
              return null;
            }}
          />

          {/* Batch, Expired & Tujuan/Supplier Tambahan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Nomor Batch / Lot (FEFO)
              </label>
              <input
                type="text"
                value={mutationForm.batchNumber}
                onChange={e =>
                  setMutationForm({ ...mutationForm, batchNumber: e.target.value })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tanggal Kedaluwarsa (Exp)
              </label>
              <input
                type="date"
                value={mutationForm.expiryDate}
                onChange={e =>
                  setMutationForm({ ...mutationForm, expiryDate: e.target.value })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {mutationForm.type === 'Barang Keluar' ? 'Divisi / Ruang Penerima' : 'Pemasok / Supplier'}
              </label>
              <input
                type="text"
                value={mutationForm.recipientOrDepartment}
                onChange={e =>
                  setMutationForm({ ...mutationForm, recipientOrDepartment: e.target.value })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsMutationModalOpen(false);
                setIsModalMutSchemaEdit(false);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold rounded-lg bg-blue-900 hover:bg-blue-800 text-white shadow-xs"
            >
              Simpan Mutasi & Perbarui Kartu Stok
            </button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: INPUT STOK OPNAME */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isOpnameModalOpen}
        onClose={() => setIsOpnameModalOpen(false)}
        title="Input Berita Acara Stok Opname Fisik"
        subtitle="Mencatat perbandingan antara saldo sistem vs fisik riil di gudang"
        maxWidth="md"
      >
        <form onSubmit={handleSaveOpname} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Pilih Bahan yang Dihitung Fisik *
            </label>
            <select
              value={opnameForm.itemId}
              onChange={e => setOpnameForm({ ...opnameForm, itemId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
            >
              {items.map(i => (
                <option key={i.id} value={i.id}>
                  {i.code} - {i.name} (Stok Sistem: {formatNumber(i.currentStock)} {i.unit})
                </option>
              ))}
            </select>
          </div>

          {selectedItemForOpname && (
            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1">
              <div className="flex items-center justify-between text-slate-500">
                <span>Stok Sistem Saat Ini:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatNumber(selectedItemForOpname.currentStock)} {selectedItemForOpname.unit}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-500">
                <span>Harga Satuan Buku:</span>
                <span>{formatRupiah(selectedItemForOpname.pricePerUnit)}/{selectedItemForOpname.unit}</span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-blue-900 dark:text-sky-300 mb-1">
              Stok Fisik Hasil Penghitungan / Timbangan *
            </label>
            <NumericInput
              min={0}
              required
              value={opnameForm.physicalStock}
              onValueChange={val => setOpnameForm({ ...opnameForm, physicalStock: val })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-black"
            />
          </div>

          {selectedItemForOpname && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-xs flex items-center justify-between font-mono">
              <div>
                <span className="text-[10px] text-blue-900 dark:text-sky-300 font-bold uppercase">Selisih (+/-):</span>
                <div className="font-bold text-sm">
                  {toNonNegativeNumber(opnameForm.physicalStock, 0) - selectedItemForOpname.currentStock >= 0 ? '+' : ''}
                  {toNonNegativeNumber(opnameForm.physicalStock, 0) - selectedItemForOpname.currentStock} {selectedItemForOpname.unit}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-blue-900 dark:text-sky-300 font-bold uppercase">Valuasi Selisih:</span>
                <div className="font-black text-sm">
                  {formatRupiah((toNonNegativeNumber(opnameForm.physicalStock, 0) - selectedItemForOpname.currentStock) * selectedItemForOpname.pricePerUnit)}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Alasan Selisih / Berita Acara Pemeriksaan (BAP) *
            </label>
            <textarea
              required
              rows={2}
              value={opnameForm.reason}
              onChange={e => setOpnameForm({ ...opnameForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsOpnameModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold rounded-lg bg-blue-900 hover:bg-blue-800 text-white shadow-xs"
            >
              Simpan & Sesuaikan Saldo Stok
            </button>
          </div>
        </form>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT INVENTORY ITEM */}
      {/* ========================================================================= */}
      <Modal
        isOpen={isItemModalOpen}
        onClose={() => {
          setIsItemModalOpen(false);
          setIsModalItemSchemaEdit(false);
        }}
        title={editingItem ? 'Edit Data Item Bahan Gudang' : 'Tambah Item Bahan Pangan Baru'}
        subtitle="Kelola batas minimum, harga satuan, dan lokasi penyimpanan"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          <DynamicFormEditToggleBar
            formId="inventory_item_form"
            isEditing={isModalItemSchemaEdit}
            onToggleEdit={() => setIsModalItemSchemaEdit(v => !v)}
            compact
          />
          {isModalItemSchemaEdit && (
            <DynamicFormBuilderPanel
              formId="inventory_item_form"
              onClose={() => setIsModalItemSchemaEdit(false)}
            />
          )}

          {editingItem && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] text-sky-900 dark:text-sky-200 flex items-start gap-2">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>
                Saldo stok saat ini (<strong>{formatNumber(editingItem.currentStock)} {editingItem.unit}</strong>) dihitung otomatis dari hasil <strong>Quality Control</strong> dikurangi pemakaian dapur dan penyesuaian opname.
              </span>
            </div>
          )}

          <DynamicFormRenderer
            schema={dynamicFormSchemas.inventory_item_form}
            values={{
              ...itemFormData,
              ...(itemFormData.customFields || {}),
            }}
            dynamicOptions={{
              unit: unitOptions,
            }}
            excludeKeys={editingItem ? ['currentStock'] : []}
            onChange={(key, value, field) => {
              if (field.isSystem) {
                if (key === 'unit') {
                  setIsItemUnitManual(true);
                } else if (key === 'name' && !String(value || '').trim()) {
                  setIsItemUnitManual(false);
                }
                setItemFormData(prev => {
                  const next = { ...prev, [key]: value };
                  if (key === 'currentStock' && !editingItem) {
                    next.initialStock = Number(value) || 0;
                  }
                  const categoryHint =
                    next.category === 'Kemasan & Higiene' || next.category === 'Pelengkap'
                      ? 'operasional'
                      : 'bahan';
                  if (key === 'name' && !isItemUnitManual && String(value || '').trim()) {
                    const auto = resolveAutoUnitForItem({
                      itemName: String(value || ''),
                      categoryHint,
                      masterUnits,
                      materialConversions,
                      masterBahan,
                      inventory: items,
                      foodCompositions: defaultFoodCompositions,
                    });
                    if (auto) {
                      next.unit = auto.unit;
                      if (!editingItem && auto.unitPrice && auto.unitPrice > 0) {
                        next.pricePerUnit = auto.unitPrice;
                      }
                    }
                  } else if (key === 'category' && !isItemUnitManual && next.name.trim()) {
                    const auto = resolveAutoUnitForItem({
                      itemName: next.name,
                      categoryHint,
                      masterUnits,
                      materialConversions,
                      masterBahan,
                      inventory: items,
                      foodCompositions: defaultFoodCompositions,
                    });
                    if (auto) {
                      next.unit = auto.unit;
                    }
                  }
                  return next;
                });
              } else {
                setItemFormData(prev => ({
                  ...prev,
                  customFields: {
                    ...(prev.customFields || {}),
                    [key]: value,
                  },
                }));
              }
            }}
            onPreviewPhoto={url => setViewMutationPhotoUrl(url)}
            onUploadError={msg => addToast('error', 'Upload Gagal', msg)}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setIsItemModalOpen(false);
                setIsModalItemSchemaEdit(false);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold rounded-lg bg-blue-900 hover:bg-blue-800 text-white shadow-xs"
            >
              Simpan Item Bahan
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog: Delete Item */}
      <ConfirmDialog
        isOpen={Boolean(deleteItemId)}
        onClose={() => setDeleteItemId(null)}
        onConfirm={() => {
          if (deleteItemId) {
            handleDeleteItem(deleteItemId);
          }
        }}
        title="Hapus Item Inventaris Bahan?"
        message="Menghapus item bahan pangan akan membatalkan riwayat stok saat ini. Pastikan tidak ada transaksi aktif yang terkait."
        confirmLabel="Ya, Hapus Item"
        isDestructive
      />
      {/* Modal Zoom Foto Mutasi Barang Masuk */}
      <Modal
        isOpen={Boolean(viewMutationPhotoUrl)}
        onClose={() => setViewMutationPhotoUrl(null)}
        title="Bukti Foto Barang Masuk / Penerimaan Gudang"
        subtitle="Dokumentasi fisik bahan/barang saat diterima di gudang SPPG"
        maxWidth="md"
      >
        {viewMutationPhotoUrl && (
          <div className="space-y-3">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
              <img src={viewMutationPhotoUrl} alt="Bukti Barang" className="w-full max-h-96 object-contain mx-auto" />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewMutationPhotoUrl(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
