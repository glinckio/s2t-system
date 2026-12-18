import { IntegrationsScreen } from './integrations-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function IntegrationsPage() {
  return <IntegrationsScreen />;
}
