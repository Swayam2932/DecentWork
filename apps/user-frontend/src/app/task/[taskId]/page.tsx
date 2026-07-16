"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import { Appbar } from '@/components/Appbar';
import { api } from '@/utils/api';
import bs58 from 'bs58';
import Link from 'next/link';
import { Loader2, ArrowLeft, Users, Trophy, BarChart3 } from 'lucide-react';

interface TaskOption {
  id: number;
  image_url: string;
  label: string | null;
  vote_count: number;
}

interface TaskDetail {
  id: number;
  title: string;
  description: string | null;
  status: string;
  amount: string;
  per_submission: string;
  max_submissions: number;
  current_submissions: number;
  ai_tags: string[];
  created_at: string;
  options: TaskOption[];
}

export default function TaskDetailPage() {
  const params = useParams();
  const taskId = params.taskId as string;
  const { publicKey, signMessage } = useWallet();
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const ensureAuth = useCallback(async () => {
    if (!publicKey || !signMessage) return;
    const token = localStorage.getItem('user_token');
    if (token) return;
    const message = new TextEncoder().encode("Sign into DecentWork to view tasks.");
    const signature = await signMessage(message);
    const res = await api.post('/user/signin', {
      address: publicKey.toString(),
      signature: bs58.encode(signature)
    });
    localStorage.setItem('user_token', res.data.token);
  }, [publicKey, signMessage]);

  const fetchTask = useCallback(async () => {
    if (!publicKey) return;
    try {
      await ensureAuth();
      const res = await api.get(`/user/task/${taskId}`);
      setTask(res.data.task);
    } catch (err: any) {
      if (err.response?.status === 401) {
        localStorage.removeItem('user_token');
        setError('Session expired. Please reconnect wallet.');
      } else if (err.response?.status === 404) {
        setError('Task not found.');
      } else {
        setError('Failed to load task.');
      }
    } finally {
      setLoading(false);
    }
  }, [publicKey, taskId, ensureAuth]);

  useEffect(() => {
    if (publicKey) {
      fetchTask();
    } else {
      setLoading(false);
    }
  }, [publicKey, fetchTask]);

  const totalVotes = task ? task.options.reduce((sum, o) => sum + o.vote_count, 0) : 0;
  const winningOption = task ? task.options.reduce((best, o) => o.vote_count > best.vote_count ? o : best, task.options[0]) : null;

  return (
    <div className="min-h-screen bg-black text-white selection:bg-indigo-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white transition-colors mb-8">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>

        {loading ? (
          <div className="flex justify-center p-24">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-red-200 text-center">
            {error}
          </div>
        ) : task ? (
          <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                    task.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                    task.status === 'COMPLETED' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' :
                    'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
                  }`}>
                    {task.status}
                  </span>
                </div>
                <h1 className="text-3xl font-extrabold tracking-tight mb-2">{task.title}</h1>
                {task.description && <p className="text-zinc-400 max-w-2xl">{task.description}</p>}
              </div>
              
              <div className="flex-shrink-0 bg-gradient-to-br from-indigo-500/20 to-purple-500/10 border border-indigo-500/30 rounded-2xl p-6 backdrop-blur-md text-center">
                <p className="text-sm font-medium text-indigo-400 mb-1">Total Reward</p>
                <p className="text-3xl font-black text-white">{Number(task.amount)} <span className="text-lg text-indigo-500">SOL</span></p>
              </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
                <Users className="w-5 h-5 text-zinc-400 mx-auto mb-2" />
                <p className="text-2xl font-bold">{task.current_submissions}</p>
                <p className="text-xs text-zinc-500">of {task.max_submissions}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
                <BarChart3 className="w-5 h-5 text-zinc-400 mx-auto mb-2" />
                <p className="text-2xl font-bold">{totalVotes}</p>
                <p className="text-xs text-zinc-500">Total Votes</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
                <Trophy className="w-5 h-5 text-zinc-400 mx-auto mb-2" />
                <p className="text-2xl font-bold">{Number(task.per_submission).toFixed(4)}</p>
                <p className="text-xs text-zinc-500">SOL / Vote</p>
              </div>
            </div>

            {/* Options Grid */}
            <div className="space-y-4 border-t border-white/10 pt-6">
              <h3 className="text-xl font-bold">Results</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {task.options.map((opt) => {
                  const pct = totalVotes > 0 ? Math.round((opt.vote_count / totalVotes) * 100) : 0;
                  const isWinner = winningOption?.id === opt.id && totalVotes > 0;
                  return (
                    <div key={opt.id} className={`relative rounded-2xl border-2 overflow-hidden ${isWinner ? 'border-emerald-500/60' : 'border-white/10'} bg-white/5`}>
                      {isWinner && (
                        <div className="absolute top-3 right-3 z-10 bg-emerald-500 text-white text-xs font-bold px-2 py-1 rounded-full">
                          🏆 Leading
                        </div>
                      )}
                      <div className="aspect-video w-full overflow-hidden bg-black">
                        <img src={opt.image_url} alt={opt.label || 'option'} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-4">
                        {opt.label && <p className="font-medium mb-2">{opt.label}</p>}
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm text-zinc-400">{opt.vote_count} votes</span>
                          <span className="text-sm font-bold">{pct}%</span>
                        </div>
                        <div className="w-full bg-white/10 rounded-full h-2">
                          <div className={`h-2 rounded-full transition-all ${isWinner ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
