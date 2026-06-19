import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { WalletProvider }      from '@/components/WalletProvider';
import { SiteNav }             from '@/components/SiteNav';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: 'StellarPass – Privacy-First ZK KYC',
  description:
    'Verify your identity entirely in your browser. No data stored on any server. ZK proof on Stellar.',
  keywords: ['ZK KYC', 'Stellar', 'Zero Knowledge', 'Soroban', 'Privacy', 'NFT Pass'],
  metadataBase: new URL('https://stellarpass.xyz'),
  openGraph: {
    title: 'StellarPass',
    description: 'Client-side KYC with ZK proofs on Stellar',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-[#FDFCF9] text-[#111827] antialiased">
        <WalletProvider>
          <SiteNav />
          {children}
        </WalletProvider>
      </body>
    </html>
  );
}
