/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  collection, 
  onSnapshot,
  addDoc, 
  updateDoc, 
  doc, 
  query, 
  orderBy, 
  writeBatch,
  getDoc,
  Timestamp,
  increment,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { PurchaseOrder, PurchaseOrderItem, Product, ShopSettings } from '../types.ts';
import { formatCurrency, cn } from '../lib/utils.ts';
import { useAuth } from '../App.tsx';
import { 
  Truck, 
  Plus, 
  Package, 
  Calendar, 
  User, 
  CheckCircle2, 
  Clock,
  ChevronRight,
  Search,
  X,
  PlusCircle,
  MinusCircle,
  Printer,
  FileText,
  Trash2,
  Archive
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LongPressDeleteButton } from '../components/LongPressDeleteButton.tsx';

export function PurchaseOrders() {
  const { profile, showNotification } = useAuth();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // New Order State
  const [newOrder, setNewOrder] = useState({
    supplier: '',
    expectedDeliveryDate: '',
    supplyBillNumber: '',
    supplyBillDate: '',
    items: [] as PurchaseOrderItem[],
    manualTotalCost: undefined as number | undefined
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [supplierFilter, setSupplierFilter] = useState('');

  const [viewMode, setViewMode] = useState<'detailed'>('detailed');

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

    const ordersQuery = query(collection(db, 'purchaseOrders'), orderBy('createdAt', 'desc'));
    const unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
      const allOrders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PurchaseOrder));
      setOrders(allOrders);
      setLoading(false);
    }, (error) => {
      console.error("Error listening to orders:", error);
      setLoading(false);
    });

    const productsQuery = query(collection(db, 'products'), orderBy('name'));
    const unsubscribeProducts = onSnapshot(productsQuery, (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
    });

    return () => {
      unsubscribeOrders();
      unsubscribeProducts();
    };
  }, [profile, settings]);

  const handleClearHistory = async () => {
    if (!window.confirm('Clear all received orders from view? Historical data will still be available in reports.')) return;
    
    try {
      await updateDoc(doc(db, 'settings', 'global'), {
        lastPurchaseOrdersClear: new Date().toISOString()
      });
      showNotification('History Archived', 'success');
    } catch (error) {
      console.error('Error clearing history:', error);
      showNotification('Failed to archive history', 'error');
    }
  };

  const handleDeleteAllPending = async () => {
    const pendingOrders = orders.filter(o => o.status === 'Pending');
    if (pendingOrders.length === 0) {
      showNotification('No pending orders to delete', 'info');
      return;
    }

    if (!window.confirm(`Delete all ${pendingOrders.length} pending purchase orders? This action cannot be undone.`)) return;

    try {
      const batch = writeBatch(db);
      pendingOrders.forEach(order => {
        batch.delete(doc(db, 'purchaseOrders', order.id));
      });
      await batch.commit();
      showNotification('All pending orders deleted', 'success');
    } catch (error) {
      console.error('Error deleting pending orders:', error);
      showNotification('Failed to delete pending orders', 'error');
    }
  };

  const addItem = (product: Product) => {
    const existing = newOrder.items.find(i => i.productId === product.id);
    if (existing) return;

    setNewOrder(prev => ({
      ...prev,
      items: [...prev.items, {
        productId: product.id,
        name: product.name,
        quantity: 1,
        costPrice: product.rp
      }]
    }));
  };

  const updateItem = (productId: string, updates: Partial<PurchaseOrderItem>) => {
    setNewOrder(prev => ({
      ...prev,
      items: prev.items.map(item => 
        item.productId === productId ? { ...item, ...updates } : item
      )
    }));
  };

  const removeItem = (productId: string) => {
    setNewOrder(prev => ({
      ...prev,
      items: prev.items.filter(item => item.productId !== productId)
    }));
  };

  const handleCreateOrder = async (e?: React.FormEvent, shouldPrint = false) => {
    if (e) e.preventDefault();
    if (!newOrder.supplier || newOrder.items.length === 0 || isSubmitting) return;

    let printWindow: Window | null = null;
    if (shouldPrint) {
      printWindow = window.open('', '_blank');
    }

    setIsSubmitting(true);
    const calculatedTotal = newOrder.items.reduce((sum, item) => sum + (item.quantity * item.costPrice), 0);
    const totalCost = newOrder.manualTotalCost !== undefined ? newOrder.manualTotalCost : calculatedTotal;
    
    const orderData: Omit<PurchaseOrder, 'id'> = {
      orderDate: new Date().toISOString(),
      supplier: newOrder.supplier,
      supplyBillNumber: newOrder.supplyBillNumber,
      supplyBillDate: newOrder.supplyBillDate,
      items: newOrder.items,
      totalCost,
      status: 'Pending',
      expectedDeliveryDate: newOrder.expectedDeliveryDate,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    try {
      const docRef = await addDoc(collection(db, 'purchaseOrders'), orderData);
      
      if (shouldPrint && printWindow) {
        handlePrint({ id: docRef.id, ...orderData } as PurchaseOrder, printWindow);
      }

      showNotification('Purchase order created successfully!', 'success');
      setIsAdding(false);
      setNewOrder({ supplier: '', expectedDeliveryDate: '', supplyBillNumber: '', supplyBillDate: '', items: [], manualTotalCost: undefined });
    } catch (error) {
      console.error("Error creating order:", error);
      showNotification("Failed to create order. Please check your connection.", "error");
      if (printWindow) printWindow.close();
    } finally {
      setIsSubmitting(false);
    }
  };

  const receiveOrder = async (order: PurchaseOrder) => {
    if (!confirm('Mark this order as received? This will update your product stock.')) return;

    const batch = writeBatch(db);
    
    try {
      // 1. Update each product's stock
      for (const item of order.items) {
        const productRef = doc(db, 'products', item.productId);
        batch.update(productRef, {
          stock: increment(item.quantity),
          rp: item.costPrice, // Update received price
          updatedAt: new Date().toISOString()
        });
      }

      // 2. Mark order as received
      const orderRef = doc(db, 'purchaseOrders', order.id);
      batch.update(orderRef, {
        status: 'Received',
        updatedAt: new Date().toISOString()
      });

      await batch.commit();
      showNotification(`Order ${order.id.slice(-6).toUpperCase()} received and stock updated!`, 'success');
    } catch (error) {
      console.error("Error receiving order:", error);
      showNotification("Failed to update stock. Please try again.", "error");
    }
  };

  const deleteOrder = async (order: PurchaseOrder) => {
    if (!profile || (profile.role !== 'owner' && profile.role !== 'admin')) {
      showNotification('Only owners or admins can delete purchase orders', 'error');
      return;
    }

    if (deletingId) return;

    const orderIdShort = order.id.slice(-6).toUpperCase();
    const isReceived = order.status === 'Received';
    
    // For long press, we can either skip confirm for Pending, or keep it for safety.
    // Given the user specifically asked for long press, it implies they want it to trigger the action.
    const message = isReceived 
      ? `This order (${orderIdShort}) is already RECEIVED. Deleting it will DECREMENT your current stock. Are you absolutely sure?`
      : `Are you sure you want to delete purchase order ${orderIdShort}?`;

    if (!window.confirm(message)) return;

    setDeletingId(order.id);
    try {
      const batch = writeBatch(db);

      if (isReceived && order.items && order.items.length > 0) {
        // We need to check if products still exist before attempting to decrement stock
        // because if a product document was deleted, batch.update will fail.
        const productRefs = order.items
          .filter(item => item.productId)
          .map(item => doc(db, 'products', item.productId));

        const productSnapshots = await Promise.all(productRefs.map(ref => getDoc(ref)));

        order.items.forEach((item) => {
          if (!item.productId) return;
          const snap = productSnapshots.find(s => s.id === item.productId);
          if (snap && snap.exists()) {
            batch.update(snap.ref, {
              stock: increment(-item.quantity),
              updatedAt: new Date().toISOString()
            });
          }
        });
      }

      // Delete the order itself
      batch.delete(doc(db, 'purchaseOrders', order.id));
      
      await batch.commit();
      showNotification(isReceived ? 'Order deleted and stock reconciled' : 'Purchase order deleted', 'success');
    } catch (error: any) {
      console.error("Error deleting order:", error);
      const errorMsg = error?.message || "Unknown error";
      showNotification(`Failed to delete: ${errorMsg.includes('permission') ? 'Access Denied' : 'System Error'}`, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handlePrint = (order: PurchaseOrder, existingWindow?: Window | null) => {
    const printWindow = existingWindow || window.open('', '_blank');
    if (!printWindow) return;

    const itemsHtml = order.items.map(item => `
      <tr style="border-bottom: 1px solid #eee;">
        <td style="padding: 10px 0;">${item.name}</td>
        <td style="padding: 10px 0; text-align: center;">${item.quantity}</td>
        <td style="padding: 10px 0; text-align: right;">${formatCurrency(item.costPrice)}</td>
        <td style="padding: 10px 0; text-align: right;">${formatCurrency(item.quantity * item.costPrice)}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Purchase Order - ${order.supplier}</title>
          <style>
            body { font-family: 'Inter', sans-serif; color: #1e293b; padding: 40px; }
            .header { display: flex; justify-content: space-between; margin-bottom: 40px; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px; }
            .title { font-size: 24px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.025em; }
            .details { display: grid; grid-template-cols: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
            .label { font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; margin-bottom: 4px; }
            .value { font-weight: 700; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
            th { text-align: left; font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; padding-bottom: 10px; border-bottom: 2px solid #f1f5f9; }
            .total-row { display: flex; justify-content: flex-end; gap: 20px; font-size: 18px; font-weight: 900; }
            @media print { .no-print { display: none; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">Purchase Order</div>
            <div style="text-align: right;">
              <div class="label">Order Date</div>
              <div class="value">${new Date(order.createdAt).toLocaleDateString()}</div>
            </div>
          </div>
          <div class="details">
            <div>
              <div class="label">Supplier</div>
              <div class="value">${order.supplier}</div>
              ${order.supplyBillNumber ? `
                <div class="label" style="margin-top: 15px;">Supply Bill #</div>
                <div class="value">${order.supplyBillNumber}</div>
              ` : ''}
            </div>
            <div>
              <div class="label">Expected Delivery</div>
              <div class="value">${order.expectedDeliveryDate ? new Date(order.expectedDeliveryDate).toLocaleDateString() : 'N/A'}</div>
              ${order.supplyBillDate ? `
                <div class="label" style="margin-top: 15px;">Bill Date</div>
                <div class="value">${new Date(order.supplyBillDate).toLocaleDateString()}</div>
              ` : ''}
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th style="text-align: center;">Qty</th>
                <th style="text-align: right;">Unit Cost</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>
          <div class="total-row">
            <span>Total Payable:</span>
            <span style="color: #4f46e5;">${formatCurrency(order.totalCost)}</span>
          </div>
          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const displayOrders = orders.filter(o => {
    const matchesSupplier = o.supplier.toLowerCase().includes(supplierFilter.toLowerCase());
    const orderDate = new Date(o.createdAt).toDateString();
    const todayDate = new Date().toDateString();
    return matchesSupplier && orderDate === todayDate;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Purchase Orders</h2>
          <p className="text-slate-500 font-medium tracking-tight">Manage incoming stock and suppliers</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative mr-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text"
              placeholder="Filter Supplier..."
              value={supplierFilter}
              onChange={e => setSupplierFilter(e.target.value)}
              className="pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 w-48 shadow-sm"
            />
            {supplierFilter && (
              <button 
                onClick={() => setSupplierFilter('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 hover:bg-slate-100 rounded-full"
              >
                <X className="h-3 w-3 text-slate-400" />
              </button>
            )}
          </div>
            <button
              onClick={() => setIsAdding(true)}
              className="flex items-center justify-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-500/20 font-bold active:scale-95"
            >
              <Plus className="h-5 w-5" />
              Create Order
            </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border-2 border-dashed border-slate-200">
            <div className="h-20 w-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Truck className="h-10 w-10 text-slate-300" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">No Purchase Orders Yet</h3>
            <p className="text-slate-500 max-w-sm mx-auto mt-2">Start managing your stock intake by creating your first purchase order.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {displayOrders.map((order) => (
              <motion.div
                layout
                key={order.id}
                className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden"
              >
                <div className="p-6 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                      order.status === 'Received' ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                    )}>
                      {order.status}
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-900">PO #{order.id.slice(-6).toUpperCase()}</p>
                      <p className="text-[10px] font-bold text-slate-400">{new Date(order.createdAt).toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                        <User className="h-4 w-4 text-indigo-400" />
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Supplier</p>
                        <p className="text-xs font-bold text-slate-900">{order.supplier}</p>
                      </div>
                    </div>

                    {order.supplyBillNumber && (
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-slate-50 flex items-center justify-center">
                          <FileText className="h-4 w-4 text-slate-400" />
                        </div>
                        <div>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Bill #</p>
                          <p className="text-xs font-bold text-slate-900">{order.supplyBillNumber}</p>
                        </div>
                      </div>
                    )}

                    <div className="text-right ml-auto min-w-[100px]">
                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Total Cost</p>
                      <p className="text-lg font-black text-indigo-600">{formatCurrency(order.totalCost)}</p>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50/30">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-2">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0 border-dashed">
                        <span className="text-xs font-medium text-slate-600 flex-1 truncate">{item.name}</span>
                        <div className="flex items-center gap-4 text-right">
                          <span className="text-[10px] font-black text-slate-400">{item.quantity} × {formatCurrency(item.costPrice)}</span>
                          <span className="text-xs font-bold text-slate-900 min-w-[60px]">{formatCurrency(item.quantity * item.costPrice)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-white">
                  <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        Exp. Delivery: {order.expectedDeliveryDate ? new Date(order.expectedDeliveryDate).toLocaleDateString() : 'N/A'}
                      </span>
                    </div>
                    {order.supplyBillDate && (
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-slate-400" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                          Bill Date: {new Date(order.supplyBillDate).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {order.status === 'Pending' && (
                      <button
                        onClick={() => receiveOrder(order)}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-all active:scale-95 touch-manipulation"
                      >
                        <CheckCircle2 className="h-4 w-4 text-green-400" />
                        Receive Order
                      </button>
                    )}
                    <button 
                      onClick={() => handlePrint(order)}
                      className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition-all active:scale-90 touch-manipulation border border-slate-200"
                      title="Print Order"
                    >
                      <Printer className="h-5 w-5" />
                    </button>
                    {(profile?.role === 'owner' || profile?.role === 'admin') && (
                      <LongPressDeleteButton 
                        disabled={!!deletingId}
                        isDeleting={deletingId === order.id}
                        onDelete={() => deleteOrder(order)}
                        variant="table"
                      />
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-4xl bg-white rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h3 className="text-2xl font-black text-slate-900">New Purchase Order</h3>
                  <p className="text-sm font-medium text-slate-500">Add detailed stock procurement info</p>
                </div>
                <button
                  onClick={() => setIsAdding(false)}
                  className="p-2 hover:bg-white rounded-xl transition-colors shadow-sm"
                >
                  <X className="h-6 w-6 text-slate-400" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 lg:grid lg:grid-cols-2 gap-12">
                <div className="space-y-8">
                  <section>
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                       Supplier & Bill Details
                    </h4>
                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider px-1">Supplier Name</label>
                        <input
                          type="text"
                          placeholder="e.g. Reliance Fresh"
                          value={newOrder.supplier || ''}
                          onChange={e => setNewOrder(prev => ({ ...prev, supplier: e.target.value }))}
                          className="w-full mt-1.5 px-4 py-3 rounded-2xl bg-slate-50 border-transparent focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-slate-900 outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider px-1">Expected Delivery</label>
                          <input
                            type="date"
                            value={newOrder.expectedDeliveryDate || ''}
                            onChange={e => setNewOrder(prev => ({ ...prev, expectedDeliveryDate: e.target.value }))}
                            className="w-full mt-1.5 px-4 py-3 rounded-2xl bg-slate-50 border-transparent focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-slate-900 outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider px-1">Bill/Invoice #</label>
                          <input
                            type="text"
                            placeholder="INV-001"
                            value={newOrder.supplyBillNumber || ''}
                            onChange={e => setNewOrder(prev => ({ ...prev, supplyBillNumber: e.target.value }))}
                            className="w-full mt-1.5 px-4 py-3 rounded-2xl bg-slate-50 border-transparent focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-slate-900 outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider px-1">Bill Date</label>
                        <input
                          type="date"
                          value={newOrder.supplyBillDate || ''}
                          onChange={e => setNewOrder(prev => ({ ...prev, supplyBillDate: e.target.value }))}
                          className="w-full mt-1.5 px-4 py-3 rounded-2xl bg-slate-50 border-transparent focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-slate-900 outline-none"
                        />
                      </div>
                    </div>
                  </section>

                  <section>
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                         Search Products
                      </h4>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
                        <input 
                          type="text"
                          placeholder="Code/Name"
                          value={searchTerm}
                          onChange={e => setSearchTerm(e.target.value)}
                          className="pl-8 pr-4 py-1.5 bg-slate-100 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                      {filteredProducts.map(product => (
                        <button
                          key={product.id}
                          onClick={() => addItem(product)}
                          className="flex items-center justify-between p-3 rounded-xl hover:bg-indigo-50 transition-colors group border border-transparent hover:border-indigo-100"
                        >
                          <div className="text-left">
                            <p className="text-sm font-bold text-slate-900 group-hover:text-indigo-600">{product.name}</p>
                            <p className="text-[10px] font-bold text-slate-400">#{product.code} • Stock: {product.stock}</p>
                          </div>
                          <PlusCircle className="h-5 w-5 text-indigo-200 group-hover:text-indigo-600" />
                        </button>
                      ))}
                    </div>
                  </section>
                </div>

                <div className="space-y-6 mt-8 lg:mt-0">
                  <header className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest">Order Items</h4>
                    <span className="bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-md text-[10px] font-black uppercase">
                      {newOrder.items.length} Items Selected
                    </span>
                  </header>

                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                    {newOrder.items.map(item => (
                      <div key={item.productId} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-bold text-slate-900">{item.name}</p>
                          <button onClick={() => removeItem(item.productId)} className="text-slate-400 hover:text-red-500">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1 mb-1 block">Quantity</label>
                            <div className="flex items-center gap-2 bg-white px-2 py-1.5 rounded-xl border border-slate-200">
                              <button onClick={() => updateItem(item.productId, { quantity: Math.max(1, item.quantity - 1) })}>
                                <MinusCircle className="h-4 w-4 text-slate-300" />
                              </button>
                              <input 
                                type="number" 
                                value={item.quantity || 0}
                                onChange={e => updateItem(item.productId, { quantity: parseInt(e.target.value) || 1 })}
                                className="w-full text-center text-sm font-bold outline-none"
                              />
                              <button onClick={() => updateItem(item.productId, { quantity: item.quantity + 1 })}>
                                <PlusCircle className="h-4 w-4 text-slate-300" />
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1 mb-1 block">Unit Cost (₹)</label>
                            <input 
                              type="number"
                              value={item.costPrice || 0}
                              onChange={e => updateItem(item.productId, { costPrice: parseFloat(e.target.value) || 0 })}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-bold outline-none ring-indigo-500 focus:ring-2"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                    {newOrder.items.length === 0 && (
                      <div className="py-12 text-center">
                        <Package className="h-10 w-10 text-slate-200 mx-auto mb-2" />
                        <p className="text-sm font-bold text-slate-400 italic">No items added to order</p>
                      </div>
                    )}
                  </div>

                  <div className="pt-6 border-t border-slate-100 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col flex-1">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Manual Total Overide</p>
                        <div className="mt-1 flex items-center gap-2 group">
                          <div className="flex items-center gap-2 bg-indigo-50 px-3 py-2 rounded-xl border border-indigo-100 focus-within:ring-2 focus-within:ring-indigo-500 transition-all">
                            <span className="text-xs font-black text-indigo-400">₹</span>
                            <input 
                              type="number"
                              placeholder="Override Total..."
                              value={newOrder.manualTotalCost ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? undefined : parseFloat(e.target.value);
                                setNewOrder(prev => ({ ...prev, manualTotalCost: val }));
                              }}
                              className="w-32 bg-transparent border-none p-0 text-sm font-black text-indigo-700 outline-none placeholder:text-indigo-200"
                            />
                          </div>
                          {newOrder.manualTotalCost !== undefined && (
                            <button 
                              onClick={() => setNewOrder(prev => ({ ...prev, manualTotalCost: undefined }))}
                              className="p-2 text-slate-300 hover:text-red-500 transition-colors"
                              title="Reset to calculated total"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Final Total</p>
                        <p className="text-2xl font-black text-indigo-600">
                          {formatCurrency(newOrder.manualTotalCost !== undefined ? newOrder.manualTotalCost : newOrder.items.reduce((sum, item) => sum + (item.quantity * item.costPrice), 0))}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => handleCreateOrder()}
                        disabled={!newOrder.supplier || newOrder.items.length === 0 || isSubmitting}
                        className="w-full bg-slate-100 text-slate-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 disabled:opacity-50 transition-all flex items-center justify-center h-12"
                      >
                        {isSubmitting ? <div className="h-4 w-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" /> : 'Just Process'}
                      </button>
                      <button
                        onClick={() => handleCreateOrder(undefined, true)}
                        disabled={!newOrder.supplier || newOrder.items.length === 0 || isSubmitting}
                        className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-indigo-700 disabled:opacity-50 transition-all shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 h-12"
                      >
                        {isSubmitting ? (
                          <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <>
                            <Printer className="h-4 w-4" />
                            Process & Print
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
