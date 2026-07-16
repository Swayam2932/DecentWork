"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { Appbar } from '@/components/Appbar';
import { api } from '@/utils/api';
import Link from 'next/link';
import bs58 from 'bs58';
import { Loader2, ExternalLink, Users, Clock, CheckCircle } from 'lucide-react';

interface Task {
  id: number;
  title: string;
  amount: number;
  max_submissions: number;
  current_submissions: number;
  status: string;
  created_at: string;
  options: { image_url: string; vote_count: number }[];
}

export default function Dashboard() {
  const { publicKey, signMessage } = useWallet();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const login = useCallback(async () => {
    if (!publicKey || !signMessage) return;
    try {
      const message = new TextEncoder().encode("Sign into DecentWork to view tasks.");
      const signature = await signMessage(message);
      const res = await api.post('/user/signin', {
        address: publicKey.toString(),
        signature: bs58.encode(signature)
      });
      localStorage.setItem('user_token', res.data.token);
    } catch (err) {
      setError('Authentication failed');
      setLoading(false);
    }
  }, [publicKey, signMessage]);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await api.get('/user/task');
      setTasks(res.data.tasks);
    } catch (err: any) {
      if (err.response?.status === 401) {
        await login();
        // Retry fetch after login
        try {
          const res = await api.get('/user/task');
          setTasks(res.data.tasks);
        } catch {
          setError('Failed to load tasks');
        }
      } else {
        setError('Failed to load tasks');
      }
    } finally {
      setLoading(false);
    }
  }, [login]);

  useEffect(() => {
    if (publicKey) {
      fetchTasks();
    } else {
      setLoading(false);
    }
  }, [publicKey, fetchTasks]);

  return (
    <div className="min-h-screen bg-black text-white selection:bg-indigo-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-10">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">My Tasks</h1>
            <p className="mt-2 text-zinc-400">Track your active tasks and review worker submissions.</p>
          </div>
          <div className="mt-4 sm:mt-0">
            <Link 
              href="/task/new"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-black transition-all hover:bg-zinc-200"
            >
              Create Task
            </Link>
          </div>
        </div>

        {!publicKey ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center backdrop-blur-xl">
            <p className="text-zinc-400">Connect your wallet to view your tasks.</p>
          </div>
        ) : loading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
            {error}
          </div>
        ) : tasks.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center backdrop-blur-xl">
            <p className="text-zinc-400 mb-6">You haven't created any tasks yet.</p>
            <Link 
              href="/task/new"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-indigo-600"
            >
              Create your first task
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {tasks.map(task => (
              <div key={task.id} className="flex flex-col rounded-2xl border border-white/10 bg-white/5 overflow-hidden backdrop-blur-sm transition-all hover:border-indigo-500/50 hover:bg-white/10">
                <div className="p-6 flex-grow">
                  <div className="flex items-start justify-between mb-4">
                    <h3 className="font-bold text-lg line-clamp-2">{task.title}</h3>
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      task.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
                      'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
                    }`}>
                      {task.status}
                    </span>
                  </div>
                  
                  <div className="space-y-3 mb-6">
                    <div className="flex items-center text-sm text-zinc-400 gap-2">
                      <Users className="w-4 h-4" />
                      <span>{task.current_submissions} / {task.max_submissions} submissions</span>
                    </div>
                    <div className="flex items-center text-sm text-zinc-400 gap-2">
                      <Clock className="w-4 h-4" />
                      <span>{new Date(task.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Results</p>
                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                      {task.options.map((opt, i) => (
                        <div key={i} className="relative w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden border border-white/10 group">
                          <img src={opt.image_url} className="w-full h-full object-cover" alt="option" />
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                            <span className="font-bold text-sm">{opt.vote_count}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="bg-white/5 px-6 py-4 border-t border-white/10 flex justify-between items-center">
                  <span className="font-bold text-indigo-400">{task.amount} SOL</span>
                  <Link href={`/task/${task.id}`} className="text-sm font-medium text-white flex items-center gap-1 hover:text-indigo-400 transition-colors">
                    Details <ExternalLink className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
