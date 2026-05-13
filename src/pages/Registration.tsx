import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Mail, Phone, ArrowRight, Sparkles, BellRing } from 'lucide-react';
import { db } from '../lib/firebase.ts';
import { doc, updateDoc, setDoc, getDoc } from 'firebase/firestore';

interface RegistrationScreenProps {
  onComplete: () => void;
}

export function RegistrationScreen({ onComplete }: RegistrationScreenProps) {
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !mobile) {
      setError('Please provide both email and mobile number.');
      return;
    }

    setLoading(true);
    try {
      // Save globally for "life long notification"
      const settingsRef = doc(db, 'settings', 'global');
      const settingsSnap = await getDoc(settingsRef);
      
      if (settingsSnap.exists()) {
        await updateDoc(settingsRef, {
          ownerEmail: email,
          ownerMobile: mobile,
          enableEmailAlerts: true,
          enableSmsAlerts: true,
          updatedAt: new Date().toISOString()
        });
      } else {
        await setDoc(settingsRef, {
          ownerEmail: email,
          ownerMobile: mobile,
          enableEmailAlerts: true,
          enableSmsAlerts: true,
          createdAt: new Date().toISOString(),
          shopName: 'Easy Bill POS'
        });
      }

      localStorage.setItem('easy_bill_registered', 'true');
      onComplete();
    } catch (err) {
      console.error('Registration error:', err);
      setError('Connection failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-indigo-600 p-4">
      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-lg rounded-[2.5rem] bg-white p-10 shadow-[0_20px_50px_rgba(0,0,0,0.2)]"
      >
        <div className="text-center mb-10">
          <div className="inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-50 text-indigo-600 mb-6 relative">
            <BellRing className="h-10 w-10 animate-bounce" />
            <Sparkles className="h-6 w-6 absolute -top-2 -right-2 text-amber-400 animate-pulse" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-tight">
            Connect Your Business
          </h1>
          <p className="mt-4 text-slate-500 font-bold text-lg">
            Receive life-long free notifications for sales, stocks & reports directly on your phone and mail.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div className="relative group">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1 mb-1 block">Email for Daily Reports</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                <input
                  type="email"
                  required
                  placeholder="business@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-12 pr-4 py-5 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-indigo-500 transition-all font-bold text-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="relative group">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1 mb-1 block">Mobile for Real-time Alerts</label>
              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full pl-12 pr-4 py-5 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-indigo-500 transition-all font-bold text-slate-900 outline-none"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-50 text-red-600 text-sm font-bold border border-red-100 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              {error}
            </div>
          )}

          <button
            disabled={loading}
            type="submit"
            className="w-full flex items-center justify-center gap-3 py-5 bg-slate-900 text-white rounded-2xl font-black text-lg hover:bg-slate-800 active:scale-95 transition-all shadow-xl shadow-slate-900/20 disabled:opacity-50"
          >
            {loading ? (
              <div className="h-6 w-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                Connect & Start
                <ArrowRight className="h-6 w-6" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 text-center">
            <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest flex items-center justify-center gap-2">
                <span className="h-1 w-1 rounded-full bg-green-500" />
                End-to-end Encrypted Notifications
            </p>
        </div>
      </motion.div>
    </div>
  );
}
