import type { ComponentProps } from 'react';
import { OperationEditor } from '@/features/operations/pages/OperationEditorPage';
import { OperationsPage } from '@/features/operations/pages/OperationsPage';
import AdminManagement from '@/features/admin/pages/AdminManagement';
import { AssetsPage } from '@/features/assets/pages/AssetsPage';
import { AssistantPage } from '@/features/assistant/pages/AssistantPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import SettingsPage from '@/features/settings/pages/SettingsPage';
import type { AppNavItem } from './model/navigation';

type SettingsProps = ComponentProps<typeof SettingsPage>;
type EditorProps = ComponentProps<typeof OperationEditor>;
type DashboardProps = ComponentProps<typeof DashboardPage>;
type AssetsProps = ComponentProps<typeof AssetsPage>;
type OperationsProps = ComponentProps<typeof OperationsPage>;

export function AppPageContent({
  activeNav,
  settingsSection,
  isAdmin,
  settings,
  editor,
  dashboard,
  assets,
  operations,
  error,
}: {
  activeNav: AppNavItem;
  settingsSection: string;
  isAdmin: boolean;
  settings: SettingsProps;
  editor: EditorProps;
  dashboard: DashboardProps;
  assets: AssetsProps;
  operations: OperationsProps;
  error: string;
}) {
  if (activeNav === 'settings') return <SettingsPage key={settingsSection} {...settings} />;
  if (activeNav === 'users' && isAdmin) return <AdminManagement />;
  if (activeNav === 'assistant') return <AssistantPage />;
  if (editor.editingOperation || editor.creatingOperation) return <OperationEditor {...editor} />;

  return (
    <>
      {activeNav === 'overview' && <DashboardPage {...dashboard} />}
      {activeNav !== 'overview' && error && <div className="error">{error}</div>}
      {activeNav === 'assets' && <AssetsPage {...assets} />}
      {activeNav === 'operations' && <OperationsPage {...operations} />}
    </>
  );
}
