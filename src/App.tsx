/**
 * E-SPPG TMG2 MANAGEMENT SYSTEM
 * Electronic Sistem Informasi Satuan Pelayanan Pemenuhan Gizi
 * SPPG Probolinggo Krejengan Temenggungan 2 - Yayasan Hafshawaty
 * Program Makan Bergizi Gratis (MBG)
 */

import React, { useState } from 'react';
import { AppProvider, useApp } from './lib/store';
import { ModuleKey } from './types';
import { canRoleAccessModule, getDefaultModuleForRole } from './lib/routeGuard';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/common/Toast';
import { DashboardSkeleton, ModuleSkeleton } from './components/common/SkeletonLoader';
import { AuthGuard } from './components/auth/AuthGuard';
import { Forbidden403Page } from './components/auth/Forbidden403Page';

// Module Components
import { DashboardModule } from './components/modules/DashboardModule';
import { MasterDataModule } from './components/modules/MasterDataModule';
import { NutritionMenuModule } from './components/modules/NutritionMenuModule';
import { InstitutionsModule } from './components/modules/InstitutionsModule';
import { ProcurementModule } from './components/modules/ProcurementModule';
import { InventoryModule } from './components/modules/InventoryModule';
import { FacilityInventoryModule } from './components/modules/FacilityInventoryModule';
import { ProductionModule } from './components/modules/ProductionModule';
import { DistributionModule } from './components/modules/DistributionModule';
import { PICIncentiveModule } from './components/modules/PICIncentiveModule';
import { VolunteerIncentiveModule } from './components/modules/VolunteerIncentiveModule';
import { PettyCashModule } from './components/modules/PettyCashModule';
import { VolunteersModule } from './components/modules/VolunteersModule';
import { LettersModule } from './components/modules/LettersModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { SupplierPortalModule } from './components/modules/SupplierPortalModule';
import { MenuFlyerModule } from './components/modules/MenuFlyerModule';
import { DirectWhatsAppModule } from './components/modules/DirectWhatsAppModule';
import { DocumentationModule } from './components/modules/DocumentationModule';

const moduleTitles: Record<ModuleKey, string> = {
  dashboard: 'Dashboard Terpadu',
  master_data: 'Master Data Terpadu',
  institutions: 'Penerima Manfaat',
  menu: 'Tugas PLOG',
  menu_flyer: 'Flyer Menu Otomatis',
  procurement: 'Tugas PLOK',
  supplier_portal: 'Portal Mitra Rekanan Supplier & PO',
  inventory: 'Gudang & Stok Bahan Pangan',
  facility_inventory: 'Inventaris & Fasilitas',
  production: 'Tugas Divisi',
  distribution: 'Distribusi & Armada Pengiriman',
  pic_incentives: 'Insentif PIC Lembaga Penerima Manfaat',
  volunteer_incentives: 'Insentif Harian Relawan',
  petty_cash: 'Kas Petty Cash Operasional',
  volunteers: 'Presensi Relawan',
  letters: 'Tata Persuratan & SPK',
  reports: 'Cetak Laporan',
  documentation: 'Dokumentasi',
  direct_whatsapp: 'Pengaturan & Kirim Direct WhatsApp',
  settings: 'Pengaturan SPPG & Hak Akses',
};

interface MainContentProps {
  activeModule: ModuleKey;
  navigateToModule: (module: ModuleKey) => void;
}

const BUILD_ID_LABEL = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

const MainContent: React.FC<MainContentProps> = ({ activeModule, navigateToModule }) => {
  const { currentUser, roleModuleAccess, isDataHydrating } = useApp();
  const [hasNewerDeployment, setHasNewerDeployment] = useState<boolean>(false);
  const [serverBuildId, setServerBuildId] = useState<string | null>(null);
  const [activeSubTabTitle, setActiveSubTabTitle] = useState<string | undefined>(undefined);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('esppg_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isDesktopSidebarHidden, setIsDesktopSidebarHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('esppg_sidebar_hidden') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  React.useEffect(() => {
    setActiveSubTabTitle(undefined);
  }, [activeModule]);

  React.useEffect(() => {
    const handleSubTabChange = (e: Event) => {
      const detail = (e as CustomEvent<{ module?: ModuleKey; title?: string }>).detail;
      if (!detail) return;
      if (!detail.module || detail.module === activeModule) {
        setActiveSubTabTitle(detail.title || undefined);
      }
    };
    window.addEventListener('sppg-subtab-change', handleSubTabChange);
    return () => window.removeEventListener('sppg-subtab-change', handleSubTabChange);
  }, [activeModule]);

  const handleToggleSidebar = React.useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsMobileSidebarOpen(prev => !prev);
    } else {
      setIsDesktopSidebarHidden(prev => {
        const next = !prev;
        try {
          localStorage.setItem('esppg_sidebar_hidden', String(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    }
  }, []);

  const handleToggleCollapse = React.useCallback(() => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('esppg_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMobileSidebarOpen) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileSidebarOpen]);

  // Non-destructive check for newer published build (does NOT touch user storage)
  React.useEffect(() => {
    if (!import.meta.env.PROD || typeof __APP_BUILD_ID__ === 'undefined') return;
    let cancelled = false;
    const checkBuildVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const payload = (await res.json()) as { buildId?: string };
        if (!cancelled && payload?.buildId && payload.buildId !== __APP_BUILD_ID__) {
          setServerBuildId(payload.buildId);
          setHasNewerDeployment(true);
        }
      } catch {
        // Ignore network/offline errors
      }
    };
    checkBuildVersion();
    const onFocus = () => {
      checkBuildVersion();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const renderModule = () => {
    // Defense-in-depth RBAC boundary check
    if (!canRoleAccessModule(currentUser.role, activeModule, roleModuleAccess)) {
      return (
        <Forbidden403Page
          onBackToHome={() => navigateToModule(getDefaultModuleForRole(currentUser.role, roleModuleAccess))}
        />
      );
    }

    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onNavigate={mod => navigateToModule(mod)} />;
      case 'master_data':
        return <MasterDataModule />;
      case 'institutions':
        return <InstitutionsModule />;
      case 'menu':
        return <NutritionMenuModule />;
      case 'menu_flyer':
        return <MenuFlyerModule />;
      case 'procurement':
        return <ProcurementModule />;
      case 'supplier_portal':
        return <SupplierPortalModule />;
      case 'inventory':
        return <InventoryModule />;
      case 'facility_inventory':
        return <FacilityInventoryModule onNavigate={mod => navigateToModule(mod)} />;
      case 'production':
        return <ProductionModule />;
      case 'distribution':
        return <DistributionModule />;
      case 'pic_incentives':
        return <PICIncentiveModule />;
      case 'volunteer_incentives':
        return <VolunteerIncentiveModule />;
      case 'petty_cash':
        return <PettyCashModule />;
      case 'volunteers':
        return <VolunteersModule />;
      case 'letters':
        return <LettersModule />;
      case 'reports':
        return <ReportsModule onNavigate={mod => navigateToModule(mod)} />;
      case 'documentation':
        return <DocumentationModule onNavigate={mod => navigateToModule(mod)} />;
      case 'direct_whatsapp':
        return <DirectWhatsAppModule />;
      case 'settings':
        return <SettingsModule />;
      default:
        return <DashboardModule onNavigate={mod => navigateToModule(mod)} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col antialiased selection:bg-[#1E3A8A] selection:text-white transition-colors duration-200">
      <div className="flex flex-1 min-h-0">
        {/* Left Sidebar */}
        <Sidebar
          activeModule={activeModule}
          onSelectModule={mod => navigateToModule(mod)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          isDesktopHidden={isDesktopSidebarHidden}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          {/* Unified Single Slim Top Header */}
          <Header
            onToggleSidebar={handleToggleSidebar}
            isMobileSidebarOpen={isMobileSidebarOpen}
            isDesktopSidebarHidden={isDesktopSidebarHidden}
            activeModuleTitle={moduleTitles[activeModule]}
            subItemTitle={activeSubTabTitle}
            onNavigateHome={() => navigateToModule(getDefaultModuleForRole(currentUser.role, roleModuleAccess))}
            onNavigateModule={navigateToModule}
            onRefresh={() => {
              window.dispatchEvent(new CustomEvent('sppg-refresh'));
            }}
          />

          {/* Non-blocking New Build Notification Banner */}
          {hasNewerDeployment && (
            <div className="bg-blue-900 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 print:hidden">
              <span>
                Versi aplikasi terbaru ({serverBuildId}) sudah tersedia di server. Data tersimpan tetap aman saat memuat ulang.
              </span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1 rounded-lg bg-white text-blue-950 font-bold hover:bg-blue-50 transition cursor-pointer"
              >
                Muat Versi Terbaru
              </button>
            </div>
          )}

          {/* Main Body with Spacious Layout */}
          <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">
            {/* Dynamic Module Component with Smooth Page Transition & Skeleton Loading */}
            <div key={activeModule} className="page-transition-enter">
              {isDataHydrating ? (
                activeModule === 'dashboard' ? <DashboardSkeleton /> : <ModuleSkeleton />
              ) : (
                renderModule()
              )}
            </div>
          </main>

          {/* Clean Minimal Footer */}
          <footer className="py-3.5 px-6 border-t border-slate-200/80 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400 bg-white/90 dark:bg-slate-900 mt-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 max-w-7xl mx-auto">
              <div>
                <strong>E-SPPG TMG2</strong> © 2026 Yayasan Hafshawaty · SPPG Probolinggo Krejengan Temenggungan 2
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>Program Makan Bergizi Gratis (MBG) BGN</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  Build {BUILD_ID_LABEL}
                </span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Terjadi kesalahan tampilan.',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('App render error caught by boundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-lg text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center font-bold text-xl">
              !
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Terjadi Gangguan Tampilan Modul
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Data tersimpan tetap aman. Klik tombol di bawah untuk memulihkan tampilan modul.
            </p>
            {this.state.errorMessage && (
              <div className="text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-rose-700 dark:text-rose-300 px-3 py-2 rounded-lg break-words">
                {this.state.errorMessage}
              </div>
            )}
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold transition cursor-pointer"
              >
                Pulihkan Tampilan
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Muat Ulang Halaman
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AuthGate: React.FC = () => {
  return (
    <>
      <AuthGuard>
        {({ activeModule, navigateToModule }) => (
          <MainContent
            activeModule={activeModule}
            navigateToModule={navigateToModule}
          />
        )}
      </AuthGuard>
      <ToastContainer />
    </>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <AuthGate />
      </AppProvider>
    </AppErrorBoundary>
  );
}

