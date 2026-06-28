"use client";
import React from 'react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import Link from 'next/link';

export const Appbar = () => {
  return (
    <nav className="sticky top-0 z-50 w-full border-b border-emerald-500/20 bg-black/50 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-lg shadow-emerald-500/20 group-hover:scale-105 transition-transform duration-300">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <span className="bg-gradient-to-r from-emerald-100 to-emerald-400 bg-clip-text text-xl font-bold tracking-tight text-transparent">
            Worker Hub
          </span>
        </Link>
        <div className="flex items-center gap-6">
          <Link href="/payouts" className="text-sm font-medium text-emerald-200/60 hover:text-emerald-300 transition-colors">
            Payouts
          </Link>
          <div className="rounded-xl overflow-hidden shadow-lg shadow-emerald-500/10">
            <WalletMultiButton style={{
              background: 'linear-gradient(to right, #10b981, #14b8a6)',
              fontFamily: 'inherit',
              fontWeight: '600',
              borderRadius: '0.75rem',
            }} />
          </div>
        </div>
      </div>
    </nav>
  );
};
