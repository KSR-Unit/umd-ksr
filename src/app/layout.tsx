import type { Metadata, Viewport } from 'next';
import { Kanit } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { FeedbackProvider } from '@/components/ui/ToastProvider';
import { TrainingModeBanner } from '@/components/layout/TrainingModeBanner';

const kanit = Kanit({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ระบบรายงานผลการดำเนินงาน | ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  description:
    'ระบบรายงานผลการดำเนินงาน ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน รายงานผลการไกล่เกลี่ย คำขอเงินกองทุนยุติธรรม และการประเมินองค์กรต้นแบบ',
  icons: {
    icon: '/logo-center.png',
    shortcut: '/logo-center.png',
    apple: '/logo-center.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#2563eb',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className={`${kanit.className} flex min-h-dvh flex-col antialiased lg:h-dvh lg:overflow-hidden`}>
        <AuthProvider>
          <TrainingModeBanner />
          <FeedbackProvider>{children}</FeedbackProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
