import {
  createBrowserRouter,
  RouterProvider,
  useBlocker,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Coins } from 'lucide-react';
// Vite applies these stylesheets through intentional side-effect imports.
// oxlint-disable-next-line import/no-unassigned-import
import '@/ui/login.css';
// oxlint-disable-next-line import/no-unassigned-import
import '@/ui/action-colors.css';
import { useI18n } from '@/i18n/context';
import McpConsentPage from '@/features/mcp/pages/McpConsentPage';
import { AppSidebar } from '@/shared/layout/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/shared/ui/sidebar';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { useOperationEditor } from '@/features/operations/hooks/use-operation-editor';
import { AppProviders } from './AppProviders';
import { AppOverlays } from './AppOverlays';
import { AppPageContent } from './AppPageContent';
import { AppErrorPage } from './AppErrorPage';
import { AppHeader } from './AppHeader';
import { useDisplayPreferences } from './DisplayPreferencesContext';
import { useWorkspaceData } from '@/app/hooks/use-workspace-data';
import { useAuthSession } from '@/features/auth/hooks/use-auth-session';
import { useAppearance } from './AppearanceContext';
import { useOperationActions } from '@/features/operations/hooks/use-operation-actions';
import { useOperationsTable } from '@/features/operations/hooks/use-operations-table';
import { useAssetPrecision } from '@/features/operations/hooks/use-asset-precision';
import { usePortfolioSummary } from '@/features/portfolio/hooks/use-portfolio-summary';
import { isOperationEditorPath, useAppNavigation } from '@/app/hooks/use-app-navigation';
import { useAppShellState } from '@/app/hooks/use-app-shell-state';
import { useDisplayCurrencyPreference } from '@/app/hooks/use-display-currency-preference';
import { usePortfolioPageModel } from '@/app/hooks/use-portfolio-page-model';
import {
  useOperationEditorPageModel,
  useOperationsPageModel,
} from '@/features/operations/hooks/use-operation-page-models';

const portfolioCompositionColors = [
  '#6366f1',
  '#14b8a6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#84cc16',
  '#f97316',
];

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={appRouter} />
    </AppProviders>
  );
}

function AppRouter() {
  const location = useLocation();
  return location.pathname === '/oauth/consent' ? <McpConsentPage /> : <AppContent />;
}

const appRouter = createBrowserRouter([
  {
    path: '*',
    element: <AppRouter />,
    errorElement: <AppErrorPage />,
  },
]);

function AppContent() {
  const { t, language, setLanguage } = useI18n();
  const {
    displayCurrency,
    setDisplayCurrency,
    setPortfolioEurUsdRate,
    eurUsdRateData,
    eurUsdRate,
    currencyMultiplier,
    formatCurrency,
    formatSelectedCurrency,
    formatCurrencyInput,
    currencyInputToEur,
  } = useDisplayPreferences();
  const {
    darkMode,
    selectedTheme,
    setTheme,
    accentColor,
    updateAccentColor,
    primaryHsl,
    primaryForeground,
  } = useAppearance();
  const navigate = useNavigate();
  const { user, setUser, authenticated, checkingSession, login, completeSignOut } = useAuthSession({
    setDisplayCurrency,
    navigate,
  });
  const shellState = useAppShellState(authenticated);
  const {
    operationSearch,
    setOperationSearch,
    operationFilters,
    setOperationFilters,
    commandOpen,
    setCommandOpen,
    notificationsOpen,
    setNotificationsOpen,
    notificationUnread,
    setNotificationUnread,
    importPurchasesOpen,
    setImportPurchasesOpen,
    pendingSignOut,
    setPendingSignOut,
    error,
    setError,
    activityMonths,
    setActivityMonths,
  } = shellState;
  const {
    operations,
    coinCatalog,
    trackedSymbols,
    operationTypes,
    setOperationTypes,
    prices,
    quoteHistory,
    pricesRefreshing,
    updateTrackedSymbols,
    load,
  } = useWorkspaceData({
    authenticated,
    setError,
  });
  const portfolio = usePortfolioSummary({
    authenticated,
    userId: user?.id,
    activityMonths,
    onExchangeRate: setPortfolioEurUsdRate,
  });
  const assetPrecision = useAssetPrecision({ authenticated, userId: user?.id });
  const updateDisplayCurrency = useDisplayCurrencyPreference({
    displayCurrency,
    setDisplayCurrency,
    setUser,
  });
  const portfolioPage = usePortfolioPageModel({
    portfolio,
    language,
    activityMonths,
    coinCatalog,
    displayCurrency,
    formatSelectedCurrency,
  });
  const operationEditor = useOperationEditor({
    operationTypes,
    setOperationTypes,
    displayCurrency,
    currencyMultiplier,
    eurUsdRate,
    prices: prices.prices,
    load,
    navigate,
    setError,
  });
  const operationActions = useOperationActions({
    operations,
    operationTypes,
    load,
    displayCurrency,
    currencyMultiplier,
  });
  const {
    deleteOperationTarget,
    setDeleteOperationTarget,
    deleteSelectedOpen,
    setDeleteSelectedOpen,
    deletePending,
    operationRowSelection,
    setOperationRowSelection,
    remove,
    removeSelected,
    exportSelected,
  } = operationActions;
  const {
    creatingOperation,
    setCreatingOperation,
    setEditingOperation,
    editOperation,
    createOperation,
    resetEditingOperation,
    initializeNewOperation,
  } = operationEditor;
  const { activeNav, settingsSection, navTo } = useAppNavigation({
    navigate,
    operations,
    creatingOperation,
    initializeNewOperation,
    resetEditingOperation,
    setCreatingOperation,
    setEditingOperation,
  });
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      operationEditor.isDirty &&
      isOperationEditorPath(currentLocation.pathname) &&
      nextLocation.pathname !== currentLocation.pathname,
  );
  const { table: operationsTable } = useOperationsTable({
    operations,
    operationTypes,
    operationFilters,
    operationSearch,
    operationPriceChanges: portfolio?.operationPriceChanges ?? {},
    operationTotals: portfolio?.operationTotals ?? {},
    rowSelection: operationRowSelection,
    onRowSelectionChange: setOperationRowSelection,
  });
  const signOut = async () => {
    if (operationEditor.isDirty) {
      setPendingSignOut(true);
      navigate('/');
      return;
    }
    await completeSignOut();
  };
  const isAdmin = user?.roles.includes('admin') ?? false;
  const pageSettings = {
    user,
    theme: selectedTheme,
    setTheme,
    setLanguage,
    signOut,
    initialSection: settingsSection,
    accentColor,
    setAccentColor: updateAccentColor,
    currency: displayCurrency,
    setCurrency: updateDisplayCurrency,
    eurUsdRate,
    eurUsdRateDate: eurUsdRateData?.date ?? null,
    coinCatalog,
    onTrackedSymbolsChange: updateTrackedSymbols,
    onAssetPrecisionUpdated: assetPrecision.refresh,
    onAvatarChange: (avatar: string | null) =>
      setUser((current) => (current ? { ...current, avatar } : current)),
  };
  const pageEditor = useOperationEditorPageModel({
    editor: operationEditor,
    operationTypes,
    userId: user?.id,
    coinCatalog,
    operations,
    displayCurrency,
    currencyMultiplier,
    formatCurrencyInput,
    currencyInputToEur,
    formatCurrency,
    assetName: portfolioPage.assetName,
    assetLogo: portfolioPage.assetLogo,
    assetPrecision: assetPrecision.settings,
    error,
    userEmail: user?.email ?? '',
  });
  const pageDashboard = {
    error,
    value: portfolioPage.value,
    invested: portfolioPage.invested,
    change: portfolioPage.portfolioChange,
    changePercent: portfolioPage.portfolioChangePercent,
    operationCount: operations.length,
    holdings: portfolioPage.holdings,
    trackedSymbols,
    quoteHistory,
    prices: prices.prices,
    operationsByMonth: portfolioPage.operationsByMonth,
    activityMonths,
    onActivityMonthsChange: setActivityMonths,
    pricesRefreshing,
    formatCurrency,
    formatPortfolioCurrency: portfolioPage.formatPortfolioCurrency,
    assetLogo: portfolioPage.assetLogo,
    assetName: portfolioPage.assetName,
    compositionColors: portfolioCompositionColors,
    onCreateOperation: createOperation,
    onViewAssets: () => navTo('assets'),
    onRefreshPrices: () => void load(true),
  };
  const pageAssets = {
    trackedSymbols,
    holdings: portfolioPage.holdings,
    holdingsBySymbol: portfolioPage.holdingsBySymbol,
    prices: prices.prices,
    currencyMultiplier,
    pricesRefreshing,
    portfolioValue: portfolioPage.value,
    portfolioChange: portfolioPage.portfolioChange,
    portfolioChangePercent: portfolioPage.portfolioChangePercent,
    formatPortfolioCurrency: portfolioPage.formatPortfolioCurrency,
    formatSelectedCurrency,
    assetLogo: portfolioPage.assetLogo,
    assetName: portfolioPage.assetName,
    onRefresh: () => void load(true),
    onOpenSettings: () => navTo('settings', 'application'),
    onCreateOperation: createOperation,
    compositionColors: portfolioCompositionColors,
    operations,
    operationTypes,
    quoteHistory,
  };
  const pageOperations = useOperationsPageModel({
    operations,
    operationTypes,
    portfolioChanges: portfolio?.operationPriceChanges ?? {},
    operationTotals: portfolio?.operationTotals ?? {},
    table: operationsTable,
    search: operationSearch,
    setSearch: setOperationSearch,
    filters: operationFilters,
    setFilters: setOperationFilters,
    rowSelection: operationRowSelection,
    setRowSelection: setOperationRowSelection,
    setDeleteSelectedOpen,
    exportSelected,
    createOperation,
    editOperation,
    setDeleteOperationTarget,
    importOpen: importPurchasesOpen,
    setImportOpen: setImportPurchasesOpen,
    load,
    assetLogo: portfolioPage.assetLogo,
    formatCurrency,
    formatPortfolioCurrency: portfolioPage.formatPortfolioCurrency,
    userEmail: user?.email ?? '',
    assetPrecision: assetPrecision.settings,
  });
  if (checkingSession)
    return (
      <div className="auth-loading">
        <span className="brand-icon">
          <Coins size={20} />
        </span>
      </div>
    );
  if (!authenticated) return <LoginPage onLogin={login} />;

  return (
    <div
      className={`admin-frame${darkMode ? ' dark' : ''}`}
      data-theme={darkMode ? 'dark' : 'light'}
      style={
        {
          '--primary': primaryHsl,
          '--primary-foreground': primaryForeground,
          '--ring': primaryHsl,
          '--sidebar-primary': primaryHsl,
          '--sidebar-ring': primaryHsl,
        } as React.CSSProperties
      }
    >
      <SidebarProvider>
        <AppSidebar
          user={user}
          activeNav={activeNav}
          operationCount={operations.length}
          onNavigate={navTo}
          onNotifications={() => setNotificationsOpen(true)}
        />
        <SidebarInset className="admin-main min-w-0">
          <AppHeader
            activeNav={activeNav}
            user={user}
            darkMode={darkMode}
            selectedTheme={selectedTheme}
            notificationUnread={notificationUnread}
            onThemeChange={setTheme}
            onCommandOpen={() => setCommandOpen(true)}
            onNotificationsOpen={() => setNotificationsOpen(true)}
            onNavigate={navTo}
            onSignOut={() => void signOut()}
          />
          <main className="shell flex flex-col gap-6">
            <AppPageContent
              activeNav={activeNav}
              settingsSection={settingsSection}
              isAdmin={isAdmin}
              settings={pageSettings}
              editor={pageEditor}
              dashboard={pageDashboard}
              assets={pageAssets}
              operations={pageOperations}
              error={error}
            />
          </main>
        </SidebarInset>
      </SidebarProvider>
      <AppOverlays
        commandOpen={commandOpen}
        setCommandOpen={setCommandOpen}
        operations={operations}
        isAdmin={isAdmin}
        onNavigate={navTo}
        onThemeChange={setTheme}
        onOperationSearch={setOperationSearch}
        notificationsOpen={notificationsOpen}
        notificationUnread={notificationUnread}
        setNotificationUnread={setNotificationUnread}
        setNotificationsOpen={setNotificationsOpen}
        onSettings={() => navTo('settings', 'profile')}
        formatCurrency={formatCurrency}
        formatSelectedCurrency={formatSelectedCurrency}
        deleteOperationTarget={deleteOperationTarget}
        setDeleteOperationTarget={setDeleteOperationTarget}
        deletePending={deletePending}
        onDeleteOperation={() => {
          if (deleteOperationTarget) void remove(deleteOperationTarget);
        }}
        deleteSelectedOpen={deleteSelectedOpen}
        setDeleteSelectedOpen={setDeleteSelectedOpen}
        selectedCount={operations.filter((operation) => operationRowSelection[operation.id]).length}
        onDeleteSelected={() => void removeSelected()}
        blockerOpen={blocker.state === 'blocked'}
        onCancelBlockedNavigation={() => {
          if (blocker.state === 'blocked') blocker.reset();
          setPendingSignOut(false);
        }}
        onConfirmBlockedNavigation={() => {
          if (blocker.state === 'blocked') {
            blocker.proceed();
            if (pendingSignOut) {
              setPendingSignOut(false);
              void completeSignOut(false);
            }
          }
        }}
        t={t}
      />
    </div>
  );
}
