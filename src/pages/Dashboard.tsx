import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { collection, query, onSnapshot, limit, orderBy, doc, getDoc, updateDoc, writeBatch, increment } from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { Sale, ShopSettings } from '../types.ts';
import { formatCurrency, cn } from '../lib/utils.ts';
import { useAuth } from '../App.tsx';
import { 
  TrendingUp, 
  Package, 
  IndianRupee,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Trash2,
  QrCode,
  ShoppingBag
} from 'lucide-react';
import { motion } from 'motion/react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Legend
} from 'recharts';

import { LongPressDeleteButton } from '../components/LongPressDeleteButton.tsx';

export function Dashboard() {
  const { profile, showNotification } = useAuth();
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [allSales, setAllSales] = useState<Sale[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [stats, setStats] = useState({
    todaySales: 0,
    todayTax: 0,
    todayEP: 0,
    totalProducts: 0,
    lowStockCount: 0,
    recentSales: [] as Sale[],
  });

  // Listen to Settings
  useEffect(() => {
    if (!profile) return;
    return onSnapshot(doc(db, 'settings', 'global'), (snap) => {
      if (snap.exists()) {
        setSettings(snap.data() as ShopSettings);
      }
    });
  }, [profile]);

  useEffect(() => {
    if (!profile || !settings) return;

    // 1. Listen to sales for stats and recent sales
    const salesQuery = query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(1000));
    const unsubscribeSales = onSnapshot(salesQuery, (salesSnapshot) => {
      const rawSales = salesSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale));
      setAllSales(rawSales);
    });

    // 2. Listen to products for stats (low stock)
    const threshold = settings.lowStockThreshold || 10;
    const productsQuery = query(collection(db, 'products'));
    const unsubscribeProducts = onSnapshot(productsQuery, (productsSnapshot) => {
      const products = productsSnapshot.docs.map(doc => doc.data());
      const totalProducts = productsSnapshot.size;
      const lowStockCount = products.filter(p => p.stock <= threshold).length;
      
      setStats(prev => ({
        ...prev,
        totalProducts,
        lowStockCount,
      }));
    }, (error) => {
      console.error("Error fetching products for dashboard stats:", error);
    });

    return () => {
      unsubscribeSales();
      unsubscribeProducts();
    };
  }, [profile, settings]);

  // Derived stats from sales
  useEffect(() => {
    const todayStr = new Date().toDateString();
    const filteredSales = allSales.filter(s => new Date(s.createdAt).toDateString() === todayStr); 
    
    setStats(prev => ({
      ...prev,
      todaySales: filteredSales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0),
      todayTax: filteredSales.reduce((sum, s) => sum + (Number((s as any).totalTax ?? (s as any).totalProfit) || 0), 0),
      todayEP: filteredSales.reduce((sum, s) => sum + (Number(s.totalEP) || 0), 0),
      recentSales: filteredSales.slice(0, 100),
    }));
  }, [allSales]);

  const handleClearDashboard = async () => {
    if (!window.confirm('Are you sure you want to clear the recent sales from the dashboard? This will reset today\'s dashboard display, but records will remain in weekly/monthly reports.')) return;
    
    try {
      await updateDoc(doc(db, 'settings', 'global'), {
        lastSalesClear: new Date().toISOString()
      });
      showNotification('Dashboard Reset', 'success');
    } catch (error) {
      console.error('Error clearing dashboard:', error);
      showNotification('Failed to reset dashboard', 'error');
    }
  };

  const chartData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d.toISOString().split('T')[0];
    });

    return last7Days.map(date => {
      const daySales = allSales.filter(s => s.createdAt.startsWith(date));
      const dayName = new Date(date).toLocaleDateString('en-US', { weekday: 'short' });
      return {
        name: dayName,
        sales: daySales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0),
        tax: daySales.reduce((sum, s) => sum + (Number((s as any).totalTax ?? (s as any).totalProfit) || 0), 0),
        ep: daySales.reduce((sum, s) => sum + (Number(s.totalEP) || 0), 0),
      };
    });
  }, [allSales]);

  const deleteSale = async (sale: Sale) => {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'admin')) {
      showNotification('Only owners or admins can delete sales', 'error');
      return;
    }

    if (deletingId) return;

    if (!window.confirm(`Are you sure you want to delete sale #${sale.id.slice(-8).toUpperCase()}? Product stock will be automatically reverted.`)) return;

    setDeletingId(sale.id);
    try {
      const batch = writeBatch(db);
      
      // We need to check if products still exist before attempting to revert stock
      if (sale.items && sale.items.length > 0) {
        const productSnapshots = await Promise.all(
          sale.items.map(item => getDoc(doc(db, 'products', item.productId)))
        );

        sale.items.forEach((item, index) => {
          const snap = productSnapshots[index];
          if (snap.exists()) {
            batch.update(snap.ref, {
              stock: increment(item.quantity),
              updatedAt: new Date().toISOString()
            });
          }
        });
      }

      // Delete the sale record
      batch.delete(doc(db, 'sales', sale.id));
      
      await batch.commit();
      showNotification('Sale deleted and stock reconciled successfully', 'success');
    } catch (error: any) {
      console.error('Error deleting sale:', error);
      const errorMsg = error?.message || "Unknown error";
      showNotification(`Failed to delete sale: ${errorMsg.includes('permission') ? 'Access Denied' : 'System Error'}`, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const cards = [
    { label: "Today's Sales", value: formatCurrency(stats.todaySales), icon: IndianRupee, color: 'bg-green-500', trend: '+12%', up: true },
    { label: "Today's EP", value: formatCurrency(stats.todayEP), icon: ArrowUpRight, color: 'bg-blue-500', trend: '+5%', up: true },
    { label: "Today's Tax", value: formatCurrency(stats.todayTax), icon: TrendingUp, color: 'bg-indigo-500', trend: '+8%', up: true },
    { label: "Low Stock Items", value: stats.lowStockCount, icon: ArrowDownRight, color: 'bg-red-500', trend: stats.lowStockCount > 0 ? 'Critical' : 'Healthy', up: stats.lowStockCount === 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card, i) => {
          const isTodayStats = card.label.includes("Today");
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className={cn(
                "p-6 rounded-2xl border transition-all hover:shadow-lg",
                isTodayStats ? "bg-indigo-50/50 border-indigo-100 ring-2 ring-indigo-500/5 shadow-indigo-100" : "bg-white border-slate-200 shadow-sm"
              )}
            >
              <div className="flex items-center justify-between mb-4">
                <div className={cn("p-3 rounded-xl text-white shadow-lg", card.color)}>
                  <card.icon className="h-6 w-6" />
                </div>
                <div className={cn(
                  "flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full",
                  card.up ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
                )}>
                  {card.up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                  {card.trend}
                </div>
              </div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest leading-none">{card.label}</p>
              <h3 className="text-2xl font-black text-slate-900 mt-2">{card.value}</h3>
              {isTodayStats && (
                <div className="mt-4 pt-4 border-t border-indigo-100 flex items-center justify-between">
                  <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider">Current Period</span>
                  <div className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-pulse" />
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-3 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-slate-900">Weekly Performance</h3>
            <select className="text-sm bg-slate-50 border-slate-200 rounded-lg px-2 py-1 outline-none">
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
            </select>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorEP" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 12}} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Legend verticalAlign="top" height={36} iconType="circle" />
                <Area name="Gross Sales" type="monotone" dataKey="sales" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                <Area name="Tax Collected" type="monotone" dataKey="tax" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorProfit)" />
                <Area name="Extra Product (EP)" type="monotone" dataKey="ep" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorEP)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden overflow-x-auto">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50/30">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Today's Activity Feed</h3>
            <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest leading-none">Today's Ledger (Archived in Reports)</p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => window.location.hash = '#/reports'}
              className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-100 transition-all"
            >
              View Full History
            </button>
          </div>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  <span>Products Details</span>
                </div>
              </th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  <span>Time & ID</span>
                </div>
              </th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">
                <div className="flex items-center justify-end gap-2">
                  <IndianRupee className="h-4 w-4" />
                  <span>Price</span>
                </div>
              </th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <div className="flex items-center gap-2">
                  <QrCode className="h-4 w-4" />
                  <span>Payment</span>
                </div>
              </th>
              <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {stats.recentSales.map((sale) => (
              <tr key={sale.id} className="hover:bg-slate-50/50 transition-colors group">
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-1.5">
                    {sale.items.map((item, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 shadow-sm">
                        <span className="text-slate-900">{item.name}</span>
                        <span className="w-px h-2 bg-slate-200" />
                        <span className="text-indigo-600">{item.quantity}</span>
                        <span className="text-slate-300">×</span>
                        <span className="text-slate-500">{formatCurrency(item.price)}</span>
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <p className="text-xs font-black text-slate-900">
                    {new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </p>
                  <p className="text-[9px] font-bold text-slate-400 uppercase mt-0.5 tracking-tighter">#{sale.id.slice(-8).toUpperCase()}</p>
                </td>
                <td className="px-6 py-4 text-right">
                  <p className="text-sm font-black text-slate-900">{formatCurrency(sale.totalAmount)}</p>
                  {sale.discount > 0 && <p className="text-[9px] text-rose-500 font-bold">-{formatCurrency(sale.discount)} Disc.</p>}
                </td>
                <td className="px-6 py-4">
                  <div className={cn(
                    "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest leading-none",
                    sale.paymentMethod === 'QR' ? "bg-blue-50 text-blue-600" : "bg-emerald-50 text-emerald-600"
                  )}>
                    {sale.paymentMethod === 'QR' ? <QrCode className="h-4 w-4" /> : <IndianRupee className="h-4 w-4" />}
                    {sale.paymentMethod || 'CASH'}
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  {(profile?.role === 'owner' || profile?.role === 'admin') && (
                    <LongPressDeleteButton 
                      onDelete={() => deleteSale(sale)}
                      isDeleting={deletingId === sale.id}
                      disabled={!!deletingId}
                      variant="table"
                    />
                  )}
                </td>
              </tr>
            ))}
            {stats.recentSales.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-20 text-center">
                  <div className="flex flex-col items-center justify-center opacity-20 grayscale">
                    <ShoppingBag className="h-16 w-16 text-slate-400" />
                    <p className="mt-4 text-[10px] font-black uppercase tracking-widest text-slate-500">Inventory Idle - No Transactions</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
