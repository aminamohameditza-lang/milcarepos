import { Tenant, Order, Language } from '../types';
import { translations } from '../i18n/translations';
import { Printer, X } from 'lucide-react';

interface ReceiptModalProps {
  tenant: Tenant;
  order: Order;
  language: Language;
  onClose: () => void;
}

export function ReceiptModal({ tenant, order, language, onClose }: ReceiptModalProps) {
  const t = translations[language];
  const currencySymbol = tenant.currency === 'TZS' ? 'TZS ' : tenant.currency === 'KES' ? 'KES ' : '$';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 max-w-sm w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-4">
        
        <div className="flex justify-between items-center pb-3 border-b border-slate-100 dark:border-slate-800">
          <h3 className="font-bold text-base">{t.receipt}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thermal Receipt Content */}
        <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl font-mono text-xs space-y-3 border border-slate-200 dark:border-slate-800">
          <div className="text-center space-y-0.5">
            <div className="font-bold text-sm">{tenant.name}</div>
            <div className="text-[10px] text-slate-400">{tenant.address}</div>
            <div className="text-[10px] text-slate-400">Tel: {tenant.phone}</div>
          </div>

          <div className="border-t border-dashed border-slate-300 dark:border-slate-800 pt-2 space-y-1">
            <div className="flex justify-between text-[10px]">
              <span>Order: {order.id}</span>
              <span>{new Date(order.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="flex justify-between text-[10px]">
              <span>Customer: {order.customerName}</span>
              <span>Cashier: {order.cashierName}</span>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-300 dark:border-slate-800 pt-2 space-y-1.5">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <div>
                  <div>{item.productName}</div>
                  <div className="text-[10px] text-slate-400">{item.quantity} x {currencySymbol}{item.unitPrice.toLocaleString()}</div>
                </div>
                <div className="font-bold">{currencySymbol}{item.total.toLocaleString()}</div>
              </div>
            ))}
          </div>

          <div className="border-t border-dashed border-slate-300 dark:border-slate-800 pt-2 space-y-1">
            <div className="flex justify-between">
              <span>{t.subtotal}</span>
              <span>{currencySymbol}{order.subtotal.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>{t.tax} ({tenant.taxRate}%)</span>
              <span>{currencySymbol}{order.tax.toLocaleString()}</span>
            </div>
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200 dark:border-slate-800">
              <span>{t.total}</span>
              <span>{currencySymbol}{order.total.toLocaleString()}</span>
            </div>
          </div>

          <div className="text-center text-[10px] text-slate-400 pt-2 border-t border-dashed border-slate-300 dark:border-slate-800">
            Asante kwa biashara yako! / Thank you for your business!
          </div>
        </div>

        <div className="flex space-x-3">
          <button
            onClick={handlePrint}
            className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white py-2.5 rounded-xl font-medium text-sm flex items-center justify-center shadow transition cursor-pointer"
          >
            <Printer className="w-4 h-4 mr-2" /> {t.printReceipt}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-white rounded-xl text-sm font-medium"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
