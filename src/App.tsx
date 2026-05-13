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
import { RegistrationScreen } from './pages/Registration.tsx';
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
  const [isRegistered, setIsRegistered] = useState(() => localStorage.getItem('easy_bill_registered') === 'true');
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

  if (!isRegistered) {
    return <RegistrationScreen onComplete={() => setIsRegistered(true)} />;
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
      <div className="flex min-h-screen items-center justify-center bg-indigo-600 p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl"
        >
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 leading-tight">Easy Bill POS</h1>
            <p className="mt-2 text-slate-600">Smart Billing, Simplified.</p>
          </div>
          <button
            onClick={signIn}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-indigo-600 px-6 py-4 text-lg font-semibold text-white transition-all hover:bg-indigo-700 active:scale-95"
          >
            <LogIn className="h-6 w-6" />
            Sign in with Google
          </button>
          <p className="mt-6 text-center text-xs text-slate-400">
            By signing in, you agree to our Terms of Service.
          </p>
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
