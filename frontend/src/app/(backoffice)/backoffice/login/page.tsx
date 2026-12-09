import type { Metadata } from 'next';
import { StaffLoginForm } from '@/features/backoffice/staff-login-form';
import { STORE_NAME } from '@/lib/store-name';

export const metadata: Metadata = { title: 'Back-office login' };

// The staff login: separate from the store's, whose villagers never reach the back-office.
export default function BackofficeLoginPage() {
  return (
    <>
      <h1 className="text-3xl font-bold">{STORE_NAME} back-office</h1>
      <p>For the store&apos;s staff only. Villagers log in from the store.</p>
      <StaffLoginForm />
    </>
  );
}
