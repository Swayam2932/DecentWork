"use client";

import React, { useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey, SystemProgram, Transaction, Connection, clusterApiUrl } from '@solana/web3.js';
import bs58 from 'bs58';
import { api } from '@/utils/api';
import { Appbar } from '@/components/Appbar';
import { Sparkles, UploadCloud, Plus, Loader2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function NewTask() {
  const { publicKey, signMessage, signTransaction } = useWallet();
  const router = useRouter();
  
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reward, setReward] = useState('0.1'); // SOL amount
  const [maxSubmissions, setMaxSubmissions] = useState('100');
  
  const [options, setOptions] = useState<{ file: File; previewUrl: string; label: string }[]>([]);
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleAiDraft = async () => {
    if (!title) {
      setError('Please enter a short title first for AI to expand upon.');
      return;
    }
    setError('');
    setIsGenerating(true);
    try {
      // For now we don't strictly require auth for the draft, but the backend does.
      // We will ensure user is signed in first.
      await ensureAuth();
      const res = await api.post('/user/ai/draft', { brief: title });
      setTitle(res.data.title || title);
      setDescription(res.data.description || description);
      if (res.data.suggested_sol_reward) setReward(res.data.suggested_sol_reward.toString());
      if (res.data.max_submissions) setMaxSubmissions(res.data.max_submissions.toString());
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to generate draft via AI.');
    } finally {
      setIsGenerating(false);
    }
  };

  const ensureAuth = async () => {
    if (!publicKey || !signMessage) throw new Error('Wallet not connected');
    const token = localStorage.getItem('user_token');
    if (token) return; // Already have a token
    
    const message = new TextEncoder().encode("Sign into DecentWork to create tasks.");
    const signature = await signMessage(message);
    const res = await api.post('/user/signin', {
      address: publicKey.toString(),
      signature: bs58.encode(signature)
    });
    localStorage.setItem('user_token', res.data.token);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).map(file => ({
        file,
        previewUrl: URL.createObjectURL(file),
        label: ''
      }));
      setOptions([...options, ...newFiles]);
    }
  };

  const removeOption = (index: number) => {
    setOptions(options.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!publicKey || !signTransaction) {
      setError('Please connect your wallet.');
      return;
    }
    if (!title || options.length < 2) {
      setError('Title and at least 2 options are required.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await ensureAuth();

      // 1. Upload files to S3 via presigned URLs
      // In dev environment, backend will return a local upload URL fallback
      const uploadedOptions = await Promise.all(options.map(async (opt) => {
        const preRes = await api.get(`/user/presignedUrl?taskId=0&fileName=${opt.file.name}`);
        const { uploadUrl, fields, s3Key, cdnUrl } = preRes.data;
        
        const formData = new FormData();
        Object.keys(fields).forEach(key => formData.append(key, fields[key]));
        formData.append('file', opt.file);
        
        // Use fetch for the actual upload to not trigger interceptors if it's external S3
        await fetch(uploadUrl, { method: 'POST', body: formData });
        
        return { image_url: cdnUrl, s3_key: s3Key, label: opt.label };
      }));

      // 2. Pay Escrow via Solana Smart Contract
      // For the stub implementation in backend, we generate a dummy tx signature.
      // In production, we build the Anchor instruction here, sign and send.
      const connection = new Connection(clusterApiUrl('devnet'));
      const tx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: new PublicKey('11111111111111111111111111111111'), // Stub escrow PDA
          lamports: parseFloat(reward) * 1e9, // Convert SOL to Lamports
        })
      );
      tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
      tx.feePayer = publicKey;
      const signedTx = await signTransaction(tx);
      const signature = bs58.encode(signedTx.signature!);
      // In real prod, send signedTx to network and confirm.

      // 3. Create task on backend
      const res = await api.post('/user/task', {
        title,
        description,
        type: 'THUMBNAIL_VOTE',
        options: uploadedOptions,
        amount: parseFloat(reward),
        max_submissions: parseInt(maxSubmissions),
        signature: signature,
        escrow_pda: 'stub-escrow-pda',
      });

      router.push('/dashboard');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to create task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-indigo-500/30">
      <Appbar />
      
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-8 border-b border-white/10 pb-5">
          <h1 className="text-3xl font-extrabold tracking-tight">Create New Task</h1>
          <p className="mt-2 text-zinc-400">Define your task and deposit Solana into escrow.</p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-8 rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
          {/* AI Assist Input */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-zinc-300">Task Title / Brief</label>
              <button 
                onClick={handleAiDraft}
                disabled={isGenerating}
                className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                AI Expand
              </button>
            </div>
            <input 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Which youtube thumbnail is more engaging?"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-zinc-300">Description (Optional)</label>
            <textarea 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Provide more context for the workers..."
              className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-zinc-300">Reward (SOL)</label>
              <input 
                type="number"
                value={reward}
                onChange={(e) => setReward(e.target.value)}
                step="0.01"
                min="0.01"
                className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-zinc-300">Max Submissions</label>
              <input 
                type="number"
                value={maxSubmissions}
                onChange={(e) => setMaxSubmissions(e.target.value)}
                min="10"
                className="w-full rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-white/10">
            <label className="text-sm font-semibold text-zinc-300">Options (Images)</label>
            
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {options.map((opt, i) => (
                <div key={i} className="group relative aspect-square rounded-xl overflow-hidden border border-white/10 bg-black/50">
                  <img src={opt.previewUrl} alt="preview" className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                  <button onClick={() => removeOption(i)} className="absolute top-2 right-2 rounded-full bg-black/50 p-1 text-white hover:bg-red-500 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-0 w-full bg-black/70 p-2">
                    <input 
                      type="text" 
                      placeholder="Label (optional)"
                      value={opt.label}
                      onChange={(e) => {
                        const newOpts = [...options];
                        newOpts[i].label = e.target.value;
                        setOptions(newOpts);
                      }}
                      className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
              
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/20 bg-white/5 hover:border-indigo-500/50 hover:bg-white/10 transition-all">
                <Plus className="w-6 h-6 text-zinc-400" />
                <span className="text-xs font-medium text-zinc-400">Add Option</span>
                <input type="file" multiple accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
          </div>

          <div className="pt-8">
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || !publicKey}
              className="group relative flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 py-4 font-bold text-white shadow-lg shadow-purple-500/25 transition-all hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : !publicKey ? (
                'Connect Wallet to Continue'
              ) : (
                <>
                  <UploadCloud className="w-5 h-5" />
                  Create Task & Deposit {reward} SOL
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
