"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import bs58 from 'bs58';
import { Appbar } from '@/components/Appbar';
import { api } from '@/utils/api';
import { Loader2, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

interface Task {
  id: number;
  title: string;
  description: string;
  amount: number;
  per_submission: number;
  ai_tags: string[];
  options: { id: number; image_url: string; label: string | null }[];
}

export default function NextTask() {
  const { publicKey, signMessage } = useWallet();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loginAndFetch = useCallback(async () => {
    if (!publicKey || !signMessage) return;
    try {
      let token = localStorage.getItem('worker_token');
      if (!token) {
        const message = new TextEncoder().encode("Sign into DecentWork to solve tasks.");
        const signature = await signMessage(message);
        const res = await api.post('/worker/signin', {
          address: publicKey.toString(),
          signature: bs58.encode(signature),
          skills: ["data-labeling", "voting"] // can be dynamic
        });
        token = res.data.token;
        localStorage.setItem('worker_token', token!);
      }
      
      const res = await api.get('/worker/nextTask');
      if (res.data.tasks && res.data.tasks.length > 0) {
        setTask(res.data.tasks[0]);
      } else {
        setTask(null);
      }
    } catch (err: any) {
      if (err.response?.status === 401) {
        localStorage.removeItem('worker_token');
        setError('Session expired. Please reconnect wallet.');
      } else {
        setError('Failed to fetch tasks.');
      }
    } finally {
      setLoading(false);
    }
  }, [publicKey, signMessage]);

  useEffect(() => {
    if (publicKey) {
      loginAndFetch();
    } else {
      setLoading(false);
    }
  }, [publicKey, loginAndFetch]);

  const handleVote = async (optionId: number) => {
    if (!task) return;
    setSubmittingId(optionId);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/worker/submission', {
        task_id: task.id,
        option_id: optionId
      });
      
      if (res.data.is_toxic_flag) {
        setError('Your submission was flagged by AI moderation.');
      } else {
        setSuccessMsg(`Successfully earned ${task.per_submission} SOL!`);
        setTimeout(() => {
          setSuccessMsg('');
          setLoading(true);
          loginAndFetch();
        }, 1500);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit vote.');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-emerald-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        {!publicKey ? (
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-12 text-center backdrop-blur-xl">
            <h2 className="text-2xl font-bold mb-4">Connect Wallet to Start Earning</h2>
            <p className="text-emerald-100/60">You need a Solana wallet to receive your instant payouts.</p>
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center p-24 space-y-4">
            <Loader2 className="h-10 w-10 animate-spin text-emerald-500" />
            <p className="text-emerald-500/60 font-medium animate-pulse">Finding best task match...</p>
          </div>
        ) : task ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 mb-4">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-emerald-300">AI Verified Task</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-2">{task.title}</h1>
                {task.description && <p className="text-lg text-emerald-100/60 max-w-2xl">{task.description}</p>}
                
                <div className="flex flex-wrap gap-2 mt-4">
                  {task.ai_tags.map(tag => (
                    <span key={tag} className="px-2 py-1 bg-white/5 border border-white/10 rounded-md text-xs text-zinc-300">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
              
              <div className="flex-shrink-0 bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 rounded-2xl p-6 backdrop-blur-md text-center">
                <p className="text-sm font-medium text-emerald-400 mb-1">Reward</p>
                <p className="text-3xl font-black text-white">{Number(task.per_submission).toFixed(4)} <span className="text-lg text-emerald-500">SOL</span></p>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                <p>{error}</p>
              </div>
            )}
            
            {successMsg && (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-400">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                <p className="font-bold">{successMsg}</p>
              </div>
            )}

            <div className="pt-6 border-t border-emerald-500/10">
              <h3 className="text-xl font-bold mb-6 text-center">Select the best option:</h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 gap-6">
                {task.options.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => handleVote(opt.id)}
                    disabled={submittingId !== null || !!successMsg}
                    className="group relative overflow-hidden rounded-2xl border-2 border-transparent bg-white/5 p-2 transition-all hover:border-emerald-500 hover:bg-emerald-500/10 disabled:opacity-50 disabled:hover:border-transparent"
                  >
                    <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                      <img 
                        src={opt.image_url} 
                        alt="option" 
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    {opt.label && (
                      <div className="mt-3 text-center font-medium text-zinc-300 group-hover:text-white">
                        {opt.label}
                      </div>
                    )}
                    
                    {submittingId === opt.id && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-16 text-center backdrop-blur-xl">
            <h2 className="text-3xl font-bold mb-4 text-white">No tasks available right now</h2>
            <p className="text-emerald-100/60 mb-8 max-w-md mx-auto">
              Our AI couldn't find any active tasks matching your profile. Check back later!
            </p>
            <Link 
              href="/"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/30 px-6 py-3 text-sm font-semibold text-emerald-300 transition-all hover:bg-emerald-500/30"
            >
              Back to Home
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
