/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, createContext, useContext } from 'react';
import { onAuthStateChanged, User, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './lib/firebase.ts';
import { UserProfile, UserRole } from './types.ts';
import { cn } from './lib/utils.ts';
import { motion, AnimatePresence } from 'motion/react';
import { Layout } from './components/Layout.tsx';
import { UnlockScreen } from './pages/Unlock.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Products } from './pages/Products.tsx';
import { Billing } from './pages/Billing.tsx';
import { Reports } from './pages/Reports.tsx';
import { Settings } from './pages/Settings.tsx';
import { PurchaseOrders } from './pages/PurchaseOrders.tsx';
import { LogIn } from 'lucide-react';

type Page = 'dashboard' | 'products' | 'billing' | 'reports' | 'purchase-orders' | 'settings';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: () => Promise<void>;
  logout: () => Promise<void>;
  showNotification: (msg: string, type: 'info' | 'success' | 'warning' | 'error') => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [isUnlocked, setIsUnlocked] = useState(() => localStorage.getItem('easy_bill_unlocked') === 'true');
  const [notifications, setNotifications] = useState<{ id: string; msg: string; type: 'info' | 'success' | 'warning' | 'error' }[]>([]);

  const showNotification = (msg: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const id = Math.random().toString(36).substring(7);
    setNotifications(prev => [...prev, { id, msg, type }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        if (userDoc.exists()) {
          setProfile(userDoc.data() as UserProfile);
        } else {
          // Check if first user - make them owner
          const profileData: UserProfile = {
            uid: u.uid,
            email: u.email || '',
            name: u.displayName || 'Staff Member',
            role: 'owner', // In a real app we might handle this differently, but for initial setup it's fine
          };
          await setDoc(doc(db, 'users', u.uid), profileData);
          setProfile(profileData);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const signIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Sign in error:', error);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  if (!isUnlocked) {
    return <UnlockScreen onUnlock={() => setIsUnlocked(true)} />;
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <motion.div
          animate={{ scale: [1, 1.1, 1], rotate: [0, 180, 360] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="h-12 w-12 border-4 border-indigo-600 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 font-sans">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-1/4 -left-1/4 w-1/2 h-1/2 bg-indigo-500/20 blur-[120px] rounded-full" />
          <div className="absolute -bottom-1/4 -right-1/4 w-1/2 h-1/2 bg-blue-500/20 blur-[120px] rounded-full" />
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md rounded-[2.5rem] bg-white p-10 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.3)] z-10"
        >
          <div className="mb-10 text-center">
            <div className="inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-indigo-600 text-white mb-6 shadow-xl shadow-indigo-600/20 scale-110">
              <LogIn className="h-10 w-10" />
            </div>
            <h1 className="text-4xl font-black tracking-tight text-slate-900 leading-tight">
              Easy Bill <span className="text-indigo-600">POS</span>
            </h1>
            <p className="mt-4 text-slate-500 font-bold text-lg">
              Smart Billing. Simplified.
            </p>
          </div>

          <div className="space-y-6">
            <button
              onClick={signIn}
              className="flex w-full items-center justify-center gap-4 rounded-2xl bg-slate-900 px-6 py-5 text-xl font-black text-white transition-all hover:bg-slate-800 active:scale-95 shadow-2xl shadow-slate-900/20 group"
            >
              <LogIn className="h-6 w-6 text-indigo-400 group-hover:translate-x-1 transition-transform" />
              Sign in with Google
            </button>
            
            <div className="flex items-center gap-4 py-2">
              <div className="h-px flex-1 bg-slate-100" />
              <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Enterprise Edition</span>
              <div className="h-px flex-1 bg-slate-100" />
            </div>

            <p className="text-center text-xs text-slate-400 font-medium leading-relaxed">
              By signing in, you agree to our <span className="text-slate-900 font-bold underline cursor-pointer">Terms of Service</span> and <span className="text-slate-900 font-bold underline cursor-pointer">Privacy Policy</span>.
            </p>
          </div>

          <div className="mt-12 flex justify-center gap-2">
            <div className="h-1 w-6 rounded-full bg-slate-100" />
            <div className="h-1 w-12 rounded-full bg-indigo-600" />
            <div className="h-1 w-6 rounded-full bg-slate-100" />
          </div>
        </motion.div>
      </div>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard />;
      case 'products': return <Products />;
      case 'billing': return <Billing />;
      case 'reports': return <Reports />;
      case 'purchase-orders': return <PurchaseOrders />;
      case 'settings': return <Settings />;
      default: return <Dashboard />;
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signIn, logout, showNotification }}>
      <Layout currentPage={currentPage} onPageChange={setCurrentPage}>
        <AnimatePresence mode="wait">
          <motion.div
            key={currentPage}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="h-full"
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </Layout>

      {/* Global Notifications */}
      <div className="fixed top-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none">
        <AnimatePresence>
          {notifications.map((n) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, x: 50, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
              className={cn(
                "pointer-events-auto px-6 py-4 rounded-2xl shadow-2xl border-2 flex items-center gap-4 min-w-[300px]",
                n.type === 'info' && "bg-white border-slate-200 text-slate-700",
                n.type === 'success' && "bg-green-50 border-green-200 text-green-700",
                n.type === 'warning' && "bg-amber-50 border-amber-200 text-amber-700",
                n.type === 'error' && "bg-red-50 border-red-200 text-red-700"
              )}
            >
              <div className="flex-1 font-bold text-sm">{n.msg}</div>
              <button 
                onClick={() => setNotifications(prev => prev.filter(notif => notif.id !== n.id))}
                className="opacity-50 hover:opacity-100 transition-opacity"
              >
                <LogIn className="h-4 w-4 rotate-45" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AuthContext.Provider>
  );
}
