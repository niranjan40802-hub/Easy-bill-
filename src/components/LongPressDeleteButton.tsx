import React, { useState, useCallback, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils.ts';

interface LongPressDeleteButtonProps {
  onDelete: () => void;
  isDeleting: boolean;
  disabled: boolean;
  className?: string;
  variant?: 'table' | 'card';
}

export function LongPressDeleteButton({ 
  onDelete, 
  isDeleting,
  disabled,
  className,
  variant = 'table'
}: LongPressDeleteButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<any>(null);
  const startTimeRef = useRef<number>(0);

  const startHolding = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (disabled || isDeleting) return;
    
    // Prevent default to avoid selection/scrolling issues during long press
    if (e.type === 'touchstart') {
      // We don't necessarily want to preventDefault here as it might block scrolling if the button is in a list
      // But we need to handle it carefully
    }

    setHolding(true);
    setProgress(0);
    startTimeRef.current = Date.now();
    
    if (timerRef.current) clearInterval(timerRef.current);
    
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const duration = 1200; 
      const p = Math.min(elapsed / duration, 1);
      setProgress(p * 100);
      
      if (p >= 1) {
        clearInterval(timerRef.current);
        setHolding(false);
        setProgress(0);
        onDelete();
      }
    }, 16);
  }, [disabled, isDeleting, onDelete]);

  const stopHolding = useCallback(() => {
    if (holding) {
      setHolding(false);
      setProgress(0);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [holding]);

  return (
    <div className={cn("relative inline-block", className)}>
      <button 
        onMouseDown={startHolding}
        onMouseUp={stopHolding}
        onMouseLeave={stopHolding}
        onTouchStart={startHolding}
        onTouchEnd={stopHolding}
        disabled={disabled || isDeleting}
        className={cn(
          "transition-all relative overflow-hidden group select-none flex items-center justify-center",
          variant === 'table' ? "p-3 rounded-2xl" : "p-4 rounded-2xl",
          isDeleting
            ? "bg-slate-100 text-slate-400 cursor-not-allowed" 
            : holding 
              ? "bg-indigo-50 text-red-600 scale-125 shadow-xl ring-2 ring-red-500 z-10" 
              : "text-slate-400 hover:text-red-500 hover:bg-red-50 active:bg-red-100"
        )}
        title="Long press to delete"
      >
        {holding && (
           <motion.div 
             initial={{ scaleX: 0 }}
             animate={{ scaleX: progress / 100 }}
             className="absolute bottom-0 left-0 right-0 h-1 bg-red-600 origin-left pointer-events-none" 
           />
        )}
        
        {isDeleting ? (
          <div className="h-5 w-5 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
        ) : (
          <Trash2 className={cn(
            variant === 'table' ? "h-5 w-5" : "h-6 w-6",
            "transition-transform", 
            holding && "animate-pulse"
          )} />
        )}
      </button>
    </div>
  );
}
