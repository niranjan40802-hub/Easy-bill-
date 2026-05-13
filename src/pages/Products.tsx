import React, { useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  onSnapshot,
  addDoc, 
  updateDoc, 
  setDoc,
  deleteDoc, 
  doc, 
  query, 
  orderBy 
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { Product } from '../types.ts';
import { formatCurrency, cn } from '../lib/utils.ts';
import { 
  Plus, 
  Search, 
  Filter, 
  MoreVertical, 
  Package, 
  Trash2, 
  Edit, 
  Camera, 
  Image as ImageIcon,
  X,
  QrCode
} from 'lucide-react';
import { BarcodeDisplay } from '../components/BarcodeDisplay.tsx';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../App.tsx';

export function Products() {
  const { showNotification } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const categories = ['All', 'Grocery', 'Dairy', 'Bakery', 'Cosmetics', 'Medical'];
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    barcode: '',
    category: '',
    rp: 0,
    ep: 0,
    pp: 0,
    stock: 0,
    batchNumber: '',
    expiryDate: '',
    imageUrl: ''
  });

  const tp = formData.rp + formData.ep + formData.pp;

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('name'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setProducts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product)));
      setLoading(false);
    }, (error) => {
      console.error("Error fetching products:", error);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const compressImage = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = base64Str;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 400;
        const MAX_HEIGHT = 400;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
    });
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert('File is too large. Please select an image under 5MB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        const compressed = await compressImage(base64);
        setFormData(prev => ({ ...prev, imageUrl: compressed }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const productData = {
      ...formData,
      tp,
      updatedAt: new Date().toISOString(),
    };
    
    setIsSubmitting(true);
    try {
      if (editingId) {
        const productRef = doc(db, 'products', editingId);
        await setDoc(productRef, productData, { merge: true });
      } else {
        await addDoc(collection(db, 'products'), {
          ...productData,
          createdAt: new Date().toISOString()
        });
      }
      
      setIsAdding(false);
      setEditingId(null);
      resetForm();
      showNotification(`Product "${productData.name}" saved successfully!`, 'success');
    } catch (err) {
      console.error(err);
      showNotification('Failed to save product. Please check your connection.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (product: Product) => {
    setFormData({
      name: product.name,
      code: product.code,
      barcode: product.barcode || '',
      category: product.category,
      rp: product.rp,
      ep: product.ep,
      pp: product.pp,
      stock: product.stock,
      batchNumber: product.batchNumber || '',
      expiryDate: product.expiryDate || '',
      imageUrl: product.imageUrl || ''
    });
    setEditingId(product.id);
    setIsAdding(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this product?')) {
      await deleteDoc(doc(db, 'products', id));
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      code: '',
      barcode: '',
      category: '',
      rp: 0,
      ep: 0,
      pp: 0,
      stock: 0,
      batchNumber: '',
      expiryDate: '',
      imageUrl: ''
    });
  };

  const filteredProducts = useMemo(() => products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase()) || 
                         p.code.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  }), [products, search, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search products..."
            value={search || ''}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
          />
        </div>
        
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <Filter className="h-4 w-4 text-slate-400" />
            <select 
              value={selectedCategory} 
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-transparent text-sm font-semibold text-slate-600 outline-none"
            >
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-500/20"
          >
            <Plus className="h-5 w-5" />
            <span className="text-sm font-semibold whitespace-nowrap">Add Product</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-10 w-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredProducts.map((product) => (
            <motion.div
              layout
              key={product.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden group hover:shadow-xl transition-all"
            >
              <div className="aspect-square bg-slate-100 relative overflow-hidden">
                {product.imageUrl ? (
                  <img 
                    src={product.imageUrl} 
                    alt={product.name} 
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Package className="h-12 w-12" />
                  </div>
                )}
                <div className="absolute top-2 right-2 flex items-center gap-1">
                  <div className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-lg text-[10px] font-bold text-slate-600 uppercase tracking-wider shadow-sm">
                    {product.category || 'Retail'}
                  </div>
                </div>
                {product.stock <= 5 && (
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-red-500 text-white text-[10px] font-bold rounded-lg uppercase tracking-wider animate-pulse">
                    Low Stock: {product.stock}
                  </div>
                )}
                {product.expiryDate && (
                  <div className={cn(
                    "absolute bottom-2 right-2 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider shadow-sm",
                    new Date(product.expiryDate) < new Date() 
                      ? "bg-red-600 text-white" 
                      : new Date(product.expiryDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
                        ? "bg-amber-500 text-white"
                        : "bg-green-500 text-white"
                  )}>
                    Exp: {new Date(product.expiryDate).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })}
                  </div>
                )}
                {product.barcode && (
                  <div className="absolute top-2 left-2 p-1 bg-white/90 backdrop-blur-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                    <BarcodeDisplay value={product.barcode} type="QR" size={40} />
                  </div>
                )}
              </div>
              
              <div className="p-4">
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                      {product.name}
                    </h4>
                    <div className="flex items-center gap-2">
                       <p className="text-[11px] text-slate-500 font-medium">#{product.code}</p>
                       {product.batchNumber && (
                         <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-tighter">B: {product.batchNumber}</p>
                       )}
                    </div>
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {formatCurrency(product.tp)}
                  </p>
                </div>
                
                <div className="grid grid-cols-2 gap-2 mt-4">
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Stock</p>
                    <p className="text-sm font-bold text-slate-700">{product.stock} units</p>
                  </div>
                  <div className="p-2 bg-indigo-50 rounded-lg">
                    <p className="text-[10px] font-bold text-indigo-400 uppercase">Tax</p>
                    <p className="text-sm font-bold text-indigo-700">{formatCurrency(product.pp)}</p>
                  </div>
                </div>
              </div>
              
              <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                <button 
                  onClick={() => handleEdit(product)}
                  className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg transition-all"
                >
                  <Edit className="h-4 w-4" />
                </button>
                <button 
                  onClick={() => handleDelete(product.id)}
                  className="p-2 text-slate-400 hover:text-red-500 hover:bg-white rounded-lg transition-all"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Add Product Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <h3 className="text-xl font-bold text-slate-900">{editingId ? 'Edit Product' : 'Add New Product'}</h3>
                <button 
                  onClick={() => {
                    setIsAdding(false);
                    setEditingId(null);
                    resetForm();
                  }} 
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="h-6 w-6 text-slate-400" />
                </button>
              </div>
              
              <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[80vh]">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Column: Image & Basic Info */}
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-slate-700">Product Image</label>
                      <div className="relative group aspect-video rounded-2xl bg-slate-100 border-2 border-dashed border-slate-200 flex flex-col items-center justify-center overflow-hidden cursor-pointer hover:border-indigo-500 hover:bg-indigo-50/30 transition-all">
                        {formData.imageUrl ? (
                          <img src={formData.imageUrl} className="w-full h-full object-cover" />
                        ) : (
                          <>
                            <Camera className="h-10 w-10 text-slate-400 mb-2 group-hover:text-indigo-500 transition-colors" />
                            <p className="text-xs font-semibold text-slate-500 group-hover:text-indigo-600 transition-colors">Upload Product Photo</p>
                          </>
                        )}
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handleImageChange}
                          className="absolute inset-0 opacity-0 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Product Name</label>
                        <input
                          required
                          type="text"
                          placeholder="e.g. Milk Powder"
                          value={formData.name || ''}
                          onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                          className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Product Code</label>
                          <input
                            required
                            type="text"
                            placeholder="PRD001"
                            value={formData.code || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, code: e.target.value }))}
                            className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Barcode</label>
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Optional"
                              value={formData.barcode || ''}
                              onChange={(e) => setFormData(prev => ({ ...prev, barcode: e.target.value }))}
                              className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                            />
                            <button
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, barcode: Math.random().toString(36).substring(2, 10).toUpperCase() }))}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 hover:bg-white rounded-lg text-slate-400 hover:text-indigo-600 transition-all"
                              title="Generate Random Code"
                            >
                              <QrCode className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Pricing & Stock */}
                  <div className="space-y-6">
                    <div className="bg-slate-50 p-6 rounded-2xl space-y-4">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Price Breakdown</h4>
                      
                      <div className="space-y-4">
                        <div className="flex items-center justify-between group">
                          <label className="text-sm font-semibold text-slate-600">RP (Received Price)</label>
                          <input
                            required
                            type="number"
                            value={formData.rp ?? 0}
                            onChange={(e) => setFormData(prev => ({ ...prev, rp: Number(e.target.value) }))}
                            className="w-24 px-3 py-2 text-right rounded-lg bg-white border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-bold"
                          />
                        </div>
                        <div className="flex items-center justify-between group">
                          <label className="text-sm font-semibold text-slate-600">EP (Extra Exp.)</label>
                          <input
                            type="number"
                            value={formData.ep ?? 0}
                            onChange={(e) => setFormData(prev => ({ ...prev, ep: Number(e.target.value) }))}
                            className="w-24 px-3 py-2 text-right rounded-lg bg-white border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-bold"
                          />
                        </div>
                        <div className="flex items-center justify-between group">
                          <label className="text-sm font-semibold text-slate-600">Tax (Amount)</label>
                          <input
                            required
                            type="number"
                            value={formData.pp ?? 0}
                            onChange={(e) => setFormData(prev => ({ ...prev, pp: Number(e.target.value) }))}
                            className="w-24 px-3 py-2 text-right rounded-lg bg-white border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-bold"
                          />
                        </div>
                        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                          <label className="text-sm font-bold text-slate-900">TP (Total Price)</label>
                          <span className="text-lg font-bold text-indigo-600">{formatCurrency(tp)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Initial Stock</label>
                        <input
                          required
                          type="number"
                          placeholder="0"
                          value={formData.stock ?? 0}
                          onChange={(e) => setFormData(prev => ({ ...prev, stock: Number(e.target.value) }))}
                          className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Category</label>
                        <select
                          value={formData.category}
                          onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value }))}
                          className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                        >
                          <option value="">Select Category</option>
                          <option value="Grocery">Grocery</option>
                          <option value="Dairy">Dairy</option>
                          <option value="Bakery">Bakery</option>
                          <option value="Cosmetics">Cosmetics</option>
                          <option value="Medical">Medical</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Batch Number</label>
                          <input
                            type="text"
                            placeholder="Optional"
                            value={formData.batchNumber || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, batchNumber: e.target.value }))}
                            className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">Expiry Date</label>
                          <input
                            type="date"
                            value={formData.expiryDate || ''}
                            onChange={(e) => setFormData(prev => ({ ...prev, expiryDate: e.target.value }))}
                            className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex gap-4">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="flex-1 px-6 py-4 rounded-2xl bg-slate-100 text-slate-600 font-bold hover:bg-slate-200 transition-all uppercase tracking-widest text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-[2] px-6 py-4 rounded-2xl bg-indigo-600 text-white font-bold hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-600/20 uppercase tracking-widest text-xs flex items-center justify-center"
                  >
                    {isSubmitting ? (
                      <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : 'Save Product'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
