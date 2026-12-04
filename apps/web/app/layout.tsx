import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import './globals.css';
import './theme.css';
// Fonts are self-hosted by next/font at build time: no browser requests to Google.
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const heading = Space_Grotesk({ subsets: ['latin'], variable: '--font-heading', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });
// Applies the saved light/dark choice before first paint so the page never flashes the wrong theme.
const themeScript = `try{var t=localStorage.getItem('cloudops-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
export const metadata: Metadata = { title: 'CloudOps Manager', description: 'Infrastructure, applications and incident management' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning className={`${body.variable} ${heading.variable} ${mono.variable}`}>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body>{children}</body>
  </html>;
}
