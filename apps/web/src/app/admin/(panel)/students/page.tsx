import { StudentsScreen } from './students-screen';

/** Authenticated, client-rendered screen: no static shell to validate for instant navigation. */
export const instant = false;

export default function StudentsPage() {
  return <StudentsScreen />;
}
