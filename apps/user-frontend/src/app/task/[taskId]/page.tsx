"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useWallet } from '@solana/wallet-adapter-react';
import { Appbar } from '@/components/Appbar';
import { api } from '@/utils/api';
import { Loader2, ArrowLeft, Users, Clock } from 'lucide-react';
import Link from 'next/link';

interface TaskDetail {
  id: number;
  title: string;
  description: string;
  amount: number;
  max_submissions: number;
  current_submissions: number;
  status: string;
  created_at: string;
  ai_tags: string[];
  options: { id: number; image_url: string; label: string; vote_count: number }[];
}

export default function TaskDetail() {
  const { taskId } = useParams();
  const { publicKey } = useWallet();
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTask = useCallback(async () => {
    try {
      // In a real app, we'd have a specific GET /task/:id endpoint.
      // Since our router only has GET /task which returns all, we will fetch all and filter for now.
      const res = await api.get('/user/task');
      const found = res.data.tasks.find((t: any) => t.id === Number(taskId));
      if (found) {
        setTask(found);
      } else {
        setError('Task not found');
      }
    } catch (err) {
      setError('Failed to load task details');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (publicKey) fetchTask();
    else setLoading(false);
  }, [publicKey, fetchTask]);

  if (!publicKey) {
    return (
      <div className="min-h-screen bg-black text-white">
        <Appbar />
        <div className="flex justify-center p-24 text-zinc-400">Please connect wallet.</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white selection:bg-indigo-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors mb-8">
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>

        {loading ? (
          <div className="flex justify-center p-24">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
          </div>
        ) : error || !task ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
            {error || 'Task not found'}
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div>
                <h1 className="text-3xl font-extrabold tracking-tight mb-2">{task.title}</h1>
                <p className="text-zinc-400 max-w-2xl">{task.description}</p>
                <div className="flex gap-4 mt-6">
                  <div className="flex items-center gap-2 text-sm text-zinc-300 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10">
                    <Users className="w-4 h-4 text-indigo-400" />
                    <span>{task.current_submissions} / {task.max_submissions}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-zinc-300 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10">
                    <Clock className="w-4 h-4 text-indigo-400" />
                    <span>{new Date(task.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              
              <div className="flex flex-col items-end gap-2">
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                  task.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
                  'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
                }`}>
                  {task.status}
                </span>
                <span className="text-2xl font-black text-indigo-400">{task.amount} SOL</span>
              </div>
            </div>

            <div className="pt-8 border-t border-white/10">
              <h2 className="text-xl font-bold mb-6">Results</h2>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {task.options.map(opt => (
                  <div key={opt.id} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 transition-all hover:border-indigo-500/50">
                    <div className="aspect-video w-full overflow-hidden bg-black">
                      <img src={opt.image_url} alt="option" className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <div className="p-4 flex items-center justify-between">
                      <span className="font-medium text-zinc-300">{opt.label || `Option ${opt.id}`}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-black text-white">{opt.vote_count}</span>
                        <span className="text-xs text-zinc-500 font-bold uppercase">Votes</span>
                      </div>
                    </div>
                    
                    {/* Progress Bar overlay at bottom */}
                    <div className="absolute bottom-0 left-0 h-1 bg-indigo-500 transition-all" style={{ width: `${task.current_submissions > 0 ? (opt.vote_count / task.current_submissions) * 100 : 0}%` }}></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
