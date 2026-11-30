import { SettingsScreen } from './settings-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function SettingsPage() {
  return <SettingsScreen />;
}
