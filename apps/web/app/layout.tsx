import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'CloudOps Manager', description: 'Infrastructure, applications and incident management' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
