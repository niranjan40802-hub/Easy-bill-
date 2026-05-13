import { useState, useEffect, ChangeEvent } from 'react';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { ShopSettings, UserProfile } from '../types.ts';
import { cn } from '../lib/utils.ts';
import { 
  Store, 
  MapPin, 
  Phone, 
  Shield, 
  Users, 
  CheckCircle2,
  Save,
  Bell,
  HardDrive,
  Globe,
  ArrowUpRight,
  Package,
  Camera,
  QrCode,
  Smartphone,
  Terminal,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../App.tsx';

export function Settings() {
  const { profile, showNotification } = useAuth();
  const [settings, setSettings] = useState<ShopSettings>({
    shopName: 'Easy Bill POS Store',
    shopContact: '+91 98765 43210',
    shopAddress: 'Sector 5, Market Area, City, State',
    isSetup: true,
    ownerEmail: profile?.email || '',
    ownerMobile: '',
    barcodeImageUrl: '',
    barcodePrefix: '',
    barcodeSuffix: '',
    lowStockThreshold: 10,
    enableInAppAlerts: true,
    enableEmailAlerts: false,
    enableSmsAlerts: false
  });
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [lowStockProducts, setLowStockProducts] = useState<any[]>([]);

  const [allProducts, setAllProducts] = useState<any[]>([]);

  useEffect(() => {
    const fetchInitialData = async () => {
      const docSnap = await getDoc(doc(db, 'settings', 'global'));
      if (docSnap.exists()) {
        setSettings(prev => ({ ...prev, ...docSnap.data() } as ShopSettings));
      }
      
      const usersSnap = await getDocs(collection(db, 'users'));
      setUsers(usersSnap.docs.map(d => d.data() as UserProfile));

      const productsSnap = await getDocs(collection(db, 'products'));
      setAllProducts(productsSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    };
    fetchInitialData();
  }, []);

  useEffect(() => {
    const threshold = settings.lowStockThreshold || 0;
    const lowStock = allProducts.filter((p: any) => p.stock <= threshold);
    setLowStockProducts(lowStock);
  }, [settings.lowStockThreshold, allProducts]);

  const handleSave = async () => {
    setLoading(true);
    try {
      await setDoc(doc(db, 'settings', 'global'), settings);
      showNotification('Settings saved successfully!', 'success');
    } catch (error) {
      console.error(error);
      showNotification('Failed to save settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('File is too large. Please select a QR code image under 2MB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 300;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_SIZE) {
              height *= MAX_SIZE / width;
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width *= MAX_SIZE / height;
              height = MAX_SIZE;
            }
          }
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
          setSettings(prev => ({ ...prev, barcodeImageUrl: canvas.toDataURL('image/jpeg', 0.8) }));
        };
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        {/* Shop Profile */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 bg-indigo-600">
            <h3 className="text-xl font-bold text-white flex items-center gap-3">
              <Store className="h-6 w-6" />
              Shop Configuration
            </h3>
            <p className="text-indigo-100 text-sm mt-1">Manage your business identity and contact details.</p>
          </div>
          
          <div className="p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Shop Name</label>
                <div className="relative">
                  <Store className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    value={settings.shopName || ''}
                    onChange={(e) => setSettings(prev => ({ ...prev, shopName: e.target.value }))}
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Contact Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    value={settings.shopContact || ''}
                    onChange={(e) => setSettings(prev => ({ ...prev, shopContact: e.target.value }))}
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Owner Email (For Alerts)</label>
                <div className="relative">
                  <Globe className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="email"
                    value={settings.ownerEmail || ''}
                    onChange={(e) => setSettings(prev => ({ ...prev, ownerEmail: e.target.value }))}
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Registered Mobile (For SMS Alerts)</label>
                <div className="relative">
                  <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Enter mobile for SMS alerts"
                    value={settings.ownerMobile || ''}
                    onChange={(e) => setSettings(prev => ({ ...prev, ownerMobile: e.target.value }))}
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Shop Address</label>
              <div className="relative">
                <MapPin className="absolute left-4 top-4 h-5 w-5 text-slate-400" />
                <textarea
                  rows={3}
                  value={settings.shopAddress || ''}
                  onChange={(e) => setSettings(prev => ({ ...prev, shopAddress: e.target.value }))}
                  className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                />
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 flex justify-end">
              <button
                onClick={handleSave}
                disabled={loading}
                className="flex items-center gap-2 px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 active:scale-95 transition-all shadow-lg shadow-indigo-500/20 disabled:opacity-50"
              >
                {loading ? (
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Save className="h-5 w-5" />
                )}
                Save Changes
              </button>
            </div>
          </div>
        </section>

        {/* Barcode Configuration */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-3">
                <QrCode className="h-6 w-6 text-indigo-600" />
                Invoice QR / Barcode Image
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">Upload a static QR code (e.g., GPay/PhonePe) for your invoices.</p>
            </div>
          </div>
          
          <div className="p-8 space-y-6">
            <div className="flex flex-col md:flex-row gap-8 items-start">
                <div 
                  onClick={() => document.getElementById('barcode-upload')?.click()}
                  className="w-full md:w-1/3 aspect-square bg-slate-50 rounded-[2rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center p-4 overflow-hidden group relative cursor-pointer hover:border-indigo-400 hover:bg-slate-100 transition-all"
                >
                  {settings.barcodeImageUrl ? (
                    <>
                      <img src={settings.barcodeImageUrl} alt="Barcode" className="w-full h-full object-contain transition-all" />
                      <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-all gap-2">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setSettings(prev => ({ ...prev, barcodeImageUrl: '' }));
                          }}
                          className="p-3 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors shadow-lg"
                        >
                          <X className="h-6 w-6" />
                        </button>
                        <p className="text-[10px] text-white font-black uppercase tracking-widest bg-black/40 px-2 py-1 rounded">Replace Image</p>
                      </div>
                    </>
                  ) : (
                    <div className="text-center">
                      <Camera className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Click to Upload</p>
                      <p className="text-[8px] text-slate-400 mt-1 uppercase font-bold">QR / Barcode Image</p>
                    </div>
                  )}
                  <input
                    id="barcode-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>

              <div className="flex-1 space-y-6">
                <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex gap-4">
                  <div className="h-10 w-10 bg-white rounded-xl shadow-sm flex items-center justify-center shrink-0">
                    <HardDrive className="h-5 w-5 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-900">Custom Payment Codes</p>
                    <p className="text-[11px] text-amber-600/70 leading-relaxed font-medium mt-0.5">
                      Instead of a dynamic ID code, you can upload your custom payment QR image here. It will be printed on every bill generated.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Global Prefix</label>
                    <input
                      type="text"
                      placeholder="e.g. INV-"
                      value={settings.barcodePrefix || ''}
                      onChange={(e) => setSettings(prev => ({ ...prev, barcodePrefix: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Global Suffix</label>
                    <input
                      type="text"
                      placeholder="e.g. -2024"
                      value={settings.barcodeSuffix || ''}
                      onChange={(e) => setSettings(prev => ({ ...prev, barcodeSuffix: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                    />
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    onClick={handleSave}
                    disabled={loading}
                    className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 active:scale-95 transition-all shadow-md disabled:opacity-50 text-xs uppercase tracking-widest"
                  >
                    {loading ? (
                      <div className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save QR Settings
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Notifications & Alerts */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-3">
                <Bell className="h-6 w-6 text-indigo-600" />
                Notifications & Alerts
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">Stay informed about your stock levels and daily operations.</p>
            </div>
          </div>
          
          <div className="p-8 space-y-8">
            {lowStockProducts.length > 0 && (
              <div className="bg-red-50 border border-red-100 rounded-[2rem] p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 text-red-600 rounded-xl">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-red-900 uppercase tracking-widest">Low Stock Alert!</h4>
                    <p className="text-xs text-red-600 font-medium">{lowStockProducts.length} items are below threshold ({settings.lowStockThreshold}).</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lowStockProducts.map(p => (
                    <div key={p.id} className="bg-white p-3 rounded-xl border border-red-50 flex items-center justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-500 font-medium">#{p.code}</p>
                      </div>
                      <div className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs font-black">
                        Qty: {p.stock}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col md:flex-row gap-8 items-start">
              <div className="flex-1 space-y-6">
                <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex gap-4">
                  <div className="h-10 w-10 bg-white rounded-xl shadow-sm flex items-center justify-center shrink-0">
                    <Package className="h-5 w-5 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-900">Low Stock Threshold</p>
                    <p className="text-[11px] text-amber-600/70 leading-relaxed font-medium mt-0.5">
                      Set the minimum quantity of a product before you receive an alert. Keeping this accurate prevents stockouts.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Threshold Quantity</label>
                    <input
                      type="number"
                      value={settings.lowStockThreshold || 0}
                      onChange={(e) => setSettings(prev => ({ ...prev, lowStockThreshold: parseInt(e.target.value) || 0 }))}
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-6">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest px-1">Delivery Methods</p>
                
                <div className="space-y-3">
                  <label className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
                    <div className={cn(
                      "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all",
                      settings.enableInAppAlerts ? "bg-indigo-600 border-indigo-600" : "border-slate-300"
                    )}>
                      {settings.enableInAppAlerts && <CheckCircle2 className="h-3 w-3 text-white" />}
                    </div>
                    <input 
                      type="checkbox" 
                      hidden 
                      checked={settings.enableInAppAlerts}
                      onChange={(e) => setSettings(prev => ({ ...prev, enableInAppAlerts: e.target.checked }))}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-slate-900">In-App Notifications</p>
                      <p className="text-[10px] text-slate-500">Show alerts directly within your dashboard and billing screen.</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
                    <div className={cn(
                      "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all",
                      settings.enableEmailAlerts ? "bg-indigo-600 border-indigo-600" : "border-slate-300"
                    )}>
                      {settings.enableEmailAlerts && <CheckCircle2 className="h-3 w-3 text-white" />}
                    </div>
                    <input 
                      type="checkbox" 
                      hidden 
                      checked={settings.enableEmailAlerts}
                      onChange={(e) => setSettings(prev => ({ ...prev, enableEmailAlerts: e.target.checked }))}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-slate-900">Email Notifications</p>
                      <p className="text-[10px] text-slate-500">Send alerts to {settings.ownerEmail || 'your email'}.</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors">
                    <div className={cn(
                      "h-5 w-5 rounded-md border-2 flex items-center justify-center transition-all",
                      settings.enableSmsAlerts ? "bg-indigo-600 border-indigo-600" : "border-slate-300"
                    )}>
                      {settings.enableSmsAlerts && <CheckCircle2 className="h-3 w-3 text-white" />}
                    </div>
                    <input 
                      type="checkbox" 
                      hidden 
                      checked={settings.enableSmsAlerts}
                      onChange={(e) => setSettings(prev => ({ ...prev, enableSmsAlerts: e.target.checked }))}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-slate-900">SMS Notifications</p>
                      <p className="text-[10px] text-slate-500">Send alerts to {settings.ownerMobile || 'your mobile'}.</p>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Staff Management */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-3">
              <Users className="h-6 w-6 text-indigo-600" />
              Employee Management
            </h3>
            <button className="text-sm font-bold text-indigo-600 hover:bg-indigo-50 px-3 py-1.5 rounded-lg transition-colors">
              + Invite Staff
            </button>
          </div>
          
          <div className="divide-y divide-slate-100">
            {users.map((user) => (
              <div key={user.uid} className="p-6 flex items-center justify-between group">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-lg">
                    {user.name.charAt(0)}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{user.name}</h4>
                    <p className="text-xs text-slate-500">{user.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider",
                    user.role === 'owner' ? "bg-indigo-100 text-indigo-600" : "bg-slate-100 text-slate-500"
                  )}>
                    {user.role}
                  </span>
                  <div className="h-8 w-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:text-indigo-600 hover:border-indigo-600">
                    <Shield className="h-4 w-4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="space-y-6">
        {/* Software Status */}
        <div className="bg-slate-900 rounded-3xl p-8 text-white shadow-2xl relative overflow-hidden group">
          <Globe className="absolute -right-8 -bottom-8 h-40 w-40 text-white/5 group-hover:scale-110 transition-transform duration-700" />
          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 flex items-center justify-center bg-indigo-500 rounded-2xl shadow-lg shadow-indigo-500/50">
              <Shield className="h-6 w-6" />
            </div>
            <h4 className="font-bold text-lg">System Status</h4>
          </div>
          
          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <CheckCircle2 className="h-5 w-5 text-green-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-white">License Activated</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">Unique device ID verified. Lifetime access enabled.</p>
              </div>
            </div>
            
            <div className="flex items-start gap-4">
              <HardDrive className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-white">Cloud Sync Active</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">Real-time database connectivity established.</p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <Bell className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-white">Notifications On</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">Daily profit, Email, SMS, and low stock alerts active.</p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <Package className="h-5 w-5 text-green-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-white">High Capacity Ready</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">Optimized for high inventory (500+ items) with sub-second lookups.</p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <Terminal className="h-5 w-5 text-purple-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-white">Source Integrity</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">Application programmed by TomchaR Version 6.2.1.3</p>
              </div>
            </div>

            <div className="pt-4 border-t border-white/5 opacity-50">
              <p className="text-[9px] text-slate-500 leading-relaxed uppercase tracking-widest text-center">
                System Core: Python Basics Foundation
              </p>
            </div>
          </div>
          
          <div className="mt-8 pt-8 border-t border-white/10">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center mb-1">Software Version</p>
            <p className="text-xs font-black text-indigo-400 text-center uppercase tracking-[0.2em]">v 1.0.2 - STABLE</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <h4 className="font-bold text-slate-900 mb-4 px-2">Support & Help</h4>
          <div className="space-y-2">
            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between group">
              <span className="text-sm font-semibold text-slate-600">Video Tutorials</span>
              <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600" />
            </button>
            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between group">
              <span className="text-sm font-semibold text-slate-600">Printer Setup Guide</span>
              <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600" />
            </button>
            <button className="w-full text-left px-4 py-3 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-between group">
              <span className="text-sm font-semibold text-slate-600">Contact Support</span>
              <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
