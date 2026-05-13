import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  BarChart3, 
  Settings, 
  PlusCircle,
  TrendingDown,
  Store
} from 'lucide-react';
import { cn } from '../lib/utils.ts';
import { motion } from 'motion/react';

interface SidebarProps {
  currentPage: string;
  onPageChange: (page: any) => void;
}

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'purchase-orders', label: 'Purchase Orders', icon: PlusCircle },
  { id: 'billing', label: 'Billing', icon: ShoppingCart },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ currentPage, onPageChange }: SidebarProps) {
  return (
    <div className="w-64 bg-slate-900 flex flex-col shrink-0 border-r border-white/10">
      <div className="h-16 flex items-center gap-3 px-6 border-b border-white/5">
        <div className="h-8 w-8 rounded-lg bg-indigo-500 flex items-center justify-center">
          <Store className="h-5 w-5 text-white" />
        </div>
        <h1 className="text-xl font-bold text-white tracking-tight">Easy Bill</h1>
      </div>
      
      <nav className="flex-1 p-4 space-y-1">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onPageChange(item.id)}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all group relative overflow-hidden",
              currentPage === item.id 
                ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/20" 
                : "text-slate-400 hover:text-white hover:bg-white/5"
            )}
          >
            <item.icon className={cn("h-5 w-5 shrink-0", currentPage === item.id ? "text-white" : "group-hover:scale-110 transition-transform")} />
            {item.label}
          </button>
        ))}
      </nav>

      <div className="p-4 mt-auto">
        <div className="bg-white/5 rounded-2xl p-4 border border-white/5 ring-1 ring-white/10">
          <div className="flex items-center justify-between mb-3">
            <div className="p-1.5 bg-red-400/10 rounded-lg">
              <TrendingDown className="h-4 w-4 text-red-400" />
            </div>
            <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider">Low Stock</span>
          </div>
          <p className="text-xs text-slate-400 mb-1 leading-relaxed">2 items running low on inventory.</p>
          <button 
            onClick={() => onPageChange('products')}
            className="text-[11px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-wider transition-colors"
          >
            Review Stock
          </button>
        </div>
      </div>
    </div>
  );
}
