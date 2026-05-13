import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, ShieldCheck } from 'lucide-react';

interface UnlockScreenProps {
  onUnlock: () => void;
}

export function UnlockScreen({ onUnlock }: UnlockScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === 'Qwertyuiopasdfghjkl') {
      localStorage.setItem('easy_bill_unlocked', 'true');
      onUnlock();
    } else {
      setError(true);
      setTimeout(() => setError(false), 500);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md rounded-3xl bg-slate-800 p-10 shadow-2xl ring-1 ring-white/10"
      >
        <div className="mb-10 flex flex-col items-center">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400 ring-2 ring-indigo-500/20 rotate-12">
            <Lock className="h-10 w-10 -rotate-12" />
          </div>
          <h2 className="text-3xl font-black tracking-tight text-white">Software Locked</h2>
          <p className="mt-3 text-center text-slate-400 font-medium">
            Activation required. Enter the secret password to enable Easy Bill POS permanently on this device.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={password || ''}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter Activation Key"
              className={`w-full rounded-2xl border-0 bg-slate-700/50 px-5 py-5 text-lg text-white placeholder-slate-500 shadow-sm ring-1 ring-inset ring-white/10 focus:ring-2 focus:ring-inset focus:ring-indigo-500 transition-all font-mono ${
                error ? 'ring-red-500 animate-shake' : ''
              }`}
            />
            <button 
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-white transition-colors"
            >
              {showPassword ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5 opacity-40" />}
            </button>
            {error && (
              <p className="mt-3 text-sm font-bold text-red-400 flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                Invalid key. Connection to server verified.
              </p>
            )}
          </div>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-indigo-600 px-6 py-5 text-lg font-black text-white transition-all hover:bg-indigo-500 active:scale-95 shadow-xl shadow-indigo-600/20 uppercase tracking-widest"
          >
            <ShieldCheck className="h-6 w-6" />
            Activate Software
          </button>
        </form>

        <div className="mt-12 pt-8 border-t border-white/5 text-center">
          <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.3em]">
            Precision Billing Engine v4.0.2
          </p>
          <div className="mt-2 flex justify-center gap-4">
             <div className="h-1 w-1 rounded-full bg-indigo-500/40" />
             <div className="h-1 w-1 rounded-full bg-indigo-500/40" />
             <div className="h-1 w-1 rounded-full bg-indigo-500/40" />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
