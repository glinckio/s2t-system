import { redirect } from 'next/navigation';

/** Redirect-only segment: nothing to validate for instant navigation. */
export const instant = false;

export default function AdminHome() {
  redirect('/admin/tournaments');
}
