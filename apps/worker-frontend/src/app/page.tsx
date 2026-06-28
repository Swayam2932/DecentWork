import { Appbar } from '@/components/Appbar';
import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-black text-white selection:bg-emerald-500/30">
      <Appbar />
      
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-32 pb-20 lg:pt-48 lg:pb-32">
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-100 contrast-150"></div>
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(16,185,129,0.2),rgba(255,255,255,0))]"></div>
        
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 mb-8 backdrop-blur-md">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-sm font-medium text-emerald-200">Start Earning Solana</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-8">
            Complete tasks. <br className="hidden sm:block" />
            <span className="bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
              Earn Crypto instantly.
            </span>
          </h1>
          
          <p className="mx-auto max-w-2xl text-lg text-emerald-100/60 mb-12">
            Join the decentralized workforce. Label data, vote on options, and get paid directly to your Solana wallet. No intermediaries, no withdrawal limits.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link 
              href="/tasks/next"
              className="group relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-8 py-4 text-sm font-bold text-white transition-all hover:scale-105 shadow-lg shadow-emerald-500/25"
            >
              Start Working Now
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </Link>
            <Link 
              href="/payouts"
              className="group inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-8 py-4 text-sm font-semibold text-emerald-100 backdrop-blur-md transition-all hover:bg-emerald-500/10"
            >
              View My Earnings
            </Link>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 border-t border-emerald-500/10 bg-emerald-950/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="rounded-2xl border border-emerald-500/20 bg-black/50 p-8 backdrop-blur-md transition-all hover:border-emerald-400/50 hover:bg-emerald-900/20">
              <div className="h-12 w-12 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-6 border border-emerald-500/30 text-emerald-400">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Instant Payouts</h3>
              <p className="text-emerald-100/60 leading-relaxed">Funds are secured in smart contracts and released immediately when you request a payout.</p>
            </div>
            
            <div className="rounded-2xl border border-emerald-500/20 bg-black/50 p-8 backdrop-blur-md transition-all hover:border-emerald-400/50 hover:bg-emerald-900/20">
              <div className="h-12 w-12 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-6 border border-emerald-500/30 text-emerald-400">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">AI Task Matching</h3>
              <p className="text-emerald-100/60 leading-relaxed">Our ML engine automatically pairs you with tasks that fit your skill profile and rating.</p>
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-black/50 p-8 backdrop-blur-md transition-all hover:border-emerald-400/50 hover:bg-emerald-900/20">
              <div className="h-12 w-12 rounded-xl bg-emerald-500/20 flex items-center justify-center mb-6 border border-emerald-500/30 text-emerald-400">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
              </div>
              <h3 className="text-xl font-bold text-white mb-3">Fair Dispute System</h3>
              <p className="text-emerald-100/60 leading-relaxed">If your work is unfairly rejected, AI moderators review your submission objectively.</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
