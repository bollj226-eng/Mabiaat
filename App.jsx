import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  DollarSign, FileText, Trash2,
  CheckCircle, TrendingUp, Wallet, Search, ArrowRight,
  AlertTriangle, Printer, Sun, Moon, RefreshCw, X, Edit2, Wifi, WifiOff,
  PieChart, Boxes, History, CreditCard, ReceiptText
} from 'lucide-react';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, setDoc, deleteDoc, doc } from 'firebase/firestore';
import { auth, db, appId } from './firebase.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState('جاري الاتصال بالسحابة...');
  const [authError, setAuthError] = useState(null);

  const [activeTab, setActiveTab] = useState('invoice');
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try { return localStorage.getItem('salah_dark_mode_2026') === 'true'; } catch { return false; }
  });

  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [isGlobalSearching, setIsGlobalSearching] = useState(false);
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState('');

  const [dialog, setDialog] = useState({ isOpen: false, type: 'alert', title: '', message: '', onConfirm: null, onCancel: null, inputValue: '' });

  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);

  const [viewingSale, setViewingSale] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingSale, setEditingSale] = useState(null);

  const productNameInputRef = useRef(null);

  const [newProduct, setNewProduct] = useState({ name: '', costPrice: '', sellingPrice: '', quantity: '' });
  const [newExpense, setNewExpense] = useState({ description: '', amount: '' });

  const [invoiceNumber, setInvoiceNumber] = useState('1001');
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('بنكيلي');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toLocaleDateString('en-GB'));
  const [invoiceNotes, setInvoiceNotes] = useState('صلوا على محمد صلى الله عليه وسلم');

  const [invoiceRows, setInvoiceRows] = useState(
    Array.from({ length: 12 }, (_, i) => ({
      code: String(i + 1).padStart(3, '0'), desc: '', qty: '', price: ''
    }))
  );

  // Track raw connectivity just for the header badge - actual data
  // access works offline regardless, thanks to Firestore persistence.
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('salah_dark_mode_2026', isDarkMode); } catch {}
  }, [isDarkMode]);

  // Sign in anonymously. Firestore's persistent local cache means that
  // once this has succeeded once on a device, the app keeps working
  // (reading and writing cached data) even if future launches happen
  // fully offline.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsConnecting(false);
    });

    signInAnonymously(auth).catch((err) => {
      console.error('Auth error:', err);
      setAuthError(err.code || 'auth-failed');
      setIsConnecting(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const productsRef = collection(db, 'artifacts', appId, 'public', 'data', 'products');
    const unsubProducts = onSnapshot(productsRef, { includeMetadataChanges: true }, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ ...d.data(), id: d.id }));
      setProducts(data);
      setSyncStatus(snapshot.metadata.fromCache ? 'وضع عدم الاتصال (بيانات محلية محفوظة)' : 'مزامنة سحابية نشطة');
    }, (err) => {
      console.warn('Products listener error', err);
    });

    const salesRef = collection(db, 'artifacts', appId, 'public', 'data', 'sales');
    const unsubSales = onSnapshot(salesRef, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ ...d.data(), id: d.id }));
      setSales(data.sort((a, b) => b.id - a.id));
    }, (err) => console.warn('Sales listener error', err));

    const expensesRef = collection(db, 'artifacts', appId, 'public', 'data', 'expenses');
    const unsubExpenses = onSnapshot(expensesRef, (snapshot) => {
      const data = [];
      snapshot.forEach(d => data.push({ ...d.data(), id: d.id }));
      setExpenses(data.sort((a, b) => b.id - a.id));
    }, (err) => console.warn('Expenses listener error', err));

    return () => { unsubProducts(); unsubSales(); unsubExpenses(); };
  }, [user]);

  useEffect(() => {
    if (sales.length > 0) {
      const lastInv = Math.max(...sales.map(s => parseInt(s.invNumber) || 0));
      if (lastInv >= parseInt(invoiceNumber) && !editingSale) {
        setInvoiceNumber(String(lastInv + 1));
      }
    }
  }, [sales, editingSale]);

  const closeDialog = () => setDialog({ ...dialog, isOpen: false });

  const showAlert = (title, message) => {
    setDialog({ isOpen: true, type: 'alert', title, message, onConfirm: closeDialog, onCancel: closeDialog });
  };

  const showConfirm = (title, message, onConfirmCallback) => {
    setDialog({
      isOpen: true, type: 'confirm', title, message,
      onConfirm: () => { onConfirmCallback(); closeDialog(); },
      onCancel: closeDialog
    });
  };

  const showPrompt = (title, message, defaultValue, onConfirmCallback) => {
    setDialog({
      isOpen: true, type: 'prompt', title, message, inputValue: defaultValue,
      onConfirm: (val) => { onConfirmCallback(val); closeDialog(); },
      onCancel: closeDialog
    });
  };

  const handleNewInvoice = () => {
    setCustomerName('');
    setInvoiceRows(Array.from({ length: 12 }, (_, i) => ({
      code: String(i + 1).padStart(3, '0'), desc: '', qty: '', price: ''
    })));
    setViewingSale(null);
    setEditingSale(null);
  };

  const currentInvoiceAnalysis = useMemo(() => {
    let lossWarnings = [];
    let profitDetails = [];
    let totalExpectedProfit = 0;
    let totalEstimatedCost = 0;
    let totalRevenueCalculated = 0;

    invoiceRows.forEach(r => {
      let q = parseFloat(r.qty) || 0;
      let p = parseFloat(String(r.price).replace(/,/g, '')) || 0;
      if (q > 0 && r.desc) {
        const matchedProd = products.find(prod => prod.name === r.desc);
        if (matchedProd) {
          const itemCostTotal = matchedProd.costPrice * q;
          totalEstimatedCost += itemCostTotal;
          const itemRevenueTotal = p * q;
          totalRevenueCalculated += itemRevenueTotal;

          const profitPerUnit = p - matchedProd.costPrice;
          const totalItemProfit = profitPerUnit * q;
          totalExpectedProfit += totalItemProfit;

          profitDetails.push({
            name: r.desc, qty: q, costPrice: matchedProd.costPrice,
            sellingPrice: p, totalCost: itemCostTotal, totalRevenue: itemRevenueTotal, profit: totalItemProfit
          });

          if (p < matchedProd.costPrice) {
            lossWarnings.push({ type: 'loss', name: r.desc, cost: matchedProd.costPrice, selling: p, diff: (matchedProd.costPrice - p) * q });
          } else if (p === matchedProd.costPrice) {
            lossWarnings.push({ type: 'atCost', name: r.desc, cost: matchedProd.costPrice, selling: p });
          }
        }
      }
    });

    return { lossWarnings, profitDetails, totalExpectedProfit, totalEstimatedCost, totalRevenueCalculated };
  }, [invoiceRows, products]);

  const globalSearchResults = useMemo(() => {
    if (!globalSearchQuery.trim()) return { matchedSales: [], matchedProducts: [] };
    const q = globalSearchQuery.toLowerCase();
    const matchedSales = sales.filter(s =>
      s.customerName.toLowerCase().includes(q) || s.invNumber.toLowerCase().includes(q) || s.date.toLowerCase().includes(q) || s.paymentMethod.toLowerCase().includes(q)
    );
    const matchedProducts = products.filter(p => p.name.toLowerCase().includes(q));
    return { matchedSales, matchedProducts };
  }, [globalSearchQuery, sales, products]);

  const stats = useMemo(() => {
    let totalRevenue = 0, totalCost = 0, totalDebts = 0;
    sales.forEach(sale => {
      totalRevenue += sale.totalAmount;
      totalCost += sale.totalCost;
      if (sale.isDebt) {
        const paid = sale.paidAmount || 0;
        totalDebts += (sale.totalAmount - paid);
      }
    });

    const grossProfit = totalRevenue - totalCost;
    const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);
    const netProfit = grossProfit - totalExpenses;

    let inventoryCostValue = 0, inventorySellingValue = 0;
    products.forEach(p => {
      inventoryCostValue += (p.costPrice * p.quantity);
      inventorySellingValue += (p.sellingPrice * p.quantity);
    });

    const expectedInventoryProfit = inventorySellingValue - inventoryCostValue;

    return { totalRevenue, grossProfit, totalExpenses, netProfit, totalDebts, inventoryCostValue, inventorySellingValue, expectedInventoryProfit };
  }, [sales, expenses, products]);

  const calculateTotal = () => {
    let total = 0;
    invoiceRows.forEach(r => {
      let q = parseFloat(r.qty) || 0;
      let p = parseFloat(String(r.price).replace(/,/g, '')) || 0;
      total += q * p;
    });
    return total;
  };

  const grandTotal = calculateTotal();

  const formatPriceVal = (val) => {
    let clean = val.replace(/[^0-9.]/g, '');
    if (clean !== '') {
      let parts = clean.split('.');
      parts[0] = parseInt(parts[0], 10).toLocaleString('en-US');
      return parts.join('.');
    }
    return clean;
  };

  const handleRowChange = (index, field, value) => {
    const updated = [...invoiceRows];
    updated[index][field] = value;

    if (field === 'desc') {
      const matchedProduct = products.find(p => p.name === value);
      if (matchedProduct) {
        updated[index].price = formatPriceVal(String(matchedProduct.sellingPrice));
      }
    }
    setInvoiceRows(updated);
  };

  // Firestore's persistent local cache means setDoc() below resolves
  // immediately from cache even while offline, and syncs automatically
  // once the connection returns - no manual retry/outbox logic needed.
  const executeSaveInvoice = async (isDebt) => {
    let itemsList = [];
    let estimatedCost = 0;

    for (const r of invoiceRows) {
      let q = parseFloat(r.qty) || 0;
      let p = parseFloat(String(r.price).replace(/,/g, '')) || 0;
      if (q > 0 && r.desc) {
        itemsList.push({ desc: r.desc, qty: q, price: p });

        const matchedProd = products.find(prod => prod.name === r.desc);
        if (matchedProd) {
          estimatedCost += (matchedProd.costPrice * q);
          const updatedProd = { ...matchedProd, quantity: Math.max(0, matchedProd.quantity - q) };
          setProducts(prev => prev.map(p => p.id === updatedProd.id ? updatedProd : p));
          setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'products', String(matchedProd.id)), updatedProd).catch(err => console.warn('Save product failed', err));
        } else {
          estimatedCost += (p * 0.75) * q;
        }
      }
    }

    if (editingSale) {
      const updatedSale = {
        ...editingSale,
        customerName: customerName.trim() || 'زبون نقدي',
        paymentMethod,
        totalAmount: grandTotal,
        totalCost: estimatedCost,
        items: itemsList,
        notes: invoiceNotes
      };
      setSales(prev => prev.map(s => s.id === updatedSale.id ? updatedSale : s));
      setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sales', String(editingSale.id)), updatedSale).catch(err => console.warn('Save sale failed', err));
      showAlert('تمت العملية', 'تم تعديل الفاتورة وحفظها بنجاح!');
      setEditingSale(null);
      handleNewInvoice();
    } else {
      const saleId = String(Date.now());
      const newSale = {
        id: saleId,
        invNumber: invoiceNumber,
        customerName: customerName.trim() || 'زبون نقدي',
        date: invoiceDate,
        paymentMethod,
        totalAmount: grandTotal,
        paidAmount: isDebt ? 0 : grandTotal,
        totalCost: estimatedCost,
        isDebt,
        items: itemsList,
        notes: invoiceNotes
      };
      setSales(prev => [newSale, ...prev]);
      setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sales', saleId), newSale).catch(err => console.warn('Save sale failed', err));
      showAlert('تمت العملية', isDebt ? 'تم تسجيل الفاتورة كدين وحفظها بنجاح!' : 'تم إتمام البيع وحفظ الفاتورة بنجاح!');
      setInvoiceNumber(String(parseInt(invoiceNumber) + 1));
      handleNewInvoice();
    }
  };

  const saveInvoice = (isDebt = false) => {
    if (grandTotal <= 0) {
      showAlert('خطأ', 'الرجاء إضافة عناصر للفاتورة أولاً');
      return;
    }
    if (isDebt && !customerName.trim()) {
      showAlert('تنبيه', 'الرجاء إدخال اسم الزبون للبيع الآجل');
      return;
    }

    if (currentInvoiceAnalysis.lossWarnings.length > 0) {
      const warningText = currentInvoiceAnalysis.lossWarnings.map(w => w.type === 'loss' ? `• المنتج ${w.name}: سعر التكلفة (${w.cost}) وأنت تبيع بخسارة بـ (${w.selling})` : `• المنتج ${w.name}: تباع بسعر التكلفة تماماً (${w.cost}) بدون ربح`).join('\n');
      showConfirm('⚠️ تنبيه تسعير هام', `${warningText}\n\nهل أنت متأكد من إتمام هذه الفاتورة رغم الخسارة؟`, () => executeSaveInvoice(isDebt));
      return;
    }

    executeSaveInvoice(isDebt);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.costPrice || !newProduct.sellingPrice || !newProduct.quantity) return;

    if (editingProduct) {
      const updatedProduct = {
        ...editingProduct,
        name: newProduct.name,
        costPrice: parseFloat(newProduct.costPrice),
        sellingPrice: parseFloat(newProduct.sellingPrice),
        quantity: parseInt(newProduct.quantity)
      };
      setProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
      setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'products', String(editingProduct.id)), updatedProduct).catch(err => console.warn('Save product failed', err));
      setEditingProduct(null);
      setNewProduct({ name: '', costPrice: '', sellingPrice: '', quantity: '' });
      showAlert('تم بنجاح', 'تم تحديث بيانات المنتج بنجاح!');
      return;
    }

    const prodId = String(Date.now());
    const productObj = {
      id: prodId,
      name: newProduct.name,
      costPrice: parseFloat(newProduct.costPrice),
      sellingPrice: parseFloat(newProduct.sellingPrice),
      quantity: parseInt(newProduct.quantity)
    };

    setProducts(prev => [productObj, ...prev]);
    setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'products', prodId), productObj).catch(err => console.warn('Save product failed', err));

    setNewProduct({ name: '', costPrice: '', sellingPrice: '', quantity: '' });
    if (productNameInputRef.current) productNameInputRef.current.focus();
  };

  const handleEditProductClick = (p) => {
    setEditingProduct(p);
    setNewProduct({
      name: p.name, costPrice: p.costPrice, sellingPrice: p.sellingPrice, quantity: p.quantity
    });
    setActiveTab('inventory');
  };

  const handleDeleteProduct = (id) => {
    showConfirm('تأكيد الحذف', 'هل أنت متأكد من حذف هذا المنتج من المخزون بشكل نهائي؟', () => {
      setProducts(prev => prev.filter(p => p.id !== id));
      deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'products', String(id))).catch(err => console.warn('Delete product failed', err));
    });
  };

  const handleDeleteSale = (id) => {
    showConfirm('تأكيد الحذف', 'هل أنت متأكد من حذف هذه الفاتورة من السجلات؟', () => {
      setSales(prev => prev.filter(s => s.id !== id));
      setViewingSale(null);
      deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sales', String(id))).catch(err => console.warn('Delete sale failed', err));
    });
  };

  const handleEditSaleClick = (sale) => {
    setEditingSale(sale);
    setInvoiceNumber(sale.invNumber);
    setCustomerName(sale.customerName);
    setPaymentMethod(sale.paymentMethod);
    setInvoiceDate(sale.date);
    setInvoiceNotes(sale.notes || '');

    const rows = Array.from({ length: 12 }, (_, i) => {
      const item = sale.items[i];
      return {
        code: String(i + 1).padStart(3, '0'),
        desc: item ? item.desc : '',
        qty: item ? String(item.qty) : '',
        price: item ? String(item.price) : ''
      };
    });
    setInvoiceRows(rows);
    setViewingSale(null);
    setActiveTab('invoice');
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!newExpense.description || !newExpense.amount) return;

    const expId = String(Date.now());
    const expenseObj = {
      id: expId,
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      description: newExpense.description,
      amount: parseFloat(newExpense.amount)
    };

    setExpenses(prev => [expenseObj, ...prev]);
    setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', expId), expenseObj).catch(err => console.warn('Save expense failed', err));

    setNewExpense({ description: '', amount: '' });
  };

  const handleDeleteExpense = (id) => {
    showConfirm('تأكيد الحذف', 'هل تريد حذف هذا المصروف؟', () => {
      setExpenses(prev => prev.filter(e => e.id !== id));
      deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'expenses', String(id))).catch(err => console.warn('Delete expense failed', err));
    });
  };

  const handlePartialPayment = (saleItem) => {
    const remaining = saleItem.totalAmount - (saleItem.paidAmount || 0);
    const msg = `المبلغ الإجمالي: ${saleItem.totalAmount.toLocaleString()} أوقية\nالمدفوع سابقاً: ${saleItem.paidAmount || 0} أوقية\nالمتبقي عليه: ${remaining.toLocaleString()} أوقية\n\nالرجاء إدخال المبلغ الذي سدده الزبون الآن:`;

    showPrompt('تسديد دين عميل', msg, remaining, (val) => {
      const payVal = parseFloat(val);
      if (isNaN(payVal) || payVal <= 0) {
        showAlert('خطأ', 'الرجاء إدخال مبلغ صحيح لإتمام العملية.');
        return;
      }

      const currentPaid = saleItem.paidAmount || 0;
      const newPaidAmount = currentPaid + payVal;
      let updatedSale = { ...saleItem };

      if (newPaidAmount >= saleItem.totalAmount) {
        updatedSale.paidAmount = saleItem.totalAmount;
        updatedSale.isDebt = false;
        showAlert('اكتمال السداد', 'تم تسديد الدين بالكامل بنجاح!');
      } else {
        updatedSale.paidAmount = newPaidAmount;
        showAlert('تم تسجيل الدفعة', `تم تسجيل دفعة بقيمة ${payVal.toLocaleString()} أوقية.`);
      }

      setSales(prev => prev.map(s => s.id === updatedSale.id ? updatedSale : s));
      setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sales', String(saleItem.id)), updatedSale).catch(err => console.warn('Save payment failed', err));
    });
  };

  const filteredInvoiceSales = useMemo(() => {
    if (!invoiceSearchQuery.trim()) return sales.slice(0, 10);
    const q = invoiceSearchQuery.toLowerCase();
    return sales.filter(s =>
      s.customerName.toLowerCase().includes(q) || s.invNumber.toLowerCase().includes(q) || s.date.toLowerCase().includes(q) || s.paymentMethod.toLowerCase().includes(q)
    );
  }, [sales, invoiceSearchQuery]);

  if (isConnecting) {
    return (
      <div dir="rtl" className="min-h-screen flex items-center justify-center bg-gray-900 text-white font-sans">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="animate-spin text-blue-500" size={48} />
          <h2 className="text-xl font-bold">جاري تحميل النظام...</h2>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div dir="rtl" className="min-h-screen flex items-center justify-center bg-gray-900 text-white font-sans p-6">
        <div className="max-w-md text-center">
          <AlertTriangle className="mx-auto mb-4 text-red-500" size={48} />
          <h2 className="text-xl font-bold mb-2">تعذّر الاتصال بقاعدة البيانات</h2>
          <p className="text-sm text-gray-300 mb-1">تأكد من إعداد بيانات Firebase (متغيرات البيئة) بشكل صحيح على Netlify، ومن تفعيل تسجيل الدخول المجهول (Anonymous) في إعدادات Firebase Authentication.</p>
          <p className="text-xs text-gray-500 mt-3">رمز الخطأ: {authError}</p>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className={`min-h-screen font-sans flex flex-col transition-colors duration-200 ${isDarkMode ? 'bg-gray-900 text-gray-100' : 'bg-gray-200 text-black'}`}>

      {dialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className={`w-full max-w-md p-6 rounded-lg shadow-2xl border ${isDarkMode ? 'bg-gray-800 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`}>
            <h3 className="text-xl font-black mb-3">{dialog.title}</h3>
            <div className="mb-6 text-sm font-bold opacity-90 whitespace-pre-wrap">{dialog.message}</div>

            {dialog.type === 'prompt' && (
              <input
                type="number"
                autoFocus
                value={dialog.inputValue}
                onChange={(e) => setDialog({ ...dialog, inputValue: e.target.value })}
                className={`w-full p-3 mb-6 border rounded-lg outline-none font-bold text-center text-lg ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-100 border-gray-300 text-black'}`}
              />
            )}

            <div className="flex gap-3 justify-end">
              {(dialog.type === 'confirm' || dialog.type === 'prompt') && (
                <button onClick={dialog.onCancel} className={`px-5 py-2 rounded-lg font-bold transition-colors ${isDarkMode ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-200 hover:bg-gray-300 text-black'}`}>
                  إلغاء
                </button>
              )}
              <button
                onClick={() => dialog.onConfirm(dialog.inputValue)}
                className="px-6 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors shadow-lg"
              >
                موافق
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`no-print ${isDarkMode ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-200 text-black'} border-b shadow-md p-4 flex flex-wrap justify-between items-center gap-3 relative z-40`}>
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-black flex items-center gap-2">
            نظام صلاح الدين السحابي المتكامل
            <span className="bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-full uppercase">PWA</span>
          </h1>
          <div className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-bold ${isOnline ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'}`}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>{isOnline ? 'متصل' : 'بدون إنترنت'}</span>
          </div>
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`p-2 rounded-lg flex items-center gap-1 text-xs font-bold border transition-colors ${isDarkMode ? 'bg-gray-700 border-gray-600 text-yellow-400' : 'bg-gray-100 border-gray-300 text-gray-800'}`}
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            <span>{isDarkMode ? 'نهاري' : 'ليلي'}</span>
          </button>
        </div>

        <div className="relative flex-1 max-w-xs mx-auto">
          <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="بحث عام (فاتورة، زبون، منتج...)"
            value={globalSearchQuery}
            onChange={(e) => {
              setGlobalSearchQuery(e.target.value);
              setIsGlobalSearching(true);
            }}
            className={`w-full pr-9 pl-8 py-1.5 border rounded-lg text-xs font-bold outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-gray-50 border-gray-300 text-black placeholder-gray-500'}`}
          />
          {globalSearchQuery && (
            <button onClick={() => { setGlobalSearchQuery(''); setIsGlobalSearching(false); }} className="absolute inset-y-0 left-0 flex items-center pl-2 text-gray-400 hover:text-red-500">
              <X size={14} />
            </button>
          )}

          {isGlobalSearching && globalSearchQuery.trim() && (
            <div className={`absolute top-full mt-1 right-0 w-80 max-h-96 overflow-y-auto rounded-lg shadow-2xl border z-50 p-3 text-right ${isDarkMode ? 'bg-gray-800 border-gray-700 text-gray-100' : 'bg-white border-gray-300 text-black'}`}>
              <div className="flex justify-between items-center mb-2 pb-1 border-b border-gray-500 text-xs font-bold text-gray-400">
                <span>نتائج البحث الشامل</span>
                <button onClick={() => setIsGlobalSearching(false)} className="hover:text-red-500"><X size={14} /></button>
              </div>

              <div className="mb-2">
                <p className="text-xs font-bold text-blue-500 mb-1">الفواتير والمعاملات:</p>
                {globalSearchResults.matchedSales.length > 0 ? (
                  globalSearchResults.matchedSales.map(s => (
                    <div key={s.id} onClick={() => { setActiveTab('invoice'); setViewingSale(s); setIsGlobalSearching(false); setGlobalSearchQuery(''); }} className={`p-2 rounded text-xs cursor-pointer mb-1 border transition-colors ${isDarkMode ? 'bg-gray-700 hover:bg-gray-600 border-gray-600' : 'bg-gray-50 hover:bg-blue-50 border-gray-200'}`}>
                      <div className="font-bold flex justify-between">
                        <span>فاتورة #{s.invNumber}</span>
                        <span className="text-blue-500">{s.totalAmount.toLocaleString()} أوقية</span>
                      </div>
                      <div className="text-gray-400 text-[11px]">الزبون: {s.customerName} | التاريخ: {s.date}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-gray-400 pr-2">لا توجد فواتير مطابقة</p>
                )}
              </div>

              <div>
                <p className="text-xs font-bold text-purple-500 mb-1">المنتجات في المخزون:</p>
                {globalSearchResults.matchedProducts.length > 0 ? (
                  globalSearchResults.matchedProducts.map(p => (
                    <div key={p.id} onClick={() => { setActiveTab('inventory'); setIsGlobalSearching(false); setGlobalSearchQuery(''); }} className={`p-2 rounded text-xs cursor-pointer mb-1 border transition-colors ${isDarkMode ? 'bg-gray-700 hover:bg-gray-600 border-gray-600' : 'bg-gray-50 hover:bg-purple-50 border-gray-200'}`}>
                      <div className="font-bold flex justify-between">
                        <span>{p.name}</span>
                        <span className="text-purple-400">الكمية: {p.quantity}</span>
                      </div>
                      <div className="text-gray-400 text-[11px]">سعر البيع: {p.sellingPrice.toLocaleString()} أوقية</div>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-gray-400 pr-2">لا توجد منتجات مطابقة</p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-0">
          <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
            <button onClick={() => { setActiveTab('invoice'); setViewingSale(null); setEditingSale(null); }} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'invoice' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <ReceiptText size={16} /> الفاتورة
            </button>
            <button onClick={() => setActiveTab('dashboard')} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'dashboard' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <PieChart size={16} /> لوحة الأرباح
            </button>
            <button onClick={() => setActiveTab('inventory')} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'inventory' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <Boxes size={16} /> المخزون
            </button>
            <button onClick={() => setActiveTab('sales')} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'sales' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <History size={16} /> المبيعات
            </button>
            <button onClick={() => setActiveTab('debts')} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'debts' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <CreditCard size={16} /> الديون
            </button>
            <button onClick={() => setActiveTab('expenses')} className={`px-3 py-1.5 rounded-lg font-bold text-sm flex items-center gap-1.5 ${activeTab === 'expenses' ? (isDarkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-800 text-white shadow-md') : (isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800')}`}>
              <DollarSign size={16} /> المصاريف
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-6 overflow-y-auto">

        {activeTab === 'invoice' && !viewingSale && (
          <div className={`max-w-4xl mx-auto p-6 shadow-2xl rounded-xl border border-gray-300/40 overflow-x-auto ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>

            {editingSale && (
              <div className="no-print mb-4 p-3 bg-amber-500 text-black font-bold rounded-lg shadow-md flex justify-between items-center text-sm">
                <span>وضع التعديل النشط للفاتورة رقم: #{editingSale.invNumber}</span>
                <button onClick={handleNewInvoice} className="bg-black text-white px-2 py-1 rounded text-xs">إلغاء التعديل</button>
              </div>
            )}

            {currentInvoiceAnalysis.lossWarnings.length > 0 && (
              <div className="no-print mb-4 p-4 rounded-xl bg-red-600 text-white shadow-xl border-2 border-red-800">
                <div className="flex items-center gap-2 font-black text-lg mb-1">
                  <AlertTriangle size={24} />
                  <span>⚠️ تنبيه تسعير: أنت تبيع بسعر التكلفة أو بخسارة!</span>
                </div>
                <p className="text-xs font-bold mb-2 opacity-90">المنتجات التالية تم تسعيرها بـ (أقل من أو مساوياً لـ) سعر تكلفتها الأصلي:</p>
                <ul className="list-disc list-inside text-xs font-bold space-y-1 pr-2">
                  {currentInvoiceAnalysis.lossWarnings.map((w, i) => (
                    <li key={i}>
                      المنتج <span className="underline">{w.name}</span>: سعر التكلفة هو <span className="bg-black/30 px-1 rounded">{w.cost}</span> أوقية، وأنت تبيع بـ <span className="bg-black/30 px-1 rounded">{w.selling}</span> أوقية
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {currentInvoiceAnalysis.lossWarnings.length === 0 && currentInvoiceAnalysis.totalExpectedProfit > 0 && (
              <div className="no-print mb-4 p-5 rounded-2xl bg-gradient-to-r from-emerald-800 to-teal-700 text-white shadow-2xl border-2 border-emerald-400">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-3 pb-3 border-b border-emerald-600">
                  <div className="flex items-center gap-2.5 font-black text-lg">
                    <TrendingUp size={26} className="text-emerald-300" />
                    <span>تقرير الأرباح والتكلفة (قبل إتمام البيعة):</span>
                  </div>
                  <div className="bg-black/30 px-4 py-2 rounded-xl font-black text-xl text-emerald-300 border border-emerald-500 shadow-inner">
                    +{currentInvoiceAnalysis.totalExpectedProfit.toLocaleString()} 🟢
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3 text-sm font-bold bg-emerald-900/40 p-3 rounded-xl border border-emerald-600/50">
                  <div>
                    <span className="text-emerald-300 block text-xs">إجمالي سعر التكلفة الأصلي:</span>
                    <span className="text-base font-mono">{currentInvoiceAnalysis.totalEstimatedCost.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-emerald-300 block text-xs">إجمالي سعر البيع المقترح:</span>
                    <span className="text-base font-mono">{currentInvoiceAnalysis.totalRevenueCalculated.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-emerald-300 block text-xs">نسبة الربح الإجمالية:</span>
                    <span className="text-base font-mono">
                      {currentInvoiceAnalysis.totalEstimatedCost > 0
                        ? ((currentInvoiceAnalysis.totalExpectedProfit / currentInvoiceAnalysis.totalEstimatedCost) * 100).toFixed(1)
                        : 0}%
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="no-print flex flex-wrap justify-between items-center gap-2 mb-6 pb-4 border-b border-gray-300">
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 shadow-md transition-colors">
                  <Printer size={16} /> طباعة الفاتورة
                </button>
                <button onClick={handleNewInvoice} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 shadow-md transition-colors">
                  <RefreshCw size={16} /> صفحة جديدة
                </button>
              </div>
              <div className="text-xs font-bold text-gray-400">
                {syncStatus}
              </div>
            </div>

            {/* Invoice Container with subtle drop shadow and clean paper styling matching screenshot */}
            <div className={`print-invoice p-6 rounded-lg border-2 border-black transition-all min-w-[700px] shadow-[0_10px_25px_-5px_rgba(0,0,0,0.3),0_8px_10px_-6px_rgba(0,0,0,0.2)] ${isDarkMode ? 'bg-gray-900/95 text-gray-100 border-gray-400' : 'bg-white text-black'}`}>

              <div className="flex justify-between items-start mb-4 pb-4 border-b-2 border-current">
                  <div className="text-right">
                      <h2 className="text-xl font-bold mb-1">صلاح الدين للتجارة العامة</h2>
                      <p className="font-bold text-sm">نهاية الطريق الداية 19 البوتيك رقم 1</p>
                      <p className="font-bold text-sm">هاتف: 29 09 77 43 - 11 55 55 46</p>
                  </div>
                  <div className="text-left dir-ltr" dir="ltr">
                      <h2 className="text-lg font-bold mb-1">SALAH EDDINE POUR LE COMMERCE</h2>
                      <p className="font-bold text-sm">Fin de goudron Dayah 19 Boutique N° 1</p>
                      <p className="font-bold text-sm">Tél: 43 77 09 29 - 46 55 55 11</p>
                  </div>
              </div>

              <div className="text-center my-4">
                  <h1 className="text-2xl font-bold tracking-wide flex justify-center items-center gap-2">
                      رقم الفاتورة: <input type="text" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="border-b-2 border-current px-2 text-center w-36 font-bold text-xl outline-none bg-transparent" />
                  </h1>
              </div>

              <datalist id="inventory-products">
                {products.map(p => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>

              {/* Table 1 clean border */}
              <table className={`w-full border-collapse border-2 border-current text-center mb-5 ${isDarkMode ? 'text-gray-900 bg-gray-100' : ''}`}>
                  <thead>
                      <tr className="bg-gray-100">
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-1/2">اسم الزبون</th>
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-1/4">الدفع</th>
                          <th className="border-b-2 border-current p-2.5 w-1/4">التاريخ</th>
                      </tr>
                  </thead>
                  <tbody>
                      <tr className="h-10 border-b-2 border-current">
                          <td className="border-l-2 border-current p-0">
                            <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full h-full text-right px-3 font-bold outline-none bg-transparent text-black" placeholder="اكتب اسم الزبون هنا..." />
                          </td>
                          <td className="border-l-2 border-current p-0">
                              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full h-full text-center font-bold outline-none bg-transparent text-black cursor-pointer">
                                  <option value="بنكيلي">بنكيلي</option>
                                  <option value="السداد">السداد</option>
                                  <option value="مصرفي">مصرفي</option>
                                  <option value="آخر">آخر</option>
                                  <option value="نقداً">نقداً</option>
                              </select>
                          </td>
                          <td className="p-0">
                            <input type="text" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="w-full h-full text-center font-bold outline-none bg-transparent text-black" />
                          </td>
                      </tr>
                  </tbody>
              </table>

              {/* Table 2 Items clean border */}
              <table className={`w-full border-collapse border-2 border-current text-center mb-5 ${isDarkMode ? 'text-gray-900 bg-gray-100' : ''}`}>
                  <thead>
                      <tr className="bg-gray-100">
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-1/12">رقم الصنف</th>
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-5/12">النـوعـــيــة</th>
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-1/6">الكمية</th>
                          <th className="border-b-2 border-current border-l-2 border-current p-2.5 w-1/6">السعر الفردي</th>
                          <th className="border-b-2 border-current p-2.5 w-1/6">السعر الإجمالي</th>
                      </tr>
                  </thead>
                  <tbody>
                      {invoiceRows.map((r, idx) => {
                        let q = parseFloat(r.qty) || 0;
                        let p = parseFloat(String(r.price).replace(/,/g, '')) || 0;
                        let tot = q * p;
                        return (
                          <tr key={idx} className="h-10 border-b border-current hover:bg-black/5 transition-colors">
                              <td className="border-l-2 border-current p-0"><input type="text" value={r.code} readOnly className="w-full h-full text-center font-bold bg-transparent outline-none text-black" /></td>
                              <td className="border-l-2 border-current p-0"><input type="text" list="inventory-products" value={r.desc} onChange={(e) => handleRowChange(idx, 'desc', e.target.value)} className="w-full h-full text-right px-3 font-bold bg-transparent outline-none text-black" placeholder="اختر أو اكتب المنتج..." /></td>
                              <td className="border-l-2 border-current p-0"><input type="number" value={r.qty} onChange={(e) => handleRowChange(idx, 'qty', e.target.value)} className="w-full h-full text-center font-bold bg-transparent outline-none text-black" /></td>
                              <td className="border-l-2 border-current p-0"><input type="text" value={r.price} onChange={(e) => handleRowChange(idx, 'price', formatPriceVal(e.target.value))} className="w-full h-full text-center font-bold bg-transparent outline-none text-black" /></td>
                              <td className="p-0 font-bold text-black">{tot > 0 ? tot.toLocaleString() : ''}</td>
                          </tr>
                        );
                      })}
                  </tbody>
              </table>

              <div className="flex flex-wrap justify-between items-end mt-4">
                  <div className="w-full md:w-1/2 md:pr-2 mb-4 md:mb-0">
                      <p className="font-bold mb-1">ملاحظة:</p>
                      <div className={`border-2 border-current p-1 ${isDarkMode ? 'bg-gray-100 text-black' : 'bg-white'}`}>
                        <textarea value={invoiceNotes} onChange={(e) => setInvoiceNotes(e.target.value)} className="w-full h-16 p-1 outline-none resize-none font-bold bg-transparent text-black" />
                      </div>
                  </div>
                  <div className="w-full md:w-1/2 md:pl-2 flex flex-col md:items-end">
                      <div className={`border-2 border-current p-3 flex items-center w-full md:w-auto justify-between ${isDarkMode ? 'bg-gray-100 text-black' : 'bg-white'}`}>
                          <span className="font-bold text-lg px-4">المجموع:</span>
                          <div className="border-r-2 border-current px-6 font-bold text-2xl">{grandTotal > 0 ? grandTotal.toLocaleString() : '0'} <span className="text-xs font-normal">أوقية</span></div>
                      </div>
                  </div>
              </div>

              {/* Bottom footer text matching image */}
              <div className="mt-8 pt-3 border-t-2 border-current flex justify-between items-center text-xs font-bold">
                <span>برنامج صلاح الدين 2026</span>
                <span>الصفحة: 1 من: 1</span>
                <span>برنامج صلاح الدين 2026</span>
              </div>

            </div>

            <div className="no-print flex gap-4 mt-6 min-w-[700px]">
              <button onClick={() => saveInvoice(false)} className="flex-1 bg-blue-600 text-white py-3.5 rounded-xl font-bold shadow-lg hover:bg-blue-700 transition-all transform hover:-translate-y-0.5 flex justify-center items-center gap-2">
                <CheckCircle size={20} /> {editingSale ? 'حفظ تعديلات الفاتورة' : 'إتمام البيع'}
              </button>
              <button onClick={() => saveInvoice(true)} className="flex-1 bg-orange-500 text-white py-3.5 rounded-xl font-bold shadow-lg hover:bg-orange-600 transition-all transform hover:-translate-y-0.5">تسجيل كدين (آجل)</button>
            </div>

            <div className={`no-print mt-12 border-t-2 pt-8 min-w-[700px] ${isDarkMode ? 'border-gray-700' : 'border-gray-300'}`}>
              <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <FileText className="text-gray-500" />
                  <h3 className="text-xl font-bold">سجل المعاملات السابقة</h3>
                </div>
                <div className="relative w-full sm:w-72">
                  <span className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-gray-400">
                    <Search size={18} />
                  </span>
                  <input
                    type="text"
                    placeholder="ابحث برقم الفاتورة، اسم الزبون..."
                    value={invoiceSearchQuery}
                    onChange={(e) => setInvoiceSearchQuery(e.target.value)}
                    className={`w-full pr-10 pl-4 py-2 border rounded-lg text-sm outline-none font-bold text-black ${isDarkMode ? 'bg-gray-100 border-gray-600' : 'bg-gray-50 border-gray-300'}`}
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl shadow-md border border-gray-300">
                <table className={`w-full text-right border-collapse ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
                  <thead className={isDarkMode ? 'bg-gray-700 text-white' : 'bg-gray-800 text-white'}>
                    <tr>
                      <th className="p-3 border-b border-gray-600">رقم الفاتورة</th>
                      <th className="p-3 border-b border-gray-600">التاريخ</th>
                      <th className="p-3 border-b border-gray-600">اسم الزبون</th>
                      <th className="p-3 border-b border-gray-600">الإجمالي</th>
                      <th className="p-3 border-b border-gray-600">الحالة</th>
                      <th className="p-3 border-b border-gray-600 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoiceSales.map(s => (
                      <tr key={s.id} className={`border-b transition-colors ${isDarkMode ? 'hover:bg-gray-700 border-gray-700' : 'hover:bg-blue-50 border-gray-200'}`}>
                        <td className="p-3 font-bold text-blue-500">#{s.invNumber}</td>
                        <td className="p-3 text-gray-400">{s.date}</td>
                        <td className="p-3 font-bold">{s.customerName}</td>
                        <td className="p-3 font-bold text-blue-500">{s.totalAmount.toLocaleString()} أوقية</td>
                        <td className="p-3">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${s.isDebt ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800'}`}>
                            {s.isDebt ? 'آجل (دين)' : 'مكتمل'}
                          </span>
                        </td>
                        <td className="p-3 text-center flex justify-center gap-2">
                          <button onClick={() => setViewingSale(s)} className="bg-blue-600 text-white px-2.5 py-1 rounded text-xs font-bold hover:bg-blue-700">عرض</button>
                          <button onClick={() => handleEditSaleClick(s)} className="bg-amber-600 text-white px-2.5 py-1 rounded text-xs font-bold hover:bg-amber-700 flex items-center gap-1"><Edit2 size={12} /> تعديل</button>
                          <button onClick={() => handleDeleteSale(s.id)} className="bg-red-600 text-white px-2.5 py-1 rounded text-xs font-bold hover:bg-red-700"><Trash2 size={12} /></button>
                        </td>
                      </tr>
                    ))}
                    {filteredInvoiceSales.length === 0 && (
                      <tr>
                        <td colSpan="6" className="p-6 text-center text-gray-400 font-bold">
                          لا توجد نتائج مطابقة
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'invoice' && viewingSale && (
          <div className={`max-w-4xl mx-auto p-6 shadow-xl rounded-xl ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
            <button onClick={() => setViewingSale(null)} className="no-print mb-4 bg-gray-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 hover:bg-gray-600 shadow-md">
              <ArrowRight size={16} /> العودة لسجل الفواتير
            </button>

            <div className="print-invoice border-2 border-black p-6 bg-white text-black">
              <div className="flex justify-between items-start mb-4 pb-4 border-b-2 border-black">
                  <div className="text-right">
                      <h2 className="text-xl font-bold mb-1">صلاح الدين للتجارة العامة</h2>
                      <p className="font-bold text-sm">نهاية الطريق الداية 19 البوتيك رقم 1</p>
                      <p className="font-bold text-sm">هاتف: 29 09 77 43 - 11 55 55 46</p>
                  </div>
                  <div className="text-left dir-ltr" dir="ltr">
                      <h2 className="text-lg font-bold mb-1">SALAH EDDINE POUR LE COMMERCE</h2>
                      <p className="font-bold text-sm">Fin de goudron Dayah 19 Boutique N° 1</p>
                      <p className="font-bold text-sm">Tél: 43 77 09 29 - 46 55 55 11</p>
                  </div>
              </div>

              <div className="text-center my-4">
                  <h1 className="text-2xl font-bold tracking-wide">
                      فاتورة رقم: #{viewingSale.invNumber}
                  </h1>
              </div>

              <table className="w-full border-collapse border-2 border-black text-center mb-6">
                  <thead>
                      <tr className="bg-gray-100">
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-1/2">اسم الزبون</th>
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-1/4">الدفع</th>
                          <th className="border-b-2 border-black p-2.5 w-1/4">التاريخ</th>
                      </tr>
                  </thead>
                  <tbody>
                      <tr className="h-10 border-b-2 border-black font-bold">
                          <td className="border-l-2 border-black p-2">{viewingSale.customerName}</td>
                          <td className="border-l-2 border-black p-2">{viewingSale.paymentMethod}</td>
                          <td className="p-2">{viewingSale.date}</td>
                      </tr>
                  </tbody>
              </table>

              <table className="w-full border-collapse border-2 border-black text-center mb-6">
                  <thead>
                      <tr className="bg-gray-100">
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-1/12">رقم الصنف</th>
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-5/12">النـوعـــيــة</th>
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-1/6">الكمية</th>
                          <th className="border-b-2 border-black border-l-2 border-black p-2.5 w-1/6">السعر الفردي</th>
                          <th className="border-b-2 border-black p-2.5 w-1/6">السعر الإجمالي</th>
                      </tr>
                  </thead>
                  <tbody>
                      {viewingSale.items.map((item, idx) => (
                        <tr key={idx} className="h-9 border-b border-black font-bold">
                            <td className="border-l-2 border-black p-2">{String(idx + 1).padStart(3, '0')}</td>
                            <td className="border-l-2 border-black p-2 text-right px-4">{item.desc}</td>
                            <td className="border-l-2 border-black p-2">{item.qty}</td>
                            <td className="border-l-2 border-black p-2">{item.price.toLocaleString()}</td>
                            <td className="p-2">{(item.qty * item.price).toLocaleString()}</td>
                        </tr>
                      ))}
                  </tbody>
              </table>

              <div className="flex justify-between items-end mt-4">
                  <div className="w-1/2 pr-2">
                      <p className="font-bold mb-1">ملاحظة:</p>
                      <p className="text-sm font-bold border border-black p-2">{viewingSale.notes || 'لا توجد ملاحظات'}</p>
                  </div>
                  <div className="w-1/2 pl-2 flex flex-col items-end">
                      <div className="border-2 border-black bg-white p-3 flex items-center">
                          <span className="font-bold text-lg px-4">المجموع الكلي:</span>
                          <div className="border-r-2 border-black px-6 font-bold text-xl text-blue-700">{viewingSale.totalAmount.toLocaleString()} <span className="text-xs font-normal">أوقية</span></div>
                      </div>
                  </div>
              </div>

              <div className="mt-8 pt-3 border-t-2 border-black flex justify-between items-center text-xs font-bold">
                <span>برنامج صلاح الدين 2026</span>
                <span>الصفحة: 1 من: 1</span>
                <span>برنامج صلاح الدين 2026</span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="max-w-6xl mx-auto space-y-6">
            <h2 className="text-2xl font-bold">لوحة القيادة والمؤشرات المالية</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <StatCard title="إجمالي المبيعات" amount={stats.totalRevenue} isDarkMode={isDarkMode} />
              <StatCard title="إجمالي الأرباح" amount={stats.grossProfit} isDarkMode={isDarkMode} highlight />
              <StatCard title="صافي الربح الحقيقي" amount={stats.netProfit} isDarkMode={isDarkMode} highlight />
              <StatCard title="إجمالي الديون (المتبقية)" amount={stats.totalDebts} isDarkMode={isDarkMode} />
              <StatCard title="قيمة المخزون (بالتكلفة)" amount={stats.inventoryCostValue} isDarkMode={isDarkMode} />
              <StatCard title="قيمة المخزون بسعر البيع" amount={stats.inventorySellingValue} isDarkMode={isDarkMode} />
              <StatCard title="الأرباح المتوقعة بالمخزون" amount={stats.expectedInventoryProfit} isDarkMode={isDarkMode} />
              <StatCard title="إجمالي المصاريف" amount={stats.totalExpenses} isDarkMode={isDarkMode} />
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className={`p-6 rounded-xl shadow-lg ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">{editingProduct ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد'}</h3>
                {editingProduct && (
                  <button onClick={() => { setEditingProduct(null); setNewProduct({ name: '', costPrice: '', sellingPrice: '', quantity: '' }); }} className="bg-black text-white px-2.5 py-1 rounded text-xs font-bold">إلغاء التعديل</button>
                )}
              </div>
              <form onSubmit={handleAddProduct} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
                <input ref={productNameInputRef} required type="text" placeholder="اسم المنتج" value={newProduct.name} onChange={e => setNewProduct({ ...newProduct, name: e.target.value })} className={`p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <input required type="number" placeholder="سعر التكلفة" value={newProduct.costPrice} onChange={e => setNewProduct({ ...newProduct, costPrice: e.target.value })} className={`p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <input required type="number" placeholder="سعر البيع" value={newProduct.sellingPrice} onChange={e => setNewProduct({ ...newProduct, sellingPrice: e.target.value })} className={`p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <input required type="number" placeholder="الكمية" value={newProduct.quantity} onChange={e => setNewProduct({ ...newProduct, quantity: e.target.value })} className={`p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <button type="submit" className={`p-2 rounded font-bold transition-colors text-white ${editingProduct ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                  {editingProduct ? 'حفظ التعديل' : 'إضافة'}
                </button>
              </form>
            </div>
            <div className={`p-6 rounded-xl shadow-lg overflow-x-auto ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">المخزون الحالي</h3>
                <span className={`px-3 py-1 rounded font-bold text-sm ${isDarkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800'}`}>إجمالي التكلفة: {stats.inventoryCostValue.toLocaleString()} أوقية</span>
              </div>
              <table className="w-full text-right border min-w-[700px]">
                <thead className={isDarkMode ? 'bg-gray-700 text-white' : 'bg-gray-100 text-black'}>
                  <tr>
                    <th className="p-2 border border-gray-600">المنتج</th>
                    <th className="p-2 border border-gray-600">التكلفة</th>
                    <th className="p-2 border border-gray-600">سعر البيع</th>
                    <th className="p-2 border border-gray-600">الكمية</th>
                    <th className="p-2 border border-gray-600">إجمالي التكلفة</th>
                    <th className="p-2 border border-gray-600 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(p => {
                    const totalCost = p.costPrice * p.quantity;
                    const isLowStock = p.quantity <= 3;
                    return (
                      <tr key={p.id} className={`border-b ${isLowStock ? (isDarkMode ? 'bg-red-950/40' : 'bg-red-50') : ''} ${isDarkMode ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                        <td className="p-2 border border-gray-600 font-bold flex items-center gap-2">
                          {isLowStock && <AlertTriangle size={16} className="text-red-500" />}
                          {p.name}
                        </td>
                        <td className="p-2 border border-gray-600">{p.costPrice.toLocaleString()}</td>
                        <td className="p-2 border border-gray-600 text-blue-400">{p.sellingPrice.toLocaleString()}</td>
                        <td className="p-2 border border-gray-600 font-bold">
                          {p.quantity} {isLowStock && <span className="text-xs text-red-500 font-bold mr-1">(أوشكت على النفاد)</span>}
                        </td>
                        <td className="p-2 border border-gray-600 text-purple-400">{totalCost.toLocaleString()}</td>
                        <td className="p-2 border border-gray-600 text-center flex justify-center gap-2">
                          <button onClick={() => handleEditProductClick(p)} className="bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1"><Edit2 size={12} /> تعديل</button>
                          <button onClick={() => handleDeleteProduct(p.id)} className="bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded text-xs font-bold"><Trash2 size={12} /></button>
                        </td>
                      </tr>
                    );
                  })}
                  {products.length === 0 && <tr><td colSpan="6" className="p-4 text-center text-gray-400">المخزون فارغ حالياً</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'sales' && (
          <div className={`max-w-4xl mx-auto p-6 shadow-xl rounded-xl overflow-x-auto ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
            <h3 className="text-xl font-bold mb-4">سجل المبيعات</h3>
            <table className="w-full text-right border min-w-[700px]">
              <thead className={isDarkMode ? 'bg-gray-700 text-white' : 'bg-gray-100 text-black'}>
                <tr>
                  <th className="p-2 border border-gray-600">رقم الفاتورة</th>
                  <th className="p-2 border border-gray-600">التاريخ</th>
                  <th className="p-2 border border-gray-600">اسم الزبون</th>
                  <th className="p-2 border border-gray-600">الإجمالي</th>
                  <th className="p-2 border border-gray-600">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {sales.map(s => (
                  <tr key={s.id} className={`border-b ${isDarkMode ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <td className="p-2 border border-gray-600 font-bold">#{s.invNumber}</td>
                    <td className="p-2 border border-gray-600">{s.date}</td>
                    <td className="p-2 border border-gray-600 font-bold">{s.customerName}</td>
                    <td className="p-2 border border-gray-600 font-bold text-blue-400">{s.totalAmount.toLocaleString()}</td>
                    <td className="p-2 border border-gray-600">
                      <span className={`px-2 py-1 rounded text-sm ${s.isDebt ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800'}`}>
                        {s.isDebt ? 'آجل (دين)' : 'نقدي'}
                      </span>
                    </td>
                  </tr>
                ))}
                {sales.length === 0 && <tr><td colSpan="5" className="p-4 text-center text-gray-400">لا توجد مبيعات مسجلة</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'debts' && (
          <div className={`max-w-4xl mx-auto p-6 shadow-xl rounded-xl overflow-x-auto ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
            <h3 className="text-xl font-bold mb-4">ديون العملاء (الآجل والسداد الجزئي)</h3>
            <table className="w-full text-right border min-w-[700px]">
              <thead className={isDarkMode ? 'bg-gray-700 text-white' : 'bg-gray-100 text-black'}>
                <tr>
                  <th className="p-2 border border-gray-600">رقم الفاتورة</th>
                  <th className="p-2 border border-gray-600">اسم الزبون</th>
                  <th className="p-2 border border-gray-600">المبلغ الإجمالي</th>
                  <th className="p-2 border border-gray-600">المدفوع</th>
                  <th className="p-2 border border-gray-600">المتبقي (الدين)</th>
                  <th className="p-2 border border-gray-600 text-center">إجراء (سداد)</th>
                </tr>
              </thead>
              <tbody>
                {sales.filter(s => s.isDebt).map(s => {
                  const paid = s.paidAmount || 0;
                  const remaining = s.totalAmount - paid;
                  return (
                    <tr key={s.id} className={`border-b ${isDarkMode ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <td className="p-2 border border-gray-600 font-bold">#{s.invNumber}</td>
                      <td className="p-2 border border-gray-600 font-bold">{s.customerName}</td>
                      <td className="p-2 border border-gray-600 font-bold">{s.totalAmount.toLocaleString()}</td>
                      <td className="p-2 border border-gray-600 text-green-500 font-bold">{paid.toLocaleString()}</td>
                      <td className="p-2 border border-gray-600 font-bold text-orange-500">{remaining.toLocaleString()}</td>
                      <td className="p-2 border border-gray-600 text-center">
                        <button onClick={() => handlePartialPayment(s)} className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded text-sm font-bold transition-colors">
                          تسديد (كلي أو جزئي)
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {sales.filter(s => s.isDebt).length === 0 && <tr><td colSpan="6" className="p-4 text-center text-gray-400">لا توجد ديون مستحقة حالياً</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'expenses' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className={`p-6 rounded-xl shadow-lg ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
              <h3 className="text-xl font-bold mb-4">تسجيل مصروف جديد</h3>
              <form onSubmit={handleAddExpense} className="flex flex-col sm:flex-row gap-4">
                <input required type="text" placeholder="الوصف (مثلاً: إيجار المحل، كهرباء...)" value={newExpense.description} onChange={e => setNewExpense({ ...newExpense, description: e.target.value })} className={`flex-1 p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <input required type="number" placeholder="المبلغ بالأوقية" value={newExpense.amount} onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })} className={`w-full sm:w-48 p-2 border rounded outline-none ${isDarkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300 text-black'}`} />
                <button type="submit" className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded font-bold transition-colors">حفظ المصروف</button>
              </form>
            </div>
            <div className={`p-6 rounded-xl shadow-lg overflow-x-auto ${isDarkMode ? 'bg-gray-800 text-gray-100' : 'bg-white text-black'}`}>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold">سجل المصاريف والنفقات</h3>
                <span className="bg-red-100 text-red-800 px-3 py-1 rounded font-bold text-sm border border-red-300">
                  إجمالي المصاريف: {stats.totalExpenses.toLocaleString()} أوقية
                </span>
              </div>
              <table className="w-full text-right border min-w-[500px]">
                <thead className={isDarkMode ? 'bg-gray-700 text-white' : 'bg-gray-100 text-black'}>
                  <tr>
                    <th className="p-2 border border-gray-600">التاريخ والوقت</th>
                    <th className="p-2 border border-gray-600">الوصف</th>
                    <th className="p-2 border border-gray-600">المبلغ</th>
                    <th className="p-2 border border-gray-600 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map(ex => (
                    <tr key={ex.id} className={`border-b ${isDarkMode ? 'border-gray-700 hover:bg-gray-700' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <td className="p-2 border border-gray-600 text-gray-400 text-sm">{ex.date}</td>
                      <td className="p-2 border border-gray-600 font-bold">{ex.description}</td>
                      <td className="p-2 border border-gray-600 font-bold text-red-500">{ex.amount.toLocaleString()} أوقية</td>
                      <td className="p-2 border border-gray-600 text-center">
                        <button onClick={() => handleDeleteExpense(ex.id)} className="bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded text-xs font-bold"><Trash2 size={12} /></button>
                      </td>
                    </tr>
                  ))}
                  {expenses.length === 0 && <tr><td colSpan="4" className="p-4 text-center text-gray-400">لا توجد مصاريف مسجلة حتى الآن</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function StatCard({ title, amount, highlight, isDarkMode }) {
  return (
    <div className={`p-4 rounded-xl border flex flex-col justify-between transition-transform hover:-translate-y-1 ${highlight ? (isDarkMode ? 'border-emerald-500 bg-emerald-950/40 shadow-lg' : 'border-green-500 bg-green-50 shadow-md') : (isDarkMode ? 'border-gray-700 bg-gray-800 text-white shadow-md' : 'border-gray-200 bg-white text-black shadow-sm')}`}>
      <p className="text-gray-400 text-sm font-bold mb-2">{title}</p>
      <p className={`text-xl md:text-2xl font-black ${highlight ? 'text-emerald-400' : (isDarkMode ? 'text-white' : 'text-gray-900')}`}>
        {amount.toLocaleString()} <span className="text-xs font-normal text-gray-400">أوقية</span>
      </p>
    </div>
  );
}
