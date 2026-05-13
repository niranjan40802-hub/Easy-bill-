/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'owner' | 'admin' | 'staff';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  code: string;
  barcode: string;
  category: string;
  rp: number; // Received Price
  ep: number; // Extra Price (Delivery, packing, etc.)
  pp: number; // Tax Amount
  tp: number; // Total Price (Calculated: rp + ep + pp)
  stock: number;
  batchNumber?: string;
  expiryDate?: string;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  tax: number;
  ep: number;
}

export interface Sale {
  id: string;
  items: SaleItem[];
  subtotal?: number;
  tax?: number;
  discount: number;
  totalAmount: number;
  totalTax: number;
  totalEP: number;
  paymentMethod: 'Cash' | 'QR' | 'Card';
  createdAt: string;
  sellerId: string;
  invoiceBarcode?: string;
}

export interface ShopSettings {
  shopName: string;
  shopContact: string;
  shopAddress: string;
  isSetup: boolean;
  ownerEmail: string;
  ownerMobile?: string;
  barcodeImageUrl?: string;
  barcodePrefix?: string;
  barcodeSuffix?: string;
  lowStockThreshold?: number;
  enableInAppAlerts?: boolean;
  enableEmailAlerts?: boolean;
  enableSmsAlerts?: boolean;
  lastDashboardClear?: string;
  lastSalesClear?: string;
  lastPurchaseOrdersClear?: string;
}

export interface PurchaseOrderItem {
  productId: string;
  name: string;
  quantity: number;
  costPrice: number; // The price paid to supplier
}

export interface PurchaseOrder {
  id: string;
  orderDate: string;
  supplier: string;
  supplyBillNumber?: string;
  supplyBillDate?: string;
  items: PurchaseOrderItem[];
  totalCost: number;
  expectedDeliveryDate: string;
  status: 'Pending' | 'Received';
  createdAt: string;
  updatedAt: string;
}
