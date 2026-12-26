import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Bill cum Receipt — Peaceful Paws Memorial Services',
  robots: {
    index: false,
    follow: false,
  },
};

export default function PublicBillLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
