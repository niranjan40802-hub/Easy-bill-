/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import Barcode from 'react-barcode';
import QRCode from 'react-qr-code';

interface BarcodeDisplayProps {
  value: string;
  type?: 'QR' | 'CODE128' | 'EAN13' | 'UPC';
  size?: number;
  imageUrl?: string;
}

export function BarcodeDisplay({ value, type = 'QR', size = 100, imageUrl }: BarcodeDisplayProps) {
  if (imageUrl) {
    return (
      <div className="bg-white p-2 rounded-xl inline-block shadow-sm">
        <img src={imageUrl} alt="Barcode/QR Code" style={{ height: size, width: 'auto' }} className="max-w-full rounded-lg" />
      </div>
    );
  }

  if (!value) return null;

  if (type === 'QR') {
    return (
      <div className="bg-white p-2 rounded-xl inline-block shadow-sm">
        <QRCode 
          value={value} 
          size={size} 
          style={{ height: "auto", maxWidth: "100%", width: "100%" }}
          viewBox={`0 0 256 256`}
        />
      </div>
    );
  }

  // Barcode components (react-barcode handles many formats)
  return (
    <div className="bg-white p-2 rounded-xl inline-block shadow-sm overflow-hidden">
      <Barcode 
        value={value} 
        format={type} 
        height={size} 
        width={1.5}
        fontSize={12}
        background="transparent"
      />
    </div>
  );
}
