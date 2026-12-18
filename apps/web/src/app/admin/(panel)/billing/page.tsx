import { BillingScreen } from './billing-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function BillingPage() {
  return <BillingScreen />;
}
