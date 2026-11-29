import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../lib/store';
import {
  DirectWhatsAppContact,
  DirectWhatsAppRecipientCategory,
  DirectWhatsAppSender,
} from '../../types';
import {
  DIRECT_WHATSAPP_CATEGORIES,
  DIRECT_WHATSAPP_CATEGORY_LABEL,
  DEFAULT_WHATSAPP_TEMPLATES,
  buildWhatsAppDirectUrl,
  composeDirectWhatsAppMessage,
  formatWhatsAppDisplay,
  isValidWhatsAppNumber,
  normalizeWhatsAppNumber,
} from '../../lib/whatsappUtils';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import {
  MessageCircle,
  Send,
  UserCheck,
  Plus,
  Edit,
  Trash2,
  Search,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Building2,
  Users,
  School,
  Store,
  Save,
  Phone,
  FileText,
  Eye,
  Power,
} from 'lucide-react';

type CategoryTab = 'all' | DirectWhatsAppRecipientCategory;
type StatusFilter = 'all' | 'active' | 'inactive';

interface ContactFormState {
  category: DirectWhatsAppRecipientCategory;
  name: string;
  phone: string;
  roleOrUnit: string;
  organizationName: string;
  notes: string;
  isActive: boolean;
}

const getCategoryIcon = (category: DirectWhatsAppRecipientCategory) => {
  switch (category) {
    case 'internal_sppg':
      return <Users className="w-4 h-4 text-blue-700 dark:text-sky-400 shrink-0" />;
    case 'yayasan':
      return <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />;
    case 'pic_lembaga':
      return <School className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />;
    case 'mitra_supplier':
      return <Store className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />;
  }
};

export const DirectWhatsAppModule: React.FC = () => {
  const {
    directWhatsAppSender,
    updateDirectWhatsAppSender,
    directWhatsAppContacts,
    addDirectWhatsAppContact,
    updateDirectWhatsAppContact,
    deleteDirectWhatsAppContact,
    syncDirectWhatsAppFromMaster,
    sppgConfig,
    addToast,
  } = useApp();

  // Sender form state synced with store
  const [senderDraft, setSenderDraft] = useState<DirectWhatsAppSender>(directWhatsAppSender);
  const [senderError, setSenderError] = useState('');
  const [isSavingSender, setIsSavingSender] = useState(false);

  useEffect(() => {
    setSenderDraft(directWhatsAppSender);
  }, [directWhatsAppSender]);

  // Directory filters
  const [activeTab, setActiveTab] = useState<CategoryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Create / Update Contact Modal
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<DirectWhatsAppContact | null>(null);
  const [contactError, setContactError] = useState('');
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [contactForm, setContactForm] = useState<ContactFormState>({
    category: 'internal_sppg',
    name: '',
    phone: '',
    roleOrUnit: '',
    organizationName: sppgConfig.sppgName || '',
    notes: '',
    isActive: true,
  });

  // Read / Detail Contact Modal
  const [detailContact, setDetailContact] = useState<DirectWhatsAppContact | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<DirectWhatsAppContact | null>(null);

  // Sync loading state & quick toggle state
  const [isSyncing, setIsSyncing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Direct Composer state
  const [selectedContactId, setSelectedContactId] = useState<string>(() => {
    const firstActive = directWhatsAppContacts.find(c => c.isActive);
    return firstActive?.id || directWhatsAppContacts[0]?.id || '';
  });
  const [composerBody, setComposerBody] = useState<string>(
    DEFAULT_WHATSAPP_TEMPLATES[0]?.body ||
      `Yth. Bapak/Ibu,\nBerikut informasi koordinasi operasional dari ${sppgConfig.sppgName || 'SPPG'}.`
  );
  const [copiedType, setCopiedType] = useState<'message' | 'link' | null>(null);

  // Ensure selectedContactId stays valid when list changes
  useEffect(() => {
    if (directWhatsAppContacts.length === 0) {
      if (selectedContactId) setSelectedContactId('');
      return;
    }
    if (!directWhatsAppContacts.some(c => c.id === selectedContactId)) {
      const next = directWhatsAppContacts.find(c => c.isActive) || directWhatsAppContacts[0];
      setSelectedContactId(next?.id || '');
    }
  }, [directWhatsAppContacts, selectedContactId]);

  // Category counts (total & active)
  const categoryStats = useMemo(() => {
    const stats: Record<CategoryTab, { total: number; active: number }> = {
      all: { total: directWhatsAppContacts.length, active: 0 },
      internal_sppg: { total: 0, active: 0 },
      yayasan: { total: 0, active: 0 },
      pic_lembaga: { total: 0, active: 0 },
      mitra_supplier: { total: 0, active: 0 },
    };
    directWhatsAppContacts.forEach(c => {
      stats[c.category].total += 1;
      if (c.isActive) {
        stats.all.active += 1;
        stats[c.category].active += 1;
      }
    });
    return stats;
  }, [directWhatsAppContacts]);

  // Filtered directory list
  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = q.replace(/[^\d]/g, '');
    return directWhatsAppContacts.filter(c => {
      if (activeTab !== 'all' && c.category !== activeTab) return false;
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'inactive' && c.isActive) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && normalizeWhatsAppNumber(c.phone).includes(qDigits)) ||
        (c.roleOrUnit || '').toLowerCase().includes(q) ||
        (c.organizationName || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
      );
    });
  }, [directWhatsAppContacts, activeTab, statusFilter, searchQuery]);

  // Categories to render in directory (either all 4 grouped sections, or single selected category)
  const visibleCategorySections = useMemo(() => {
    if (activeTab === 'all') {
      return DIRECT_WHATSAPP_CATEGORIES;
    }
    return DIRECT_WHATSAPP_CATEGORIES.filter(cat => cat.key === activeTab);
  }, [activeTab]);

  const selectedContact = useMemo(
    () => directWhatsAppContacts.find(c => c.id === selectedContactId) || null,
    [directWhatsAppContacts, selectedContactId]
  );

  // Final composed message & wa.me URL
  const finalPreviewMessage = useMemo(
    () =>
      composeDirectWhatsAppMessage({
        body: composerBody,
        sender: senderDraft,
        recipient: selectedContact || undefined,
      }),
    [composerBody, senderDraft, selectedContact]
  );

  const canSendDirect = Boolean(
    selectedContact && isValidWhatsAppNumber(selectedContact.phone) && finalPreviewMessage.trim().length > 0
  );

  const directWaUrl = useMemo(() => {
    if (!selectedContact || !isValidWhatsAppNumber(selectedContact.phone)) return '#';
    return buildWhatsAppDirectUrl(selectedContact.phone, finalPreviewMessage);
  }, [selectedContact, finalPreviewMessage]);

  const handleSaveSender = async (e: React.FormEvent) => {
    e.preventDefault();
    setSenderError('');
    setIsSavingSender(true);
    try {
      const res = await updateDirectWhatsAppSender(senderDraft);
      if (!res.ok) {
        setSenderError(res.error || 'Gagal menyimpan pengaturan pengirim.');
      }
    } finally {
      setIsSavingSender(false);
    }
  };

  const openAddContactModal = (presetCategory?: DirectWhatsAppRecipientCategory) => {
    const targetCat: DirectWhatsAppRecipientCategory =
      presetCategory || (activeTab !== 'all' ? activeTab : 'internal_sppg');
    const defaultOrg =
      targetCat === 'internal_sppg'
        ? sppgConfig.sppgName || ''
        : targetCat === 'yayasan'
        ? sppgConfig.foundationName || 'Yayasan Hafshawaty'
        : '';

    setEditingContact(null);
    setContactError('');
    setContactForm({
      category: targetCat,
      name: '',
      phone: '',
      roleOrUnit: '',
      organizationName: defaultOrg,
      notes: '',
      isActive: true,
    });
    setIsContactModalOpen(true);
  };

  const openEditContactModal = (contact: DirectWhatsAppContact) => {
    setEditingContact(contact);
    setContactError('');
    setContactForm({
      category: contact.category,
      name: contact.name,
      phone: contact.phone,
      roleOrUnit: contact.roleOrUnit || '',
      organizationName: contact.organizationName || '',
      notes: contact.notes || '',
      isActive: contact.isActive !== false,
    });
    setIsContactModalOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    setIsSavingContact(true);
    try {
      if (editingContact) {
        const res = await updateDirectWhatsAppContact(editingContact.id, {
          category: contactForm.category,
          name: contactForm.name,
          phone: contactForm.phone,
          roleOrUnit: contactForm.roleOrUnit,
          organizationName: contactForm.organizationName,
          notes: contactForm.notes,
          isActive: contactForm.isActive,
        });
        if (!res.ok) {
          setContactError(res.error || 'Gagal memperbarui kontak penerima.');
          return;
        }
        if (detailContact?.id === editingContact.id && res.contact) {
          setDetailContact(res.contact);
        }
      } else {
        const res = await addDirectWhatsAppContact({
          category: contactForm.category,
          name: contactForm.name,
          phone: contactForm.phone,
          roleOrUnit: contactForm.roleOrUnit,
          organizationName: contactForm.organizationName,
          notes: contactForm.notes,
          isActive: contactForm.isActive,
          sourceType: 'manual',
        });
        if (!res.ok) {
          setContactError(res.error || 'Gagal menambahkan kontak penerima.');
          return;
        }
        if (res.contact) {
          setSelectedContactId(res.contact.id);
        }
      }
      setIsContactModalOpen(false);
    } finally {
      setIsSavingContact(false);
    }
  };

  const handleToggleContactStatus = async (contact: DirectWhatsAppContact) => {
    setTogglingId(contact.id);
    try {
      const res = await updateDirectWhatsAppContact(contact.id, {
        isActive: !contact.isActive,
      });
      if (res.ok && res.contact && detailContact?.id === contact.id) {
        setDetailContact(res.contact);
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleSyncMaster = async () => {
    setIsSyncing(true);
    try {
      await syncDirectWhatsAppFromMaster();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSelectForComposer = (contact: DirectWhatsAppContact) => {
    setSelectedContactId(contact.id);
    const matchingTemplate = DEFAULT_WHATSAPP_TEMPLATES.find(
      t => t.targetCategory === contact.category
    );
    if (matchingTemplate && !composerBody.trim()) {
      setComposerBody(matchingTemplate.body);
    }
  };

  const handleCopy = async (kind: 'message' | 'link', customValue?: string) => {
    const value = customValue ?? (kind === 'message' ? finalPreviewMessage : directWaUrl);
    if (!value || value === '#') return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      addToast(
        'success',
        kind === 'message' ? 'Pesan Disalin' : 'Link WhatsApp Disalin',
        kind === 'message'
          ? 'Isi pesan beserta identitas pengirim telah disalin ke clipboard.'
          : 'Tautan wa.me siap ditempel atau dibagikan.'
      );
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      addToast('warning', 'Gagal Menyalin', 'Browser membatasi akses clipboard otomatis.');
    }
  };

  const activeModalCategoryMeta =
    DIRECT_WHATSAPP_CATEGORIES.find(c => c.key === contactForm.category) ||
    DIRECT_WHATSAPP_CATEGORIES[0];

  const renderContactRow = (contact: DirectWhatsAppContact) => {
    const isSelected = contact.id === selectedContactId;
    const validPhone = isValidWhatsAppNumber(contact.phone);
    const quickMessage = composeDirectWhatsAppMessage({
      body:
        senderDraft.defaultGreeting?.trim() ||
        `Halo ${contact.name}, kami dari ${sppgConfig.sppgName || 'SPPG'}.`,
      sender: senderDraft,
      recipient: contact,
    });
    const quickWaUrl = validPhone ? buildWhatsAppDirectUrl(contact.phone, quickMessage) : '#';

    return (
      <div
        key={contact.id}
        className={`p-3.5 rounded-xl border transition ${
          isSelected
            ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
        }`}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                {getCategoryIcon(contact.category)}
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {contact.name}
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    contact.isActive
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  · {contact.isActive ? 'Aktif' : 'Non-aktif'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {validPhone ? formatWhatsAppDisplay(contact.phone) : contact.phone}
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span>{contact.sourceType === 'manual' ? 'Input Manual' : 'Master Data'}</span>
              </div>

              {(contact.roleOrUnit || contact.organizationName) && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[contact.roleOrUnit, contact.organizationName].filter(Boolean).join(' · ')}
                </p>
              )}

              {contact.notes && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                  {contact.notes}
                </p>
              )}
            </div>

            {/* Direct Message Actions */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectForComposer(contact)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {isSelected ? 'Dipilih' : 'Pilih'}
              </button>

              {validPhone ? (
                <a
                  href={quickWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Chat WhatsApp langsung ke ${contact.name}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Chat WA</span>
                </a>
              ) : (
                <span className="px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                  No. invalid
                </span>
              )}
            </div>
          </div>

          {/* Explicit Manual CRUD Toolbar (Read Detail, Update, Toggle Status, Delete) */}
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
              Diperbarui: {contact.updatedAt || contact.createdAt}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailContact(contact)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Detail</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleContactStatus(contact)}
                disabled={togglingId === contact.id}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition cursor-pointer disabled:opacity-50"
              >
                <Power className="w-3.5 h-3.5" />
                <span>{contact.isActive ? 'Non-aktifkan' : 'Aktifkan'}</span>
              </button>

              <button
                type="button"
                onClick={() => openEditContactModal(contact)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-slate-800 text-xs font-semibold transition cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={() => setDeleteTarget(contact)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Pengaturan & Kirim Direct WhatsApp
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Kelola nomor pengirim dan daftar kontak penerima pada 4 kategori (Petugas Internal SPPG, Yayasan, PIC Lembaga, Mitra Suplier) secara manual.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSyncMaster}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/70 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sinkron Master Data</span>
            </button>

            <button
              type="button"
              onClick={() => openAddContactModal()}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kontak Manual</span>
            </button>
          </div>
        </div>

        {/* Category Summary Strip (4 Kategori Interactive Cards) */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DIRECT_WHATSAPP_CATEGORIES.map((cat, idx) => (
            <div
              key={cat.key}
              className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-2 ${
                activeTab === cat.key
                  ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveTab(cat.key)}
                className="text-left w-full cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {idx + 1}. {cat.shortLabel}
                  </span>
                  {getCategoryIcon(cat.key)}
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {categoryStats[cat.key].total}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {categoryStats[cat.key].active} aktif
                  </span>
                </div>
              </button>

              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab(cat.key)}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Lihat daftar
                </button>
                <button
                  type="button"
                  onClick={() => openAddContactModal(cat.key)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 1: Pengaturan Nomor & Nama Pengirim */}
      <form
        onSubmit={handleSaveSender}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-blue-900/10 dark:bg-sky-500/15 text-[#1E3A8A] dark:text-sky-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Pengaturan Nomor & Nama Pengirim
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Identitas pengirim yang otomatis tercantum saat mengirim pesan Direct WhatsApp.
              </p>
            </div>
          </div>

          {senderDraft.updatedAt && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Diperbarui: {senderDraft.updatedAt}
              {senderDraft.updatedBy ? ` · ${senderDraft.updatedBy}` : ''}
            </span>
          )}
        </div>

        {senderError && (
          <div className="mt-4 p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {senderError}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Nama Pengirim <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={senderDraft.name}
              onChange={e => setSenderDraft(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Contoh: Dr. H. Ahmad Zaini / Admin SPPG"
              maxLength={120}
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Nomor WhatsApp Pengirim <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              value={senderDraft.phone}
              onChange={e => setSenderDraft(prev => ({ ...prev, phone: e.target.value }))}
              placeholder="0812-3456-7890"
              maxLength={32}
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Format aktif:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {isValidWhatsAppNumber(senderDraft.phone)
                  ? formatWhatsAppDisplay(senderDraft.phone)
                  : 'Belum valid (minimal 8 digit)'}
              </span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Jabatan / Unit Pengirim
            </label>
            <input
              type="text"
              value={senderDraft.position || ''}
              onChange={e => setSenderDraft(prev => ({ ...prev, position: e.target.value }))}
              placeholder="Contoh: Kepala SPPG / Petugas Tata Usaha"
              maxLength={120}
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Sapaan Awal Default
            </label>
            <input
              type="text"
              value={senderDraft.defaultGreeting || ''}
              onChange={e =>
                setSenderDraft(prev => ({ ...prev, defaultGreeting: e.target.value }))
              }
              placeholder="Assalamu'alaikum Wr. Wb. / Salam Sejahtera"
              maxLength={300}
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={senderDraft.includeSignature !== false}
              onChange={e =>
                setSenderDraft(prev => ({ ...prev, includeSignature: e.target.checked }))
              }
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Sertakan nama dan nomor pengirim otomatis di akhir pesan WhatsApp</span>
          </label>

          <button
            type="submit"
            disabled={isSavingSender}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingSender ? 'Menyimpan...' : 'Simpan Pengaturan Pengirim'}</span>
          </button>
        </div>
      </form>

      {/* Section 2 & 3: 4-Category Recipient CRUD Directory + Direct WhatsApp Composer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Recipient Directory (7 cols) */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Kelola Daftar Nomor & Nama Penerima (4 Kategori)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tambah, lihat detail, ubah, aktifkan/non-aktifkan, dan hapus kontak secara manual per kategori.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddContactModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kontak</span>
            </button>
          </div>

          {/* Interactive Category Filter Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-[#1E3A8A] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Semua 4 Kategori ({categoryStats.all.total})
            </button>
            {DIRECT_WHATSAPP_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveTab(cat.key)}
                className={`px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === cat.key
                    ? 'bg-[#1E3A8A] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {idx + 1}. {cat.shortLabel} ({categoryStats[cat.key].total})
              </button>
            ))}
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari nama petugas/PIC, nomor WA, yayasan, lembaga, atau suplier..."
                className="w-full pl-9 pr-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <select
              aria-label="Filter status kontak"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as StatusFilter)}
              className="px-3 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 shrink-0"
            >
              <option value="all">Semua Status</option>
              <option value="active">Hanya Aktif</option>
              <option value="inactive">Hanya Non-aktif</option>
            </select>
          </div>

          {/* Grouped 4-Category Sections (or single selected category) */}
          <div className="space-y-5 max-h-[760px] overflow-y-auto pr-1">
            {visibleCategorySections.map((cat, idx) => {
              const sectionContacts = filteredContacts.filter(c => c.category === cat.key);
              const categoryNumber =
                DIRECT_WHATSAPP_CATEGORIES.findIndex(item => item.key === cat.key) + 1;

              return (
                <section
                  key={cat.key}
                  aria-label={cat.label}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 sm:p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5">{getCategoryIcon(cat.key)}</div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {categoryNumber > 0 ? categoryNumber : idx + 1}. {cat.label}
                          <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            ({sectionContacts.length} tampil · {categoryStats[cat.key].total} total)
                          </span>
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cat.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openAddContactModal(cat.key)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah {cat.shortLabel}</span>
                    </button>
                  </div>

                  {sectionContacts.length === 0 ? (
                    <div className="py-5 px-3 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl space-y-2 bg-white/70 dark:bg-slate-900/50">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {searchQuery.trim() || statusFilter !== 'all'
                          ? `Tidak ada kontak ${cat.label} yang cocok dengan filter.`
                          : `Belum ada kontak pada kategori ${cat.label}.`}
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddContactModal(cat.key)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Manual ke {cat.shortLabel}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {sectionContacts.map(contact => renderContactRow(contact))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        {/* Direct WhatsApp Message Composer (5 cols) */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 xl:sticky xl:top-20">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Kirim Pesan Direct WhatsApp
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pilih penerima & kirim pesan langsung via WhatsApp Web / Aplikasi.
                </p>
              </div>
            </div>
          </div>

          {/* Recipient Select */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Penerima Tujuan
            </label>
            <select
              value={selectedContactId}
              onChange={e => setSelectedContactId(e.target.value)}
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <option value="">-- Pilih Penerima dari Daftar --</option>
              {DIRECT_WHATSAPP_CATEGORIES.map(cat => {
                const items = directWhatsAppContacts.filter(c => c.category === cat.key);
                if (items.length === 0) return null;
                return (
                  <optgroup key={cat.key} label={cat.label}>
                    {items.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({formatWhatsAppDisplay(item.phone)})
                        {item.organizationName ? ` — ${item.organizationName}` : ''}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            {selectedContact && (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Kategori:{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {DIRECT_WHATSAPP_CATEGORY_LABEL[selectedContact.category]}
                </span>
                {selectedContact.roleOrUnit ? ` · ${selectedContact.roleOrUnit}` : ''}
              </p>
            )}
          </div>

          {/* Quick Templates */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Template Pesan Cepat</span>
              </label>
              {senderDraft.defaultGreeting?.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    setComposerBody(prev => {
                      const greeting = senderDraft.defaultGreeting?.trim() || '';
                      if (!greeting || prev.startsWith(greeting)) return prev;
                      return `${greeting}\n\n${prev}`.trim();
                    })
                  }
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  + Sisipkan Sapaan
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {DEFAULT_WHATSAPP_TEMPLATES.map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setComposerBody(tpl.body)}
                  className={`text-left px-2.5 py-2 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                    selectedContact?.category === tpl.targetCategory
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tpl.title}
                </button>
              ))}
            </div>
          </div>

          {/* Message Body */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Isi Pesan WhatsApp
            </label>
            <textarea
              rows={5}
              value={composerBody}
              onChange={e => setComposerBody(e.target.value)}
              placeholder="Tulis pesan koordinasi SPPG di sini..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-y"
            />
          </div>

          {/* Live Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Pratinjau Pesan Terkirim</span>
              <span className="tabular-nums">
                Dari: {senderDraft.name || '-'} ({formatWhatsAppDisplay(senderDraft.phone)})
              </span>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 leading-relaxed max-h-40 overflow-y-auto">
              {finalPreviewMessage || 'Isi pesan masih kosong.'}
            </pre>
          </div>

          {/* Send & Copy Actions (Anchor tag, strictly NO window.open) */}
          <div className="space-y-2.5 pt-1">
            {canSendDirect ? (
              <a
                href={directWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Buka & Kirim via WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-sm font-semibold cursor-not-allowed"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Pilih Penerima & Tulis Pesan untuk Mengirim</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCopy('message')}
                disabled={!finalPreviewMessage.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/70 transition cursor-pointer disabled:opacity-50"
              >
                {copiedType === 'message' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'message' ? 'Tersalin' : 'Salin Pesan'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopy('link')}
                disabled={!canSendDirect}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700/70 transition cursor-pointer disabled:opacity-50"
              >
                {copiedType === 'link' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedType === 'link' ? 'Link Tersalin' : 'Salin Link WA'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Update Contact Modal */}
      <Modal
        isOpen={isContactModalOpen}
        onClose={() => setIsContactModalOpen(false)}
        title={editingContact ? 'Edit Kontak Penerima WhatsApp' : 'Tambah Kontak Penerima WhatsApp'}
        subtitle="Kelola nomor dan nama petugas/penerima secara manual pada 4 kategori mitra SPPG."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveContact} className="space-y-4">
          {contactError && (
            <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
              {contactError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Kategori Penerima <span className="text-rose-500">*</span>
            </label>
            <select
              value={contactForm.category}
              onChange={e =>
                setContactForm(prev => ({
                  ...prev,
                  category: e.target.value as DirectWhatsAppRecipientCategory,
                }))
              }
              className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              {DIRECT_WHATSAPP_CATEGORIES.map((cat, idx) => (
                <option key={cat.key} value={cat.key}>
                  {idx + 1}. {cat.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {activeModalCategoryMeta.description}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Nama Petugas / Penerima <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={e => setContactForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Nama lengkap petugas / PIC"
                maxLength={120}
                className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Nomor WhatsApp <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={contactForm.phone}
                onChange={e => setContactForm(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="0812-3456-7890"
                maxLength={32}
                className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              {contactForm.phone.trim() && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {isValidWhatsAppNumber(contactForm.phone)
                    ? `Format wa.me: ${formatWhatsAppDisplay(contactForm.phone)}`
                    : 'Masukkan minimal 8 digit nomor WhatsApp valid'}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Jabatan / Peran Petugas
              </label>
              <input
                type="text"
                value={contactForm.roleOrUnit}
                onChange={e => setContactForm(prev => ({ ...prev, roleOrUnit: e.target.value }))}
                placeholder={activeModalCategoryMeta.rolePlaceholder}
                maxLength={120}
                className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Unit / Yayasan / Lembaga / Perusahaan
              </label>
              <input
                type="text"
                value={contactForm.organizationName}
                onChange={e =>
                  setContactForm(prev => ({ ...prev, organizationName: e.target.value }))
                }
                placeholder={activeModalCategoryMeta.orgPlaceholder}
                maxLength={150}
                className="w-full px-3.5 py-2.5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Catatan (Opsional)
            </label>
            <textarea
              rows={2}
              value={contactForm.notes}
              onChange={e => setContactForm(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Catatan koordinasi atau jam aktif penerima..."
              maxLength={300}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={contactForm.isActive}
              onChange={e => setContactForm(prev => ({ ...prev, isActive: e.target.checked }))}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Kontak aktif dan siap menerima pesan Direct WhatsApp</span>
          </label>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsContactModalOpen(false)}
              className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingContact}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              {isSavingContact
                ? 'Menyimpan...'
                : editingContact
                ? 'Simpan Perubahan'
                : 'Simpan Kontak'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Read / Detail Contact Modal */}
      <Modal
        isOpen={Boolean(detailContact)}
        onClose={() => setDetailContact(null)}
        title={detailContact ? `Detail Kontak — ${detailContact.name}` : 'Detail Kontak'}
        subtitle={
          detailContact ? DIRECT_WHATSAPP_CATEGORY_LABEL[detailContact.category] : undefined
        }
        maxWidth="md"
      >
        {detailContact && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Kategori
                </div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {getCategoryIcon(detailContact.category)}
                  <span>{DIRECT_WHATSAPP_CATEGORY_LABEL[detailContact.category]}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Nomor WhatsApp
                </div>
                <div className="mt-1 font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {isValidWhatsAppNumber(detailContact.phone)
                    ? formatWhatsAppDisplay(detailContact.phone)
                    : detailContact.phone}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Jabatan / Peran
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200">
                  {detailContact.roleOrUnit || '-'}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Instansi / Yayasan / Lembaga / Suplier
                </div>
                <div className="mt-1 text-slate-800 dark:text-slate-200">
                  {detailContact.organizationName || '-'}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs sm:text-sm">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Catatan
              </div>
              <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                {detailContact.notes || 'Tidak ada catatan tambahan.'}
              </p>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 tabular-nums">
              <div>
                Status: {detailContact.isActive ? 'Aktif' : 'Non-aktif'} · Sumber:{' '}
                {detailContact.sourceType === 'manual' ? 'Input Manual' : 'Sinkron Master Data'}
              </div>
              <div>
                Dibuat: {detailContact.createdAt} · Diperbarui: {detailContact.updatedAt} (
                {detailContact.updatedBy})
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailContact;
                    setDetailContact(null);
                    openEditContactModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailContact;
                    setDetailContact(null);
                    setDeleteTarget(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              </div>

              {isValidWhatsAppNumber(detailContact.phone) && (
                <a
                  href={buildWhatsAppDirectUrl(
                    detailContact.phone,
                    composeDirectWhatsAppMessage({
                      body:
                        senderDraft.defaultGreeting?.trim() ||
                        `Halo ${detailContact.name}, kami dari ${sppgConfig.sppgName || 'SPPG'}.`,
                      sender: senderDraft,
                      recipient: detailContact,
                    })
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Chat WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteDirectWhatsAppContact(deleteTarget.id);
          }
        }}
        title="Hapus Kontak Penerima WhatsApp"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name || ''}" (${deleteTarget?.phone || ''}) dari kategori ${
          deleteTarget ? DIRECT_WHATSAPP_CATEGORY_LABEL[deleteTarget.category] : ''
        }?`}
        confirmLabel="Ya, Hapus Kontak"
        isDestructive
      />
    </div>
  );
};
