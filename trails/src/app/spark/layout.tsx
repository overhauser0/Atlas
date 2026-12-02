import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Spark | Trails',
  description: 'Quick Spark capture for Trails',
  manifest: '/manifest-spark.json',
  icons: {
    icon: '/spark-icon.png',
    apple: '/spark-icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Spark',
  },
};

export default function SparkLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
