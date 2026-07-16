"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import bs58 from 'bs58';
import { Appbar } from '@/components/Appbar';
import { api } from '@/utils/api';
import { Loader2, Coins, ArrowRight, Activity, Wallet } from 'lucide-react';
import Link from 'next/link';

export default function Payouts() {
  const { publicKey, signMessage } = useWallet();
  const [balance, setBalance] = useState({ pending: 0, total_earned: 0 });
  const [loading, setLoading] = useState(true);
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [txSignature, setTxSignature] = useState('');

  const login = useCallback(async () => {
    if (!publicKey || !signMessage) return;
    try {
      const message = new TextEncoder().encode("Sign into DecentWork to solve tasks.");
      const signature = await signMessage(message);
      const res = await api.post('/worker/signin', {
        address: publicKey.toString(),
        signature: bs58.encode(signature),
        skills: ["data-labeling", "voting"]
      });
      localStorage.setItem('worker_token', res.data.token);
    } catch (err) {
      setError('Authentication failed');
      setLoading(false);
    }
  }, [publicKey, signMessage]);

  const fetchBalance = useCallback(async () => {
    try {
      const res = await api.get('/worker/balance');
      setBalance({
        pending: Number(res.data.pending_amount),
        total_earned: Number(res.data.total_earned)
      });
    } catch (err: any) {
      if (err.response?.status === 401) {
        await login();
        // Retry fetch after login
        try {
          const res = await api.get('/worker/balance');
          setBalance({
            pending: Number(res.data.pending_amount),
            total_earned: Number(res.data.total_earned)
          });
        } catch {
          setError('Failed to fetch balance');
        }
      } else {
        setError('Failed to fetch balance');
      }
    } finally {
      setLoading(false);
    }
  }, [login]);

  useEffect(() => {
    if (publicKey) {
      fetchBalance();
    } else {
      setLoading(false);
    }
  }, [publicKey, fetchBalance]);

  const handlePayout = async () => {
    if (balance.pending <= 0) return;
    setIsRequesting(true);
    setError('');
    setSuccess('');
    setTxSignature('');
    
    try {
      const res = await api.post('/worker/payout');
      setSuccess('Payout successful!');
      setTxSignature(res.data.payout.signature);
      fetchBalance(); // refresh balances
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to process payout.');
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-emerald-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8 border-b border-emerald-500/10 pb-5">
          <h1 className="text-3xl font-extrabold tracking-tight">Earnings & Payouts</h1>
          <p className="mt-2 text-emerald-100/60">Withdraw your pending SOL directly to your wallet.</p>
        </div>

        {!publicKey ? (
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-12 text-center backdrop-blur-xl">
            <Wallet className="w-12 h-12 text-emerald-500/50 mx-auto mb-4" />
            <p className="text-emerald-100/60">Connect your wallet to view your earnings.</p>
          </div>
        ) : loading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
          </div>
        ) : (
          <div className="space-y-6">
            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
                {error}
              </div>
            )}
            
            {success && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-emerald-400">
                <p className="font-bold text-lg mb-2">{success}</p>
                {txSignature && (
                  <a 
                    href={`https://explorer.solana.com/tx/${txSignature}?cluster=devnet`} 
                    target="_blank" 
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm underline hover:text-emerald-300 transition-colors"
                  >
                    View on Solana Explorer <ArrowRight className="w-4 h-4" />
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Pending Balance Card */}
              <div className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-900/40 to-black p-8 backdrop-blur-xl">
                <div className="absolute top-0 right-0 -mr-8 -mt-8 h-32 w-32 rounded-full bg-emerald-500/10 blur-2xl"></div>
                
                <div className="flex items-center gap-3 mb-4 text-emerald-400">
                  <Activity className="w-6 h-6" />
                  <h2 className="text-lg font-medium">Pending Balance</h2>
                </div>
                
                <div className="mb-8">
                  <span className="text-5xl font-black text-white">{balance.pending.toFixed(4)}</span>
                  <span className="ml-2 text-xl font-medium text-emerald-500">SOL</span>
                </div>
                
                <button
                  onClick={handlePayout}
                  disabled={isRequesting || balance.pending <= 0}
                  className="w-full group flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-4 font-bold text-black shadow-lg shadow-emerald-500/25 transition-all hover:bg-emerald-400 disabled:opacity-50 disabled:hover:bg-emerald-500"
                >
                  {isRequesting ? (
                    <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</>
                  ) : balance.pending > 0 ? (
                    <>Withdraw to Wallet <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" /></>
                  ) : (
                    'Nothing to Withdraw'
                  )}
                </button>
              </div>

              {/* Total Earned Card */}
              <div className="rounded-3xl border border-white/5 bg-white/5 p-8 backdrop-blur-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-4 text-zinc-400">
                    <Coins className="w-6 h-6" />
                    <h2 className="text-lg font-medium">Total Lifetime Earnings</h2>
                  </div>
                  
                  <div>
                    <span className="text-4xl font-bold text-white">{balance.total_earned.toFixed(4)}</span>
                    <span className="ml-2 text-lg font-medium text-zinc-500">SOL</span>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-white/5">
                  <Link 
                    href="/tasks/next" 
                    className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                  >
                    Earn more SOL <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
