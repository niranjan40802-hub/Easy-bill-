import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  collection, 
  getDocs, 
  query, 
  orderBy, 
  where,
  doc,
  getDoc,
  writeBatch,
  increment,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { Sale, PurchaseOrder, Product } from '../types.ts';
import { formatCurrency, cn } from '../lib/utils.ts';
import { useAuth } from '../App.tsx';
import { 
  Calendar, 
  ArrowUpRight, 
  TrendingUp,
  FileText,
  Clock,
  Search,
  Package,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Banknote,
  Smartphone,
  BarChart3,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { LongPressDeleteButton } from '../components/LongPressDeleteButton.tsx';

type Period = 'Today' | 'Weekly' | 'Monthly' | 'All';

export function Reports() {
  const { profile, showNotification } = useAuth();
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('Today');
  const [expandedSale, setExpandedSale] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchReports = useCallback(async () => {
    if (!profile) return;
    
    setLoading(true);
    try {
      const now = new Date();
      let startDate = new Date();

      if (period === 'Today') {
        startDate.setHours(0, 0, 0, 0);
      } else if (period === 'Weekly') {
        startDate.setDate(now.getDate() - 7);
      } else if (period === 'Monthly') {
        startDate.setMonth(now.getMonth() - 1);
      } else if (period === 'All') {
        startDate = new Date(0); // Epoch
      }

      const isoStart = startDate.toISOString();

      // Sales query
      const salesQuery = query(
        collection(db, 'sales'), 
        where('createdAt', '>=', isoStart),
        orderBy('createdAt', 'desc')
      );
      const salesSnap = await getDocs(salesQuery);
      setSales(salesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Sale)));

      // Purchases query
      const purchaseQuery = query(
        collection(db, 'purchaseOrders'),
        where('createdAt', '>=', isoStart),
        orderBy('createdAt', 'desc')
      );
      const purchaseSnap = await getDocs(purchaseQuery);
      setPurchases(purchaseSnap.docs.map(d => ({ id: d.id, ...d.data() } as PurchaseOrder)));

    } catch (error) {
      console.error("Error fetching reports:", error);
    } finally {
      setLoading(false);
    }
  }, [profile, period]);

  const deleteSale = async (sale: Sale, e: React.MouseEvent) => {
    e.stopPropagation(); // Don't expand the row
    if (!profile || (profile.role !== 'owner' && profile.role !== 'admin')) {
      showNotification('Only owners or admins can delete sales', 'error');
      return;
    }

    if (deletingId) return;

    if (!window.confirm(`Are you sure you want to delete sale #${sale.id.slice(-8).toUpperCase()}? Product stock will be automatically reverted.`)) return;

    setDeletingId(sale.id);
    try {
      const batch = writeBatch(db);
      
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

      batch.delete(doc(db, 'sales', sale.id));
      await batch.commit();
      
      showNotification('Sale deleted and stock reverted', 'success');
      setSales(prev => prev.filter(s => s.id !== sale.id));
    } catch (error) {
      console.error('Error deleting sale:', error);
      showNotification('Failed to delete sale', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const detailedStats = useMemo(() => {
    const dailyData: Record<string, {
      date: string;
      orderCount: number;
      revenue: number;
      tax: number;
      ep: number;
      profit: number;
    }> = {};

    sales.forEach(s => {
      const date = s.createdAt.split('T')[0];
      if (!dailyData[date]) {
        dailyData[date] = {
          date,
          orderCount: 0,
          revenue: 0,
          tax: 0,
          ep: 0,
          profit: 0
        };
      }
      const tax = Number((s as any).totalTax ?? (s as any).totalProfit) || 0;
      dailyData[date].orderCount += 1;
      dailyData[date].revenue += Number(s.totalAmount) || 0;
      dailyData[date].tax += tax;
      dailyData[date].ep += Number(s.totalEP) || 0;
      dailyData[date].profit += tax; // Assuming tax is profit based on earlier code
    });

    return Object.values(dailyData).sort((a, b) => b.date.localeCompare(a.date));
  }, [sales]);

  const stats = useMemo(() => {
    const totalSales = sales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);
    const totalTax = sales.reduce((sum, s) => sum + (Number((s as any).totalTax ?? (s as any).totalProfit) || 0), 0);
    const totalEP = sales.reduce((sum, s) => sum + (Number(s.totalEP) || 0), 0);
    const totalPurchases = purchases.reduce((sum, p) => sum + p.totalCost, 0);
    const totalBills = sales.length;
    const totalItemsSold = sales.reduce((sum, s) => sum + s.items.reduce((iSum, i) => iSum + i.quantity, 0), 0);
    const daysWithOrders = detailedStats.length;

    return {
      totalSales,
      totalTax,
      totalEP,
      totalPurchases,
      totalBills,
      totalItemsSold,
      daysWithOrders
    };
  }, [sales, purchases, detailedStats]);

  const chartData = useMemo(() => {
    return detailedStats.map(d => ({
      name: new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      total: d.revenue
    })).reverse();
  }, [detailedStats]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <BarChart3 className="h-8 w-8 text-indigo-600" />
            Performance Analytics
          </h3>
          <p className="text-slate-500 text-sm font-medium">Detailed growth and transaction metrics.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="flex bg-white rounded-2xl border border-slate-200 p-1 shadow-sm">
            {(['Today', 'Weekly', 'Monthly', 'All'] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all",
                  period === p ? "bg-slate-900 text-white shadow-xl shadow-slate-900/20" : "text-slate-400 hover:text-slate-900"
                )}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-slate-900 p-6 rounded-[2.5rem] text-white shadow-2xl relative overflow-hidden group">
          <div className="relative z-10">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Total Revenue</p>
            <h4 className="text-3xl font-black">{formatCurrency(stats.totalSales)}</h4>
            <div className="mt-4 flex items-center gap-2 text-[10px] font-black text-emerald-400 uppercase">
              <ArrowUpRight className="h-3.5 w-3.5" />
              {stats.daysWithOrders} Days Active
            </div>
          </div>
          <TrendingUp className="absolute -right-4 -bottom-4 h-32 w-32 text-white/5 opacity-20 pointer-events-none" />
        </div>
        
        <div className="bg-white p-6 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden group">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Total Profit</p>
          <h4 className="text-3xl font-black text-slate-900">{formatCurrency(stats.totalTax)}</h4>
          <div className="mt-4 flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase">
            <TrendingUp className="h-3.5 w-3.5" />
            Margin: {stats.totalSales > 0 ? ((stats.totalTax / stats.totalSales) * 100).toFixed(1) : 0}%
          </div>
        </div>

        <div className="bg-white p-6 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden group">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Extra Charges (EP)</p>
          <h4 className="text-3xl font-black text-slate-900">{formatCurrency(stats.totalEP)}</h4>
          <div className="mt-4 flex items-center gap-2 text-[10px] font-black text-amber-600 uppercase">
            <Package className="h-3.5 w-3.5" />
            Service Income
          </div>
        </div>

        <div className="bg-white p-6 rounded-[2.5rem] border border-slate-200 shadow-sm relative overflow-hidden group">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1">Total Orders</p>
          <h4 className="text-3xl font-black text-slate-900">{stats.totalBills}</h4>
          <div className="mt-4 flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase">
            <Smartphone className="h-3.5 w-3.5" />
            {stats.totalItemsSold} Items Sold
          </div>
        </div>
      </div>

      {/* Date-wise Breakdown Table */}
      <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-8 border-b border-slate-100">
          <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight">Date-wise Breakdown</h4>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Summary for the selected period</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Date</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Orders</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Revenue</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Profit</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">EP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {detailedStats.map((day) => (
                <tr key={day.date} className="hover:bg-slate-50 transition-all">
                  <td className="px-8 py-5">
                    <span className="text-xs font-black text-slate-900">
                      {new Date(day.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </td>
                  <td className="px-8 py-5">
                    <span className="text-xs font-bold text-slate-600">{day.orderCount} Bills</span>
                  </td>
                  <td className="px-8 py-5">
                    <span className="text-xs font-black text-indigo-600">{formatCurrency(day.revenue)}</span>
                  </td>
                  <td className="px-8 py-5">
                    <span className="text-xs font-black text-emerald-600">{formatCurrency(day.tax)}</span>
                  </td>
                  <td className="px-8 py-5">
                    <span className="text-xs font-black text-blue-600">{formatCurrency(day.ep)}</span>
                  </td>
                </tr>
              ))}
              {detailedStats.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center text-slate-400 uppercase text-[10px] font-black tracking-widest">
                    No activity in this period
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-white p-8 rounded-[2.5rem] border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight">Sales Trends</h4>
            <p className="text-xs text-slate-500 font-medium lowercase">Revenue distribution for {period}</p>
          </div>
          <button className="p-2 bg-slate-50 rounded-xl hover:bg-slate-100 border border-slate-200">
            <Calendar className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="name" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }}
                dy={10}
              />
              <YAxis 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }}
                tickFormatter={(val) => `₹${val}`}
              />
              <Tooltip 
                contentStyle={{ 
                  borderRadius: '16px', 
                  border: 'none', 
                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                  padding: '12px'
                }}
              />
              <Area 
                type="monotone" 
                dataKey="total" 
                stroke="#4f46e5" 
                strokeWidth={3}
                fillOpacity={1} 
                fill="url(#colorSales)" 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Transaction List */}
      <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-8 border-b border-slate-100 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h4 className="text-lg font-black text-slate-900 uppercase tracking-tight">Transaction History</h4>
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Detailed list of {sales.length} sales</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Filter by ID..." 
              value={searchQuery || ''}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border-slate-200 rounded-2xl text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Bill ID</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Timestamp</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">Method</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">Revenue</th>
                <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center text-slate-400">
                    <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-xs font-bold uppercase tracking-widest">Loading Analytics...</p>
                  </td>
                </tr>
              ) : sales.filter(s => s.id.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-20 text-center text-slate-400">
                    <Clock className="h-12 w-12 text-slate-200 mx-auto mb-4" />
                    <p className="text-sm font-bold uppercase tracking-widest">No Sales Found</p>
                  </td>
                </tr>
              ) : sales.filter(s => s.id.toLowerCase().includes(searchQuery.toLowerCase())).map((sale) => (
                <React.Fragment key={sale.id}>
                  <tr className={cn(
                    "hover:bg-slate-50 transition-all group cursor-pointer",
                    expandedSale === sale.id && "bg-slate-50"
                  )} onClick={() => setExpandedSale(expandedSale === sale.id ? null : sale.id)}>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-indigo-50 rounded-xl flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5 text-indigo-600" />
                        </div>
                        <span className="font-mono text-xs font-black text-slate-600">#{sale.id.slice(-6).toUpperCase()}</span>
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="text-xs font-black text-slate-900">
                        {new Date(sale.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        {new Date(sale.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2">
                        {sale.paymentMethod === 'Cash' ? (
                          <Banknote className="h-4 w-4 text-emerald-500" />
                        ) : sale.paymentMethod === 'QR' ? (
                          <Smartphone className="h-4 w-4 text-indigo-500" />
                        ) : (
                          <CreditCard className="h-4 w-4 text-amber-500" />
                        )}
                        <span className={cn(
                          "text-[10px] font-black uppercase tracking-[0.1em]",
                          sale.paymentMethod === 'Cash' ? "text-emerald-600" : "text-slate-600"
                        )}>
                          {sale.paymentMethod}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-5 text-right">
                      <span className="text-sm font-black text-slate-900">{formatCurrency(sale.totalAmount)}</span>
                    </td>
                    <td className="px-8 py-5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedSale(expandedSale === sale.id ? null : sale.id);
                          }}
                          className="p-3 hover:bg-white rounded-xl transition-all border border-slate-200 text-slate-500 touch-manipulation shadow-sm"
                        >
                          {expandedSale === sale.id ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                        </button>
                        
                        {(profile?.role === 'owner' || profile?.role === 'admin') && (
                          <LongPressDeleteButton 
                            onDelete={() => deleteSale(sale, { stopPropagation: () => {} } as any)}
                            isDeleting={deletingId === sale.id}
                            disabled={!!deletingId}
                            variant="table"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                  
                  <AnimatePresence>
                    {expandedSale === sale.id && (
                      <motion.tr 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="bg-slate-50/50"
                      >
                        <td colSpan={5} className="px-8 py-6">
                          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm overflow-hidden">
                            <div className="flex items-center justify-between mb-4 pb-4 border-b border-slate-100">
                              <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Purchased Items</h5>
                              <div className="flex flex-col items-end gap-1">
                                <div className="text-[10px] font-black text-indigo-600 uppercase">Tax: {formatCurrency((sale as any).totalTax ?? (sale as any).totalProfit)}</div>
                                <div className="text-[10px] font-black text-blue-600 uppercase">EP: {formatCurrency(sale.totalEP)}</div>
                              </div>
                            </div>
                            <div className="space-y-3">
                              {sale.items.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between text-xs font-bold">
                                  <div className="flex items-center gap-3">
                                    <div className="h-6 w-6 rounded bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">{item.quantity}x</div>
                                    <span className="text-slate-900">{item.name}</span>
                                  </div>
                                  <span className="text-slate-600 font-mono">{formatCurrency(item.price * item.quantity)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </motion.tr>
                    )}
                  </AnimatePresence>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
