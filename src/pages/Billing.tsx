import { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  collection, 
  onSnapshot,
  getDoc,
  addDoc, 
  updateDoc, 
  doc, 
  query, 
  where,
  increment,
  writeBatch
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { Product, Sale, SaleItem, ShopSettings } from '../types.ts';
import { formatCurrency, cn } from '../lib/utils.ts';
import { 
  Search, 
  Plus, 
  Minus, 
  CheckCircle2,
  Trash2, 
  Scan, 
  Package,
  CreditCard, 
  Banknote, 
  Smartphone,
  Printer,
  X,
  Store,
  ShoppingCart,
  ArrowUpRight,
  QrCode,
  Tag,
  Download,
  Share2,
  Percent
} from 'lucide-react';
import { BarcodeDisplay } from '../components/BarcodeDisplay.tsx';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../App.tsx';

export function Billing() {
  const { user, showNotification } = useAuth();
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<(SaleItem & { stock: number })[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'QR' | 'Card'>('Cash');
  const [isSuccess, setIsSuccess] = useState(false);
  const [lastSaleId, setLastSaleId] = useState('');
  const [customBarcode, setCustomBarcode] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, 'products'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      setLoading(false);
    }, (error) => {
      console.error("Error fetching products:", error);
      setLoading(false);
    });

    const fetchSettings = async () => {
      const setSnap = await getDoc(doc(db, 'settings', 'global'));
      if (setSnap.exists()) {
        setSettings(setSnap.data() as ShopSettings);
      }
    };
    fetchSettings();

    return () => unsubscribe();
  }, []);

  const addToCart = useCallback((product: Product) => {
    setCart(prevCart => {
      const existing = prevCart.find(item => item.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prevCart;
        return prevCart.map(item => 
          item.productId === product.id 
            ? { ...item, quantity: item.quantity + 1 } 
            : item
        );
      } else {
        if (product.stock <= 0) return prevCart;
        return [...prevCart, { 
          productId: product.id, 
          name: product.name, 
          price: product.tp, 
          tax: product.pp, 
          ep: product.ep,
          quantity: 1, 
          stock: product.stock 
        }];
      }
    });
  }, []);

  const updateQuantity = (productId: string, delta: number) => {
    setCart(cart.map(item => {
      if (item.productId === productId) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) return item;
        if (newQty > item.stock) return item;
        return { ...item, quantity: newQty };
      }
      return item;
    }).filter(item => item.quantity > 0));
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter(item => item.productId !== productId));
  };

  const categories = useMemo(() => ['All', ...new Set(products.map(p => p.category).filter(Boolean))], [products]);

  const matchedProducts = useMemo(() => products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) || 
                         p.code.toLowerCase().includes(search.toLowerCase()) ||
                         p.barcode === search;
    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    
    return matchesSearch && matchesCategory;
  }), [products, search, selectedCategory]);

  // Auto-add if exact barcode match
  useEffect(() => {
    if (search.length >= 3) {
      const exact = products.find(p => p.barcode === search || p.code === search);
      if (exact) {
        addToCart(exact);
        setSearch(''); // Clear search after adding
      }
    }
  }, [search, products, addToCart]);

  const totalAmount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const taxAmount = totalAmount * (taxRate / 100);
  const finalTotal = totalAmount + taxAmount - discount;
  const totalTax = cart.reduce((sum, item) => sum + item.tax * item.quantity, 0);
  const totalEP = cart.reduce((sum, item) => sum + item.ep * item.quantity, 0);

  const handleCheckout = async () => {
    if (cart.length === 0 || isProcessing) return;
    setIsProcessing(true);
    
    // Add sale
    const saleRef = doc(collection(db, 'sales'));
    const batch = writeBatch(db);
    
    const finalBarcode = customBarcode ? customBarcode : `${settings?.barcodePrefix || ''}${saleRef.id}${settings?.barcodeSuffix || ''}`;

    const saleData = {
      items: cart.map(({ stock, ...rest }) => rest),
      subtotal: totalAmount,
      tax: taxAmount,
      discount,
      totalAmount: finalTotal,
      totalTax: totalTax - discount,
      totalEP,
      paymentMethod,
      createdAt: new Date().toISOString(),
      sellerId: user?.uid || 'unknown',
      invoiceBarcode: finalBarcode
    };

    batch.set(saleRef, saleData);
    
    // Reduce stock
    cart.forEach(item => {
      const productRef = doc(db, 'products', item.productId);
      batch.set(productRef, { stock: increment(-item.quantity) }, { merge: true });
    });

    try {
      await batch.commit();
      setLastSaleId(saleRef.id);
      setIsSuccess(true);
      
      // Simulate real-time notification
      if (settings?.ownerEmail || settings?.ownerMobile) {
        setTimeout(() => {
          showNotification(`Notification sent: Bill for ${formatCurrency(finalTotal)} sent to ${settings?.ownerEmail || settings?.ownerMobile}`, 'success');
        }, 1500);
      }
      
      // Check for low stock alerts
      if (settings?.enableInAppAlerts || settings?.enableEmailAlerts) {
        const threshold = settings.lowStockThreshold || 10;
        cart.forEach(item => {
          const newStock = item.stock - item.quantity;
          if (newStock <= threshold) {
            if (settings.enableInAppAlerts) {
              showNotification(`Low Stock Alert: ${item.name} is now at ${newStock} units.`, 'warning');
            }
            if (settings.enableEmailAlerts) {
              console.log(`[ALERT] Email alert triggered for ${item.name} (Stock: ${newStock}) to ${settings.ownerEmail}`);
              // showNotification(`Email alert sent to ${settings.ownerEmail}`, 'info');
            }
            if (settings.enableSmsAlerts && settings.ownerMobile) {
              console.log(`[ALERT] SMS alert triggered for ${item.name} (Stock: ${newStock}) to ${settings.ownerMobile}`);
              // showNotification(`SMS alert sent to ${settings.ownerMobile}`, 'info');
            }
          }
        });
      }
    } catch (err) {
      console.error(err);
      alert('Checkout failed. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelSale = async () => {
    if (!lastSaleId || isProcessing) return;
    if (!window.confirm('Are you sure you want to cancel this order? This will revert stock and delete the invoice.')) return;
    
    setIsProcessing(true);
    try {
      const batch = writeBatch(db);
      
      // Delete the sale
      batch.delete(doc(db, 'sales', lastSaleId));
      
      // Revert stock
      cart.forEach(item => {
        const productRef = doc(db, 'products', item.productId);
        batch.update(productRef, { 
          stock: increment(item.quantity),
          updatedAt: new Date().toISOString()
        });
      });
      
      await batch.commit();
      showNotification('Order cancelled and stock reverted', 'success');
      resetBilling();
    } catch (error) {
      console.error('Error cancelling sale:', error);
      showNotification('Failed to cancel order', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrintReceipt = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const itemsHtml = cart.map(item => `
      <tr style="border-bottom: 1px solid #eee;">
        <td style="padding: 8px 0; font-size: 12px;">${item.name}</td>
        <td style="padding: 8px 0; text-align: center; font-size: 12px;">${item.quantity}</td>
        <td style="padding: 8px 0; text-align: right; font-size: 12px;">${formatCurrency(item.price)}</td>
        <td style="padding: 8px 0; text-align: right; font-size: 12px; font-weight: bold;">${formatCurrency(item.price * item.quantity)}</td>
      </tr>
    `).join('');

    const invoiceBarcodeValue = customBarcode ? customBarcode : `${settings?.barcodePrefix || ''}${lastSaleId}${settings?.barcodeSuffix || ''}`;
    const invoiceQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(invoiceBarcodeValue)}`;

    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice - ${lastSaleId.slice(-6).toUpperCase()}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
            body { font-family: 'Inter', sans-serif; color: #1e293b; padding: 20px; max-width: 450px; margin: 0 auto; }
            .header { text-align: center; margin-bottom: 20px; }
            .shop-name { font-size: 24px; font-weight: 900; text-transform: uppercase; margin-bottom: 4px; }
            .shop-info { font-size: 11px; color: #64748b; font-weight: 500; }
            .invoice-title { border-top: 2px dashed #cbd5e1; border-bottom: 2px dashed #cbd5e1; padding: 10px 0; margin: 24px 0; font-size: 14px; font-weight: 900; text-transform: uppercase; letter-spacing: 3px; text-align: center; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            th { text-align: left; font-size: 11px; color: #94a3b8; text-transform: uppercase; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; }
            .totals { border-top: 2px solid #1e293b; padding-top: 15px; margin-top: 10px; }
            .total-row { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
            .grand-total { font-size: 20px; font-weight: 900; color: #1e293b; margin-top: 12px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
            .footer { text-align: center; margin-top: 40px; font-size: 11px; color: #64748b; }
            .qr-container { display: flex; flex-direction: column; align-items: center; gap: 20px; margin-top: 30px; padding: 20px; background: #f8fafc; border-radius: 24px; }
            .qr-item { text-align: center; width: 100%; }
            .qr-label { font-size: 10px; font-weight: 900; text-transform: uppercase; color: #64748b; margin-bottom: 10px; letter-spacing: 1px; }
            .invoice-barcode { margin-top: 30px; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 30px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="shop-name">${settings?.shopName || 'EASY BILL POS'}</div>
            <div class="shop-info">${settings?.shopAddress || ''}</div>
            <div class="shop-info">${settings?.shopContact || ''}</div>
          </div>

          <div class="invoice-title">Tax Invoice</div>

          <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 20px; font-weight: 600;">
            <span>INVOICE ID: ${lastSaleId.slice(-10).toUpperCase()}</span>
            <span>${new Date().toLocaleString()}</span>
          </div>

          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th style="text-align: center;">Qty</th>
                <th style="text-align: right;">Price</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>

          <div class="totals">
            <div class="total-row">
              <span>Subtotal</span>
              <span>${formatCurrency(totalAmount)}</span>
            </div>
            ${taxAmount > 0 ? `
              <div class="total-row">
                <span>Tax (${taxRate}%)</span>
                <span>${formatCurrency(taxAmount)}</span>
              </div>
            ` : ''}
            ${discount > 0 ? `
              <div class="total-row" style="color: #ef4444;">
                <span>Discount</span>
                <span>-${formatCurrency(discount)}</span>
              </div>
            ` : ''}
            <div class="total-row grand-total">
              <span>NET AMOUNT</span>
              <span>${formatCurrency(finalTotal)}</span>
            </div>
          </div>

          ${paymentMethod === 'QR' && settings?.barcodeImageUrl ? `
            <div class="qr-container">
              <div class="qr-item">
                <div class="qr-label">Scan to Pay (GPay/PhonePe/QR)</div>
                <img src="${settings.barcodeImageUrl}" style="width: 220px; height: 220px; object-fit: contain;" />
              </div>
            </div>
          ` : ''}

          <div class="invoice-barcode">
            <div class="qr-label">Invoice Verification QR</div>
            <img src="${invoiceQrUrl}" style="width: 150px; height: 150px; object-fit: contain;" />
            <div style="font-size: 9px; color: #94a3b8; margin-top: 10px; font-family: monospace;">${invoiceBarcodeValue}</div>
          </div>

          <div class="footer">
            <p>Payment Method: <strong>${paymentMethod}</strong></p>
            <p style="font-weight: 900; font-size: 12px; color: #1e293b; margin-top: 15px;">TOTAL SAVINGS: ${formatCurrency(discount)}</p>
            <p style="font-weight: bold; margin-top: 15px; font-size: 14px;">Thank you for your visit!</p>
          </div>

          <script>
            window.onload = () => {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const resetBilling = () => {
    setIsSuccess(false);
    setLastSaleId('');
    setDiscount(0);
    setTaxRate(0);
    setCart([]);
    setCustomBarcode('');
    setSearch('');
    setPaymentMethod('Cash');
    setSelectedCategory('All');
  };

  return (
    <div className="lg:h-full flex flex-col lg:flex-row gap-4 sm:gap-6">
      {/* Left Column: Product Selection */}
      <div className="flex-[3] flex flex-col gap-4 min-h-0 min-h-[400px] lg:min-h-0">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search Name, Code or Scan Barcode..."
                value={search || ''}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-medium text-sm md:text-base"
              />
            </div>
            <button className="p-3 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-colors hidden sm:block">
              <Scan className="h-6 w-6" />
            </button>
          </div>

          <div className="md:w-64 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-2 overflow-x-auto">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all",
                  selectedCategory === cat 
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200" 
                    : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-4 pb-4">
          {loading ? (
             <div className="col-span-full h-64 flex flex-col items-center justify-center text-slate-400 gap-4">
                <div className="h-8 w-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                <p className="text-sm font-bold uppercase tracking-widest">Loading Catalog...</p>
             </div>
          ) : matchedProducts.length === 0 ? (
            <div className="col-span-full h-64 flex flex-col items-center justify-center text-slate-400 opacity-50">
              <Package className="h-12 w-12 mb-4" />
              <p className="font-medium text-center">No products found for "{search}"</p>
            </div>
          ) : matchedProducts.slice(0, 40).map((p) => {
            const cartItem = cart.find(item => item.productId === p.id);
            const effectiveStock = p.stock - (cartItem?.quantity || 0);

            return (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                disabled={effectiveStock <= 0}
                className={cn(
                  "group relative bg-white p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-slate-200 shadow-sm text-left transition-all hover:shadow-lg hover:border-indigo-200 flex flex-col",
                  effectiveStock <= 0 && "opacity-50 grayscale cursor-not-allowed"
                )}
              >
                <div className="aspect-square rounded-lg sm:rounded-xl bg-slate-50 mb-2 sm:mb-3 overflow-hidden flex items-center justify-center relative">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform" />
                  ) : (
                    <Store className="h-6 w-6 sm:h-10 sm:w-10 text-slate-200" />
                  )}
                  <div className="absolute top-1 left-1 sm:top-2 sm:left-2 px-1.5 sm:px-2 py-0.5 bg-black/50 backdrop-blur-md rounded sm:rounded-md text-[7px] sm:text-[8px] text-white font-bold tracking-widest uppercase">
                    {p.code}
                  </div>
                </div>
                <h5 className="text-[10px] sm:text-xs font-bold text-slate-900 truncate mb-0.5 sm:mb-1">{p.name}</h5>
                <div className="flex items-center gap-1 sm:gap-1.5 mb-1.5 sm:mb-2 text-slate-400">
                  <Tag className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  <span className="text-[8px] sm:text-[10px] font-medium truncate">{p.category || 'No Category'}</span>
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <span className="text-xs sm:text-sm font-black text-indigo-600">{formatCurrency(p.tp)}</span>
                  <span className={cn(
                    "text-[8px] sm:text-[10px] font-bold px-1 sm:px-1.5 py-0.5 rounded",
                    effectiveStock > 0 
                      ? (effectiveStock > 10 ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-600")
                      : "bg-red-50 text-red-500"
                  )}>
                    {effectiveStock > 0 ? effectiveStock : 'Out'}
                  </span>
                </div>
                {cartItem && (
                   <div className="absolute top-1 right-1 h-5 w-5 sm:h-6 sm:w-6 bg-indigo-600 text-white rounded-lg shadow-lg flex items-center justify-center font-black text-[10px] border-2 border-white">
                    {cartItem.quantity}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating mobile cart button */}
      <div className="lg:hidden fixed bottom-6 right-6 z-30">
        <button
          onClick={() => document.getElementById('cart-section')?.scrollIntoView({ behavior: 'smooth' })}
          className="bg-indigo-600 text-white p-4 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce shadow-indigo-600/40 relative"
        >
          <ShoppingCart className="h-6 w-6" />
          {cart.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-black h-5 w-5 rounded-full flex items-center justify-center border-2 border-white">
              {cart.length}
            </span>
          )}
          <span className="font-bold text-sm">View Cart</span>
        </button>
      </div>

      {/* Right Column: Cart & Checkout */}
      <div id="cart-section" className="flex-[2] flex flex-col bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl overflow-hidden lg:min-h-[500px]">
        <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-1.5 sm:p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900">Current Order</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 sm:px-3 py-1 bg-slate-100 rounded-full text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">
              {cart.length} Items
            </span>
            {cart.length > 0 && (
              <button 
                onClick={() => {
                  if (window.confirm('Clear all items from cart?')) {
                    setCart([]);
                  }
                }}
                className="p-1.5 text-slate-400 hover:text-red-500 transition-all"
                title="Clear Cart"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 sm:space-y-4">
          {cart.length > 0 ? cart.map((item) => (
            <motion.div
              layout
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              key={item.productId}
              className="flex items-center gap-2 sm:gap-4 bg-slate-50/50 p-2 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-100 group"
            >
              <div className="flex-1 min-w-0">
                <h6 className="text-[11px] sm:text-sm font-bold text-slate-900 truncate">{item.name}</h6>
                <p className="text-[9px] sm:text-xs text-slate-500 font-medium">
                  {formatCurrency(item.price)} x {item.quantity}
                </p>
              </div>
              
              <div className="flex items-center bg-white rounded-lg sm:rounded-xl border border-slate-200 overflow-hidden shrink-0 shadow-sm scale-90 sm:scale-100">
                <button 
                  onClick={() => updateQuantity(item.productId, -1)}
                  className="p-1.5 sm:p-2 hover:bg-slate-50 text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <Minus className="h-3 w-3 sm:h-4 sm:w-4" />
                </button>
                <span className="w-6 sm:w-8 text-center text-[11px] sm:text-sm font-bold text-slate-700">{item.quantity}</span>
                <button 
                  onClick={() => updateQuantity(item.productId, 1)}
                  className="p-1.5 sm:p-2 hover:bg-slate-50 text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <Plus className="h-3 w-3 sm:h-4 sm:w-4" />
                </button>
              </div>

              <div className="w-16 sm:w-20 text-right shrink-0">
                <p className="text-[11px] sm:text-sm font-bold text-slate-900">{formatCurrency(item.price * item.quantity)}</p>
              </div>
              
              <button 
                onClick={() => removeFromCart(item.productId)}
                className="p-1.5 sm:p-2 text-slate-300 hover:text-red-500 transition-colors lg:opacity-0 lg:group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </motion.div>
          )) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-50 py-8 sm:py-12">
              <ShoppingCart className="h-8 w-8 sm:h-12 sm:w-12 mb-4" />
              <p className="text-center font-medium text-xs sm:text-base">Your cart is empty.<br/>Add some products to start billing.</p>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 bg-slate-50/80 border-t border-slate-200">
          <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-6">
            <div className="flex justify-between items-center gap-3 sm:gap-4 bg-white p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-dashed border-slate-300">
              <div className="flex items-center gap-2 sm:gap-3 flex-1">
                <Percent className="h-4 w-4 sm:h-5 sm:w-5 text-slate-400" />
                <div className="flex-1">
                  <p className="text-[8px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-loose">Discount</p>
                  <input 
                    type="number" 
                    placeholder="0.00"
                    value={discount ?? 0}
                    onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                    className="w-full bg-transparent text-[11px] sm:text-sm font-bold text-slate-900 outline-none"
                  />
                </div>
              </div>
              <div className="w-px h-6 sm:h-8 bg-slate-200" />
              <div className="flex items-center gap-2 sm:gap-3 flex-[1.5]">
                <QrCode className="h-4 w-4 sm:h-5 sm:w-5 text-slate-400" />
                <div className="flex-1">
                  <p className="text-[8px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-loose">Inv Barcode</p>
                  <input 
                    type="text" 
                    placeholder="Auto"
                    value={customBarcode || ''}
                    onChange={(e) => setCustomBarcode(e.target.value)}
                    className="w-full bg-transparent text-[11px] sm:text-sm font-bold text-slate-900 outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between text-slate-500 font-medium text-sm">
              <span>Subtotal</span>
              <span>{formatCurrency(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-500 font-medium text-sm">
              <div className="flex items-center gap-2">
                <span>Tax</span>
                <input 
                  type="number" 
                  value={taxRate ?? 0} 
                  onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                  className="w-10 bg-slate-100 rounded px-1 text-[10px] font-bold text-slate-600 outline-none"
                />
                <span className="text-[10px]">%</span>
              </div>
              <span>{formatCurrency(taxAmount)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-red-500 font-medium text-sm">
                <span>Discount</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-3 sm:pt-4 border-t border-slate-200">
              <span className="text-base sm:text-lg font-bold text-slate-900">Total Payable</span>
              <span className="text-xl sm:text-2xl font-black text-indigo-600">{formatCurrency(finalTotal)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-4 sm:mb-6">
            <button
              onClick={() => setPaymentMethod('Cash')}
              className={cn(
                "flex flex-col items-center gap-2 sm:gap-3 p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all",
                paymentMethod === 'Cash' 
                  ? "bg-emerald-50 border-emerald-500 text-emerald-700 shadow-lg shadow-emerald-500/10" 
                  : "bg-white border-slate-100 text-slate-400 hover:bg-slate-50 hover:border-slate-200"
              )}
            >
              <div className={cn(
                "p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-colors",
                paymentMethod === 'Cash' ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-400"
              )}>
                <Banknote className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="text-[9px] sm:text-xs font-black uppercase tracking-widest text-center leading-tight">Cash Payment</span>
            </button>
            <button
              onClick={() => setPaymentMethod('QR')}
              className={cn(
                "flex flex-col items-center gap-2 sm:gap-3 p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all",
                paymentMethod === 'QR' 
                  ? "bg-indigo-50 border-indigo-500 text-indigo-700 shadow-lg shadow-indigo-500/10" 
                  : "bg-white border-slate-100 text-slate-400 hover:bg-slate-50 hover:border-slate-200"
              )}
            >
              <div className={cn(
                "p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-colors",
                paymentMethod === 'QR' ? "bg-indigo-500 text-white" : "bg-slate-100 text-slate-400"
              )}>
                <QrCode className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="text-[9px] sm:text-xs font-black uppercase tracking-widest text-center leading-tight">GPay / QR Code</span>
            </button>
          </div>

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || isProcessing}
            className="w-full py-3 sm:py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-indigo-700 disabled:opacity-50 disabled:grayscale transition-all shadow-xl shadow-indigo-600/30 group active:scale-[0.98]"
          >
            {isProcessing ? (
               <div className="h-5 w-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Complete Order</span>
                <ArrowUpRight className="h-5 w-5 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Success / Printer Modal */}
      <AnimatePresence>
        {isSuccess && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden text-center"
            >
              <div className="p-8">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Printer className="h-10 w-10 animate-bounce" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 mb-2">Order Completed!</h3>
                <p className="text-slate-500 mb-4">Invoice #{lastSaleId.slice(-6).toUpperCase()} generated successfully.</p>
                
                <div className="mb-8">
                  {paymentMethod === 'QR' && settings?.barcodeImageUrl && (
                    <div className="p-6 bg-indigo-50 border border-indigo-100 rounded-[2rem] flex flex-col items-center">
                      <p className="text-[10px] font-black text-indigo-600 tracking-widest uppercase mb-4">GPay / QR Code Payment</p>
                      <BarcodeDisplay 
                        value="payment" 
                        imageUrl={settings.barcodeImageUrl}
                        size={240} 
                      />
                    </div>
                  )}
                  {paymentMethod === 'Cash' && (
                    <div className="p-8 bg-emerald-50 border border-emerald-100 rounded-[2rem] flex flex-col items-center">
                      <div className="w-16 h-16 bg-emerald-500 text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-emerald-200">
                        <Banknote className="h-8 w-8" />
                      </div>
                      <p className="text-sm font-black text-emerald-900 uppercase tracking-tight">Cash Payment Confirmed</p>
                      <p className="text-[10px] font-bold text-emerald-500 tracking-widest uppercase mt-1">Order ID Recorded</p>
                    </div>
                  )}
                  {paymentMethod === 'Card' && (
                    <div className="p-8 bg-blue-50 border border-blue-100 rounded-[2rem] flex flex-col items-center">
                      <div className="w-16 h-16 bg-blue-500 text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-blue-200">
                        <CreditCard className="h-8 w-8" />
                      </div>
                      <p className="text-sm font-black text-blue-900 uppercase tracking-tight">Card Payment Confirmed</p>
                      <p className="text-[10px] font-bold text-blue-500 tracking-widest uppercase mt-1">Order ID Recorded</p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <button
                    onClick={handlePrintReceipt}
                    className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all shadow-lg active:scale-95 touch-manipulation"
                  >
                    <Printer className="h-5 w-5" />
                    Print Invoice
                  </button>
                  <button
                    onClick={handleCancelSale}
                    disabled={isProcessing}
                    className="w-full py-5 bg-red-50 text-red-600 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 hover:bg-red-100 transition-all disabled:opacity-50 active:scale-95 touch-manipulation border border-red-100"
                  >
                    <X className="h-5 w-5" />
                    Cancel Order
                  </button>
                </div>
                <button
                  onClick={resetBilling}
                  disabled={isProcessing}
                  className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black uppercase text-[11px] tracking-widest flex items-center justify-center gap-2 hover:bg-slate-800 transition-all shadow-xl shadow-slate-900/20 active:scale-95 disabled:opacity-50 touch-manipulation"
                >
                  <CheckCircle2 className="h-5 w-5 text-green-400" />
                  Done & New Bill
                </button>
              </div>
              
              <div className="bg-indigo-50 p-4">
                <p className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest leading-loose">
                  Stock has been automatically reduced.<br/>
                  Total Tax: {formatCurrency(totalTax)} recorded.
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
