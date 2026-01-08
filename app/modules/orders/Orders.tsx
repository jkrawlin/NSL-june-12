'use client';
// Last updated: 2025-12-01 00:35 - Removed outstanding amount restriction from order completion

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Button,
  InputBase,
  Paper,
  Tabs,
  Tab,
  Dialog,
  DialogContent,
  TextField,
  MenuItem,
  Grid,
  CircularProgress,
  Snackbar,
  Alert,
  Menu,
  ListItemIcon,
  ListItemText,
  Autocomplete,
  Divider,
  FormControl,
  InputLabel,
  Select,
} from '@mui/material';
import {
  Search,
  Notifications,
  Settings,
  Add,
  FilterList,
  MoreVert,
  Close,
  Receipt,
  Tag,
  Person,
  LocationOn,
  LocalShipping,
  AttachMoney,
  CalendarToday,
  Circle,
  Visibility,
  Edit,
  Delete,
  CheckCircle,
  CloudUpload,
  AttachFile,
  PictureAsPdf,
  Timeline,
  AddCircleOutline,
  Download,
  Link,
  Schedule,
  DirectionsCar,
  InfoOutlined,
  AccessTime,
  Inventory,
  Description,
} from '@mui/icons-material';
import { collection, addDoc, getDocs, query, orderBy, Timestamp, deleteDoc, doc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage, auth } from '../../lib/firebase';
import { useAuth } from '@/contexts/AuthContext';

interface Quotation {
  id?: string;
  quotationNo: string;
  date: string;
  validity: string;
  locations: { location: string; truckType: string; commodity: string; unitRate: string }[];
  descriptions: { description: string; truckType: string; unit: string; qty: string; netTotal: string }[];
  termsAndConditions: string;
  linkedOrderId?: string;
  createdAt?: any;
}

interface Order {
  id?: string;
  jobNo: string;
  invoiceNo: string;
  customer: string;
  pickup: string;
  delivery: string;
  status: string;
  amount: string;
  paidAmount?: string;
  outstanding?: string;
  date: string;
  drivers?: string[];
  receiptUrl?: string;
  receiptDataId?: string;
  linkedQuotationId?: string;
  createdAt?: any;
  progress?: ProgressUpdate[];
}

interface StandaloneInvoice {
  id?: string;
  invoiceNo: string;
  invoiceDate: string;
  customer: string;
  amount: string;
  receiptUrl: string;
  receiptDataId?: string;
  createdAt?: any;
}

interface ProgressUpdate {
  id: string;
  description: string;
  location: string;
  timestamp: string;
  updatedAt?: any;
}

interface Customer {
  id?: string;
  name: string;
  email: string;
  phone: string;
  company?: string;
  address?: string;
  status: string;
}

interface Driver {
  id?: string;
  name: string;
  email: string;
  phone: string;
  licenseNumber: string;
  vehicle?: string;
  emergencyContact?: string;
  address?: string;
  status: string;
  trips: number;
  rating: number;
  createdAt?: any;
}

interface Vehicle {
  id?: string;
  plateNumber: string;
  type: string;
  make: string;
  model: string;
  year: string;
  status: string;
  driver: string;
  mileage: string;
  createdAt?: any;
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Completed':
      return 'success';
    case 'On Process':
      return 'info';
    default:
      return 'default';
  }
};

interface OrdersProps {
  initialAction?: { action: string; orderId: string } | null;
  onActionComplete?: () => void;
}

export default function Orders({ initialAction, onActionComplete }: OrdersProps = {}) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(0);
  const [openModal, setOpenModal] = useState(false);
  const [openEditModal, setOpenEditModal] = useState(false);
  const [openViewModal, setOpenViewModal] = useState(false);
  const [openOutstandingViewModal, setOpenOutstandingViewModal] = useState(false);
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openQuotationModal, setOpenQuotationModal] = useState(false);
  const [openVoucherModal, setOpenVoucherModal] = useState(false);
  const [voucherFormData, setVoucherFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    voucherNo: '',
    payableTo: '',
    idNumber: '',
    truckNumber: '',
    invNumber: '',
    paymentMode: 'CASH',
    time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    container: '',
    customerName: '',
    originLocation: 'DOHA',
    destinationLocation: '',
    items: [
      { sn: 1, description: '', customerInv: '', vhRent: '', border1: '', border2: '', border3: '', border4: '', amount: '' }
    ],
    totalAmount: '',
    paidInAdvance: '',
    balance: '',
    termsAndConditions: '',
  });
  const [openLinkQuotationModal, setOpenLinkQuotationModal] = useState(false);
  const [openViewQuotationModal, setOpenViewQuotationModal] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [standaloneInvoices, setStandaloneInvoices] = useState<StandaloneInvoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'warning' });
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [quotationAnchorEl, setQuotationAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [voucherAnchorEl, setVoucherAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<any | null>(null);
  const [openViewVoucherModal, setOpenViewVoucherModal] = useState(false);
  const [openEditVoucherModal, setOpenEditVoucherModal] = useState(false);
  const [receiptAnchorEl, setReceiptAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<{type: 'order' | 'standalone', data: Order | StandaloneInvoice} | null>(null);
  const [outstandingAnchorEl, setOutstandingAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedOutstandingCustomer, setSelectedOutstandingCustomer] = useState<{customer: string; orders: any[]} | null>(null);
  const [openOutstandingUpdateModal, setOpenOutstandingUpdateModal] = useState(false);
  const [updatePaymentAmount, setUpdatePaymentAmount] = useState('');
  const [selectedOrderForLink, setSelectedOrderForLink] = useState<string>('');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [viewOrder, setViewOrder] = useState<Order | null>(null);
  const [quotationData, setQuotationData] = useState({
    date: new Date().toLocaleDateString(),
    quotationNo: '',
    validity: '',
    locations: [{ location: '', truckType: '', commodity: '', unitRate: '' }],
    descriptions: [{ description: '', truckType: '', unit: '', qty: '', netTotal: '' }],
    termsAndConditions: `The above rates are subject to the availability of trailers. A three-day prior notice has to be provided to arrange the trailers.
The above rates do not include any storage charges in any country.
The above rates do not cover any type of insurance coverage.
The above rates do not include any packing or crating charges.
The above charges are exclusive of any border charges, customs permit, custom duty or legalization charges.
The above rates are valid for general commodities only.
Free time for loading and unloading is 6 hrs from the time of arrival on site.
Customs duty needs to be paid by either the shipper or the consignee at the time of clearance.
Customs duty, government taxes or legalization charges will be charged additionally against the original receipts (if any) and the shipper or the consignee has to pay it in advance at the time of clearance.
Any other receipt or incidental charges will be charged extra.
The above charges do not include any detention charges. An additional amount of QAR 500/day Will be charged upon exhausting the 12-hour detention-free timeline at all borders.
The supplier has to provide all the necessary required documents for the clearance.
Loading and unloading will be the responsibility of the shipper & consignee.
At least 1 workng day prior notice must be required before the movement.
Prices & charges in the market may fluctuate based on supply and demand dynamics, economic conditions, & other external factors.
Payment terms : As per Agreement
We would be waiting for your valuable response upon this.`,
  });
  const [editingTerms, setEditingTerms] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [formData, setFormData] = useState({
    jobNumber: '',
    invoiceNumber: '',
    customer: '',
    pickupLocation: '',
    deliveryLocation: '',
    status: '',
    amount: '',
    paidAmount: '',
    date: '',
    drivers: [] as string[],
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progressUpdates, setProgressUpdates] = useState<ProgressUpdate[]>([]);
  const [newProgressText, setNewProgressText] = useState('');
  const [newProgressLocation, setNewProgressLocation] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');

  // Receipt modal state and helpers
  const [openReceiptModal, setOpenReceiptModal] = useState(false);
  const [selectedOrderForReceipt, setSelectedOrderForReceipt] = useState<Order | null>(null);
  interface ReceiptItem {
    id: string;
    quantity: string;
    item: string;
    description: string;
    unitPrice: string;
    amount: string;
  }

  // Generate next invoice number based on orders WITH RECEIPTS and standalone invoices
  // Only count invoice numbers from orders that actually have receipts in the Receipt tab
  const generateNextInvoiceNo = () => {
    console.log('[generateNextInvoiceNo] Starting invoice number generation...');
    
    // Get invoice numbers ONLY from orders that have receipts (receiptUrl exists)
    const ordersWithReceipts = orders.filter(order => order.receiptUrl);
    console.log('[generateNextInvoiceNo] Orders with receipts:', ordersWithReceipts.length);
    
    const orderInvoiceNumbers = ordersWithReceipts
      .map(order => order.invoiceNo)
      .filter(num => num && num.startsWith('NSLSHIP'))
      .map(num => {
        const match = num.match(/NSLSHIP(\d+)/);
        return match ? parseInt(match[1]) : 0;
      });
    console.log('[generateNextInvoiceNo] Order invoice numbers (with receipts only):', orderInvoiceNumbers);
    
    // Get all invoice numbers from standalone invoices
    const standaloneInvoiceNumbers = standaloneInvoices
      .map(inv => inv.invoiceNo)
      .filter(num => num && num.startsWith('NSLSHIP'))
      .map(num => {
        const match = num.match(/NSLSHIP(\d+)/);
        return match ? parseInt(match[1]) : 0;
      });
    console.log('[generateNextInvoiceNo] Standalone invoice numbers:', standaloneInvoiceNumbers);
    
    // Combine all invoice numbers from Receipt tab
    const allInvoiceNumbers = [...orderInvoiceNumbers, ...standaloneInvoiceNumbers];
    console.log('[generateNextInvoiceNo] All invoice numbers in Receipt tab:', allInvoiceNumbers);
    
    // Find the highest number (default to 227 if no receipts exist)
    const maxNumber = allInvoiceNumbers.length > 0 ? Math.max(...allInvoiceNumbers) : 227;
    const nextNumber = maxNumber + 1;
    
    console.log('[generateNextInvoiceNo] Max number found:', maxNumber);
    console.log('[generateNextInvoiceNo] Next invoice number will be:', `NSLSHIP${nextNumber}`);
    
    return `NSLSHIP${nextNumber}`;
  };

  // Validate if an invoice number already exists (only in receipts)
  const isInvoiceNumberTaken = (invoiceNo: string): boolean => {
    const orderWithReceiptHasInvoice = orders.some(order => order.receiptUrl && order.invoiceNo === invoiceNo);
    const standaloneHasInvoice = standaloneInvoices.some(inv => inv.invoiceNo === invoiceNo);
    const isTaken = orderWithReceiptHasInvoice || standaloneHasInvoice;
    console.log('[isInvoiceNumberTaken] Checking:', invoiceNo, '- Order with receipt has it:', orderWithReceiptHasInvoice, '- Standalone has it:', standaloneHasInvoice, '- Is taken:', isTaken);
    return isTaken;
  };

  // Generate next voucher number based on current year
  const generateNextVoucherNo = async () => {
    const year = new Date().getFullYear();
    const vouchersRef = collection(db, 'vouchers');
    const vouchersSnapshot = await getDocs(vouchersRef);
    const existingNumbers = vouchersSnapshot.docs
      .map(doc => doc.data().voucherNo)
      .filter(num => num && num.startsWith(`NSL/${year}/`))
      .map(num => {
        const match = num.match(/NSL\/\d{4}\/(\d+)/);
        return match ? parseInt(match[1]) : 0;
      });
    const maxNumber = existingNumbers.length > 0 ? Math.max(...existingNumbers) : 0;
    return `NSL/${year}/${String(maxNumber + 1).padStart(4, '0')}`;
  };

  // Handle voucher form field changes
  const handleVoucherInputChange = (field: string, value: any) => {
    setVoucherFormData(prev => {
      const updated = { ...prev, [field]: value };
      // Auto-calculate balance
      if (field === 'totalAmount' || field === 'paidInAdvance') {
        const total = parseFloat(updated.totalAmount) || 0;
        const paid = parseFloat(updated.paidInAdvance) || 0;
        updated.balance = String(total - paid);
      }
      return updated;
    });
  };

  // Handle voucher item changes
  const handleVoucherItemChange = (index: number, field: string, value: string) => {
    setVoucherFormData(prev => {
      const items = [...prev.items];
      items[index] = { ...items[index], [field]: value };
      
      // Only auto-calculate amount if user is NOT directly editing the amount field
      if (field !== 'amount') {
        const vhRent = parseFloat(items[index].vhRent) || 0;
        const border1 = parseFloat(items[index].border1) || 0;
        const border2 = parseFloat(items[index].border2) || 0;
        const border3 = parseFloat(items[index].border3) || 0;
        const border4 = parseFloat(items[index].border4) || 0;
        items[index].amount = String(vhRent + border1 + border2 + border3 + border4);
      }
      
      // Calculate total amount
      const totalAmount = items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
      return { ...prev, items, totalAmount: String(totalAmount), balance: String(totalAmount - (parseFloat(prev.paidInAdvance) || 0)) };
    });
  };

  // Add new voucher item row
  const addVoucherItem = () => {
    setVoucherFormData(prev => ({
      ...prev,
      items: [...prev.items, { sn: prev.items.length + 1, description: '', customerInv: '', vhRent: '', border1: '', border2: '', border3: '', border4: '', amount: '' }]
    }));
  };

  // Remove voucher item row
  const removeVoucherItem = (index: number) => {
    if (voucherFormData.items.length > 1) {
      setVoucherFormData(prev => {
        const items = prev.items.filter((_, i) => i !== index).map((item, i) => ({ ...item, sn: i + 1 }));
        const totalAmount = items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
        return { ...prev, items, totalAmount: String(totalAmount), balance: String(totalAmount - (parseFloat(prev.paidInAdvance) || 0)) };
      });
    }
  };

  // Reset voucher form
  const resetVoucherForm = () => {
    setVoucherFormData({
      date: new Date().toISOString().split('T')[0],
      voucherNo: '',
      payableTo: '',
      idNumber: '',
      truckNumber: '',
      invNumber: '',
      paymentMode: 'CASH',
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      container: '',
      customerName: '',
      originLocation: 'DOHA',
      destinationLocation: '',
      items: [{ sn: 1, description: '', customerInv: '', vhRent: '', border1: '', border2: '', border3: '', border4: '', amount: '' }],
      totalAmount: '',
      paidInAdvance: '',
      balance: '',
      termsAndConditions: '',
    });
  };

  // Open voucher modal with auto-generated voucher number
  const openVoucherModalWithNumber = async () => {
    const voucherNo = await generateNextVoucherNo();
    setVoucherFormData(prev => ({
      ...prev,
      voucherNo,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    }));
    setOpenVoucherModal(true);
  };

  // Save voucher to Firestore
  const handleSaveVoucher = async () => {
    if (!voucherFormData.payableTo) {
      setSnackbar({ open: true, message: 'Please enter Payable To', severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      await addDoc(collection(db, 'vouchers'), {
        ...voucherFormData,
        createdAt: serverTimestamp(),
        createdBy: user?.email || 'unknown',
      });
      setSnackbar({ open: true, message: 'Voucher created successfully', severity: 'success' });
      setOpenVoucherModal(false);
      resetVoucherForm();
      loadVouchers(); // Reload vouchers to show the new one
    } catch (error) {
      console.error('Error saving voucher:', error);
      setSnackbar({ open: true, message: 'Failed to save voucher', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const [receiptData, setReceiptData] = useState({
    invoiceDate: new Date().toLocaleDateString(),
    invoiceNo: '',
    billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
    shipTo: '',
    customerRefNo: '',
    currency: 'QAR',
    additionalInfo: '',
    shippingMethod: 'LAND FREIGHT',
    poc: '',
    items: [
      { id: `item-${Date.now()}`, quantity: '1', item: 'Transport', description: '', unitPrice: '0', amount: '0.00' } as ReceiptItem,
    ] as ReceiptItem[],
  });

  const openReceiptForOrder = (prefill?: Order) => {
    console.log('[Receipt] Opening receipt modal for order:', prefill);
    const total = prefill ? (parseFloat(prefill.amount.replace('QAR', '').trim()) || 0) : 0;
    const defaultDesc = prefill ? `TRIP_Shipment from ${prefill.pickup || ''}` : '';
    const nextInvoiceNo = generateNextInvoiceNo();
    setSelectedOrderForReceipt(prefill || null);
    setReceiptData({
      invoiceDate: new Date().toLocaleDateString(),
      invoiceNo: prefill ? prefill.invoiceNo : nextInvoiceNo,
      billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
      shipTo: prefill ? prefill.customer : '',
      customerRefNo: '',
      currency: 'QAR',
      additionalInfo: '',
      shippingMethod: 'LAND FREIGHT',
      poc: '',
      items: [
        {
          id: `item-${Date.now()}`,
          quantity: '1',
          item: 'Transport',
          description: defaultDesc,
          unitPrice: total ? total.toFixed(2) : '0.00',
          amount: total ? total.toFixed(2) : '0.00',
        },
      ],
    });
    setOpenReceiptModal(true);
  };

  const toWords = (num: number) => {
    if (!isFinite(num)) return '';
    const a = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
    const b = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
    const g = ['','Thousand','Million','Billion'];
    const chunk = (n: number) => {
      let s = '';
      if (n >= 100) { s += a[Math.floor(n/100)] + ' Hundred '; n = n % 100; }
      if (n >= 20) { s += b[Math.floor(n/10)] + ' '; n = n % 10; }
      if (n > 0) { s += a[n] + ' '; }
      return s.trim();
    };
    if (num === 0) return 'Zero';
    let i = 0; let words = '';
    while (num > 0) {
      const n = num % 1000;
      if (n) words = `${chunk(n)} ${g[i]} ${words}`.trim();
      num = Math.floor(num / 1000);
      i++;
    }
    return words.trim();
  };

  const formatMoney = (n: number) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  const pxToMm = (px: number) => px * 0.264583; // 96 CSS px per inch -> 25.4 mm

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      console.log('[Load Image] Attempting to load:', src);
      const img = new Image();
      img.src = src;
      img.onload = () => {
        console.log('[Load Image] Successfully loaded:', src, 'Size:', img.naturalWidth, 'x', img.naturalHeight);
        resolve(img);
      };
      img.onerror = (e) => {
        console.error('[Load Image] Failed to load:', src, e);
        reject(e);
      };
    });

  const handleReceiptItemChange = (id: string, field: keyof ReceiptItem, value: string) => {
    setReceiptData(prev => {
      const items = prev.items.map(it => it.id === id ? { ...it, [field]: value } : it);
      // No auto-calculation - total only updates when amount field is manually entered
      return { ...prev, items };
    });
  };

  const addReceiptItem = () => {
    setReceiptData(prev => ({
      ...prev,
      items: [...prev.items, { id: `item-${Date.now()}`, quantity: '1', item: 'Transport', description: '', unitPrice: '0', amount: '0.00' }]
    }));
  };

  const removeReceiptItem = (id: string) => {
    setReceiptData(prev => ({ ...prev, items: prev.items.filter(it => it.id !== id) }));
  };

  const totalAmount = () => receiptData.items.reduce((s, it) => s + (parseFloat(it.amount) || 0), 0);

  const handleCreateInvoice = async () => {
    try {
      setSaving(true);
      console.log('[Create Invoice] Starting invoice creation...');
      console.log('[Create Invoice] Selected order for receipt:', selectedOrderForReceipt);
      console.log('[Create Invoice] Receipt data:', receiptData);
      
      // Generate the PDF
      console.log('[Create Invoice] Generating PDF...');
      const pdfBlob = await generateReceiptPDF();
      
      if (!pdfBlob) {
        console.error('[Create Invoice] Failed to generate PDF blob');
        setSnackbar({ open: true, message: 'Failed to generate PDF', severity: 'error' });
        setSaving(false);
        return;
      }

      console.log('[Create Invoice] PDF blob generated, size:', pdfBlob.size, 'bytes');

      // Generate filename based on invoice number or timestamp
      const invoiceRef = receiptData.invoiceNo || `Invoice_${Date.now()}`;
      const fileName = selectedOrderForReceipt?.jobNo 
        ? `receipts/${selectedOrderForReceipt.jobNo}_${Date.now()}.pdf`
        : `receipts/${invoiceRef}.pdf`;
      
      console.log('[Create Invoice] Uploading to Firebase Storage:', fileName);
      const storageRef = ref(storage, fileName);
      await uploadBytes(storageRef, pdfBlob);
      const receiptUrl = await getDownloadURL(storageRef);
      console.log('[Create Invoice] Upload complete, URL:', receiptUrl);

      // Save receipt data to Firestore collection
      console.log('[Create Invoice] Saving receipt data to Firestore...');
      const receiptDataToSave = {
        ...receiptData,
        receiptUrl,
        orderId: selectedOrderForReceipt?.id || null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      const receiptDocRef = await addDoc(collection(db, 'receipts'), receiptDataToSave);
      console.log('[Create Invoice] Receipt data saved with ID:', receiptDocRef.id);

      // Update the order with receipt URL and receipt data ID if an order was selected
      if (selectedOrderForReceipt?.id) {
        console.log('[Create Invoice] Updating order with receipt URL and data ID...');
        const orderRef = doc(db, 'orders', selectedOrderForReceipt.id);
        await updateDoc(orderRef, { 
          receiptUrl,
          receiptDataId: receiptDocRef.id 
        });
        console.log('[Create Invoice] Order updated successfully');

        // Update local state
        setOrders(prev => prev.map(o => 
          o.id === selectedOrderForReceipt.id ? { ...o, receiptUrl, receiptDataId: receiptDocRef.id } : o
        ));
      } else {
        console.log('[Create Invoice] Creating standalone invoice record...');
        // Save standalone invoice to Firestore
        const standaloneInvoiceData: StandaloneInvoice = {
          invoiceNo: receiptData.invoiceNo || `NSL${new Date().getFullYear()}-${Math.floor(100000 + Math.random()*900000)}`,
          invoiceDate: receiptData.invoiceDate,
          customer: receiptData.shipTo || receiptData.billTo || 'N/A',
          amount: `QAR ${totalAmount().toFixed(2)}`,
          receiptUrl,
          receiptDataId: receiptDocRef.id,
          createdAt: Timestamp.now(),
        };
        const docRef = await addDoc(collection(db, 'standaloneInvoices'), standaloneInvoiceData);
        console.log('[Create Invoice] Standalone invoice saved with ID:', docRef.id);
        
        // Update local state
        setStandaloneInvoices(prev => [{ id: docRef.id, ...standaloneInvoiceData }, ...prev]);
      }
      
      // Switch to Receipts tab to show the new invoice
      setActiveTab(4);

      setSnackbar({ open: true, message: 'Invoice created successfully!', severity: 'success' });
      setOpenReceiptModal(false);
      console.log('[Create Invoice] Invoice creation complete');
    } catch (error) {
      console.error('[Create Invoice] Error creating invoice:', error);
      setSnackbar({ open: true, message: 'Failed to create invoice', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const generateReceiptPDF = async (dataOverride?: typeof receiptData): Promise<Blob | null> => {
    try {
      // Use provided data or fall back to state
      const pdfData = dataOverride || receiptData;
      console.log('[Generate PDF] Starting PDF generation...');
      console.log('[Generate PDF] Using receipt data:', pdfData);
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      // Ensure invoice number has a value: use modal, fallback to selected order, else generate
      const invNo = (pdfData.invoiceNo && pdfData.invoiceNo.trim())
        ? pdfData.invoiceNo.trim()
        : (selectedOrderForReceipt?.invoiceNo || `NSL${new Date().getFullYear()}-${Math.floor(100000 + Math.random()*900000)}`);
      console.log('[Generate PDF] Invoice number:', invNo);

      // Page and margins
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = 210;
      const pageHeight = 297;
      const left = 15;
      const width = 180;
      let y = 10;

      // Header image scaled down to fit printable width (keep aspect ratio)
      try {
        const header = await loadImage('/receipt media/header.jpg');
        const nW = pxToMm(header.naturalWidth);
        const nH = pxToMm(header.naturalHeight);
        const scale = Math.min(1, width / nW);
        const dW = nW * scale;
        const dH = nH * scale;
        doc.addImage(header, 'JPEG', left, y, dW, dH);
        y += dH;
      } catch {}

      // Title text only (no bar) to match template
      y += 3;
      // Palette tuned to template (Excel-like colors)
      const nsBlue: [number,number,number] = [47,85,151]; // #2F5597
      const headerGrey: [number,number,number] = [88,89,91]; // dark label bars
      const headerLightGrey: [number,number,number] = [217,217,217]; // header cells
      const borderCol: [number,number,number] = [127,127,127];
      doc.setTextColor(...nsBlue);
      doc.setFont('helvetica','bold');
      doc.setFontSize(11);
      doc.text('SHIPMENT INVOICE', pageWidth/2, y + 4, { align: 'center' });
      y += 10;

      // Grey tone helpers
      const border = borderCol;
      const darkGrey = headerGrey;
      const lightGrey = headerLightGrey;

      // Invoice meta (left half), then Bill to / Ship to side-by-side below
      doc.setDrawColor(...border);
      doc.setLineWidth(0.4);

      // INVOICE_DATE on top row (no border, with colon separator)
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica','bold');
      doc.setFontSize(9);
      doc.text('INVOICE_DATE', left + 2, y + 4);
      doc.setFont('helvetica','normal');
      doc.text(':', left + 35, y + 4);
      doc.text(pdfData.invoiceDate || '', left + 38, y + 4);
      y += 6;

      // INVOICE_NO on second row (no border, with colon separator)
      doc.setFont('helvetica','bold');
      doc.text('INVOICE_NO', left + 2, y + 4);
      doc.setFont('helvetica','normal');
      doc.text(':', left + 35, y + 4);
      doc.text(invNo || '', left + 38, y + 4);
      y += 10;

      // Bill To / Ship To side-by-side (equal widths)
      const billW = width/2 - 1;
      const shipW = width/2 - 1;
      const fixedBoxHeight = 20; // Fixed height for both boxes - shorter boxes
      
      console.log('[Receipt PDF - Bill/Ship Boxes] Starting position Y:', y);
      console.log('[Receipt PDF - Bill/Ship Boxes] Bill To content:', pdfData.billTo);
      console.log('[Receipt PDF - Bill/Ship Boxes] Ship To content:', pdfData.shipTo);
      console.log('[Receipt PDF - Bill/Ship Boxes] Box height (fixed):', fixedBoxHeight, 'mm');
      console.log('[Receipt PDF - Bill/Ship Boxes] Bill box width:', billW, 'mm');
      console.log('[Receipt PDF - Bill/Ship Boxes] Ship box width:', shipW, 'mm');
      
      doc.setFillColor(...lightGrey);
      doc.rect(left, y, billW, 6, 'FD');
      doc.rect(left + billW + 2, y, shipW, 6, 'FD');
      doc.setTextColor(0,0,0);
      doc.setFont('helvetica','bold');
      doc.text('BILL TO', left + 2, y + 4);
      doc.text('SHIP TO', left + billW + 4, y + 4);
      y += 6;
      
      console.log('[Receipt PDF - Bill/Ship Boxes] After header, Y:', y);

      doc.setFont('helvetica','normal');
      doc.setFontSize(8);
      const billLines = doc.splitTextToSize(pdfData.billTo || '', billW - 4);
      console.log('[Receipt PDF - Bill/Ship Boxes] Bill To lines:', billLines.length);
      doc.text(billLines, left + 2, y + 3);
      doc.rect(left, y, billW, fixedBoxHeight);

      const shipLines = doc.splitTextToSize(pdfData.shipTo || '', shipW - 4);
      console.log('[Receipt PDF - Bill/Ship Boxes] Ship To lines:', shipLines.length);
      doc.text(shipLines, left + billW + 4, y + 3);
      doc.rect(left + billW + 2, y, shipW, fixedBoxHeight);

      y += fixedBoxHeight + 4;
      
      console.log('[Receipt PDF - Bill/Ship Boxes] After boxes, Y:', y);
      console.log('[Receipt PDF - Bill/Ship Boxes] Total box section height:', fixedBoxHeight + 6 + 4, 'mm');

      // Customer Ref / Total / Currency row
      console.log('[Receipt PDF - Row 1] Starting Customer Ref / Total / Currency section');
      doc.setFontSize(9);
      const c1W = 60;
      const c2W = 60;
      const c3W = 60;
      const headerRowHeight = 6;
      const valueRowHeight = 6;
      
      // Header row
      doc.setFillColor(...lightGrey);
      doc.rect(left, y, c1W, headerRowHeight, 'FD');
      doc.rect(left + c1W, y, c2W, headerRowHeight, 'FD');
      doc.rect(left + c1W + c2W, y, c3W, headerRowHeight, 'FD');
      doc.setFont('helvetica','bold');
      doc.text('CUSTOMER_REF_NO', left + 2, y + headerRowHeight/2 + 1.5);
      doc.text('TOTAL', left + c1W + 2, y + headerRowHeight/2 + 1.5);
      doc.text('CURRENCY', left + c1W + c2W + 2, y + headerRowHeight/2 + 1.5);
      y += headerRowHeight;
      
      // Value row - centered both horizontally and vertically
      doc.setFont('helvetica','normal');
      const customerRefValue = pdfData.customerRefNo || '';
      const tot = pdfData.items.reduce((s, it) => s + (parseFloat(it.amount) || 0), 0);
      const totalValue = tot.toFixed(2);
      const currencyValue = pdfData.currency || 'QAR';
      
      console.log('[Receipt PDF - Row 1] Customer Ref:', customerRefValue);
      console.log('[Receipt PDF - Row 1] Total:', totalValue);
      console.log('[Receipt PDF - Row 1] Currency:', currencyValue);
      
      // Center values horizontally and vertically in their cells
      doc.text(customerRefValue, left + c1W/2, y + valueRowHeight/2 + 1.5, { align: 'center' });
      doc.text(totalValue, left + c1W + c2W/2, y + valueRowHeight/2 + 1.5, { align: 'center' });
      doc.text(currencyValue, left + c1W + c2W + c3W/2, y + valueRowHeight/2 + 1.5, { align: 'center' });
      
      doc.rect(left, y, c1W, valueRowHeight);
      doc.rect(left + c1W, y, c2W, valueRowHeight);
      doc.rect(left + c1W + c2W, y, c3W, valueRowHeight);
      y += 10;

      // Additional Info / Shipping Method / POC row
      console.log('[Receipt PDF - Row 2] Starting Additional Info / Shipping Method / POC section');
      const a1W = 60;
      const a2W = 60;
      const a3W = 60;
      const addlHeaderHeight = 6;
      const addlValueHeight = 8;
      
      // Header row
      doc.setFillColor(...lightGrey);
      doc.rect(left, y, a1W, addlHeaderHeight, 'FD');
      doc.rect(left + a1W, y, a2W, addlHeaderHeight, 'FD');
      doc.rect(left + a1W + a2W, y, a3W, addlHeaderHeight, 'FD');
      doc.setFont('helvetica','bold');
      doc.text('ADDITIONAL_INFO', left + 2, y + addlHeaderHeight/2 + 1.5);
      doc.text('SHIPPING_METHOD', left + a1W + 2, y + addlHeaderHeight/2 + 1.5);
      doc.text('POC', left + a1W + a2W + 2, y + addlHeaderHeight/2 + 1.5);
      y += addlHeaderHeight;
      
      // Value row - centered both horizontally and vertically
      const additionalInfoValue = pdfData.additionalInfo || '';
      const shippingMethodValue = pdfData.shippingMethod || 'LAND FREIGHT';
      const pocValue = pdfData.poc || '';
      
      console.log('[Receipt PDF - Row 2] Additional Info:', additionalInfoValue);
      console.log('[Receipt PDF - Row 2] Shipping Method:', shippingMethodValue);
      console.log('[Receipt PDF - Row 2] POC:', pocValue);
      
      const addl = doc.splitTextToSize(additionalInfoValue, a1W - 4);
      doc.setFont('helvetica','normal'); 
      doc.text(addl, left + a1W/2, y + addlValueHeight/2 + 1, { align: 'center' });
      doc.setFont('helvetica','bold'); 
      doc.text(shippingMethodValue, left + a1W + a2W/2, y + addlValueHeight/2 + 1.5, { align: 'center' });
      doc.setFont('helvetica','normal'); 
      doc.text(pocValue, left + a1W + a2W + a3W/2, y + addlValueHeight/2 + 1.5, { align: 'center' });
      
      doc.rect(left, y, a1W, addlValueHeight);
      doc.rect(left + a1W, y, a2W, addlValueHeight);
      doc.rect(left + a1W + a2W, y, a3W, addlValueHeight);
      y += 11;

      console.log('[Receipt PDF] ===== STARTING TABLE SECTION =====');
      console.log('[Receipt PDF] Current Y position before table:', y);

      // Position signature/seal section at bottom, just above footer
      const footerBottomMargin = 15;
      const footerHeight = 13;
      const signatureSectionHeight = 50;
      const signatureY = pageHeight - footerBottomMargin - footerHeight - signatureSectionHeight;
      const bankBoxY = signatureY;
      const bankBoxH = 26;
      
      console.log('[Receipt PDF] Page height:', pageHeight);
      console.log('[Receipt PDF] Bank box will be at Y:', bankBoxY);
      console.log('[Receipt PDF] Bank box height:', bankBoxH);
      
      // Calculate fixed table height to stretch to bank box
      const tableStartY = y;
      const gapBeforeBankBox = 15; // Gap between table and bank box
      const availableHeight = bankBoxY - tableStartY - gapBeforeBankBox;
      
      console.log('[Receipt PDF] Table start Y:', tableStartY);
      console.log('[Receipt PDF] Gap before bank box:', gapBeforeBankBox);
      console.log('[Receipt PDF] Available height for table:', availableHeight);

      const body = pdfData.items.map(it => [
        it.quantity || '',
        it.item || '',
        it.description || '',
        it.unitPrice || '',
        it.amount || '',
      ]);
      
      console.log('[Receipt PDF] Number of items in table body:', body.length);
      
      // Add amount in words row to the table footer
      const inWords = toWords(Math.floor(tot));
      const amountRow = [
        { content: `${inWords} Only`, colSpan: 4, styles: { fontStyle: 'bold', halign: 'left' } },
        { content: `QAR ${formatMoney(tot)}`, styles: { fontStyle: 'bold', halign: 'right' } }
      ];
      
      console.log('[Receipt PDF] Amount in words footer row content:', amountRow[0].content);
      console.log('[Receipt PDF] Total amount in footer:', amountRow[1].content);
      console.log('[Receipt PDF] Footer row configuration:', amountRow);
      
      // Calculate minimum cell height to fill available space
      const headerHeight = 9; // Approximate height of header row
      const footerRowHeight = 9; // Footer row height
      const minCellHeight = body.length > 0 
        ? Math.max(6, (availableHeight - headerHeight - footerRowHeight) / body.length)
        : 6;
      
      console.log('[Receipt PDF] Calculated minCellHeight for body rows:', minCellHeight);
      
      autoTable(doc, {
        startY: tableStartY,
        head: [['QTY','ITEM','DESCRIPTION','UNIT','AMOUNT']],
        body: body,
        foot: [amountRow as any],
        theme: 'grid',
        headStyles: { fillColor: lightGrey as any, textColor: 0, fontStyle: 'bold', fontSize: 9, halign: 'center' as const },
        bodyStyles: { fontSize: 9, textColor: 0, minCellHeight: minCellHeight, fontStyle: 'bold' },
        footStyles: { fillColor: [255, 255, 255], textColor: 0, fontSize: 9, lineWidth: 0.4, lineColor: border as any },
        columnStyles: {
          0: { cellWidth: 18, halign: 'center' as const },
          1: { cellWidth: 26, halign: 'left' as const },
          2: { cellWidth: 86, halign: 'left' as const },
          3: { cellWidth: 25, halign: 'right' as const },
          4: { cellWidth: 25, halign: 'right' as const },
        },
        margin: { left, right: left },
        didDrawPage: (data: any) => { 
          y = data.cursor.y;
          console.log('[Receipt PDF] Table ended at Y:', y);
          console.log('[Receipt PDF] Distance from table end to bank box:', bankBoxY - y);
        },
      });
      
      console.log('[Receipt PDF] ===== TABLE COMPLETE =====');
      console.log('[Receipt PDF] Final Y after table:', y);
      console.log('[Receipt PDF] Positioning signature section at fixed Y:', signatureY);

      // Bank account information box
      
      doc.setDrawColor(...border);
      doc.setLineWidth(0.4);
      doc.rect(left, bankBoxY, width, bankBoxH);
      
      doc.setFontSize(7);
      doc.setFont('helvetica','normal');
      const bankInfo = [
        'NEW SUPERLINE TRANSPORTATION N SERV',
        'Account Number 4810-25510015-001',
        'IBAN No. QA82CBQA000000481025510015001',
        'Currency QATARI RIYAL',
        'Swift Code CBQAQAQA',
        'Bank Name The Commercial Bank (P.S.Q.C.)'
      ];
      
      let bankTextY = bankBoxY + 4;
      bankInfo.forEach(line => {
        doc.text(line, left + 2, bankTextY);
        bankTextY += 4;
      });
      
      console.log('[Receipt PDF] Bank info box added at Y:', bankBoxY);
      
      // Calculate footer position
      let footerYPos = pageHeight - 25;
      try {
        const footerImg = await loadImage('/receipt media/footer.jpg');
        const fW = pxToMm(footerImg.naturalWidth);
        const fH = pxToMm(footerImg.naturalHeight);
        const fScale = Math.min(1, width / fW);
        const footerHeightCalc = fH * fScale;
        footerYPos = pageHeight - footerHeightCalc - 5;
      } catch {}
      
      // Content area: from bank box bottom to footer top
      const contentTop = bankBoxY + bankBoxH + 5; // 5mm below bank box
      const contentBottom = footerYPos - 5; // 5mm above footer
      const contentHeight = contentBottom - contentTop;
      const contentMidY = contentTop + (contentHeight / 2);
      
      // Signature on left side
      const sigY = contentTop + 5;
      try {
        const sigImg = await loadImage('/receipt media/signature.png');
        const sigNW = pxToMm(sigImg.naturalWidth);
        const sigNH = pxToMm(sigImg.naturalHeight);
        const sigSc = Math.min(1, 30 / sigNW);
        const dSW = sigNW * sigSc;
        const dSH = sigNH * sigSc;
        doc.addImage(sigImg, 'PNG', left, sigY, dSW, dSH);
      } catch {}

      // Seal centered - bigger and vertically centered in content area
      try {
        const sealImg = await loadImage('/receipt media/seal.jpg');
        const sealNW = pxToMm(sealImg.naturalWidth);
        const sealNH = pxToMm(sealImg.naturalHeight);
        const sealSc = Math.min(1, 45 / sealNW); // Bigger seal (45mm)
        const dSealW = sealNW * sealSc;
        const dSealH = sealNH * sealSc;
        const sealX = left + (width / 2) - (dSealW / 2);
        const sealY = contentMidY - (dSealH / 2); // Center vertically
        doc.addImage(sealImg, 'JPEG', sealX, sealY, dSealW, dSealH);
        console.log('[Receipt PDF] Seal positioned at Y:', sealY);
      } catch {}

      // Labels just above footer - lowered more
      const labelsY = footerYPos - 3;
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text('Accounts Dept.', left, labelsY);
      doc.text('Receiver Name, Signature and Stamp', left + width, labelsY, { align: 'right' });
      
      // Thank you message centered
      doc.setFont('helvetica', 'italic');
      doc.text('Thank you for your business!', pageWidth / 2, labelsY, { align: 'center' });
      console.log('[Receipt PDF] Labels Y position:', labelsY);

      // Footer banner
      try {
        const footer = await loadImage('/receipt media/footer.jpg');
        const fW = pxToMm(footer.naturalWidth);
        const fH = pxToMm(footer.naturalHeight);
        const fScale = Math.min(1, width / fW);
        const dFW = fW * fScale;
        const dFH = fH * fScale;
        doc.addImage(footer, 'JPEG', left, footerYPos, dFW, dFH);
        console.log('[Generate PDF] Footer added at Y:', footerYPos);
      } catch (error) {
        console.error('[Generate PDF] Error loading footer:', error);
      }

      return doc.output('blob');
    } catch (error) {
      console.error('Error generating PDF:', error);
      return null;
    }
  };

  const exportReceiptToPDF = async () => {
    try {
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      // Ensure invoice number has a value: use modal, fallback to selected order, else generate
      const invNo = (receiptData.invoiceNo && receiptData.invoiceNo.trim())
        ? receiptData.invoiceNo.trim()
        : (selectedOrder?.invoiceNo || `NSL${new Date().getFullYear()}-${Math.floor(100000 + Math.random()*900000)}`);

      // Page and margins
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = 210;
      const pageHeight = 297;
      const left = 15;
      const width = 180;
      let y = 10;

      // Header image scaled down to fit printable width (keep aspect ratio)
      try {
        const header = await loadImage('/receipt media/header.jpg');
        const nW = pxToMm(header.naturalWidth);
        const nH = pxToMm(header.naturalHeight);
        const scale = Math.min(1, width / nW);
        const dW = nW * scale;
        const dH = nH * scale;
        doc.addImage(header, 'JPEG', left, y, dW, dH);
        y += dH;
      } catch {}

      // Title text only (no bar) to match template
      y += 3;
      // Palette tuned to template (Excel-like colors)
      const nsBlue: [number,number,number] = [47,85,151]; // #2F5597
      const headerGrey: [number,number,number] = [88,89,91]; // dark label bars
      const headerLightGrey: [number,number,number] = [217,217,217]; // header cells
      const borderCol: [number,number,number] = [127,127,127];
      doc.setTextColor(...nsBlue);
      doc.setFont('helvetica','bold');
      doc.setFontSize(11);
      doc.text('SHIPMENT INVOICE', pageWidth/2, y + 4, { align: 'center' });
      y += 10;

      // Grey tone helpers
      const border = borderCol;
      const darkGrey = headerGrey;
      const lightGrey = headerLightGrey;

      // Invoice meta (left half), then Bill to / Ship to side-by-side below
      doc.setDrawColor(...border);
      doc.setLineWidth(0.4);
      const metaH = 6;
      const gap = 6; // space between left and right columns
      const halfW = (width - gap) / 2;
      const labelW = 27; const valueW = halfW - labelW;

      // INVOICE_DATE (left half)
      doc.setFillColor(...darkGrey); doc.rect(left, y, labelW, metaH, 'F');
      doc.setTextColor(255,255,255); doc.setFontSize(7); doc.setFont('helvetica','bold');
      doc.text('INVOICE_DATE', left + 2, y + 4);
      doc.setFillColor(255,255,255); doc.rect(left + labelW, y, valueW, metaH, 'S');
      doc.setTextColor(0,0,0); doc.setFont('helvetica','normal');
      doc.text(receiptData.invoiceDate || '', left + labelW + 2, y + 4);
      y += metaH;
      
      // INVOICE_NO (left half) directly under date
      doc.setFillColor(...darkGrey); doc.rect(left, y, labelW, metaH, 'F');
      doc.setTextColor(255,255,255); doc.setFont('helvetica','bold');
      doc.text('INVOICE_NO', left + 2, y + 4);
      doc.setFillColor(255,255,255); doc.rect(left + labelW, y, valueW, metaH, 'S');
      doc.setTextColor(0,0,0); doc.setFont('helvetica','normal');
      doc.text(invNo, left + labelW + 2, y + 4);
      y += metaH;

      // Bill to / Ship to headers start BELOW the invoice meta rows
      const metaGapY = 4;
      const billShipHeaderY = y + metaGapY;
      const billX = left, billW = halfW;
      const shipX = left + halfW + gap, shipW = halfW;
      const fixedBoxH = 20; // Fixed height in mm for both boxes - shorter boxes

      console.log('[Receipt PDF] Bill To content:', receiptData.billTo);
      console.log('[Receipt PDF] Ship To content:', receiptData.shipTo);
      console.log('[Receipt PDF] Box height (fixed):', fixedBoxH, 'mm');
      console.log('[Receipt PDF] metaH value:', metaH);

      // Bill to
      doc.setFillColor(...darkGrey); doc.rect(billX, billShipHeaderY, billW, metaH, 'F');
      doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(7);
      doc.text('Bill to:', billX + 2, billShipHeaderY + 4);
      doc.setFillColor(255,255,255); doc.setTextColor(0,0,0);
      doc.rect(billX, billShipHeaderY + metaH, billW, fixedBoxH, 'S');
      doc.setFontSize(8);
      const billLines = doc.splitTextToSize(receiptData.billTo || '', billW - 4);
      console.log('[Receipt PDF] Bill To lines:', billLines.length, 'lines');
      doc.text(billLines, billX + 2, billShipHeaderY + metaH + 4);

      // Ship to (right)
      doc.setFillColor(...darkGrey); doc.rect(shipX, billShipHeaderY, shipW, metaH, 'F');
      doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(7);
      doc.text('Ship to:', shipX + 2, billShipHeaderY + 4);
      doc.setFillColor(255,255,255); doc.setTextColor(0,0,0);
      doc.rect(shipX, billShipHeaderY + metaH, shipW, fixedBoxH, 'S');
      doc.setFontSize(8);
      const shipLines = doc.splitTextToSize(receiptData.shipTo || '', shipW - 4);
      console.log('[Receipt PDF] Ship To lines:', shipLines.length, 'lines');
      doc.text(shipLines, shipX + 2, billShipHeaderY + metaH + 4);

      y = billShipHeaderY + metaH + fixedBoxH + 2;

      // Customer Ref / Total Amount / Currency (header row)
      console.log('[Receipt PDF - Row 1] Starting Customer Ref / Total / Currency section');
      const c1W = 60, c2W = 76, c3W = width - c1W - c2W; // align to screenshot proportions
      doc.setFillColor(...lightGrey);
      doc.rect(left, y, c1W, metaH, 'F');
      doc.rect(left + c1W, y, c2W, metaH, 'F');
      doc.rect(left + c1W + c2W, y, c3W, metaH, 'F');
      doc.setTextColor(0,0,0); doc.setFont('helvetica','bold');
      doc.text('Customer Ref.No.', left + 2, y + metaH/2 + 1);
      doc.text('TOTAL INVOICE AMOUNT', left + c1W + 2, y + metaH/2 + 1);
      doc.text('CURRENCY', left + c1W + c2W + 2, y + metaH/2 + 1);
      y += metaH;
      
      // Values row - centered both horizontally and vertically
      const customerRefVal = receiptData.customerRefNo || '';
      const totalVal = formatMoney(totalAmount());
      const currencyVal = receiptData.currency || 'QAR';
      
      console.log('[Receipt PDF - Row 1] Customer Ref:', customerRefVal);
      console.log('[Receipt PDF - Row 1] Total:', totalVal);
      console.log('[Receipt PDF - Row 1] Currency:', currencyVal);
      
      doc.setFillColor(255,255,255);
      doc.rect(left, y, c1W, metaH, 'S');
      doc.rect(left + c1W, y, c2W, metaH, 'S');
      doc.rect(left + c1W + c2W, y, c3W, metaH, 'S');
      doc.setFont('helvetica','normal');
      doc.text(customerRefVal, left + c1W/2, y + metaH/2 + 1, { align: 'center' });
      doc.setFont('helvetica','bold');
      doc.text(totalVal, left + c1W + c2W/2, y + metaH/2 + 1, { align: 'center' });
      doc.setFont('helvetica','normal');
      doc.text(currencyVal, left + c1W + c2W + c3W/2, y + metaH/2 + 1, { align: 'center' });
      y += metaH + 1.5;

      // Additional / Shipping Method / POC (header + values)
      console.log('[Receipt PDF - Row 2] Starting Additional Info / Shipping Method / POC section');
      const h2 = metaH; const v2 = metaH;
      const a1W = 70, a2W = 67, a3W = width - a1W - a2W;
      doc.setFillColor(...lightGrey);
      doc.rect(left, y, a1W, h2, 'F');
      doc.rect(left + a1W, y, a2W, h2, 'F');
      doc.rect(left + a1W + a2W, y, a3W, h2, 'F');
      doc.setTextColor(0,0,0); doc.setFont('helvetica','bold');
      doc.text('Additional information', left + 2, y + h2/2 + 1);
      doc.text('Shipping Method', left + a1W + 2, y + h2/2 + 1);
      doc.text('DHL POC', left + a1W + a2W + 2, y + h2/2 + 1);
      y += h2;
      
      // Values - centered both horizontally and vertically
      const additionalVal = receiptData.additionalInfo || '';
      const shippingVal = receiptData.shippingMethod || 'LAND FREIGHT';
      const pocVal = receiptData.poc || '';
      
      console.log('[Receipt PDF - Row 2] Additional Info:', additionalVal);
      console.log('[Receipt PDF - Row 2] Shipping Method:', shippingVal);
      console.log('[Receipt PDF - Row 2] POC:', pocVal);
      
      doc.setFillColor(255,255,255);
      doc.rect(left, y, a1W, v2, 'S');
      doc.rect(left + a1W, y, a2W, v2, 'S');
      doc.rect(left + a1W + a2W, y, a3W, v2, 'S');
      doc.setFont('helvetica','normal');
      const addl = doc.splitTextToSize(additionalVal, a1W - 4);
      doc.text(addl, left + a1W/2, y + v2/2 + 1, { align: 'center' });
      doc.setFont('helvetica','bold'); 
      doc.text(shippingVal, left + a1W + a2W/2, y + v2/2 + 1, { align: 'center' });
      doc.setFont('helvetica','normal'); 
      doc.text(pocVal, left + a1W + a2W + a3W/2, y + v2/2 + 1, { align: 'center' });
      y += v2 + 2;

      // Items table using precise widths
      const colW = [18, 26, 86, 25, 25];
      const body = receiptData.items.map(it => [
        it.quantity,
        it.item,
        it.description,
        formatMoney(parseFloat(it.unitPrice) || 0),
        formatMoney(parseFloat(it.amount) || 0)
      ]);
      autoTable(doc, {
        startY: y,
        head: [['Quantity','Item','DESCRIPTION','UNIT','AMOUNT']],
        body,
        theme: 'grid',
        styles: { lineWidth: 0.3 },
        headStyles: { fillColor: [209,213,219], textColor: [0,0,0], fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 9, cellPadding: 2, fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: colW[0] },
          1: { cellWidth: colW[1] },
          2: { cellWidth: colW[2] },
          3: { cellWidth: colW[3], halign: 'right' },
          4: { cellWidth: colW[4], halign: 'right' },
        },
        margin: { left, right: left },
      });
      const tableY = (doc as any).lastAutoTable?.finalY || y + 10;

      // Amount in words row + amount cell at far right
      const words = (() => { const tot = totalAmount(); const intP = Math.floor(tot); const frac = Math.round((tot - intP)*100); return `${toWords(intP)} QAR${frac>0?` and ${toWords(frac)} Cents`:' and No Cents'}`; })();
      doc.setDrawColor(...border);
      doc.rect(left, tableY + 3, width - 30, metaH, 'S');
      doc.rect(left + (width - 30), tableY + 3, 30, metaH, 'S');
      doc.setFont('helvetica','bold'); doc.setFontSize(7.5);
      doc.text(words, left + 2, tableY + 7);
      doc.text(`QAR${formatMoney(totalAmount())}`, left + width - 2, tableY + 7, { align: 'right' });

      // Signature & Seal labels and images
      const sigSealY = tableY + 15;
      
      // "Accounts Dept." label (left side)
      doc.setFontSize(9);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(0, 0, 0);
      doc.text('Accounts Dept.', left, sigSealY);
      
      // Signature image (left)
      try {
        const sig = await loadImage('/receipt media/signature.png');
        const nSiW = pxToMm(sig.naturalWidth); const nSiH = pxToMm(sig.naturalHeight);
        const maxSiW = 35; // mm
        const siScale = Math.min(1, maxSiW / nSiW);
        const sgW = nSiW * siScale; const sgH = nSiH * siScale;
        doc.addImage(sig, 'PNG', left, sigSealY + 3, sgW, sgH);
      } catch {}
      
      // Seal image (center)
      try {
        const seal = await loadImage('/receipt media/seal.jpg');
        const nSW = pxToMm(seal.naturalWidth); const nSH = pxToMm(seal.naturalHeight);
        const maxSW = 45; // mm
        const sScale = Math.min(1, maxSW / nSW);
        const sW = nSW * sScale; const sH = nSH * sScale;
        doc.addImage(seal, 'JPEG', left + width/2 - sW/2, sigSealY + 3, sW, sH);
      } catch {}
      
      // "Receiver Name, Signature and Stamp" label (right side)
      doc.setFontSize(9);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(0, 0, 0);
      doc.text('Receiver Name, Signature and Stamp', left + width - 2, sigSealY, { align: 'right' });
      
      // "Thank you for your business!" text (centered, above footer)
      const thankYouY = pageHeight - 35;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('Thank you for your business!', pageWidth/2, thankYouY, { align: 'center' });

      // Footer banner
      try {
        console.log('[Export PDF] Loading footer image...');
        const footer = await loadImage('/receipt media/footer.jpg');
        const nFW = pxToMm(footer.naturalWidth); const nFH = pxToMm(footer.naturalHeight);
        const fScale = Math.min(1, width / nFW);
        const fW = nFW * fScale; const fH = nFH * fScale;
        console.log('[Export PDF] Footer dimensions:', { nFW, nFH, fW, fH, fScale });
        doc.addImage(footer, 'JPEG', left, pageHeight - fH - 5, fW, fH); // Lowered footer to 5mm from bottom
        console.log('[Export PDF] Footer added successfully');
      } catch (error) {
        console.error('[Export PDF] Error loading footer:', error);
      }

      const fileName = `Receipt_${receiptData.invoiceNo || Date.now()}.pdf`;
      doc.save(fileName);
      setSnackbar({ open: true, message: 'Receipt exported successfully', severity: 'success' });
    } catch (err) {
      console.error('Error exporting receipt:', err);
      setSnackbar({ open: true, message: 'Failed to export receipt', severity: 'error' });
    }
  };

  // Load orders and customers from Firestore
  useEffect(() => {
    loadOrders();
    loadQuotations();
    loadCustomers();
    loadDrivers();
    loadVehicles();
    loadStandaloneInvoices();
    loadVouchers();
  }, []);

  // Handle initial action from dashboard
  useEffect(() => {
    if (initialAction && orders.length > 0) {
      const order = orders.find(o => o.id === initialAction.orderId);
      if (order) {
        if (initialAction.action === 'view') {
          handleView(order);
        } else if (initialAction.action === 'edit') {
          handleEdit(order);
        }
        onActionComplete?.();
      }
    }
  }, [initialAction, orders]);

  // Debug payment modal state
  useEffect(() => {
    if (openPaymentModal) {
      console.log('=== Payment Modal State Changed ===');
      console.log('openPaymentModal:', openPaymentModal);
      console.log('selectedOrder:', selectedOrder);
      console.log('paymentAmount:', paymentAmount);
    }
  }, [openPaymentModal, selectedOrder, paymentAmount]);

  const loadQuotations = async () => {
    try {
      const quotationsCollection = collection(db, 'quotations');
      const quotationsQuery = query(quotationsCollection, orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(quotationsQuery);
      
      const loadedQuotations: Quotation[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<Quotation, 'id'>
      }));
      
      setQuotations(loadedQuotations);
    } catch (error) {
      console.error('Error loading quotations:', error);
    }
  };

  const loadStandaloneInvoices = async () => {
    try {
      console.log('[Standalone Invoices] Loading standalone invoices...');
      const q = query(collection(db, 'standaloneInvoices'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      const invoicesList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StandaloneInvoice));
      console.log('[Standalone Invoices] Loaded', invoicesList.length, 'standalone invoices');
      setStandaloneInvoices(invoicesList);
    } catch (error) {
      console.error('[Standalone Invoices] Error loading:', error);
    }
  };

  const loadVouchers = async () => {
    try {
      console.log('[Vouchers] Loading vouchers...');
      const q = query(collection(db, 'vouchers'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      const vouchersList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      console.log('[Vouchers] Loaded', vouchersList.length, 'vouchers');
      setVouchers(vouchersList);
    } catch (error) {
      console.error('[Vouchers] Error loading:', error);
    }
  };

  const loadCustomers = async () => {
    try {
      const customersCollection = collection(db, 'customers');
      const customersQuery = query(customersCollection, orderBy('name', 'asc'));
      const querySnapshot = await getDocs(customersQuery);
      
      const loadedCustomers: Customer[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<Customer, 'id'>
      }));
      
      setCustomers(loadedCustomers);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  const loadDrivers = async () => {
    try {
      const driversCollection = collection(db, 'drivers');
      const querySnapshot = await getDocs(driversCollection);
      
      const loadedDrivers: Driver[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<Driver, 'id'>
      }));
      
      setDrivers(loadedDrivers);
    } catch (error) {
      console.error('Error loading drivers:', error);
    }
  };

  const loadVehicles = async () => {
    try {
      const vehiclesCollection = collection(db, 'vehicles');
      const querySnapshot = await getDocs(vehiclesCollection);
      
      const loadedVehicles: Vehicle[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<Vehicle, 'id'>
      }));
      
      setVehicles(loadedVehicles);
    } catch (error) {
      console.error('Error loading vehicles:', error);
    }
  };

  const loadOrders = async () => {
    try {
      setLoading(true);
      const ordersCollection = collection(db, 'orders');
      const ordersQuery = query(ordersCollection, orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(ordersQuery);
      
      const loadedOrders: Order[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data() as Omit<Order, 'id'>
      }));
      
      setOrders(loadedOrders);
    } catch (error) {
      console.error('Error loading orders:', error);
      setSnackbar({ open: true, message: 'Failed to load orders', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    console.log(`[Orders Tab Change] Switching to tab ${newValue}: ${['Overview', 'Completed', 'On Process', 'Outstanding', 'Invoice', 'Quotation', 'Track Fleet', 'Vouchers'][newValue]}`);
    setActiveTab(newValue);
  };

  const getDispatchedVehiclesThisMonth = () => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const vehicleDispatchCount = new Map<string, number>();
    
    orders.forEach(order => {
      if (!order.date || !order.drivers || order.drivers.length === 0) return;
      
      const orderDate = new Date(order.date);
      if (orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear) {
        order.drivers.forEach(driverName => {
          const driver = drivers.find(d => d.name === driverName);
          if (driver && driver.vehicle && driver.vehicle !== 'Unassigned') {
            vehicleDispatchCount.set(driver.vehicle, (vehicleDispatchCount.get(driver.vehicle) || 0) + 1);
          }
        });
      }
    });
    
    const totalDispatches = Array.from(vehicleDispatchCount.values()).reduce((sum, count) => sum + count, 0);
    console.log('[Dispatched Vehicles Orders] This month:', totalDispatches, 'dispatches from', vehicleDispatchCount.size, 'unique vehicles');
    return totalDispatches;
  };

  const generateJobNumber = () => {
    const timestamp = Date.now();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const randomLetters = String.fromCharCode(65 + Math.floor(Math.random() * 26)) + 
                         String.fromCharCode(65 + Math.floor(Math.random() * 26));
    return `JOB-${randomNum}${randomLetters}`;
  };

  const generateInvoiceNumber = () => {
    const timestamp = Date.now();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const randomLetters = String.fromCharCode(65 + Math.floor(Math.random() * 26)) + 
                         String.fromCharCode(65 + Math.floor(Math.random() * 26));
    return `INV-${randomNum}${randomLetters}`;
  };

  const getTodayDate = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleOpenModal = async () => {
    console.log('[New Order Modal] Opening modal...');
    if (!user) {
      setSnackbar({ open: true, message: 'Please login to create orders', severity: 'error' });
      return;
    }
    // Generate NSLSHIP format invoice number
    const nslshipNumber = await generateNextInvoiceNo();
    console.log('[New Order Modal] Generated NSLSHIP invoice number:', nslshipNumber);
    
    // Auto-fill job number, invoice number, and date
    setFormData({
      jobNumber: generateJobNumber(),
      invoiceNumber: nslshipNumber,
      customer: '',
      pickupLocation: '',
      deliveryLocation: '',
      status: 'On Process',
      amount: '',
      paidAmount: '',
      date: getTodayDate(),
      drivers: [] as string[],
    });
    console.log('[New Order Modal] Form data initialized with invoice number:', nslshipNumber);
    setOpenModal(true);
  };

  const handleCloseModal = () => {
    setOpenModal(false);
    setSelectedFile(null);
    setFormData({
      jobNumber: '',
      invoiceNumber: '',
      customer: '',
      pickupLocation: '',
      deliveryLocation: '',
      status: '',
      amount: '',
      paidAmount: '',
      date: '',
      drivers: [] as string[],
    });
  };

  const handleCloseEditModal = () => {
    setOpenEditModal(false);
    setEditingOrder(null);
    setSelectedFile(null);
    setProgressUpdates([]);
    setNewProgressText('');
    setNewProgressLocation('');
    setFormData({
      jobNumber: '',
      invoiceNumber: '',
      customer: '',
      pickupLocation: '',
      deliveryLocation: '',
      status: '',
      amount: '',
      paidAmount: '',
      date: '',
      drivers: [] as string[],
    });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else if (file) {
      setSnackbar({ open: true, message: 'Please select a PDF file', severity: 'error' });
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSaveInvoice = async () => {
    // Validate form
    if (!formData.jobNumber || !formData.invoiceNumber || !formData.customer || 
        !formData.pickupLocation || !formData.deliveryLocation || 
        !formData.amount || !formData.date) {
      setSnackbar({ open: true, message: 'Please fill in all fields', severity: 'error' });
      return;
    }

    // Validate customer exists in database
    const customerExists = customers.some(c => c.name.toLowerCase() === formData.customer.toLowerCase());
    if (!customerExists) {
      setSnackbar({ open: true, message: 'Customer not found. Please select a valid customer from the list.', severity: 'error' });
      return;
    }

    try {
      setSaving(true);
      
      let receiptUrl = '';
      
      // Upload PDF to Firebase Storage if file is selected
      if (selectedFile) {
        try {
          const fileName = `receipts/${formData.jobNumber}_${Date.now()}.pdf`;
          const storageRef = ref(storage, fileName);

          // Get current user and auth token
          const currentUser = auth.currentUser;
          const token = currentUser ? await currentUser.getIdToken() : null;

          // Debug logging - output as separate statements for clarity
          console.log('=== UPLOAD DEBUG ===');
          console.log('User authenticated:', !!currentUser);
          console.log('User email:', currentUser?.email || 'NONE');
          console.log('Has auth token:', !!token);
          console.log('Token length:', token?.length || 0);
          console.log('File name:', fileName);
          console.log('File type:', selectedFile.type);
          console.log('File size:', selectedFile.size);
          console.log('Storage bucket:', storage.app.options.storageBucket);
          console.log('==================');

          if (!currentUser) {
            throw new Error('User not authenticated. Please login again.');
          }

          // Ensure correct contentType so rules validate as PDF
          await uploadBytes(storageRef, selectedFile, {
            contentType: selectedFile.type || 'application/pdf',
          });
          receiptUrl = await getDownloadURL(storageRef);
          
          console.log('Receipt uploaded successfully:', receiptUrl);
        } catch (uploadError) {
          console.error('Error uploading receipt:', uploadError);
          setSnackbar({ open: true, message: 'Failed to upload receipt, but order will be saved', severity: 'warning' });
        }
      }
      
      // Prepare order data with outstanding calculation
      const totalAmount = parseFloat(formData.amount) || 0;
      const paidAmount = parseFloat(formData.paidAmount) || 0;
      const outstanding = totalAmount - paidAmount;
      
      console.log('[Save Order] Starting order save process...');
      console.log('[Save Order] Form data invoice number:', formData.invoiceNumber);
      console.log('[Save Order] Assigned drivers:', formData.drivers);
      
      // Use the invoice number from form data (already in NSLSHIP format from modal opening)
      const nslshipInvoiceNo = formData.invoiceNumber;
      console.log('[Save Order] Using invoice number:', nslshipInvoiceNo);
      
      const orderData: Omit<Order, 'id'> = {
        jobNo: formData.jobNumber.startsWith('JOB-') ? formData.jobNumber : `JOB-${formData.jobNumber}`,
        invoiceNo: nslshipInvoiceNo,
        customer: formData.customer,
        pickup: formData.pickupLocation,
        delivery: formData.deliveryLocation,
        status: 'On Process',
        amount: formData.amount.startsWith('QAR') ? formData.amount : `QAR ${formData.amount}`,
        paidAmount: formData.paidAmount ? (formData.paidAmount.startsWith('QAR') ? formData.paidAmount : `QAR ${formData.paidAmount}`) : 'QAR 0',
        outstanding: outstanding > 0 ? `QAR ${outstanding.toFixed(2)}` : 'QAR 0',
        date: formData.date,
        drivers: formData.drivers || [],
          ...(receiptUrl ? { receiptUrl } : {}),
        createdAt: Timestamp.now(),
      };

      // Add to Firestore
      console.log('[Save Order] Saving order to Firestore with invoice number:', nslshipInvoiceNo);
      const newOrderRef = await addDoc(collection(db, 'orders'), orderData);
      console.log('[Save Order] Order saved with ID:', newOrderRef.id);
      
      console.log('[Save Order] Order saved, creating automatic receipt...');
      console.log('[Save Order] Receipt will use invoice number:', nslshipInvoiceNo);
      
      // Automatically create receipt for the new order
      const pickupDesc = formData.pickupLocation ? `From: ${formData.pickupLocation}` : '';
      const deliveryDesc = formData.deliveryLocation ? `To: ${formData.deliveryLocation}` : '';
      const defaultDesc = [pickupDesc, deliveryDesc].filter(Boolean).join(' / ');
      
      const autoReceiptData = {
        invoiceNo: nslshipInvoiceNo,
        invoiceDate: formData.date || new Date().toISOString().split('T')[0],
        billTo: 'DHL Global Forwarding (Qatar) LLC, \nP.O.Box: 26360, Street No.850, Building No.85\nStreet No.820, Doha - Qatar',
        shipTo: formData.customer,
        customerRefNo: '', // Leave empty for receipts created through orders
        currency: 'QAR',
        additionalInfo: '',
        shippingMethod: 'LAND FREIGHT',
        poc: '',
        items: [
          {
            id: `item-${Date.now()}`,
            quantity: '1',
            item: 'Transport',
            description: defaultDesc,
            unitPrice: totalAmount.toFixed(2),
            amount: totalAmount.toFixed(2),
          },
        ],
      };
      
      console.log('[Save Order] Auto-receipt data prepared:', {
        invoiceNo: autoReceiptData.invoiceNo,
        customer: autoReceiptData.shipTo,
        amount: totalAmount.toFixed(2)
      });
      
      // Generate the receipt PDF
      console.log('[Save Order] Generating receipt PDF...');
      const receiptPdfBlob = await generateReceiptPDF(autoReceiptData);
      console.log('[Save Order] Receipt PDF generated, blob size:', receiptPdfBlob?.size);
      
      if (receiptPdfBlob) {
        // Upload receipt PDF to storage
        const receiptFileName = `receipts/${orderData.jobNo}_${Date.now()}.pdf`;
        console.log('[Save Order] Uploading receipt PDF to storage:', receiptFileName);
        const receiptStorageRef = ref(storage, receiptFileName);
        await uploadBytes(receiptStorageRef, receiptPdfBlob);
        const autoReceiptUrl = await getDownloadURL(receiptStorageRef);
        console.log('[Save Order] Receipt PDF uploaded, URL:', autoReceiptUrl);
        
        // Save receipt data to Firestore
        const receiptDataToSave = {
          ...autoReceiptData,
          receiptUrl: autoReceiptUrl,
          orderId: newOrderRef.id,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        };
        console.log('[Save Order] Saving receipt data to Firestore...');
        const autoReceiptDocRef = await addDoc(collection(db, 'receipts'), receiptDataToSave);
        console.log('[Save Order] Receipt data saved with ID:', autoReceiptDocRef.id);
        
        // Update the order with receipt URL and receipt data ID
        console.log('[Save Order] Updating order with receipt references...');
        await updateDoc(newOrderRef, { 
          receiptUrl: autoReceiptUrl,
          receiptDataId: autoReceiptDocRef.id 
        });
        console.log('[Save Order] Order updated with receipt references');
        
        // NOTE: Do NOT create standalone invoice for orders - the order itself has the receipt attached
        // Standalone invoices are only for receipts that are NOT linked to any order
        console.log('[Save Order] Receipt is linked to order, skipping standalone invoice creation');
        
        console.log('[Save Order] ===== Receipt creation complete =====');
        console.log('[Save Order] Order ID:', newOrderRef.id);
        console.log('[Save Order] Invoice Number:', nslshipInvoiceNo);
        console.log('[Save Order] Receipt Data ID:', autoReceiptDocRef.id);
      } else {
        console.error('[Save Order] Failed to generate receipt PDF blob');
      }
      
      setSnackbar({ open: true, message: 'Order and receipt saved successfully!', severity: 'success' });
      handleCloseModal();
      
      // Reload orders
      loadOrders();
    } catch (error) {
      console.error('Error saving order:', error);
      setSnackbar({ open: true, message: 'Failed to save order', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const getFilteredOrders = () => {
    let filtered = orders;
    
    // Helper function to normalize dates for comparison (converts MM/DD/YYYY to YYYY-MM-DD)
    const normalizeDateForComparison = (dateStr: string): string => {
      if (!dateStr) return '';
      
      // If already in YYYY-MM-DD format, return as is
      if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return dateStr;
      }
      
      // If in MM/DD/YYYY format, convert to YYYY-MM-DD
      if (dateStr.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
        const parts = dateStr.split('/');
        const month = parts[0].padStart(2, '0');
        const day = parts[1].padStart(2, '0');
        const year = parts[2];
        return `${year}-${month}-${day}`;
      }
      
      return dateStr;
    };
    
    // Filter by tab (status)
    switch (activeTab) {
      case 0: // Overview - All orders
        break;
      case 1: // Completed
        filtered = filtered.filter(order => order.status === 'Completed');
        break;
      case 2: // On Process
        filtered = filtered.filter(order => order.status === 'On Process');
        break;
      default:
        break;
    }
    
    // Filter by search query (job number or invoice number)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(order => 
        order.jobNo.toLowerCase().includes(query) || 
        order.invoiceNo.toLowerCase().includes(query)
      );
    }
    
    console.log('[Order Filter] Start Date:', startDate, 'End Date:', endDate);
    console.log('[Order Filter] Total orders before date filter:', filtered.length);
    
    // Filter by date range
    if (startDate) {
      filtered = filtered.filter(order => {
        const normalizedOrderDate = normalizeDateForComparison(order.date);
        const passes = normalizedOrderDate >= startDate;
        console.log(`[Order Filter] Order ${order.jobNo}: date=${order.date} normalized=${normalizedOrderDate} >= ${startDate} = ${passes}`);
        return passes;
      });
    }
    if (endDate) {
      filtered = filtered.filter(order => {
        const normalizedOrderDate = normalizeDateForComparison(order.date);
        const passes = normalizedOrderDate <= endDate;
        console.log(`[Order Filter] Order ${order.jobNo}: date=${order.date} normalized=${normalizedOrderDate} <= ${endDate} = ${passes}`);
        return passes;
      });
    }
    
    console.log('[Order Filter] Total orders after date filter:', filtered.length);
    
    return filtered;
  };

  const filteredOrders = getFilteredOrders();

  // Helper function to normalize dates for comparison (converts MM/DD/YYYY to YYYY-MM-DD)
  const normalizeDateForComparison = (dateStr: string): string => {
    if (!dateStr) return '';
    
    // If already in YYYY-MM-DD format, return as is
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      return dateStr;
    }
    
    // If in MM/DD/YYYY format, convert to YYYY-MM-DD
    if (dateStr.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
      const parts = dateStr.split('/');
      const month = parts[0].padStart(2, '0');
      const day = parts[1].padStart(2, '0');
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
    
    return dateStr;
  };

  const getFilteredReceipts = () => {
    let ordersWithReceipts = orders.filter(order => order.receiptUrl);
    let filteredStandaloneInvoices = [...standaloneInvoices];

    console.log('[Receipt Filter] Start Date:', startDate, 'End Date:', endDate);
    console.log('[Receipt Filter] Total orders with receipts:', ordersWithReceipts.length);
    console.log('[Receipt Filter] Total standalone invoices:', filteredStandaloneInvoices.length);

    // Apply date filtering to orders with receipts
    if (startDate) {
      console.log('[Receipt Filter] Filtering orders by start date:', startDate);
      ordersWithReceipts = ordersWithReceipts.filter(order => {
        const normalizedOrderDate = normalizeDateForComparison(order.date);
        const passes = normalizedOrderDate >= startDate;
        console.log(`[Receipt Filter] Order ${order.jobNo}: date=${order.date} normalized=${normalizedOrderDate} >= ${startDate} = ${passes}`);
        return passes;
      });
    }
    if (endDate) {
      console.log('[Receipt Filter] Filtering orders by end date:', endDate);
      ordersWithReceipts = ordersWithReceipts.filter(order => {
        const normalizedOrderDate = normalizeDateForComparison(order.date);
        const passes = normalizedOrderDate <= endDate;
        console.log(`[Receipt Filter] Order ${order.jobNo}: date=${order.date} normalized=${normalizedOrderDate} <= ${endDate} = ${passes}`);
        return passes;
      });
    }

    // Apply date filtering to standalone invoices
    if (startDate) {
      console.log('[Receipt Filter] Filtering standalone invoices by start date:', startDate);
      filteredStandaloneInvoices = filteredStandaloneInvoices.filter(invoice => {
        const normalizedInvoiceDate = normalizeDateForComparison(invoice.invoiceDate);
        const passes = normalizedInvoiceDate >= startDate;
        console.log(`[Receipt Filter] Invoice ${invoice.invoiceNo}: date=${invoice.invoiceDate} normalized=${normalizedInvoiceDate} >= ${startDate} = ${passes}`);
        return passes;
      });
    }
    if (endDate) {
      console.log('[Receipt Filter] Filtering standalone invoices by end date:', endDate);
      filteredStandaloneInvoices = filteredStandaloneInvoices.filter(invoice => {
        const normalizedInvoiceDate = normalizeDateForComparison(invoice.invoiceDate);
        const passes = normalizedInvoiceDate <= endDate;
        console.log(`[Receipt Filter] Invoice ${invoice.invoiceNo}: date=${invoice.invoiceDate} normalized=${normalizedInvoiceDate} <= ${endDate} = ${passes}`);
        return passes;
      });
    }

    console.log('[Receipt Filter] Filtered orders with receipts:', ordersWithReceipts.length);
    console.log('[Receipt Filter] Filtered standalone invoices:', filteredStandaloneInvoices.length);

    return { ordersWithReceipts, filteredStandaloneInvoices };
  };

  const getFilteredQuotations = () => {
    let filtered = [...quotations];

    console.log('[Quotation Filter] Start Date:', startDate, 'End Date:', endDate);
    console.log('[Quotation Filter] Total quotations:', filtered.length);

    // Apply date filtering
    if (startDate) {
      console.log('[Quotation Filter] Filtering by start date:', startDate);
      filtered = filtered.filter(quotation => {
        const normalizedQuotationDate = normalizeDateForComparison(quotation.date);
        const passes = normalizedQuotationDate >= startDate;
        console.log(`[Quotation Filter] Quotation ${quotation.quotationNo}: date=${quotation.date} normalized=${normalizedQuotationDate} >= ${startDate} = ${passes}`);
        return passes;
      });
    }
    if (endDate) {
      console.log('[Quotation Filter] Filtering by end date:', endDate);
      filtered = filtered.filter(quotation => {
        const normalizedQuotationDate = normalizeDateForComparison(quotation.date);
        const passes = normalizedQuotationDate <= endDate;
        console.log(`[Quotation Filter] Quotation ${quotation.quotationNo}: date=${quotation.date} normalized=${normalizedQuotationDate} <= ${endDate} = ${passes}`);
        return passes;
      });
    }

    console.log('[Quotation Filter] Filtered quotations:', filtered.length);

    return filtered;
  };

  const { ordersWithReceipts, filteredStandaloneInvoices } = getFilteredReceipts();
  const filteredQuotations = getFilteredQuotations();

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  const handleUpdateOrder = async () => {
    if (!editingOrder || !editingOrder.id) {
      console.error('No order being edited');
      return;
    }

    // Validate form
    if (!formData.jobNumber || !formData.invoiceNumber || !formData.customer || 
        !formData.pickupLocation || !formData.deliveryLocation || 
        !formData.amount || !formData.date) {
      setSnackbar({ open: true, message: 'Please fill in all fields', severity: 'error' });
      return;
    }

    try {
      setSaving(true);
      
      let receiptUrl = editingOrder.receiptUrl || '';
      
      // Upload new PDF if file is selected
      if (selectedFile) {
        try {
          const fileName = `receipts/${formData.jobNumber}_${Date.now()}.pdf`;
          const storageRef = ref(storage, fileName);

          const currentUser = auth.currentUser;
          if (!currentUser) {
            throw new Error('User not authenticated');
          }

          await uploadBytes(storageRef, selectedFile, {
            contentType: selectedFile.type || 'application/pdf',
          });
          receiptUrl = await getDownloadURL(storageRef);
          
          // Delete old receipt if exists
          if (editingOrder.receiptUrl) {
            try {
              const urlParts = editingOrder.receiptUrl.split('/o/');
              if (urlParts.length > 1) {
                const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
                const oldFileRef = ref(storage, filePath);
                await deleteObject(oldFileRef);
              }
            } catch (deleteError) {
              console.error('Error deleting old receipt:', deleteError);
            }
          }
        } catch (uploadError) {
          console.error('Error uploading receipt:', uploadError);
          setSnackbar({ open: true, message: 'Failed to upload new receipt', severity: 'warning' });
        }
      }
      
      // Prepare updated order data with outstanding calculation
      const totalAmount = parseFloat(formData.amount) || 0;
      const paidAmount = parseFloat(formData.paidAmount) || 0;
      const outstanding = totalAmount - paidAmount;
      
      console.log('[Update Order] Assigned drivers:', formData.drivers);
      
      const updatedData: any = {
        jobNo: formData.jobNumber.startsWith('JOB-') ? formData.jobNumber : `JOB-${formData.jobNumber}`,
        invoiceNo: formData.invoiceNumber.startsWith('INV-') ? formData.invoiceNumber : `INV-${formData.invoiceNumber}`,
        customer: formData.customer,
        pickup: formData.pickupLocation,
        delivery: formData.deliveryLocation,
        status: formData.status,
        amount: formData.amount.startsWith('QAR') ? formData.amount : `QAR ${formData.amount}`,
        paidAmount: formData.paidAmount ? (formData.paidAmount.startsWith('QAR') ? formData.paidAmount : `QAR ${formData.paidAmount}`) : 'QAR 0',
        outstanding: outstanding > 0 ? `QAR ${outstanding.toFixed(2)}` : 'QAR 0',
        date: formData.date,
        drivers: formData.drivers || [],
        progress: progressUpdates,
      };

      if (receiptUrl) {
        updatedData.receiptUrl = receiptUrl;
      }

      // Update in Firestore
      await updateDoc(doc(db, 'orders', editingOrder.id), updatedData);
      
      // Update local state
      setOrders(orders.map(order => 
        order.id === editingOrder.id 
          ? { ...order, ...updatedData }
          : order
      ));
      
      setSnackbar({ open: true, message: 'Order updated successfully!', severity: 'success' });
      handleCloseEditModal();
    } catch (error) {
      console.error('Error updating order:', error);
      setSnackbar({ open: true, message: 'Failed to update order', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, order: Order) => {
    setAnchorEl(event.currentTarget);
    setSelectedOrder(order);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedOrder(null);
  };

  const handleQuotationMenuOpen = (event: React.MouseEvent<HTMLElement>, quotation: Quotation) => {
    setQuotationAnchorEl(event.currentTarget);
    setSelectedQuotation(quotation);
  };

  const handleQuotationMenuClose = () => {
    setQuotationAnchorEl(null);
    setSelectedQuotation(null);
  };

  const handleVoucherMenuOpen = (event: React.MouseEvent<HTMLElement>, voucher: any) => {
    setVoucherAnchorEl(event.currentTarget);
    setSelectedVoucher(voucher);
  };

  const handleVoucherMenuClose = () => {
    setVoucherAnchorEl(null);
    setSelectedVoucher(null);
  };

  const handleViewVoucher = () => {
    setVoucherAnchorEl(null);
    setOpenViewVoucherModal(true);
  };

  const handleEditVoucher = () => {
    if (selectedVoucher) {
      setVoucherFormData({
        date: selectedVoucher.date || new Date().toISOString().split('T')[0],
        voucherNo: selectedVoucher.voucherNo || '',
        payableTo: selectedVoucher.payableTo || '',
        idNumber: selectedVoucher.idNumber || '',
        truckNumber: selectedVoucher.truckNumber || '',
        invNumber: selectedVoucher.invNumber || '',
        paymentMode: selectedVoucher.paymentMode || 'CASH',
        time: selectedVoucher.time || '',
        container: selectedVoucher.container || '',
        customerName: selectedVoucher.customerName || '',
        originLocation: selectedVoucher.originLocation || 'DOHA',
        destinationLocation: selectedVoucher.destinationLocation || '',
        items: selectedVoucher.items || [{ sn: 1, description: '', customerInv: '', vhRent: '', border1: '', border2: '', border3: '', border4: '', amount: '' }],
        totalAmount: selectedVoucher.totalAmount || '',
        paidInAdvance: selectedVoucher.paidInAdvance || '',
        balance: selectedVoucher.balance || '',
        termsAndConditions: selectedVoucher.termsAndConditions || '',
      });
      setVoucherAnchorEl(null);
      setOpenEditVoucherModal(true);
    }
  };

  const handleDeleteVoucher = async () => {
    if (selectedVoucher && confirm('Are you sure you want to delete this voucher?')) {
      try {
        await deleteDoc(doc(db, 'vouchers', selectedVoucher.id));
        setSnackbar({ open: true, message: 'Voucher deleted successfully', severity: 'success' });
        loadVouchers();
      } catch (error) {
        console.error('Error deleting voucher:', error);
        setSnackbar({ open: true, message: 'Failed to delete voucher', severity: 'error' });
      }
    }
    setVoucherAnchorEl(null);
    setSelectedVoucher(null);
  };

  const handleUpdateVoucher = async () => {
    if (!selectedVoucher) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'vouchers', selectedVoucher.id), {
        ...voucherFormData,
        updatedAt: serverTimestamp(),
      });
      setSnackbar({ open: true, message: 'Voucher updated successfully', severity: 'success' });
      setOpenEditVoucherModal(false);
      setSelectedVoucher(null);
      resetVoucherForm();
      loadVouchers();
    } catch (error) {
      console.error('Error updating voucher:', error);
      setSnackbar({ open: true, message: 'Failed to update voucher', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const generateVoucherPDF = async (voucher: any) => {
    try {
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = 210;
      const left = 10;
      const right = 200;
      const width = right - left;
      let y = 10;

      // Colors matching Excel template
      const goldColor: [number, number, number] = [191, 144, 0]; // Gold/brown for headers
      const lightYellow: [number, number, number] = [255, 242, 204]; // Light yellow background
      const borderColor: [number, number, number] = [0, 0, 0]; // Black borders
      const textBlack: [number, number, number] = [0, 0, 0];

      // Helper to draw bordered cell with text clipping
      const drawCell = (x: number, yPos: number, w: number, h: number, text: string, options?: { 
        fill?: [number, number, number], 
        bold?: boolean, 
        fontSize?: number,
        align?: 'left' | 'center' | 'right',
        textColor?: [number, number, number]
      }) => {
        if (options?.fill) {
          doc.setFillColor(...options.fill);
          doc.rect(x, yPos, w, h, 'F');
        }
        doc.setDrawColor(...borderColor);
        doc.rect(x, yPos, w, h, 'S');
        doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
        doc.setFontSize(options?.fontSize || 9);
        doc.setTextColor(...(options?.textColor || textBlack));
        
        // Truncate text if it's too wide for the cell
        let displayText = String(text || '');
        const padding = 2;
        const maxWidth = w - (padding * 2); // Leave padding on each side
        
        // Set font before measuring
        doc.setFont('helvetica', options?.bold ? 'bold' : 'normal');
        doc.setFontSize(options?.fontSize || 9);
        
        let textWidth = doc.getTextWidth(displayText);
        if (textWidth > maxWidth && displayText.length > 0) {
          // Truncate character by character until it fits with ellipsis
          let truncated = displayText;
          while (doc.getTextWidth(truncated + '...') > maxWidth && truncated.length > 0) {
            truncated = truncated.slice(0, -1);
          }
          displayText = truncated.length > 0 ? truncated + '...' : '';
        }
        
        const textX = options?.align === 'center' ? x + w / 2 : options?.align === 'right' ? x + w - padding : x + padding;
        const textAlign = options?.align || 'left';
        doc.text(displayText, textX, yPos + h / 2 + 1, { align: textAlign === 'left' ? undefined : textAlign, baseline: 'middle' });
      };

      // Load and add header image
      try {
        const header = await loadImage('/receipt media/header.jpg');
        const nW = pxToMm(header.naturalWidth);
        const nH = pxToMm(header.naturalHeight);
        const maxHeaderWidth = 80;
        const scale = Math.min(1, maxHeaderWidth / nW);
        const dW = nW * scale;
        const dH = nH * scale;
        doc.addImage(header, 'JPEG', left, y, dW, dH);
        
        // Company address on the right side of header
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...textBlack);
        const addressX = left + dW + 10;
        doc.text('Building No-53-Zone-55-Street-185-Al -AZIZIYA', addressX, y + 5);
        doc.text('Tel No.+974-30881893 / 33355159', addressX, y + 10);
        doc.text('E-mail ID finance@nsltransportservice.com', addressX, y + 15);
        
        y += dH + 5;
      } catch (e) {
        console.log('Header image not loaded, using text header');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text('NEW SUPERLINE TRANSPORTATION AND SERVICE', left, y + 10);
        y += 20;
      }

      // Row 1: Date, Voucher No fields (right side)
      const fieldStartX = 95;
      const labelW = 35;
      const valueW = 60;
      const rowH = 6; // Reduced from 7 to fit more content
      
      // Date row
      drawCell(fieldStartX, y, labelW, rowH, 'Date:', { bold: true });
      drawCell(fieldStartX + labelW, y, valueW, rowH, voucher.date || '');
      y += rowH;
      
      // Voucher No row with Payable To
      drawCell(left, y, 25, rowH, 'Payable To', { bold: true });
      drawCell(left + 25, y, 60, rowH, voucher.payableTo || '');
      drawCell(fieldStartX, y, labelW, rowH, 'Voucher No.', { bold: true });
      drawCell(fieldStartX + labelW, y, valueW, rowH, voucher.voucherNo || '', { bold: true });
      y += rowH;
      
      // ID # and Payment Mode row
      drawCell(left, y, 25, rowH, 'ID #', { bold: true });
      drawCell(left + 25, y, 60, rowH, voucher.idNumber || '');
      drawCell(fieldStartX, y, labelW, rowH, 'Payment Mode', { bold: true });
      drawCell(fieldStartX + labelW, y, valueW, rowH, voucher.paymentMode || 'CASH', { bold: true });
      y += rowH;
      
      // Truck Number and TIME row
      drawCell(left, y, 45, rowH, 'Truck Number', { bold: true });
      drawCell(left + 45, y, 40, rowH, voucher.truckNumber || '');
      drawCell(fieldStartX, y, labelW, rowH, 'TIME', { bold: true });
      drawCell(fieldStartX + labelW, y, valueW, rowH, voucher.time || '');
      y += rowH;
      
      // INV NUMBER and CONT row
      drawCell(left, y, 45, rowH, 'INV NUMBER', { bold: true });
      drawCell(left + 45, y, 40, rowH, voucher.invNumber || '');
      drawCell(fieldStartX, y, labelW, rowH, 'CONT:', { bold: true });
      drawCell(fieldStartX + labelW, y, valueW, rowH, voucher.container || '');
      y += rowH;
      
      // CUSTOMER NAME row - spans full width of left section, origin/dest on right
      const customerName = voucher.customerName || '';
      const customerLabelWidth = 45;
      const customerValueWidth = fieldStartX - left - customerLabelWidth; // Width up to right section
      const customerCellPadding = 2;
      const customerMaxWidth = customerValueWidth - (customerCellPadding * 2);
      
      // Calculate how many lines the customer name needs
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const splitCustomerName = doc.splitTextToSize(customerName, customerMaxWidth);
      const customerLines = splitCustomerName.length;
      const customerRowHeight = Math.max(rowH, customerLines * 4 + 4); // 4mm per line + padding
      
      // Draw customer name label
      drawCell(left, y, customerLabelWidth, customerRowHeight, 'CUSTOMER NAME', { bold: true });
      
      // Draw customer name value cell with wrapped text
      doc.setDrawColor(...borderColor);
      doc.rect(left + customerLabelWidth, y, customerValueWidth, customerRowHeight, 'S');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...textBlack);
      doc.text(splitCustomerName, left + customerLabelWidth + customerCellPadding, y + 5);
      
      // Origin and Destination on the right section (same row)
      const originDestRowHeight = customerRowHeight;
      drawCell(fieldStartX, y, 25, originDestRowHeight, 'Origin:', { bold: true });
      drawCell(fieldStartX + 25, y, 35, originDestRowHeight, voucher.originLocation || 'DOHA');
      drawCell(fieldStartX + 60, y, 20, originDestRowHeight, 'Dest:', { bold: true });
      drawCell(fieldStartX + 80, y, 15, originDestRowHeight, voucher.destinationLocation || '');
      y += customerRowHeight + 3;

      // Cash Voucher Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...textBlack);
      doc.text('Cash Voucher', pageWidth / 2, y + 4, { align: 'center' });
      y += 10;

      // Items Table Header
      const colWidths = [12, 35, 28, 22, 18, 18, 18, 18, 21];
      const headers = ['SN', 'Description', 'Customer Inv#', 'VH-Rent', 'Border', 'Border', 'Border', 'Border', 'Amount'];
      let x = left;
      
      headers.forEach((header, i) => {
        drawCell(x, y, colWidths[i], rowH, header, { bold: true, fontSize: 8, align: 'center' });
        x += colWidths[i];
      });
      y += rowH;

      // Items Table Body - Always show 11 rows like the Excel template
      const items = voucher.items || [];
      for (let row = 0; row < 11; row++) {
        x = left;
        const item = items[row] || {};
        const rowData = [
          String(row + 1),
          item.description || '',
          item.customerInv || '',
          item.vhRent || '',
          item.border1 || '',
          item.border2 || '',
          item.border3 || '',
          item.border4 || '',
          item.amount || '0'
        ];
        rowData.forEach((val, i) => {
          drawCell(x, y, colWidths[i], rowH, val, { fontSize: 8, align: i === 0 || i === 8 ? 'center' : 'left' });
          x += colWidths[i];
        });
        y += rowH;
      }

      // Total Row
      x = left;
      const totalWidth = colWidths.slice(0, -1).reduce((a, b) => a + b, 0);
      drawCell(x, y, totalWidth, rowH, 'Total', { bold: true, align: 'center' });
      drawCell(x + totalWidth, y, colWidths[8], rowH, voucher.totalAmount || '0', { bold: true, align: 'center' });
      y += rowH + 3;

      // Bottom Section - Two columns
      const leftColWidth = 85;
      const rightColWidth = 105;
      const bottomY = y;

      // Left Column - "Total" label (light yellow background)
      drawCell(left, bottomY, leftColWidth, 28, '', { fill: lightYellow });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...textBlack);
      doc.text('Total', left + leftColWidth / 2, bottomY + 14, { align: 'center' });

      // Right Column - Total Amount, Paid In Advance, Balance
      const rightX = left + leftColWidth;
      const summaryLabelW = 45;
      const summaryValueW = 60;
      
      // Total Amount row (gold background)
      drawCell(rightX, bottomY, summaryLabelW, 9, 'Total Amount', { fill: goldColor, bold: true, textColor: [255, 255, 255] });
      drawCell(rightX + summaryLabelW, bottomY, summaryValueW, 9, voucher.totalAmount || '0', { fill: goldColor, bold: true, textColor: [255, 255, 255], align: 'right' });
      
      // Paid In Advance row
      drawCell(rightX, bottomY + 9, summaryLabelW, 9, 'Paid In Advance', { bold: true });
      drawCell(rightX + summaryLabelW, bottomY + 9, summaryValueW, 9, voucher.paidInAdvance || '', { align: 'right' });
      
      // Balance row
      drawCell(rightX, bottomY + 18, summaryLabelW, 10, 'Balance', { bold: true });
      drawCell(rightX + summaryLabelW, bottomY + 18, summaryValueW, 10, voucher.balance || '0', { align: 'right' });

      y = bottomY + 32;

      // Terms & Conditions Section (light yellow background)
      drawCell(left, y, leftColWidth, 35, '', { fill: lightYellow });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('Terms & Conditions', left + 3, y + 6);
      if (voucher.termsAndConditions) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const terms = doc.splitTextToSize(voucher.termsAndConditions, leftColWidth - 6);
        doc.text(terms, left + 3, y + 13);
      }

      // Right side empty box
      drawCell(left + leftColWidth, y, rightColWidth, 35, '');

      y += 40;

      // Signature Section
      // Left: NSL Accounts
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text('NSL Accounts', left + leftColWidth / 2, y + 5, { align: 'center' });
      
      // Right: Cash Received By
      doc.text('Cash  Received By', left + leftColWidth + rightColWidth / 2, y + 5, { align: 'center' });
      
      y += 8;
      
      // Yellow signature boxes
      doc.setFillColor(...lightYellow);
      doc.rect(left, y, leftColWidth, 12, 'F');
      doc.setDrawColor(...borderColor);
      doc.rect(left, y, leftColWidth, 12, 'S');
      
      doc.setFillColor(...lightYellow);
      doc.rect(left + leftColWidth, y, rightColWidth, 12, 'F');
      doc.rect(left + leftColWidth, y, rightColWidth, 12, 'S');

      // Save PDF
      doc.save(`Voucher-${voucher.voucherNo || 'Draft'}.pdf`);
      setSnackbar({ open: true, message: 'PDF exported successfully', severity: 'success' });
    } catch (error) {
      console.error('Error generating voucher PDF:', error);
      setSnackbar({ open: true, message: 'Failed to export PDF', severity: 'error' });
    }
  };

  const handleReceiptMenuOpen = (event: React.MouseEvent<HTMLElement>, type: 'order' | 'standalone', data: Order | StandaloneInvoice) => {
    setReceiptAnchorEl(event.currentTarget);
    setSelectedReceipt({ type, data });
  };

  const handleReceiptMenuClose = () => {
    setReceiptAnchorEl(null);
  };

  const handleOutstandingMenuOpen = (event: React.MouseEvent<HTMLElement>, customerData: {customer: string; orders: any[]}) => {
    console.log('[Outstanding Menu] Opening menu for customer:', customerData.customer);
    console.log('[Outstanding Menu] Customer has', customerData.orders.length, 'orders with outstanding');
    setOutstandingAnchorEl(event.currentTarget);
    setSelectedOutstandingCustomer(customerData);
    console.log('[Outstanding Menu] Menu anchor set, selected customer:', customerData.customer);
  };

  const handleOutstandingMenuClose = () => {
    console.log('[Outstanding Menu] Closing menu');
    setOutstandingAnchorEl(null);
    setSelectedOutstandingCustomer(null);
  };

  const handleOutstandingView = () => {
    console.log('[Outstanding View] Selected customer:', selectedOutstandingCustomer);
    if (selectedOutstandingCustomer) {
      console.log('[Outstanding View] Opening Outstanding modal for customer:', selectedOutstandingCustomer.customer);
      console.log('[Outstanding View] Number of orders:', selectedOutstandingCustomer.orders.length);
      setOpenOutstandingViewModal(true);
      console.log('[Outstanding View] Outstanding modal opened');
    } else {
      console.warn('[Outstanding View] No customer selected');
    }
    // Don't close menu yet - keep selectedOutstandingCustomer until modal is closed
  };

  const handleCloseOutstandingViewModal = () => {
    console.log('[Outstanding View] Closing Outstanding modal');
    setOpenOutstandingViewModal(false);
    // Now close the menu and clear selection
    handleOutstandingMenuClose();
  };

  const handleOutstandingUpdateAmount = () => {
    console.log('[Outstanding Update] Opening update amount modal for customer:', selectedOutstandingCustomer?.customer);
    if (selectedOutstandingCustomer) {
      setUpdatePaymentAmount('');
      setOpenOutstandingUpdateModal(true);
    }
  };

  const handleCloseOutstandingUpdateModal = () => {
    console.log('[Outstanding Update] Closing update amount modal');
    setOpenOutstandingUpdateModal(false);
    setUpdatePaymentAmount('');
    handleOutstandingMenuClose();
  };

  const handleSavePaymentUpdate = async () => {
    console.log('[Payment Update] ========== STARTING PAYMENT UPDATE ==========');
    console.log('[Payment Update] Customer:', selectedOutstandingCustomer?.customer);
    console.log('[Payment Update] Payment Amount Input:', updatePaymentAmount);

    if (!selectedOutstandingCustomer || !updatePaymentAmount) {
      console.warn('[Payment Update] Missing customer or amount');
      setSnackbar({ open: true, message: 'Please enter a payment amount', severity: 'warning' });
      return;
    }

    const paymentValue = parseFloat(updatePaymentAmount);
    console.log('[Payment Update] Parsed Payment Value:', paymentValue);
    
    if (isNaN(paymentValue) || paymentValue <= 0) {
      console.error('[Payment Update] Invalid payment value:', paymentValue);
      setSnackbar({ open: true, message: 'Please enter a valid payment amount', severity: 'error' });
      return;
    }

    try {
      setSaving(true);
      let remainingPayment = paymentValue;
      let updatedCount = 0;
      const orderJobNumbers: string[] = [];

      console.log('[Payment Update] Total outstanding orders:', selectedOutstandingCustomer.orders.length);

      // Sort orders by date (oldest first) to apply payment chronologically
      const sortedOrders = [...selectedOutstandingCustomer.orders].sort((a, b) => {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        return dateA - dateB;
      });
      console.log('[Payment Update] Orders sorted by date (oldest first)');

      // Apply payment to orders
      for (const orderData of sortedOrders) {
        if (remainingPayment <= 0) {
          console.log('[Payment Update] No remaining payment, stopping distribution');
          break;
        }

        const order = orderData.fullOrder;
        const currentOutstanding = parseFloat((order.outstanding || '0').toString().replace('QAR', '').trim());
        const currentPaid = parseFloat((order.paidAmount || '0').toString().replace('QAR', '').trim());
        const jobNum = order.jobNumber || orderData.jobNo || 'N/A';
        
        console.log(`[Payment Update] Processing order ${jobNum}`);
        console.log(`[Payment Update]   - Current Outstanding: QAR ${currentOutstanding}`);
        console.log(`[Payment Update]   - Current Paid Amount: QAR ${currentPaid}`);
        console.log(`[Payment Update]   - Remaining Payment Available: QAR ${remainingPayment}`);
        
        if (currentOutstanding <= 0 || isNaN(currentOutstanding)) {
          console.log(`[Payment Update]   - Skipping (no outstanding or invalid amount)`);
          continue;
        }

        const paymentForThisOrder = Math.min(remainingPayment, currentOutstanding);
        const newOutstanding = currentOutstanding - paymentForThisOrder;
        const newPaidAmount = currentPaid + paymentForThisOrder;

        console.log(`[Payment Update]   - Payment Applied: QAR ${paymentForThisOrder}`);
        console.log(`[Payment Update]   - New Outstanding: QAR ${newOutstanding}`);
        console.log(`[Payment Update]   - New Paid Amount: QAR ${newPaidAmount}`);

        // Update order in Firestore
        await updateDoc(doc(db, 'orders', order.id), {
          paidAmount: newPaidAmount.toString(),
          outstanding: newOutstanding.toString(),
        });
        console.log(`[Payment Update]   - ✓ Order updated in Firestore`);

        remainingPayment -= paymentForThisOrder;
        updatedCount++;
        orderJobNumbers.push(jobNum);
      }

      console.log('[Payment Update] Payment distribution complete');
      console.log('[Payment Update] Total orders updated:', updatedCount);
      console.log('[Payment Update] Orders affected:', orderJobNumbers.join(', '));

      // Create income record in the income collection for statistics
      const today = new Date().toISOString().split('T')[0];
      const incomeRecord = {
        amount: paymentValue,
        category: 'Order Payment',
        description: `Payment from ${selectedOutstandingCustomer.customer} for ${updatedCount} order(s): ${orderJobNumbers.join(', ')}`,
        date: today,
        timestamp: new Date().toISOString(),
        customerName: selectedOutstandingCustomer.customer,
        orderCount: updatedCount,
        orderJobNumbers: orderJobNumbers,
      };

      console.log('[Payment Update] Creating income record:', incomeRecord);
      const incomeDocRef = await addDoc(collection(db, 'income'), incomeRecord);
      console.log('[Payment Update] ✓ Income record created with ID:', incomeDocRef.id);

      console.log('[Payment Update] ========== PAYMENT UPDATE SUCCESSFUL ==========');
      setSnackbar({ 
        open: true, 
        message: `Successfully applied QAR ${paymentValue.toLocaleString()} to ${updatedCount} order(s)`, 
        severity: 'success' 
      });
      
      // Reload orders to refresh the outstanding tab
      console.log('[Payment Update] Reloading orders to update outstanding tab');
      await loadOrders();
      
      handleCloseOutstandingUpdateModal();
    } catch (error) {
      console.error('[Payment Update] ========== ERROR UPDATING PAYMENT ==========');
      console.error('[Payment Update] Error details:', error);
      setSnackbar({ open: true, message: 'Failed to update payment', severity: 'error' });
    } finally {
      setSaving(false);
      console.log('[Payment Update] Saving state set to false');
    }
  };

  const handleOutstandingDelete = async () => {
    if (!selectedOutstandingCustomer) {
      handleOutstandingMenuClose();
      return;
    }

    const orderCount = selectedOutstandingCustomer.orders.length;
    const customerName = selectedOutstandingCustomer.customer;
    
    if (!window.confirm(`Are you sure you want to delete all ${orderCount} outstanding order(s) for customer "${customerName}"?`)) {
      handleOutstandingMenuClose();
      return;
    }

    try {
      // Delete all orders for this customer
      const deletePromises = selectedOutstandingCustomer.orders.map(order => 
        deleteDoc(doc(db, 'orders', order.fullOrder.id))
      );
      await Promise.all(deletePromises);
      setSnackbar({ open: true, message: `Successfully deleted ${orderCount} order(s)`, severity: 'success' });
      handleOutstandingMenuClose();
    } catch (error) {
      console.error('Error deleting orders:', error);
      setSnackbar({ open: true, message: 'Failed to delete orders', severity: 'error' });
    }
  };

  const handleViewReceipt = async () => {
    if (!selectedReceipt) {
      handleReceiptMenuClose();
      return;
    }

    try {
      setSaving(true);
      console.log('[View Receipt] Starting view receipt for:', selectedReceipt);
      
      let receiptDataId: string | null = null;
      
      // Get receipt data ID based on receipt type
      if (selectedReceipt.type === 'order') {
        const order = selectedReceipt.data as Order;
        receiptDataId = (order as any).receiptDataId || null;
        console.log('[View Receipt] Order receipt data ID:', receiptDataId);
      } else {
        const invoice = selectedReceipt.data as StandaloneInvoice;
        receiptDataId = (invoice as any).receiptDataId || null;
        console.log('[View Receipt] Standalone invoice receipt data ID:', receiptDataId);
      }
      
      // Try to load saved receipt data from Firestore
      if (receiptDataId) {
        console.log('[View Receipt] Loading receipt data from Firestore ID:', receiptDataId);
        const receiptDocRef = doc(db, 'receipts', receiptDataId);
        const receiptDoc = await getDoc(receiptDocRef);
        
        if (receiptDoc.exists()) {
          const savedData = receiptDoc.data();
          console.log('[View Receipt] Loaded saved receipt data:', savedData);
          console.log('[View Receipt] Receipt data details:');
          console.log('  - invoiceDate:', savedData.invoiceDate);
          console.log('  - invoiceNo:', savedData.invoiceNo);
          console.log('  - billTo:', savedData.billTo);
          console.log('  - shipTo:', savedData.shipTo);
          console.log('  - customerRefNo:', savedData.customerRefNo);
          console.log('  - currency:', savedData.currency);
          console.log('  - additionalInfo:', savedData.additionalInfo);
          console.log('  - shippingMethod:', savedData.shippingMethod);
          console.log('  - poc:', savedData.poc);
          console.log('  - items:', savedData.items);
          
          // Create receipt data object to pass directly to PDF generator
          const loadedReceiptData = {
            invoiceDate: savedData.invoiceDate || new Date().toLocaleDateString('en-US'),
            invoiceNo: savedData.invoiceNo || '',
            billTo: savedData.billTo || '',
            shipTo: savedData.shipTo || '',
            customerRefNo: savedData.customerRefNo || '',
            currency: savedData.currency || 'QAR',
            additionalInfo: savedData.additionalInfo || '',
            shippingMethod: savedData.shippingMethod || 'LAND FREIGHT',
            poc: savedData.poc || '',
            items: savedData.items || [],
          };
          
          console.log('[View Receipt] Receipt data loaded, generating PDF...');
          console.log('[View Receipt] Loaded data to be used:', loadedReceiptData);
          
          // Set state for potential future use
          setReceiptData(loadedReceiptData);
          
          if (selectedReceipt.type === 'order') {
            setSelectedOrderForReceipt(selectedReceipt.data as Order);
          } else {
            setSelectedOrderForReceipt(null);
          }
          
          // Generate PDF directly with loaded data (don't wait for state update)
          const pdfBlob = await generateReceiptPDF(loadedReceiptData);
          if (pdfBlob) {
            const pdfUrl = URL.createObjectURL(pdfBlob);
            console.log('[View Receipt] PDF generated, opening in new tab');
            window.open(pdfUrl, '_blank');
          } else {
            console.error('[View Receipt] Failed to generate PDF blob');
            setSnackbar({ open: true, message: 'Failed to generate PDF', severity: 'error' });
          }
          return; // Exit early since we've generated the PDF
        } else {
          console.warn('[View Receipt] Receipt data not found in Firestore, falling back to default');
          // Fallback to creating default data
          await createDefaultReceiptData();
        }
      } else {
        console.warn('[View Receipt] No receipt data ID found, creating default data');
        // Fallback to creating default data
        await createDefaultReceiptData();
      }

      // Wait a tick for state to update
      await new Promise(resolve => setTimeout(resolve, 100));
      console.log('[View Receipt] Receipt data loaded, generating PDF...');

      // Generate fresh PDF with state data (fallback path)
      const pdfBlob = await generateReceiptPDF();
      if (pdfBlob) {
        const pdfUrl = URL.createObjectURL(pdfBlob);
        console.log('[View Receipt] PDF generated, opening in new tab');
        window.open(pdfUrl, '_blank');
      } else {
        console.error('[View Receipt] Failed to generate PDF blob');
        setSnackbar({ open: true, message: 'Failed to generate PDF', severity: 'error' });
      }
    } catch (error) {
      console.error('[View Receipt] Error:', error);
      setSnackbar({ open: true, message: 'Failed to view receipt', severity: 'error' });
    } finally {
      setSaving(false);
      handleReceiptMenuClose();
    }
  };
  
  // Helper function to create default receipt data when saved data is not available
  const createDefaultReceiptData = async () => {
    if (!selectedReceipt) return;
    
    console.log('[View Receipt] Creating default receipt data...');
    if (selectedReceipt.type === 'order') {
      const order = selectedReceipt.data as Order;
      setReceiptData({
        invoiceDate: order.date || new Date().toLocaleDateString('en-US'),
        invoiceNo: order.invoiceNo || '',
        billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
        shipTo: order.customer || '',
        customerRefNo: '',
        currency: 'QAR',
        additionalInfo: '',
        shippingMethod: 'LAND FREIGHT',
        poc: '',
        items: [
          {
            id: `item-${Date.now()}`,
            quantity: '1',
            item: 'Transport',
            description: `From: ${order.pickup || ''} To: ${order.delivery || ''}`,
            unitPrice: order.amount?.replace('QAR', '').trim() || '0',
            amount: order.amount?.replace('QAR', '').trim() || '0',
          },
        ],
      });
      setSelectedOrderForReceipt(order);
    } else {
      const invoice = selectedReceipt.data as StandaloneInvoice;
      setReceiptData({
        invoiceDate: invoice.invoiceDate,
        invoiceNo: invoice.invoiceNo,
        billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
        shipTo: invoice.customer,
        customerRefNo: '',
        currency: 'QAR',
        additionalInfo: '',
        shippingMethod: 'LAND FREIGHT',
        poc: '',
        items: [
          {
            id: `item-${Date.now()}`,
            quantity: '1',
            item: 'Transport',
            description: '',
            unitPrice: invoice.amount.replace('QAR', '').trim(),
            amount: invoice.amount.replace('QAR', '').trim(),
          },
        ],
      });
      setSelectedOrderForReceipt(null);
    }
  };

  const handleEditReceipt = async () => {
    if (!selectedReceipt) {
      handleReceiptMenuClose();
      return;
    }
    
    try {
      console.log('[Edit Receipt] Starting edit for:', selectedReceipt);
      
      let receiptDataId: string | null = null;
      
      if (selectedReceipt.type === 'order') {
        const order = selectedReceipt.data as Order;
        receiptDataId = order.receiptDataId || null;
        console.log('[Edit Receipt] Order receipt data ID:', receiptDataId);
        setSelectedOrderForReceipt(order);
      } else {
        const invoice = selectedReceipt.data as StandaloneInvoice;
        receiptDataId = invoice.receiptDataId || null;
        console.log('[Edit Receipt] Invoice receipt data ID:', receiptDataId);
        setSelectedOrderForReceipt(null);
      }
      
      // Try to load saved receipt data from Firestore
      if (receiptDataId) {
        console.log('[Edit Receipt] Loading receipt data from Firestore ID:', receiptDataId);
        const receiptDocRef = doc(db, 'receipts', receiptDataId);
        const receiptDoc = await getDoc(receiptDocRef);
        
        if (receiptDoc.exists()) {
          const savedData = receiptDoc.data();
          console.log('[Edit Receipt] Loaded saved receipt data:', savedData);
          
          setReceiptData({
            invoiceDate: savedData.invoiceDate || new Date().toLocaleDateString('en-US'),
            invoiceNo: savedData.invoiceNo || '',
            billTo: savedData.billTo || '',
            shipTo: savedData.shipTo || '',
            customerRefNo: savedData.customerRefNo || '',
            currency: savedData.currency || 'QAR',
            additionalInfo: savedData.additionalInfo || '',
            shippingMethod: savedData.shippingMethod || 'LAND FREIGHT',
            poc: savedData.poc || '',
            items: savedData.items || [],
          });
        } else {
          console.warn('[Edit Receipt] Receipt data not found, using defaults');
          createDefaultReceiptDataForEdit();
        }
      } else {
        console.warn('[Edit Receipt] No receipt data ID, using defaults');
        createDefaultReceiptDataForEdit();
      }
      
      setOpenReceiptModal(true);
    } catch (error) {
      console.error('[Edit Receipt] Error loading receipt data:', error);
      createDefaultReceiptDataForEdit();
      setOpenReceiptModal(true);
    } finally {
      handleReceiptMenuClose();
    }
  };
  
  const createDefaultReceiptDataForEdit = () => {
    if (!selectedReceipt) return;
    
    if (selectedReceipt.type === 'order') {
      const order = selectedReceipt.data as Order;
      setReceiptData({
        invoiceDate: order.date || new Date().toLocaleDateString('en-US'),
        invoiceNo: order.invoiceNo || '',
        billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
        shipTo: order.customer || '',
        customerRefNo: '',
        currency: 'QAR',
        additionalInfo: '',
        shippingMethod: 'LAND FREIGHT',
        poc: '',
        items: [
          {
            id: `item-${Date.now()}`,
            quantity: '1',
            item: 'Transport',
            description: `From: ${order.pickup || ''} To: ${order.delivery || ''}`,
            unitPrice: order.amount?.replace('QAR', '').trim() || '0',
            amount: order.amount?.replace('QAR', '').trim() || '0',
          },
        ],
      });
    } else {
      const invoice = selectedReceipt.data as StandaloneInvoice;
      setReceiptData({
        invoiceDate: invoice.invoiceDate,
        invoiceNo: invoice.invoiceNo,
        billTo: 'DHL Global Forwarding Qatar W.L.L.\nTransworld Tower 1, Al Muftah Street,\nCorner Sheraouh, Old Salata,\nBehind National Museum of Qatar 12th Floor.\nDoha, Qatar',
        shipTo: invoice.customer,
        customerRefNo: '',
        currency: 'QAR',
        additionalInfo: '',
        shippingMethod: 'LAND FREIGHT',
        poc: '',
        items: [
          {
            id: `item-${Date.now()}`,
            quantity: '1',
            item: 'Transport',
            description: '',
            unitPrice: invoice.amount.replace('QAR', '').trim(),
            amount: invoice.amount.replace('QAR', '').trim(),
          },
        ],
      });
    }
  };

  const handleDeleteReceipt = async () => {
    if (!selectedReceipt) return;
    
    try {
      setSaving(true);
      console.log('[Delete Receipt] Deleting receipt:', selectedReceipt);
      
      if (selectedReceipt.type === 'standalone') {
        // Delete standalone invoice
        const invoice = selectedReceipt.data as StandaloneInvoice;
        if (invoice.id) {
          // Delete file from Firebase Storage if it exists
          if (invoice.receiptUrl) {
            try {
              const urlParts = invoice.receiptUrl.split('/o/');
              if (urlParts.length > 1) {
                const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
                const fileRef = ref(storage, filePath);
                await deleteObject(fileRef);
                console.log('[Delete Receipt] File deleted from Storage:', filePath);
              }
            } catch (storageError) {
              console.error('[Delete Receipt] Error deleting file from Storage:', storageError);
              // Continue with deletion even if file deletion fails
            }
          }
          
          // Delete receipt data from receipts collection if it exists
          const receiptDataId = (invoice as any).receiptDataId;
          if (receiptDataId) {
            try {
              await deleteDoc(doc(db, 'receipts', receiptDataId));
              console.log('[Delete Receipt] Receipt data deleted from receipts collection:', receiptDataId);
            } catch (receiptError) {
              console.error('[Delete Receipt] Error deleting from receipts collection:', receiptError);
            }
          }
          
          // Delete the standalone invoice document
          await deleteDoc(doc(db, 'standaloneInvoices', invoice.id));
          setStandaloneInvoices(prev => prev.filter(inv => inv.id !== invoice.id));
          console.log('[Delete Receipt] Standalone invoice deleted');
        }
      } else {
        // Delete receipt from order
        const order = selectedReceipt.data as Order;
        if (order.id) {
          // Delete file from Firebase Storage if it exists
          if (order.receiptUrl) {
            try {
              const urlParts = order.receiptUrl.split('/o/');
              if (urlParts.length > 1) {
                const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
                const fileRef = ref(storage, filePath);
                await deleteObject(fileRef);
                console.log('[Delete Receipt] File deleted from Storage:', filePath);
              }
            } catch (storageError) {
              console.error('[Delete Receipt] Error deleting file from Storage:', storageError);
              // Continue with deletion even if file deletion fails
            }
          }
          
          // Delete receipt data from receipts collection if it exists
          const receiptDataId = (order as any).receiptDataId;
          if (receiptDataId) {
            try {
              await deleteDoc(doc(db, 'receipts', receiptDataId));
              console.log('[Delete Receipt] Receipt data deleted from receipts collection:', receiptDataId);
            } catch (receiptError) {
              console.error('[Delete Receipt] Error deleting from receipts collection:', receiptError);
            }
          }
          
          // Update order to remove receipt reference
          await updateDoc(doc(db, 'orders', order.id), { receiptUrl: null, receiptDataId: null });
          setOrders(prev => prev.map(o => 
            o.id === order.id ? { ...o, receiptUrl: undefined, receiptDataId: undefined } : o
          ));
          console.log('[Delete Receipt] Receipt removed from order');
        }
      }
      
      setSnackbar({ open: true, message: 'Receipt deleted successfully', severity: 'success' });
    } catch (error) {
      console.error('[Delete Receipt] Error:', error);
      setSnackbar({ open: true, message: 'Failed to delete receipt', severity: 'error' });
    } finally {
      setSaving(false);
      handleReceiptMenuClose();
    }
  };

  const handleViewQuotation = () => {
    console.log('handleViewQuotation called');
    console.log('selectedQuotation:', selectedQuotation);
    
    if (!selectedQuotation) {
      console.error('No quotation selected');
      setSnackbar({
        open: true,
        message: 'No quotation selected',
        severity: 'error'
      });
      handleQuotationMenuClose();
      return;
    }
    
    console.log('Opening view quotation modal');
    setOpenViewQuotationModal(true);
    setQuotationAnchorEl(null); // Close menu but keep selectedQuotation
  };

  const handleEditQuotation = () => {
    console.log('handleEditQuotation called');
    console.log('selectedQuotation:', selectedQuotation);
    
    if (!selectedQuotation) {
      console.error('No quotation selected');
      setSnackbar({
        open: true,
        message: 'No quotation selected',
        severity: 'error'
      });
      handleQuotationMenuClose();
      return;
    }
    
    // Populate quotation data for editing
    setQuotationData({
      date: selectedQuotation.date || new Date().toLocaleDateString(),
      quotationNo: selectedQuotation.quotationNo || '',
      validity: selectedQuotation.validity || '',
      locations: selectedQuotation.locations || [{ location: '', truckType: '', commodity: '', unitRate: '' }],
      descriptions: selectedQuotation.descriptions || [{ description: '', truckType: '', unit: '', qty: '', netTotal: '' }],
      termsAndConditions: selectedQuotation.termsAndConditions || '',
    });
    
    console.log('Opening edit quotation modal');
    setOpenQuotationModal(true);
    setQuotationAnchorEl(null); // Close menu but keep selectedQuotation
  };

  const handleDeleteQuotation = async () => {
    if (!selectedQuotation || !selectedQuotation.id) {
      handleQuotationMenuClose();
      return;
    }

    try {
      // Delete quotation PDF from Firebase Storage if it exists
      // Quotation files are stored as: quotations/quotation_<quotationNo>_<timestamp>.pdf
      try {
        // Try to delete any associated quotation file
        const quotationFileName = `quotations/quotation_${selectedQuotation.quotationNo}.pdf`;
        const fileRef = ref(storage, quotationFileName);
        await deleteObject(fileRef);
        console.log('[Delete Quotation] File deleted from Storage:', quotationFileName);
      } catch (storageError: any) {
        // File might not exist or have different naming, continue with deletion
        if (storageError.code !== 'storage/object-not-found') {
          console.error('[Delete Quotation] Error deleting file from Storage:', storageError);
        }
      }

      await deleteDoc(doc(db, 'quotations', selectedQuotation.id));
      setQuotations(quotations.filter(q => q.id !== selectedQuotation.id));
      setSnackbar({
        open: true,
        message: 'Quotation deleted successfully',
        severity: 'success'
      });
    } catch (error) {
      console.error('Error deleting quotation:', error);
      setSnackbar({
        open: true,
        message: 'Failed to delete quotation',
        severity: 'error'
      });
    }

    handleQuotationMenuClose();
  };

  const handleOpenLinkQuotation = () => {
    setOpenLinkQuotationModal(true);
    setSelectedOrderForLink('');
    setQuotationAnchorEl(null); // Close the menu without clearing selectedQuotation
  };

  const handleLinkQuotation = async () => {
    console.log('handleLinkQuotation called');
    console.log('selectedQuotation:', selectedQuotation);
    console.log('selectedOrderForLink:', selectedOrderForLink);
    
    if (!selectedQuotation || !selectedQuotation.id || !selectedOrderForLink) {
      console.log('Validation failed:', {
        hasQuotation: !!selectedQuotation,
        hasQuotationId: !!selectedQuotation?.id,
        hasOrderForLink: !!selectedOrderForLink,
        selectedOrderForLink
      });
      setSnackbar({
        open: true,
        message: 'Please select an order to link',
        severity: 'warning'
      });
      return;
    }

    try {
      setSaving(true);

      // Update quotation with linked order ID
      await updateDoc(doc(db, 'quotations', selectedQuotation.id), {
        linkedOrderId: selectedOrderForLink
      });

      // Update order with linked quotation ID
      await updateDoc(doc(db, 'orders', selectedOrderForLink), {
        linkedQuotationId: selectedQuotation.id
      });

      // Update local state
      setQuotations(quotations.map(q => 
        q.id === selectedQuotation.id ? { ...q, linkedOrderId: selectedOrderForLink } : q
      ));
      setOrders(orders.map(o => 
        o.id === selectedOrderForLink ? { ...o, linkedQuotationId: selectedQuotation.id } : o
      ));

      setSnackbar({
        open: true,
        message: 'Quotation linked to order successfully',
        severity: 'success'
      });

      setOpenLinkQuotationModal(false);
      setSelectedOrderForLink('');
      setSelectedQuotation(null); // Clear after successful link
    } catch (error) {
      console.error('Error linking quotation:', error);
      setSnackbar({
        open: true,
        message: 'Failed to link quotation',
        severity: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleView = (order?: Order) => {
    const orderToView = order || selectedOrder;
    if (orderToView) {
      setViewOrder(orderToView);
      setOpenViewModal(true);
    }
    handleMenuClose();
  };

  const getCustomerDetails = (customerName: string) => {
    const customer = customers.find(c => c.name.toLowerCase() === customerName.toLowerCase());
    const customerOrders = orders.filter(o => o.customer.toLowerCase() === customerName.toLowerCase());
    return {
      customer,
      totalOrders: customerOrders.length,
      totalSpent: customerOrders.reduce((sum, order) => {
        const amount = parseFloat(order.amount.replace('QAR', '').trim());
        return sum + (isNaN(amount) ? 0 : amount);
      }, 0)
    };
  };

  const getDriverDetails = (driverName: string) => {
    const driver = drivers.find(d => d.name === driverName);
    return driver || null;
  };

  const getVehicleDetails = (vehiclePlate: string) => {
    const vehicle = vehicles.find(v => v.plateNumber === vehiclePlate);
    return vehicle || null;
  };

  const exportToPDF = async () => {
    if (!viewOrder) return;

    try {
      // Import jsPDF and autoTable together
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      
      // Create document
      const doc = new jsPDF();
      const { customer, totalOrders } = getCustomerDetails(viewOrder.customer);
      const driversInfo = viewOrder.drivers?.map(driverName => getDriverDetails(driverName)).filter(d => d !== null) || [];
      
      // Colors
      const primaryColor: [number, number, number] = [63, 81, 181];
      const darkColor: [number, number, number] = [30, 41, 59];
      const lightBg: [number, number, number] = [239, 246, 255];
      
      // Add header image (full width)
      try {
        const img = new Image();
        img.src = '/logo.png';
        await new Promise((resolve) => {
          img.onload = () => {
            // Use the image as full-width header banner
            const imgWidth = 180; // Full width with margins
            const imgHeight = 35; // Maintain reasonable height
            const xPos = 15; // Left margin
            doc.addImage(img, 'PNG', xPos, 10, imgWidth, imgHeight);
            resolve(true);
          };
          img.onerror = () => resolve(false);
        });
      } catch (error) {
        console.log('Header image not loaded');
      }
      
      // Job Details Title
      doc.setFillColor(...darkColor);
      doc.rect(0, 52, 210, 12, 'F');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text('JOB DETAILS', 105, 60, { align: 'center' });
      
      let yPos = 70;
      
      // Job Information Section - Left Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('JOB INFORMATION', 15, yPos);
      
      yPos += 6;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Job No.', 15, yPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.jobNo, 15, yPos + 4);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Invoice No.', 15, yPos + 11);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.invoiceNo, 15, yPos + 15);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Date', 15, yPos + 22);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.date, 15, yPos + 26);
      
      // Customer Details Section - Right Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('CUSTOMER DETAILS', 110, 70);
      
      let customerYPos = 76;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Name', 110, customerYPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.customer, 110, customerYPos + 4);
      
      if (customer?.email) {
        doc.setTextColor(100, 100, 100);
        doc.setFont('helvetica', 'normal');
        doc.text('Email', 110, customerYPos + 11);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        doc.text(customer.email, 110, customerYPos + 15);
        customerYPos += 11;
      }
      
      if (customer?.phone) {
        doc.setTextColor(100, 100, 100);
        doc.setFont('helvetica', 'normal');
        doc.text('Phone', 110, customerYPos + 11);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        doc.text(customer.phone, 110, customerYPos + 15);
      }
      
      // Divider line
      yPos = 105;
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(15, yPos, 195, yPos);
      
      yPos += 7;
      
      // Location Details - Side by side
      doc.setFontSize(10);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('PICKUP LOCATION', 15, yPos);
      
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      const pickupLines = doc.splitTextToSize(viewOrder.pickup, 80);
      doc.text(pickupLines, 15, yPos + 5);
      
      doc.setFontSize(10);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('DELIVERY LOCATION', 110, yPos);
      
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      const deliveryLines = doc.splitTextToSize(viewOrder.delivery, 80);
      doc.text(deliveryLines, 110, yPos + 5);
      
      // Divider line
      yPos += 18;
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(15, yPos, 195, yPos);
      
      yPos += 7;
      
      // Drivers Details (if available)
      if (driversInfo.length > 0) {
        doc.setFontSize(10);
        doc.setTextColor(...primaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text(`ASSIGNED DRIVERS (${driversInfo.length})`, 15, yPos);
        
        yPos += 5;
        doc.setFontSize(8);
        
        driversInfo.forEach((driver, index) => {
          if (driver) {
            // Driver name
            doc.setTextColor(100, 100, 100);
            doc.setFont('helvetica', 'normal');
            doc.text(`Driver ${index + 1}:`, 15, yPos);
            doc.setTextColor(0, 0, 0);
            doc.setFont('helvetica', 'bold');
            doc.text(driver.name, 35, yPos);
            
            // Driver phone
            doc.setTextColor(100, 100, 100);
            doc.setFont('helvetica', 'normal');
            doc.text('Phone:', 15, yPos + 4);
            doc.setTextColor(0, 0, 0);
            doc.setFont('helvetica', 'normal');
            doc.text(driver.phone, 35, yPos + 4);
            
            // Driver vehicle
            if (driver.vehicle) {
              doc.setTextColor(100, 100, 100);
              doc.setFont('helvetica', 'normal');
              doc.text('Vehicle:', 15, yPos + 8);
              doc.setTextColor(0, 0, 0);
              doc.setFont('helvetica', 'bold');
              doc.text(driver.vehicle, 35, yPos + 8);
            }
            
            yPos += 13;
          }
        });
        
        yPos += 36;
        
        // Divider line after driver/vehicle
        doc.setDrawColor(220, 220, 220);
        doc.setLineWidth(0.5);
        doc.line(15, yPos, 195, yPos);
        
        yPos += 7;
      }
      
      // Status and Amount - Clean layout
      doc.setFontSize(10);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('JOB STATUS', 15, yPos);
      
      doc.setFontSize(12);
      const statusColor: [number, number, number] = viewOrder.status === 'Completed' ? [16, 185, 129] : [33, 150, 243];
      doc.setTextColor(...statusColor);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.status, 15, yPos + 7);
      
      // Total Amount - Right aligned
      doc.setFontSize(10);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('TOTAL AMOUNT', 110, yPos);
      
      doc.setFontSize(18);
      doc.setTextColor(...darkColor);
      doc.setFont('helvetica', 'bold');
      doc.text(viewOrder.amount, 110, yPos + 8);
      
      yPos += 20;
      
      // Progress Updates
      if (viewOrder.progress && viewOrder.progress.length > 0) {
        doc.setFontSize(13);
        doc.setTextColor(...primaryColor);
        doc.setFont('helvetica', 'bold');
        doc.text('PROGRESS UPDATES', 15, yPos);
        
        yPos += 10;
        
        const progressData = viewOrder.progress.map((p, index) => [
          `Update ${index + 1}`,
          p.timestamp,
          p.description,
          p.location
        ]);
        
        autoTable(doc, {
          startY: yPos,
          head: [['#', 'Time', 'Description', 'Location']],
          body: progressData,
          theme: 'grid',
          headStyles: {
            fillColor: primaryColor,
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 10
          },
          bodyStyles: {
            fontSize: 9,
            textColor: [0, 0, 0]
          },
          alternateRowStyles: {
            fillColor: [249, 250, 251]
          },
          columnStyles: {
            0: { cellWidth: 22 },
            1: { cellWidth: 42 },
            2: { cellWidth: 68 },
            3: { cellWidth: 48 }
          },
          margin: { left: 15, right: 15 }
        });
      }
      
      // Save PDF
      doc.save(`${viewOrder.jobNo}_JobDetails.pdf`);
      setSnackbar({ open: true, message: 'PDF exported successfully!', severity: 'success' });
    } catch (error) {
      console.error('Error exporting PDF:', error);
      setSnackbar({ open: true, message: 'Failed to export PDF', severity: 'error' });
    }
  };

  const handleCloseViewModal = () => {
    setOpenViewModal(false);
    setViewOrder(null);
  };

  const handleEdit = (order?: Order) => {
    const orderToEdit = order || selectedOrder;
    if (orderToEdit) {
      setEditingOrder(orderToEdit);
      console.log('[Edit Order] Loading drivers:', orderToEdit.drivers);
      // Populate form with selected order data
      setFormData({
        jobNumber: orderToEdit.jobNo,
        invoiceNumber: orderToEdit.invoiceNo,
        customer: orderToEdit.customer,
        pickupLocation: orderToEdit.pickup,
        deliveryLocation: orderToEdit.delivery,
        status: orderToEdit.status,
        amount: orderToEdit.amount.replace('QAR ', ''),
        paidAmount: orderToEdit.paidAmount ? orderToEdit.paidAmount.replace('QAR ', '') : '',
        date: orderToEdit.date,
        drivers: orderToEdit.drivers || [],
      });
      // Load existing progress updates
      setProgressUpdates(orderToEdit.progress || []);
      setOpenEditModal(true);
    }
    handleMenuClose();
  };

  const handleOpenPaymentModal = () => {
    console.log('=== Opening Payment Modal ===');
    console.log('selectedOrder:', selectedOrder);
    if (selectedOrder) {
      console.log('Order amount:', selectedOrder.amount);
      console.log('Order outstanding:', selectedOrder.outstanding);
      console.log('Order paidAmount:', selectedOrder.paidAmount);
      const currentPaid = selectedOrder.paidAmount ? parseFloat(selectedOrder.paidAmount.replace('QAR', '').trim()) : 0;
      console.log('Parsed currentPaid:', currentPaid);
      setPaymentAmount(''); // Start with empty field
      setOpenPaymentModal(true);
      console.log('Modal opened, paymentAmount cleared for new input');
      // Close menu AFTER setting modal state
      setAnchorEl(null);
    } else {
      console.log('No selectedOrder available');
    }
  };

  const handleUpdatePayment = async () => {
    console.log('=== Update Payment Called ===');
    console.log('selectedOrder:', selectedOrder);
    console.log('paymentAmount:', paymentAmount);
    
    if (!selectedOrder || !selectedOrder.id) {
      console.log('No selectedOrder or order ID');
      return;
    }

    const paymentToAdd = parseFloat(paymentAmount) || 0;
    const totalAmount = parseFloat(selectedOrder.amount.replace('QAR', '').trim()) || 0;
    const previousPaidAmount = selectedOrder.paidAmount ? parseFloat(selectedOrder.paidAmount.replace('QAR', '').trim()) : 0;
    
    console.log('Payment to ADD:', paymentToAdd);
    console.log('Total order amount:', totalAmount);
    console.log('Previous paid amount:', previousPaidAmount);
    
    if (paymentToAdd <= 0) {
      console.log('Payment validation failed - must be greater than 0');
      setSnackbar({ 
        open: true, 
        message: 'Payment amount must be greater than 0', 
        severity: 'error' 
      });
      return;
    }

    // Calculate new total paid by ADDING the payment
    const newTotalPaid = previousPaidAmount + paymentToAdd;
    console.log('New total paid (carry forward):', newTotalPaid);
    
    if (newTotalPaid > totalAmount) {
      console.log('Payment validation failed - exceeds total amount');
      setSnackbar({ 
        open: true, 
        message: `Payment of QAR ${paymentToAdd.toFixed(2)} would exceed total amount. Maximum you can pay is QAR ${(totalAmount - previousPaidAmount).toFixed(2)}`, 
        severity: 'error' 
      });
      return;
    }

    try {
      setSaving(true);
      
      const outstanding = totalAmount - newTotalPaid;
      
      console.log('Calculated outstanding:', outstanding);
      console.log('Payment received (this transaction):', paymentToAdd);
      
      const updatedData = {
        paidAmount: `QAR ${newTotalPaid.toFixed(2)}`,
        outstanding: `QAR ${outstanding.toFixed(2)}`
      };

      console.log('Updating order in Firestore with:', updatedData);
      // Update order in Firestore
      await updateDoc(doc(db, 'orders', selectedOrder.id), updatedData);
      console.log('Order updated successfully in Firestore');
      
      // Add payment to income collection
      const paymentDate = new Date().toISOString().split('T')[0];
      const incomeData = {
        amount: paymentToAdd,
        category: 'Order Payment',
        description: `Payment received for Order ${selectedOrder.jobNo} - ${selectedOrder.customer}`,
        date: paymentDate,
        orderId: selectedOrder.id,
        orderDate: selectedOrder.date,
        createdAt: Timestamp.now(),
      };
      console.log('Adding income to Firestore:', incomeData);
      const incomeRef = await addDoc(collection(db, 'income'), incomeData);
      console.log('Income added successfully with ID:', incomeRef.id);
      
      // Update local state
      setOrders(orders.map(order => 
        order.id === selectedOrder.id 
          ? { ...order, ...updatedData }
          : order
      ));
      
      setSnackbar({ 
        open: true, 
        message: `Payment of QAR ${paymentToAdd.toFixed(2)} added successfully! Total paid: QAR ${newTotalPaid.toFixed(2)}`, 
        severity: 'success' 
      });
      setOpenPaymentModal(false);
      setPaymentAmount('');
      setSelectedOrder(null);
    } catch (error) {
      console.error('Error updating payment:', error);
      console.error('Error details:', error);
      setSnackbar({ 
        open: true, 
        message: 'Failed to update payment', 
        severity: 'error' 
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddProgress = () => {
    if (!newProgressText.trim()) {
      setSnackbar({ open: true, message: 'Please enter progress description', severity: 'error' });
      return;
    }

    if (!newProgressLocation.trim()) {
      setSnackbar({ open: true, message: 'Please enter location', severity: 'error' });
      return;
    }

    const newProgress: ProgressUpdate = {
      id: `progress-${Date.now()}`,
      description: newProgressText,
      location: newProgressLocation,
      timestamp: new Date().toLocaleString(),
      updatedAt: Timestamp.now(),
    };

    setProgressUpdates([...progressUpdates, newProgress]);
    setNewProgressText('');
    setNewProgressLocation('');
    setSnackbar({ open: true, message: 'Progress added', severity: 'success' });
  };

  const handleDeleteProgress = (progressId: string) => {
    setProgressUpdates(progressUpdates.filter(p => p.id !== progressId));
    setSnackbar({ open: true, message: 'Progress removed', severity: 'success' });
  };

  const handleComplete = async () => {
    if (!selectedOrder || !selectedOrder.id) {
      handleMenuClose();
      return;
    }

    try {
      const completionDate = new Date().toISOString().split('T')[0]; // Today's date in YYYY-MM-DD format
      
      // Check outstanding amount for logging
      const outstanding = selectedOrder.outstanding 
        ? parseFloat(selectedOrder.outstanding.replace('QAR', '').trim()) 
        : parseFloat(selectedOrder.amount.replace('QAR', '').trim());
      
      console.log(`[Complete Order] Order ${selectedOrder.jobNo} completed with outstanding: QAR ${outstanding}`);
      
      // Update order status in Firestore - keep outstanding amount if exists
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        status: 'Completed',
        completedAt: Timestamp.now(),
      });
      
      // Add only the PAID amount to income collection (not the full amount if there's outstanding)
      const totalAmount = parseFloat(selectedOrder.amount.replace('QAR', '').trim());
      const paidAmount = selectedOrder.paidAmount 
        ? parseFloat(selectedOrder.paidAmount.replace('QAR', '').trim()) 
        : 0;
      
      // Only add income if there's actually a paid amount
      if (!isNaN(paidAmount) && paidAmount > 0) {
        console.log(`[Complete Order] Adding income: Paid amount QAR ${paidAmount} (Total: QAR ${totalAmount}, Outstanding: QAR ${outstanding})`);
        await addDoc(collection(db, 'income'), {
          amount: paidAmount, // Only record what was actually paid
          category: 'Order Revenue',
          description: `Order ${selectedOrder.jobNo} - ${selectedOrder.customer}${outstanding > 0 ? ` (Outstanding: QAR ${outstanding.toFixed(2)})` : ''}`,
          date: completionDate, // Use today's date for "Today In"
          orderId: selectedOrder.id,
          orderDate: selectedOrder.date, // Keep original order date for reference
          createdAt: Timestamp.now(),
        });
      } else if (outstanding > 0) {
        console.log(`[Complete Order] No income added - order has outstanding balance of QAR ${outstanding} with no payment yet`);
      }
      
      // Update drivers' total trips if drivers are assigned
      if (selectedOrder.drivers && selectedOrder.drivers.length > 0) {
        for (const driverName of selectedOrder.drivers) {
          const driver = getDriverDetails(driverName);
          if (driver && driver.id) {
            const driverRef = doc(db, 'drivers', driver.id);
            await updateDoc(driverRef, {
              trips: (driver.trips || 0) + 1
            });
          }
        }
        
        // Reload drivers to reflect updated trips count
        await loadDrivers();
      }
      
      // Update local state
      setOrders(orders.map(order => 
        order.id === selectedOrder.id 
          ? { ...order, status: 'Completed' }
          : order
      ));
      
      setSnackbar({ 
        open: true, 
        message: `Order ${selectedOrder.jobNo} marked as completed`, 
        severity: 'success' 
      });
    } catch (error) {
      console.error('Error completing order:', error);
      setSnackbar({ 
        open: true, 
        message: 'Failed to update order status', 
        severity: 'error' 
      });
    }
    
    handleMenuClose();
  };

  const handleDelete = async () => {
    if (!selectedOrder || !selectedOrder.id) {
      handleMenuClose();
      return;
    }

    try {
      // Delete receipt from Storage if it exists
      if (selectedOrder.receiptUrl) {
        try {
          // Extract file path from URL
          const urlParts = selectedOrder.receiptUrl.split('/o/');
          if (urlParts.length > 1) {
            const filePath = decodeURIComponent(urlParts[1].split('?')[0]);
            const fileRef = ref(storage, filePath);
            await deleteObject(fileRef);
            console.log('Receipt deleted from Storage:', filePath);
          }
        } catch (storageError) {
          console.error('Error deleting receipt from Storage:', storageError);
          // Continue with order deletion even if receipt deletion fails
        }
      }

      // Delete order from Firestore
      await deleteDoc(doc(db, 'orders', selectedOrder.id));
      
      // Update local state
      setOrders(orders.filter(order => order.id !== selectedOrder.id));
      
      setSnackbar({ 
        open: true, 
        message: `Order ${selectedOrder.jobNo} deleted successfully`, 
        severity: 'success' 
      });
    } catch (error) {
      console.error('Error deleting order:', error);
      setSnackbar({ 
        open: true, 
        message: 'Failed to delete order', 
        severity: 'error' 
      });
    }
    
    handleMenuClose();
  };

  const handleCreateQuotation = async () => {
    try {
      setSaving(true);
      console.log('[Quotation] Starting quotation save process');
      console.log('[Quotation] Is Editing:', selectedQuotation !== null);
      console.log('[Quotation] Form Data:', quotationData);

      // Validate required fields
      if (!quotationData.quotationNo || !quotationData.validity) {
        console.log('[Quotation] Validation failed - missing quotationNo or validity');
        setSnackbar({
          open: true,
          message: 'Please fill in Quotation Number and Validity',
          severity: 'warning'
        });
        setSaving(false);
        return;
      }

      // Check if editing existing quotation or creating new
      const isEditing = selectedQuotation !== null;

      if (isEditing && selectedQuotation && selectedQuotation.id) {
        // Update existing quotation
        console.log('[Quotation] Updating quotation:', selectedQuotation.id);
        
        // Prepare updated quotation data
        const updatedQuotation = {
          ...quotationData,
          updatedAt: Timestamp.now(),
        };

        // Update in Firestore
        const quotationRef = doc(db, 'quotations', selectedQuotation.id);
        await updateDoc(quotationRef, updatedQuotation);
        console.log('[Quotation] Quotation updated successfully with ID:', selectedQuotation.id);

        // Update local state
        setQuotations(quotations.map(q => 
          q.id === selectedQuotation.id 
            ? { id: selectedQuotation.id, ...updatedQuotation }
            : q
        ));

        setSnackbar({
          open: true,
          message: 'Quotation updated successfully',
          severity: 'success'
        });

      } else {
        // Create new quotation
        console.log('[Quotation] Creating new quotation');
        
        // Prepare quotation data for Firestore
        const newQuotation = {
          ...quotationData,
          createdAt: Timestamp.now(),
        };

        // Save to Firestore
        const docRef = await addDoc(collection(db, 'quotations'), newQuotation);
        console.log('[Quotation] Quotation created successfully with ID:', docRef.id);

        // Update local state
        setQuotations([{ id: docRef.id, ...newQuotation }, ...quotations]);

        setSnackbar({
          open: true,
          message: 'Quotation created successfully',
          severity: 'success'
        });

        console.log('[Quotation] Switching to Quotation tab (index 4)');
        setActiveTab(5); // Switch to Quotation tab only for new quotations
      }

      // Reset form and close modal
      console.log('[Quotation] Resetting form and closing modal');
      setQuotationData({
        date: new Date().toLocaleDateString(),
        quotationNo: '',
        validity: '',
        locations: [{ location: '', truckType: '', commodity: '', unitRate: '' }],
        descriptions: [{ description: '', truckType: '', unit: '', qty: '', netTotal: '' }],
        termsAndConditions: quotationData.termsAndConditions,
      });
      setSelectedQuotation(null); // Clear selected quotation
      setOpenQuotationModal(false);

    } catch (error) {
      console.error('[Quotation] Error saving quotation:', error);
      setSnackbar({
        open: true,
        message: `Failed to ${selectedQuotation ? 'update' : 'create'} quotation`,
        severity: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const exportQuotationToPDF = async () => {
    if (!selectedQuotation) return;

    try {
      // Import jsPDF
      const jsPDF = (await import('jspdf')).default;
      
      // Create document in portrait mode
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });
      
      const pageWidth = 210;
      const pageHeight = 297;
      let yPos = 0;
      
      // Add header image (full width) - maintain aspect ratio
      // Original: 1175 x 219 pixels, aspect ratio 5.37:1
      try {
        const headerImg = new Image();
        headerImg.src = '/quotation media/header.png';
        await new Promise((resolve) => {
          headerImg.onload = () => {
            const headerWidth = pageWidth;
            const headerHeight = headerWidth / 5.37; // Maintain aspect ratio
            doc.addImage(headerImg, 'PNG', 0, yPos, headerWidth, headerHeight);
            yPos += headerHeight;
            resolve(true);
          };
          headerImg.onerror = () => {
            yPos += 40;
            resolve(false);
          };
        });
      } catch (error) {
        console.log('Header image not loaded');
        yPos += 40;
      }
      
      // Quotation Title with gray background
      doc.setFillColor(209, 213, 219);
      doc.rect(0, yPos, pageWidth, 12, 'F');
      doc.setFontSize(18);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text('QUOTATION', pageWidth / 2, yPos + 8, { align: 'center' });
      yPos += 12;
      
      // Date, Quotation #, Validity section with light gray background
      doc.setFillColor(229, 231, 235);
      doc.rect(0, yPos, pageWidth, 15, 'F');
      
      const col1X = 35;
      const col2X = 105;
      const col3X = 175;
      
      // Labels
      doc.setFontSize(8);
      doc.setTextColor(80, 80, 80);
      doc.setFont('helvetica', 'italic');
      doc.text('Date', col1X, yPos + 4, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text('Quotation #', col2X, yPos + 4, { align: 'center' });
      doc.text('Validity', col3X, yPos + 4, { align: 'center' });
      
      // Values in white boxes
      doc.setFillColor(255, 255, 255);
      doc.rect(15, yPos + 5, 40, 8, 'F');
      doc.rect(85, yPos + 5, 40, 8, 'F');
      doc.rect(155, yPos + 5, 40, 8, 'F');
      
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.text(selectedQuotation.date, col1X, yPos + 10.5, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(selectedQuotation.quotationNo, col2X, yPos + 10.5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.text(selectedQuotation.validity, col3X, yPos + 10.5, { align: 'center' });
      yPos += 18;
      
      // Enquiry text
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      const enquiryText = doc.splitTextToSize('As per your enquiry, we are pleased to offer you the best possible land freight charges are below.', 180);
      doc.text(enquiryText, 15, yPos);
      yPos += (enquiryText.length * 4) + 3;
      
      // Locations Table (if exists and has data)
      if (selectedQuotation.locations && selectedQuotation.locations.length > 0 && selectedQuotation.locations[0].location) {
        const cellHeight = 6;
        const startX = 15;
        const colWidths = [60, 40, 40, 40];
        
        // Header
        doc.setFillColor(209, 213, 219);
        doc.rect(startX, yPos, colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3], cellHeight, 'F');
        
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        let xPos = startX;
        doc.text('Location', xPos + 2, yPos + 4);
        xPos += colWidths[0];
        doc.text('Truck Type', xPos + 2, yPos + 4);
        xPos += colWidths[1];
        doc.text('Commodity', xPos + 2, yPos + 4);
        xPos += colWidths[2];
        doc.text('Unit Rate', xPos + 2, yPos + 4);
        yPos += cellHeight;
        
        // Rows
        doc.setFont('helvetica', 'normal');
        selectedQuotation.locations.forEach((loc) => {
          xPos = startX;
          doc.text(loc.location || '', xPos + 2, yPos + 4);
          xPos += colWidths[0];
          doc.text(loc.truckType || '', xPos + 2, yPos + 4);
          xPos += colWidths[1];
          doc.text(loc.commodity || '', xPos + 2, yPos + 4);
          xPos += colWidths[2];
          doc.text(loc.unitRate || '', xPos + 2, yPos + 4);
          yPos += cellHeight;
        });
        
        // Draw borders
        doc.setDrawColor(209, 213, 219);
        doc.rect(startX, yPos - (selectedQuotation.locations.length + 1) * cellHeight, colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3], (selectedQuotation.locations.length + 1) * cellHeight);
        yPos += 3;
      }
      
      // Descriptions Table (if exists and has data)
      if (selectedQuotation.descriptions && selectedQuotation.descriptions.length > 0 && selectedQuotation.descriptions[0].description) {
        const cellHeight = 6;
        const startX = 15;
        const colWidths = [50, 35, 25, 25, 45];
        
        // Header
        doc.setFillColor(209, 213, 219);
        doc.rect(startX, yPos, colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4], cellHeight, 'F');
        
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        let xPos = startX;
        doc.text('Description', xPos + 2, yPos + 4);
        xPos += colWidths[0];
        doc.text('Truck Type', xPos + 2, yPos + 4);
        xPos += colWidths[1];
        doc.text('Unit', xPos + 2, yPos + 4);
        xPos += colWidths[2];
        doc.text('Qty', xPos + 2, yPos + 4);
        xPos += colWidths[3];
        doc.text('Net Total', xPos + 2, yPos + 4);
        yPos += cellHeight;
        
        // Rows
        doc.setFont('helvetica', 'normal');
        const rowStartY = yPos; // Track start position for border calculation
        let totalRowsHeight = 0;
        selectedQuotation.descriptions.forEach((desc) => {
          // Split description text to fit within column width (48mm to account for 2mm padding)
          const descLines = doc.splitTextToSize(desc.description || '', colWidths[0] - 4);
          const lineHeight = 3.5; // Height per line of text
          const rowHeight = Math.max(cellHeight, descLines.length * lineHeight + 2); // Minimum cellHeight or calculated height
          
          xPos = startX;
          // Draw description with multi-line support
          doc.text(descLines, xPos + 2, yPos + 4);
          xPos += colWidths[0];
          doc.text(desc.truckType || '', xPos + 2, yPos + 4);
          xPos += colWidths[1];
          doc.text(desc.unit || '', xPos + 2, yPos + 4);
          xPos += colWidths[2];
          doc.text(desc.qty || '', xPos + 2, yPos + 4);
          xPos += colWidths[3];
          doc.text(desc.netTotal || '', xPos + 2, yPos + 4);
          yPos += rowHeight;
          totalRowsHeight += rowHeight;
        });
        
        // Draw borders
        doc.setDrawColor(209, 213, 219);
        doc.rect(startX, rowStartY - cellHeight, colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4], cellHeight + totalRowsHeight);
        yPos += 3;
      }
      
      // Terms and Conditions
      if (selectedQuotation.termsAndConditions) {
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.text('Terms and Conditions', 15, yPos);
        yPos += 5;
        
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        const termsLines = doc.splitTextToSize(selectedQuotation.termsAndConditions, 180);
        doc.text(termsLines, 15, yPos);
        yPos += (termsLines.length * 3) + 5;
      }
      
      // Signature and Seal - maintain original aspect ratios
      // Signature: 95 x 61 pixels (1.56:1), Seal: 135 x 84 pixels (1.61:1)
      try {
        const signatureImg = new Image();
        const sealImg = new Image();
        
        signatureImg.src = '/quotation media/signature.png';
        sealImg.src = '/quotation media/Seal.png';
        
        await Promise.all([
          new Promise((resolve) => {
            signatureImg.onload = () => {
              // Signature width 40mm, height calculated from aspect ratio
              const sigWidth = 40;
              const sigHeight = sigWidth / 1.56;
              doc.addImage(signatureImg, 'PNG', 15, yPos, sigWidth, sigHeight);
              resolve(true);
            };
            signatureImg.onerror = () => resolve(false);
          }),
          new Promise((resolve) => {
            sealImg.onload = () => {
              // Seal width 30mm, height calculated from aspect ratio
              const sealWidth = 30;
              const sealHeight = sealWidth / 1.61;
              doc.addImage(sealImg, 'PNG', 165, yPos, sealWidth, sealHeight);
              resolve(true);
            };
            sealImg.onerror = () => resolve(false);
          })
        ]);
        yPos += 30;
      } catch (error) {
        console.log('Signature/Seal images not loaded');
        yPos += 30;
      }
      
      // Bottom image (footer with red branding) - maintain aspect ratio
      // Original: 787 x 66 pixels, aspect ratio 11.92:1
      try {
        const bottomImg = new Image();
        bottomImg.src = '/quotation media/bottom.png';
        await new Promise((resolve) => {
          bottomImg.onload = () => {
            const bottomWidth = pageWidth;
            const bottomHeight = bottomWidth / 11.92; // Maintain aspect ratio (~17.6mm)
            const bottomYPos = pageHeight - bottomHeight;
            doc.addImage(bottomImg, 'PNG', 0, bottomYPos, bottomWidth, bottomHeight);
            resolve(true);
          };
          bottomImg.onerror = () => resolve(false);
        });
      } catch (error) {
        console.log('Bottom image not loaded');
      }
      
      // Save PDF
      doc.save(`Quotation_${selectedQuotation.quotationNo}.pdf`);
      
      setSnackbar({
        open: true,
        message: 'Quotation exported successfully',
        severity: 'success'
      });
      
    } catch (error) {
      console.error('Error exporting quotation to PDF:', error);
      setSnackbar({
        open: true,
        message: 'Failed to export quotation',
        severity: 'error'
      });
    }
  };

  return (
    <>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
            Orders Management
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Manage and track all your orders
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Paper
            sx={{
              p: '4px 16px',
              display: 'flex',
              alignItems: 'center',
              width: 300,
              borderRadius: '8px',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
            }}
          >
            <Search sx={{ color: 'text.secondary', mr: 1 }} />
            <InputBase 
              placeholder="Search..." 
              sx={{ flex: 1 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </Paper>
        </Box>
      </Box>

      {/* Date Filters and Action Buttons */}
      <Box sx={{ display: 'flex', gap: 2, mb: 3, alignItems: 'center', flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            type="date"
            label="Start Date"
            size="small"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{
              backgroundColor: 'white',
              borderRadius: '8px',
              '& .MuiOutlinedInput-root': {
                borderRadius: '8px',
              },
            }}
          />
          <TextField
            type="date"
            label="End Date"
            size="small"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{
              backgroundColor: 'white',
              borderRadius: '8px',
              '& .MuiOutlinedInput-root': {
                borderRadius: '8px',
              },
            }}
          />
          {(startDate || endDate) && (
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
              }}
            >
              Clear Dates
            </Button>
          )}
        </Box>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleOpenModal}
          sx={{
            backgroundColor: '#ef4444',
            '&:hover': { backgroundColor: '#dc2626' },
            textTransform: 'none',
            borderRadius: '8px',
          }}
        >
          New Order
        </Button>
        <Button
          variant="contained"
          startIcon={<Receipt />}
          onClick={() => openReceiptForOrder()}
          sx={{
            backgroundColor: '#10b981',
            '&:hover': { backgroundColor: '#059669' },
            textTransform: 'none',
            borderRadius: '8px',
          }}
        >
          Invoice
        </Button>
        <Button
          variant="contained"
          startIcon={<Receipt />}
          onClick={() => setOpenQuotationModal(true)}
          sx={{
            backgroundColor: '#3b82f6',
            '&:hover': { backgroundColor: '#2563eb' },
            textTransform: 'none',
            borderRadius: '8px',
          }}
        >
          Quotation
        </Button>
        <Button
          variant="contained"
          startIcon={<Receipt />}
          onClick={() => openVoucherModalWithNumber()}
          sx={{
            backgroundColor: '#8b5cf6',
            '&:hover': { backgroundColor: '#7c3aed' },
            textTransform: 'none',
            borderRadius: '8px',
          }}
        >
          Vouchers
        </Button>
      </Box>

      {/* Tabs */}
      <Box sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          sx={{
            '& .MuiTab-root': {
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.95rem',
              minHeight: 48,
            },
            '& .Mui-selected': {
              color: '#ef4444',
            },
            '& .MuiTabs-indicator': {
              backgroundColor: '#ef4444',
            },
          }}
        >
          <Tab label="Overview" />
          <Tab label="Completed" />
          <Tab label="On Process" />
          <Tab label="Outstanding" />
          <Tab label="Invoice" />
          <Tab label="Quotation" />
          <Tab label="Track Fleet" />
          <Tab label="Vouchers" />
        </Tabs>
      </Box>

      {/* Stats Cards */}
      {activeTab !== 3 && activeTab !== 4 && activeTab !== 5 && activeTab !== 6 && activeTab !== 7 && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '10px',
                    backgroundColor: '#dbeafe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <LocalShipping sx={{ color: '#3b82f6' }} />
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Total Orders
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {filteredOrders.length}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '10px',
                    backgroundColor: '#d1fae5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CheckCircle sx={{ color: '#10b981' }} />
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Completed
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {filteredOrders.filter(o => o.status === 'Completed').length}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '10px',
                    backgroundColor: '#fef3c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Schedule sx={{ color: '#f59e0b' }} />
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    On Process
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {filteredOrders.filter(o => o.status === 'On Process').length}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '10px',
                    backgroundColor: '#fce7f3',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <DirectionsCar sx={{ color: '#ec4899' }} />
                </Box>
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Dispatched This Month
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    {getDispatchedVehiclesThisMonth()}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Orders Table */}
      {activeTab !== 3 && activeTab !== 4 && activeTab !== 5 && activeTab !== 6 && activeTab !== 7 && (
      <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
        <CardContent sx={{ p: 3 }}>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>JOB NO.</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>INVOICE NO.</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>CUSTOMER</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>PICKUP</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>DELIVERY</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>STATUS</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>AMOUNT</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>PAID</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>OUTSTANDING</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>DATE</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredOrders.length > 0 ? (
                    filteredOrders.map((order) => (
                      <TableRow 
                        key={order.id || order.jobNo} 
                        hover
                        onClick={() => handleView(order)}
                        sx={{ cursor: 'pointer' }}
                      >
                        <TableCell sx={{ fontWeight: 600 }}>{order.jobNo}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{order.invoiceNo}</TableCell>
                        <TableCell>{order.customer}</TableCell>
                        <TableCell sx={{ fontSize: '0.875rem' }}>{order.pickup}</TableCell>
                        <TableCell sx={{ fontSize: '0.875rem' }}>{order.delivery}</TableCell>
                        <TableCell>
                          <Chip
                            label={order.status}
                            color={getStatusColor(order.status)}
                            size="small"
                            sx={{ fontWeight: 600 }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{order.amount}</TableCell>
                        <TableCell sx={{ fontWeight: 600, color: '#10b981' }}>{order.paidAmount || 'QAR 0'}</TableCell>
                        <TableCell sx={{ fontWeight: 600, color: order.outstanding && parseFloat(order.outstanding.replace('QAR', '').trim()) > 0 ? '#ef4444' : '#6b7280' }}>
                          {order.outstanding || 'QAR 0'}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{order.date}</TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <IconButton 
                            size="small" 
                            onClick={(e) => handleMenuOpen(e, order)}
                          >
                            <MoreVert fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={11} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                        No orders found for this category
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
      )}

      {/* Outstanding Tab Content */}
      {activeTab === 3 && (
        <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
          <CardContent>
            {(() => {
              // Group orders by customer and calculate total outstanding per customer
              const customerOutstanding = filteredOrders.reduce((acc, order) => {
                const outstanding = order.outstanding 
                  ? parseFloat(order.outstanding.replace('QAR', '').trim()) 
                  : parseFloat(order.amount.replace('QAR', '').trim());
                
                console.log(`[Outstanding Tab] Order ${order.jobNo} - Customer: ${order.customer}, Outstanding: ${outstanding}`);
                
                if (outstanding > 0) {
                  if (!acc[order.customer]) {
                    acc[order.customer] = {
                      customer: order.customer,
                      totalOutstanding: 0,
                      orderCount: 0,
                      orders: []
                    };
                  }
                  acc[order.customer].totalOutstanding += outstanding;
                  acc[order.customer].orderCount += 1;
                  acc[order.customer].orders.push({
                    jobNo: order.jobNo,
                    amount: order.amount,
                    outstanding: order.outstanding || order.amount,
                    date: order.date,
                    status: order.status,
                    fullOrder: order // Store full order object for menu actions
                  });
                  console.log(`[Outstanding Tab] Stored order ${order.jobNo} with fullOrder object:`, order);
                }
                return acc;
              }, {} as Record<string, { customer: string; totalOutstanding: number; orderCount: number; orders: any[] }>);

              const customerList = Object.values(customerOutstanding);
              console.log(`[Outstanding Tab] Total customers with outstanding: ${customerList.length}`);
              
              return (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 600 }}>CUSTOMER</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>NO. OF ORDERS</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>TOTAL OUTSTANDING</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>ORDER DETAILS</TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 80 }}>ACTIONS</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {customerList.map((customer, idx) => (
                        <TableRow key={idx} hover>
                          <TableCell sx={{ fontWeight: 600, fontSize: '1rem' }}>{customer.customer}</TableCell>
                          <TableCell>
                            <Chip 
                              label={customer.orderCount} 
                              size="small" 
                              sx={{ 
                                bgcolor: '#dbeafe', 
                                color: '#1e40af', 
                                fontWeight: 600 
                              }} 
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700, color: '#dc2626', fontSize: '1.1rem' }}>
                            QAR {customer.totalOutstanding.toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                              {customer.orders.map((order, orderIdx) => (
                                <Box 
                                  key={orderIdx} 
                                  sx={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: 1,
                                    p: 0.5,
                                    bgcolor: '#f9fafb',
                                    borderRadius: '4px',
                                    fontSize: '0.875rem'
                                  }}
                                >
                                  <Typography variant="caption" sx={{ fontWeight: 600, color: '#3f51b5' }}>
                                    {order.jobNo}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#6b7280' }}>
                                    |
                                  </Typography>
                                  <Chip 
                                    label={order.status} 
                                    size="small" 
                                    sx={{ 
                                      height: '20px',
                                      fontSize: '0.7rem',
                                      bgcolor: order.status === 'Completed' ? '#d1fae5' : order.status === 'On Process' ? '#fef3c7' : '#dbeafe',
                                      color: order.status === 'Completed' ? '#065f46' : order.status === 'On Process' ? '#92400e' : '#1e40af',
                                    }} 
                                  />
                                  <Typography variant="caption" sx={{ color: '#6b7280' }}>
                                    |
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#ef4444', fontWeight: 600 }}>
                                    {order.outstanding}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#9ca3af' }}>
                                    ({order.date})
                                  </Typography>
                                </Box>
                              ))}
                            </Box>
                          </TableCell>
                          <TableCell>
                            <IconButton
                              size="small"
                              onClick={(e) => handleOutstandingMenuOpen(e, { customer: customer.customer, orders: customer.orders })}
                              sx={{ p: 0.5 }}
                            >
                              <MoreVert fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                      {customerList.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 8, color: 'text.secondary' }}>
                            No customers with outstanding amounts
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {/* Receipt Tab Content */}
      {activeTab === 4 && (
        <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 600 }}>
              Receipts
            </Typography>
            {(ordersWithReceipts.length > 0 || filteredStandaloneInvoices.length > 0) ? (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow sx={{ bgcolor: '#f8fafc' }}>
                      <TableCell sx={{ fontWeight: 600 }}>TYPE</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>JOB NO.</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>INVOICE NO.</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>SHIP TO</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>AMOUNT</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>DATE</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {ordersWithReceipts.map((order) => (
                      <TableRow key={`order-${order.id || order.jobNo}`} hover>
                        <TableCell>
                          <Chip label="Order" size="small" sx={{ bgcolor: '#3f51b5', color: 'white', fontWeight: 600 }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{order.jobNo}</TableCell>
                        <TableCell>{order.invoiceNo}</TableCell>
                        <TableCell>{order.customer}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{order.amount}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{order.date}</TableCell>
                        <TableCell>
                          <IconButton 
                            size="small" 
                            onClick={(e) => handleReceiptMenuOpen(e, 'order', order)}
                          >
                            <MoreVert fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredStandaloneInvoices.map((invoice) => (
                      <TableRow key={`standalone-${invoice.id}`} hover>
                        <TableCell>
                          <Chip label="Standalone" size="small" sx={{ bgcolor: '#10b981', color: 'white', fontWeight: 600 }} />
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', fontStyle: 'italic' }}>N/A</TableCell>
                        <TableCell>{invoice.invoiceNo}</TableCell>
                        <TableCell>{invoice.customer}</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{invoice.amount}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{invoice.invoiceDate}</TableCell>
                        <TableCell>
                          <IconButton 
                            size="small" 
                            onClick={(e) => handleReceiptMenuOpen(e, 'standalone', invoice)}
                          >
                            <MoreVert fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Box sx={{ textAlign: 'center', py: 8 }}>
                <Receipt sx={{ fontSize: 64, color: '#d1d5db', mb: 2 }} />
                <Typography variant="h6" sx={{ color: 'text.secondary', mb: 1 }}>
                  No receipts yet
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
                  Upload receipts when creating or editing orders
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* Quotation Tab Content */}
      {activeTab === 5 && (
        <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 600 }}>
              Quotations
            </Typography>
            {filteredQuotations.length > 0 ? (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow sx={{ bgcolor: '#f8fafc' }}>
                      <TableCell sx={{ fontWeight: 600 }}>Quotation No</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Validity</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Locations</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredQuotations.map((quotation) => (
                      <TableRow key={quotation.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{quotation.quotationNo}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{quotation.date}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{quotation.validity}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>
                          {quotation.locations.length} location{quotation.locations.length !== 1 ? 's' : ''}
                        </TableCell>
                        <TableCell>
                          <IconButton
                            size="small"
                            onClick={(e) => handleQuotationMenuOpen(e, quotation)}
                          >
                            <MoreVert fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Box sx={{ textAlign: 'center', py: 8 }}>
                <Receipt sx={{ fontSize: 64, color: '#d1d5db', mb: 2 }} />
                <Typography variant="h6" sx={{ color: 'text.secondary', mb: 1 }}>
                  No quotations yet
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
                  Click the Quotation button above to create your first quotation
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* Track Fleet Tab Content */}
      {activeTab === 6 && (
        <Box>
          {/* On Process Section */}
          <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', mb: 3 }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '8px',
                    backgroundColor: '#fef3c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Schedule sx={{ color: '#f59e0b', fontSize: 20 }} />
                </Box>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  On Process
                </Typography>
              </Box>

              {(() => {
                const onProcessOrders = filteredOrders.filter(order => order.status === 'On Process' && order.drivers && order.drivers.length > 0);
                console.log('[Track Fleet - On Process] Total filtered orders:', filteredOrders.length);
                console.log('[Track Fleet - On Process] Orders with drivers:', onProcessOrders.length);
                return onProcessOrders.length > 0;
              })() ? (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 600 }}>Job No.</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>No. of Vehicles</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Vehicle Details</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Customer</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredOrders.filter(order => order.status === 'On Process' && order.drivers && order.drivers.length > 0).map((order) => {
                        console.log('[Track Fleet - On Process] Rendering order:', order.jobNo, 'Date:', order.date, 'Drivers:', order.drivers?.length);
                        const orderVehicles = order.drivers?.map(driverName => {
                          const driver = drivers.find(d => d.name === driverName);
                          if (driver && driver.vehicle && driver.vehicle !== 'Unassigned') {
                            const vehicle = vehicles.find(v => v.plateNumber === driver.vehicle);
                            return { driverName, vehicle };
                          }
                          return null;
                        }).filter(v => v !== null) || [];

                        return (
                          <TableRow key={order.id} hover>
                            <TableCell sx={{ fontWeight: 600, color: '#3f51b5' }}>{order.jobNo}</TableCell>
                            <TableCell sx={{ color: '#6b7280' }}>{order.date}</TableCell>
                            <TableCell>
                              <Chip 
                                label={orderVehicles.length} 
                                size="small"
                                sx={{ 
                                  backgroundColor: '#dbeafe',
                                  color: '#3b82f6',
                                  fontWeight: 600,
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                {orderVehicles.map((item: any, index: number) => (
                                  <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <DirectionsCar sx={{ fontSize: 16, color: '#6b7280' }} />
                                    <Typography variant="body2" sx={{ fontSize: '0.85rem', color: '#374151' }}>
                                      {item?.vehicle?.plateNumber || 'N/A'} - {item?.vehicle?.type || 'N/A'}
                                    </Typography>
                                  </Box>
                                ))}
                                {orderVehicles.length === 0 && (
                                  <Typography variant="body2" sx={{ fontSize: '0.85rem', color: '#9ca3af' }}>
                                    No vehicles assigned
                                  </Typography>
                                )}
                              </Box>
                            </TableCell>
                            <TableCell sx={{ color: '#374151' }}>{order.customer}</TableCell>
                            <TableCell>
                              <Chip 
                                label={order.status}
                                color="info"
                                size="small"
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Box sx={{ textAlign: 'center', py: 6 }}>
                  <DirectionsCar sx={{ fontSize: 48, color: '#d1d5db', mb: 1.5 }} />
                  <Typography variant="body1" sx={{ color: '#6b7280', fontWeight: 500 }}>
                    No orders in process
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>

          {/* Completed Section */}
          <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: '8px',
                    backgroundColor: '#d1fae5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CheckCircle sx={{ color: '#10b981', fontSize: 20 }} />
                </Box>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  Completed
                </Typography>
              </Box>

              {(() => {
                const completedOrders = filteredOrders.filter(order => order.status === 'Completed' && order.drivers && order.drivers.length > 0);
                console.log('[Track Fleet - Completed] Total filtered orders:', filteredOrders.length);
                console.log('[Track Fleet - Completed] Orders with drivers:', completedOrders.length);
                return completedOrders.length > 0;
              })() ? (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 600 }}>Job No.</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>No. of Vehicles</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Vehicle Details</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Customer</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredOrders.filter(order => order.status === 'Completed' && order.drivers && order.drivers.length > 0).map((order) => {
                        console.log('[Track Fleet - Completed] Rendering order:', order.jobNo, 'Date:', order.date, 'Drivers:', order.drivers?.length);
                        const orderVehicles = order.drivers?.map(driverName => {
                          const driver = drivers.find(d => d.name === driverName);
                          if (driver && driver.vehicle && driver.vehicle !== 'Unassigned') {
                            const vehicle = vehicles.find(v => v.plateNumber === driver.vehicle);
                            return { driverName, vehicle };
                          }
                          return null;
                        }).filter(v => v !== null) || [];

                        return (
                          <TableRow key={order.id} hover>
                            <TableCell sx={{ fontWeight: 600, color: '#3f51b5' }}>{order.jobNo}</TableCell>
                            <TableCell sx={{ color: '#6b7280' }}>{order.date}</TableCell>
                            <TableCell>
                              <Chip 
                                label={orderVehicles.length} 
                                size="small"
                                sx={{ 
                                  backgroundColor: '#dbeafe',
                                  color: '#3b82f6',
                                  fontWeight: 600,
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                {orderVehicles.map((item: any, index: number) => (
                                  <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <DirectionsCar sx={{ fontSize: 16, color: '#6b7280' }} />
                                    <Typography variant="body2" sx={{ fontSize: '0.85rem', color: '#374151' }}>
                                      {item?.vehicle?.plateNumber || 'N/A'} - {item?.vehicle?.type || 'N/A'}
                                    </Typography>
                                  </Box>
                                ))}
                                {orderVehicles.length === 0 && (
                                  <Typography variant="body2" sx={{ fontSize: '0.85rem', color: '#9ca3af' }}>
                                    No vehicles assigned
                                  </Typography>
                                )}
                              </Box>
                            </TableCell>
                            <TableCell sx={{ color: '#374151' }}>{order.customer}</TableCell>
                            <TableCell>
                              <Chip 
                                label={order.status}
                                color="success"
                                size="small"
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Box sx={{ textAlign: 'center', py: 6 }}>
                  <CheckCircle sx={{ fontSize: 48, color: '#d1d5db', mb: 1.5 }} />
                  <Typography variant="body1" sx={{ color: '#6b7280', fontWeight: 500 }}>
                    No completed orders yet
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {/* Vouchers Tab Content */}
      {activeTab === 7 && (
        <Box>
          <Card sx={{ borderRadius: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
            <CardContent sx={{ p: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b' }}>
                  Expense Vouchers
                </Typography>
              </Box>
              {vouchers.length === 0 ? (
                <Typography variant="body1" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  No vouchers found. Click "Vouchers" button to create one.
                </Typography>
              ) : (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 600 }}>Voucher No.</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Payable To</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Customer</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Origin</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Destination</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Payment Mode</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>Total Amount</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>Balance</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {vouchers.map((voucher) => (
                        <TableRow key={voucher.id} sx={{ '&:hover': { backgroundColor: '#f0f9ff' } }}>
                          <TableCell sx={{ fontWeight: 600, color: '#3f51b5' }}>{voucher.voucherNo}</TableCell>
                          <TableCell>{voucher.date ? new Date(voucher.date).toLocaleDateString() : '—'}</TableCell>
                          <TableCell>{voucher.payableTo || '—'}</TableCell>
                          <TableCell>{voucher.customerName || '—'}</TableCell>
                          <TableCell>{voucher.originLocation || '—'}</TableCell>
                          <TableCell>{voucher.destinationLocation || '—'}</TableCell>
                          <TableCell>
                            <Chip 
                              label={voucher.paymentMode || 'CASH'} 
                              size="small" 
                              sx={{ 
                                backgroundColor: voucher.paymentMode === 'CASH' ? '#d1fae5' : '#dbeafe',
                                color: voucher.paymentMode === 'CASH' ? '#065f46' : '#1e40af',
                                fontWeight: 500
                              }} 
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600 }}>
                            QAR {parseFloat(voucher.totalAmount || 0).toLocaleString()}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600, color: parseFloat(voucher.balance || 0) > 0 ? '#dc2626' : '#059669' }}>
                            QAR {parseFloat(voucher.balance || 0).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            <IconButton
                              size="small"
                              onClick={(e) => handleVoucherMenuOpen(e, voucher)}
                            >
                              <MoreVert fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {/* New Order Modal */}
      <Dialog
        open={openModal}
        onClose={handleCloseModal}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '700px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                New Order
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Enter job and invoice information
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseModal}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          <Box sx={{ p: 4 }}>
            <Grid container spacing={3}>
              {/* Job Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Job Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter job number"
                    value={formData.jobNumber}
                    onChange={(e) => handleInputChange('jobNumber', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Invoice Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Invoice Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter invoice number"
                    value={formData.invoiceNumber}
                    onChange={(e) => handleInputChange('invoiceNumber', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Customer */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Customer *
                    </Typography>
                  </Box>
                  <Autocomplete
                    fullWidth
                    freeSolo
                    options={customers.map(c => c.name)}
                    value={formData.customer || null}
                    onChange={(event, newValue) => {
                      handleInputChange('customer', newValue || '');
                    }}
                    inputValue={formData.customer}
                    onInputChange={(event, newInputValue) => {
                      handleInputChange('customer', newInputValue);
                    }}
                    openOnFocus={false}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        placeholder="Type customer name"
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '8px',
                          },
                        }}
                      />
                    )}
                  />
                </Box>
              </Grid>

              {/* Assign Drivers */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Assign Drivers (Multiple)
                    </Typography>
                  </Box>
                  <Autocomplete
                    multiple
                    fullWidth
                    options={drivers.map(d => d.name)}
                    value={formData.drivers || []}
                    onChange={(event, newValue) => {
                      setFormData(prev => ({ ...prev, drivers: newValue }));
                      console.log('[Assign Drivers] Selected:', newValue);
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        placeholder="Select multiple drivers"
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '8px',
                          },
                        }}
                      />
                    )}
                    renderTags={(value, getTagProps) =>
                      value.map((option, index) => (
                        <Chip
                          label={option}
                          {...getTagProps({ index })}
                          sx={{
                            backgroundColor: '#3f51b5',
                            color: 'white',
                            fontWeight: 600,
                            '& .MuiChip-deleteIcon': {
                              color: 'rgba(255,255,255,0.7)',
                              '&:hover': {
                                color: 'white',
                              },
                            },
                          }}
                        />
                      ))
                    }
                  />
                </Box>
              </Grid>

              {/* Pickup Location */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Pickup Location
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter pickup address"
                    value={formData.pickupLocation}
                    onChange={(e) => handleInputChange('pickupLocation', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Delivery Location */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Delivery Location
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter delivery address"
                    value={formData.deliveryLocation}
                    onChange={(e) => handleInputChange('deliveryLocation', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Amount */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Amount
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => handleInputChange('amount', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                      '& input[type=number]': {
                        MozAppearance: 'textfield',
                      },
                      '& input[type=number]::-webkit-outer-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                      '& input[type=number]::-webkit-inner-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Date */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Date
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={formData.date}
                    onChange={(e) => handleInputChange('date', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Documents */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachFile sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Documents (PDF)
                    </Typography>
                  </Box>
                  <Button
                    component="label"
                    variant="outlined"
                    startIcon={<CloudUpload />}
                    fullWidth
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      py: 1.5,
                      borderColor: '#d1d5db',
                      color: '#6b7280',
                      justifyContent: 'flex-start',
                      '&:hover': {
                        borderColor: '#3f51b5',
                        backgroundColor: '#f9fafb',
                      },
                    }}
                  >
                    {selectedFile ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                        <Receipt sx={{ fontSize: 20, color: '#3f51b5' }} />
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#3f51b5' }}>
                          {selectedFile.name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#6b7280', ml: 'auto' }}>
                          ({(selectedFile.size / 1024).toFixed(2)} KB)
                        </Typography>
                      </Box>
                    ) : (
                      'Click to upload documents (PDF only)'
                    )}
                    <input
                      type="file"
                      hidden
                      accept="application/pdf"
                      onChange={handleFileChange}
                    />
                  </Button>
                </Box>
              </Grid>
            </Grid>

            {/* Modal Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="outlined"
                onClick={handleCloseModal}
                startIcon={<Close />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  color: '#6b7280',
                  borderColor: '#d1d5db',
                  '&:hover': {
                    borderColor: '#9ca3af',
                    backgroundColor: '#f9fafb',
                  },
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveInvoice}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <Receipt />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                  },
                }}
              >
                {saving ? 'Saving...' : 'Save Order'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Receipt Modal */}
      <Dialog
        open={openReceiptModal}
        onClose={() => setOpenReceiptModal(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { borderRadius: '16px', maxWidth: '900px' } }}
      >
        <DialogContent sx={{ p: 0 }}>
          <Box sx={{
            background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
            p: 3,
            color: 'white',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Create Invoice</Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>Replicates receipt template with full edit</Typography>
            </Box>
            <IconButton onClick={() => setOpenReceiptModal(false)} sx={{ position: 'absolute', right: 16, top: 16, color: 'white' }}><Close /></IconButton>
          </Box>

          <Box sx={{ p: 3 }}>
            <Grid container spacing={2}>
              {/* Order Selection */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Link to Order (Optional)
                    </Typography>
                  </Box>
                  <Autocomplete
                    fullWidth
                    options={orders}
                    getOptionLabel={(option) => `${option.jobNo} - ${option.customer} (${option.amount})`}
                    value={selectedOrderForReceipt}
                    onChange={(event, newValue) => {
                      console.log('[Receipt Modal] Order selected:', newValue);
                      setSelectedOrderForReceipt(newValue);
                      if (newValue) {
                        const total = parseFloat(newValue.amount.replace('QAR', '').trim()) || 0;
                        setReceiptData(prev => ({
                          ...prev,
                          invoiceNo: newValue.invoiceNo,
                          shipTo: newValue.customer,
                          items: [{
                            id: `item-${Date.now()}`,
                            quantity: '1',
                            item: 'Transport',
                            description: `TRIP_Shipment from ${newValue.pickup || ''}`,
                            unitPrice: total.toFixed(2),
                            amount: total.toFixed(2),
                          }],
                        }));
                      }
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        placeholder="Optional: Select an order to link this invoice"
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '8px',
                          },
                        }}
                      />
                    )}
                  />
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Invoice Date" value={receiptData.invoiceDate} onChange={(e)=>setReceiptData(prev=>({...prev, invoiceDate: e.target.value}))} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Invoice No" value={receiptData.invoiceNo} onChange={(e)=>setReceiptData(prev=>({...prev, invoiceNo: e.target.value}))} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField 
                  fullWidth 
                  multiline 
                  minRows={4}
                  maxRows={4}
                  label="Bill To" 
                  value={receiptData.billTo} 
                  onChange={(e)=>{
                    console.log('[Receipt - Bill To] Value changed:', e.target.value);
                    setReceiptData(prev=>({...prev, billTo: e.target.value}));
                  }} 
                  sx={{ 
                    '& .MuiInputBase-root': { 
                      alignItems: 'flex-start',
                    }
                  }}
                  InputProps={{
                    sx: {
                      height: 'auto',
                      minHeight: '104px',
                    }
                  }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <Autocomplete
                  freeSolo
                  fullWidth
                  options={customers.map(c => c.name)}
                  value={receiptData.shipTo}
                  onInputChange={(event, newValue) => {
                    console.log('[Receipt - Ship To] Value changed:', newValue);
                    setReceiptData(prev => ({ ...prev, shipTo: newValue }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      fullWidth
                      multiline
                      minRows={4}
                      maxRows={4}
                      label="Ship To"
                      sx={{
                        '& .MuiInputBase-root': {
                          alignItems: 'flex-start',
                        }
                      }}
                      InputProps={{
                        ...params.InputProps,
                        sx: {
                          height: 'auto',
                          minHeight: '104px',
                        }
                      }}
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Customer Ref No" value={receiptData.customerRefNo} onChange={(e)=>setReceiptData(prev=>({...prev, customerRefNo: e.target.value}))} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Currency" value={receiptData.currency} onChange={(e)=>setReceiptData(prev=>({...prev, currency: e.target.value}))} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Shipping Method" value={receiptData.shippingMethod} onChange={(e)=>setReceiptData(prev=>({...prev, shippingMethod: e.target.value}))} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="DHL POC" value={receiptData.poc} onChange={(e)=>setReceiptData(prev=>({...prev, poc: e.target.value}))} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth label="Additional information" value={receiptData.additionalInfo} onChange={(e)=>setReceiptData(prev=>({...prev, additionalInfo: e.target.value}))} />
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Items</Typography>
                  <Button size="small" variant="outlined" onClick={addReceiptItem} startIcon={<Add />} sx={{ textTransform: 'none', borderRadius: '8px' }}>Add Row</Button>
                </Box>
                <Grid container spacing={1}>
                  {receiptData.items.map(it => (
                    <React.Fragment key={it.id}>
                      <Grid item xs={12} md={2}>
                        <TextField fullWidth size="small" label="Qty" value={it.quantity} onChange={(e)=>handleReceiptItemChange(it.id,'quantity', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} md={2}>
                        <TextField fullWidth size="small" label="Item" value={it.item} onChange={(e)=>handleReceiptItemChange(it.id,'item', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <TextField fullWidth size="small" label="Description" value={it.description} onChange={(e)=>handleReceiptItemChange(it.id,'description', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} md={2}>
                        <TextField fullWidth size="small" label="Unit" value={it.unitPrice} onChange={(e)=>handleReceiptItemChange(it.id,'unitPrice', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} md={2}>
                        <TextField fullWidth size="small" label="Amount" value={it.amount} onChange={(e)=>handleReceiptItemChange(it.id,'amount', e.target.value)} />
                      </Grid>
                    </React.Fragment>
                  ))}
                </Grid>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, alignItems: 'center' }}>
                  <Typography variant="subtitle2">Total:</Typography>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>QAR {totalAmount().toFixed(2)}</Typography>
                </Box>
              </Grid>
            </Grid>

            {/* Footer Buttons */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 2,
                pt: 3,
                mt: 3,
                borderTop: '1px solid #e5e7eb',
              }}
            >
              <Button
                variant="outlined"
                onClick={() => setOpenReceiptModal(false)}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  borderColor: '#d1d5db',
                  color: '#6b7280',
                  '&:hover': {
                    borderColor: '#9ca3af',
                    backgroundColor: '#f9fafb',
                  },
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleCreateInvoice}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <Receipt />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                  },
                }}
              >
                {saving ? 'Creating...' : 'Create Invoice'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Edit Order Modal */}
      <Dialog
        open={openEditModal}
        onClose={handleCloseEditModal}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '700px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Edit sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Edit Order
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Update order information
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseEditModal}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          <Box sx={{ p: 4 }}>
            <Grid container spacing={3}>
              {/* Job Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Job Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter job number"
                    value={formData.jobNumber}
                    onChange={(e) => handleInputChange('jobNumber', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Invoice Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Invoice Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter invoice number"
                    value={formData.invoiceNumber}
                    onChange={(e) => handleInputChange('invoiceNumber', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Customer */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Customer
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter customer name"
                    value={formData.customer}
                    onChange={(e) => handleInputChange('customer', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Pickup Location */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Pickup Location
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter pickup address"
                    value={formData.pickupLocation}
                    onChange={(e) => handleInputChange('pickupLocation', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Delivery Location */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Delivery Location
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter delivery address"
                    value={formData.deliveryLocation}
                    onChange={(e) => handleInputChange('deliveryLocation', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Status */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Circle sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Status
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    disabled={editingOrder?.status === 'Completed'}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                        backgroundColor: editingOrder?.status === 'Completed' ? '#f5f5f5' : 'transparent',
                      },
                    }}
                  >
                    <MenuItem value="On Process">On Process</MenuItem>
                    <MenuItem value="Completed">Completed</MenuItem>
                  </TextField>
                  {editingOrder?.status === 'Completed' && (
                    <Typography variant="caption" sx={{ color: '#ef4444', mt: 0.5, display: 'block' }}>
                      Status is locked for completed orders
                    </Typography>
                  )}
                </Box>
              </Grid>

              {/* Amount */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Amount
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => handleInputChange('amount', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                      '& input[type=number]': {
                        MozAppearance: 'textfield',
                      },
                      '& input[type=number]::-webkit-outer-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                      '& input[type=number]::-webkit-inner-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Date */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Date
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={formData.date}
                    onChange={(e) => handleInputChange('date', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              {/* Paid Amount */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CheckCircle sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Paid Amount
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0.00"
                    value={formData.paidAmount}
                    onChange={(e) => handleInputChange('paidAmount', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                      '& input[type=number]': {
                        MozAppearance: 'textfield',
                      },
                      '& input[type=number]::-webkit-outer-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                      '& input[type=number]::-webkit-inner-spin-button': {
                        WebkitAppearance: 'none',
                        margin: 0,
                      },
                    }}
                  />
                  {formData.amount && formData.paidAmount && (
                    <Typography variant="caption" sx={{ color: parseFloat(formData.amount) - parseFloat(formData.paidAmount) > 0 ? '#ef4444' : '#10b981', mt: 0.5, display: 'block' }}>
                      Outstanding: QAR {(parseFloat(formData.amount || '0') - parseFloat(formData.paidAmount || '0')).toFixed(2)}
                    </Typography>
                  )}
                </Box>
              </Grid>

              {/* Assign Drivers */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Assign Drivers (Multiple)
                    </Typography>
                  </Box>
                  <Autocomplete
                    multiple
                    fullWidth
                    options={drivers.map(d => d.name)}
                    value={formData.drivers || []}
                    onChange={(event, newValue) => {
                      setFormData(prev => ({ ...prev, drivers: newValue }));
                      console.log('[Edit - Assign Drivers] Selected:', newValue);
                    }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        placeholder="Select multiple drivers"
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '8px',
                          },
                        }}
                      />
                    )}
                    renderTags={(value, getTagProps) =>
                      value.map((option, index) => (
                        <Chip
                          label={option}
                          {...getTagProps({ index })}
                          sx={{
                            backgroundColor: '#3f51b5',
                            color: 'white',
                            fontWeight: 600,
                            '& .MuiChip-deleteIcon': {
                              color: 'rgba(255,255,255,0.7)',
                              '&:hover': {
                                color: 'white',
                              },
                            },
                          }}
                        />
                      ))
                    }
                  />
                </Box>
              </Grid>

              {/* Upload Receipt */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachFile sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Documents (PDF)
                    </Typography>
                  </Box>
                  <Button
                    component="label"
                    variant="outlined"
                    startIcon={<CloudUpload />}
                    fullWidth
                    sx={{
                      borderRadius: '8px',
                      textTransform: 'none',
                      py: 1.5,
                      borderColor: '#d1d5db',
                      color: '#6b7280',
                      justifyContent: 'flex-start',
                      '&:hover': {
                        borderColor: '#3f51b5',
                        backgroundColor: '#f9fafb',
                      },
                    }}
                  >
                    {selectedFile ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
                        <Receipt sx={{ fontSize: 20, color: '#3f51b5' }} />
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#3f51b5' }}>
                          {selectedFile.name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#6b7280', ml: 'auto' }}>
                          ({(selectedFile.size / 1024).toFixed(2)} KB)
                        </Typography>
                      </Box>
                    ) : (
                      'Click to upload new receipt (PDF only)'
                    )}
                    <input
                      type="file"
                      hidden
                      accept="application/pdf"
                      onChange={handleFileChange}
                    />
                  </Button>
                </Box>
              </Grid>

              {/* Progress Tracking - Only for On Process orders */}
              {formData.status === 'On Process' && (
                <Grid item xs={12}>
                  <Box sx={{ 
                    border: '2px solid #e3f2fd', 
                    borderRadius: '12px', 
                    p: 3, 
                    backgroundColor: '#fafafa',
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Timeline sx={{ fontSize: 20, color: '#3f51b5' }} />
                      <Typography variant="body2" sx={{ fontWeight: 700, color: '#374151' }}>
                        Progress Tracking
                      </Typography>
                    </Box>

                    {/* Add New Progress */}
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>
                      <Box sx={{ display: 'flex', gap: 2 }}>
                        <TextField
                          fullWidth
                          multiline
                          rows={2}
                          placeholder="Enter progress update..."
                          value={newProgressText}
                          onChange={(e) => setNewProgressText(e.target.value)}
                          sx={{
                            flex: 1,
                            '& .MuiOutlinedInput-root': {
                              borderRadius: '8px',
                              backgroundColor: 'white',
                            },
                          }}
                        />
                        <TextField
                          fullWidth
                          multiline
                          rows={2}
                          placeholder="Enter location..."
                          value={newProgressLocation}
                          onChange={(e) => setNewProgressLocation(e.target.value)}
                          sx={{
                            flex: 1,
                            '& .MuiOutlinedInput-root': {
                              borderRadius: '8px',
                              backgroundColor: 'white',
                            },
                          }}
                          InputProps={{
                            startAdornment: (
                              <LocationOn sx={{ color: '#3f51b5', mr: 1 }} />
                            ),
                          }}
                        />
                      </Box>
                      <Button
                        variant="contained"
                        onClick={handleAddProgress}
                        fullWidth
                        sx={{
                          borderRadius: '8px',
                          textTransform: 'none',
                          py: 1.5,
                          background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                          '&:hover': {
                            background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                          },
                        }}
                      >
                        <AddCircleOutline sx={{ mr: 0.5 }} />
                        Add Progress Update
                      </Button>
                    </Box>

                    {/* Progress List */}
                    {progressUpdates.length > 0 ? (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        {progressUpdates.map((progress, index) => (
                          <Card 
                            key={progress.id}
                            sx={{ 
                              p: 2, 
                              backgroundColor: 'white',
                              borderLeft: '4px solid #3f51b5',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                              <Box sx={{ flex: 1 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                                  <Chip 
                                    label={`Update ${index + 1}`}
                                    size="small"
                                    sx={{ 
                                      backgroundColor: '#e3f2fd',
                                      color: '#1565c0',
                                      fontWeight: 600,
                                      fontSize: '0.7rem',
                                    }}
                                  />
                                  <Typography variant="caption" sx={{ color: '#6b7280' }}>
                                    {progress.timestamp}
                                  </Typography>
                                </Box>
                                <Typography variant="body2" sx={{ color: '#374151', mt: 1 }}>
                                  {progress.description}
                                </Typography>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1 }}>
                                  <LocationOn sx={{ fontSize: 16, color: '#3f51b5' }} />
                                  <Typography variant="body2" sx={{ color: '#3f51b5', fontWeight: 600 }}>
                                    {progress.location}
                                  </Typography>
                                </Box>
                              </Box>
                              <IconButton
                                size="small"
                                onClick={() => handleDeleteProgress(progress.id)}
                                sx={{ color: '#ef4444' }}
                              >
                                <Delete fontSize="small" />
                              </IconButton>
                            </Box>
                          </Card>
                        ))}
                      </Box>
                    ) : (
                      <Typography 
                        variant="body2" 
                        sx={{ 
                          textAlign: 'center', 
                          color: '#9ca3af',
                          py: 2,
                          fontStyle: 'italic',
                        }}
                      >
                        No progress updates yet. Add your first update above.
                      </Typography>
                    )}
                  </Box>
                </Grid>
              )}
            </Grid>

            {/* Modal Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="outlined"
                onClick={handleCloseEditModal}
                startIcon={<Close />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  color: '#6b7280',
                  borderColor: '#d1d5db',
                  '&:hover': {
                    borderColor: '#9ca3af',
                    backgroundColor: '#f9fafb',
                  },
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleUpdateOrder}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <Edit />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                  },
                }}
              >
                {saving ? 'Updating...' : 'Update Order'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Update Payment Modal */}
      <Dialog
        open={openPaymentModal}
        onClose={() => {
          console.log('Payment modal closing via backdrop');
          setOpenPaymentModal(false);
          setPaymentAmount('');
          setSelectedOrder(null);
        }}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '500px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AttachMoney sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Update Payment
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                {selectedOrder?.jobNo} - {selectedOrder?.customer}
              </Typography>
            </Box>
            <IconButton
              onClick={() => {
                console.log('Payment modal closing via X button');
                setOpenPaymentModal(false);
                setPaymentAmount('');
                setSelectedOrder(null);
              }}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          <Box sx={{ p: 4 }}>
            {selectedOrder && (
              <Grid container spacing={3}>
                {/* Total Amount - Read Only */}
                <Grid item xs={12} sm={6}>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                      <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                        Total Amount
                      </Typography>
                    </Box>
                    <TextField
                      fullWidth
                      value={selectedOrder.amount}
                      disabled
                      InputProps={{
                        style: {
                          color: '#000',
                          backgroundColor: '#f5f5f5',
                        }
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '8px',
                          backgroundColor: '#f5f5f5',
                        },
                        '& .MuiInputBase-input.Mui-disabled': {
                          WebkitTextFillColor: '#000',
                          color: '#000',
                        },
                      }}
                    />
                  </Box>
                </Grid>

                {/* Current Outstanding - Read Only */}
                <Grid item xs={12} sm={6}>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                      <Circle sx={{ fontSize: 18, color: '#ef4444' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                        Current Outstanding
                      </Typography>
                    </Box>
                    <TextField
                      fullWidth
                      value={selectedOrder.outstanding || 'QAR 0'}
                      disabled
                      InputProps={{
                        style: {
                          color: '#000',
                          backgroundColor: '#f5f5f5',
                        }
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '8px',
                          backgroundColor: '#f5f5f5',
                        },
                        '& .MuiInputBase-input.Mui-disabled': {
                          WebkitTextFillColor: '#000',
                          color: '#000',
                        },
                      }}
                    />
                  </Box>
                </Grid>

                {/* Current Paid Amount - Read Only */}
                <Grid item xs={12} sm={6}>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                      <CheckCircle sx={{ fontSize: 18, color: '#10b981' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                        Currently Paid
                      </Typography>
                    </Box>
                    <TextField
                      fullWidth
                      value={selectedOrder.paidAmount || 'QAR 0'}
                      disabled
                      InputProps={{
                        style: {
                          color: '#000',
                          backgroundColor: '#f5f5f5',
                        }
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '8px',
                          backgroundColor: '#f5f5f5',
                        },
                        '& .MuiInputBase-input.Mui-disabled': {
                          WebkitTextFillColor: '#000',
                          color: '#000',
                        },
                      }}
                    />
                  </Box>
                </Grid>

                {/* New Total Paid Amount Input */}
                <Grid item xs={12}>
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                      <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                        Enter Payment Amount to ADD
                      </Typography>
                    </Box>
                    <TextField
                      fullWidth
                      type="number"
                      placeholder="0.00"
                      value={paymentAmount}
                      onChange={(e) => {
                        console.log('Payment amount changed to:', e.target.value);
                        setPaymentAmount(e.target.value);
                      }}
                      autoFocus
                      InputProps={{
                        style: {
                          color: '#000',
                          backgroundColor: '#fff',
                        }
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '8px',
                          backgroundColor: '#fff',
                          color: '#000',
                          '& fieldset': {
                            borderColor: '#d1d5db',
                          },
                          '&:hover fieldset': {
                            borderColor: '#3f51b5',
                          },
                          '&.Mui-focused fieldset': {
                            borderColor: '#3f51b5',
                          },
                        },
                        '& .MuiInputBase-input': {
                          color: '#000',
                        },
                        '& input[type=number]': {
                          MozAppearance: 'textfield',
                        },
                        '& input[type=number]::-webkit-outer-spin-button': {
                          WebkitAppearance: 'none',
                          margin: 0,
                        },
                        '& input[type=number]::-webkit-inner-spin-button': {
                          WebkitAppearance: 'none',
                          margin: 0,
                        },
                      }}
                    />
                  </Box>
                </Grid>
              </Grid>
            )}

            {/* Modal Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="outlined"
                onClick={() => {
                  console.log('Payment modal cancelled');
                  setOpenPaymentModal(false);
                  setPaymentAmount('');
                  setSelectedOrder(null);
                }}
                startIcon={<Close />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  color: '#6b7280',
                  borderColor: '#d1d5db',
                  '&:hover': {
                    borderColor: '#9ca3af',
                    backgroundColor: '#f9fafb',
                  },
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleUpdatePayment}
                disabled={saving || !paymentAmount}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <CheckCircle />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                  },
                }}
              >
                {saving ? 'Updating...' : 'Update Payment'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Dropdown Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        PaperProps={{
          sx: {
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 160,
          },
        }}
      >
        <MenuItem onClick={() => handleView()} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Visibility fontSize="small" sx={{ color: '#3f51b5' }} />
          </ListItemIcon>
          <ListItemText>View</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => handleEdit()} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Edit fontSize="small" sx={{ color: '#2196f3' }} />
          </ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => handleOpenPaymentModal()} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <AttachMoney fontSize="small" sx={{ color: '#10b981' }} />
          </ListItemIcon>
          <ListItemText>Update Payment</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleComplete} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <CheckCircle fontSize="small" sx={{ color: '#10b981' }} />
          </ListItemIcon>
          <ListItemText>Complete</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDelete} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Delete fontSize="small" sx={{ color: '#ef4444' }} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      {/* Quotation Dropdown Menu */}
      <Menu
        anchorEl={quotationAnchorEl}
        open={Boolean(quotationAnchorEl)}
        onClose={handleQuotationMenuClose}
        PaperProps={{
          sx: {
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 160,
          },
        }}
      >
        <MenuItem onClick={handleViewQuotation} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Visibility fontSize="small" sx={{ color: '#3f51b5' }} />
          </ListItemIcon>
          <ListItemText>View</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleEditQuotation} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Edit fontSize="small" sx={{ color: '#2196f3' }} />
          </ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleOpenLinkQuotation} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Link fontSize="small" sx={{ color: '#2563eb' }} />
          </ListItemIcon>
          <ListItemText>Link</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDeleteQuotation} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Delete fontSize="small" sx={{ color: '#ef4444' }} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      {/* Voucher Dropdown Menu */}
      <Menu
        anchorEl={voucherAnchorEl}
        open={Boolean(voucherAnchorEl)}
        onClose={handleVoucherMenuClose}
        PaperProps={{
          sx: {
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 160,
          },
        }}
      >
        <MenuItem onClick={handleViewVoucher} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Visibility fontSize="small" sx={{ color: '#3f51b5' }} />
          </ListItemIcon>
          <ListItemText>View</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleEditVoucher} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Edit fontSize="small" sx={{ color: '#2196f3' }} />
          </ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDeleteVoucher} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Delete fontSize="small" sx={{ color: '#ef4444' }} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      {/* Receipt Actions Menu */}
      <Menu
        anchorEl={receiptAnchorEl}
        open={Boolean(receiptAnchorEl)}
        onClose={handleReceiptMenuClose}
        PaperProps={{
          sx: {
            borderRadius: '12px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
            minWidth: '180px',
          },
        }}
      >
        <MenuItem onClick={handleViewReceipt} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Visibility fontSize="small" sx={{ color: '#3f51b5' }} />
          </ListItemIcon>
          <ListItemText>View</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleEditReceipt} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Edit fontSize="small" sx={{ color: '#2196f3' }} />
          </ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleDeleteReceipt} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Delete fontSize="small" sx={{ color: '#ef4444' }} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      {/* Outstanding Actions Menu */}
      <Menu
        anchorEl={outstandingAnchorEl}
        open={Boolean(outstandingAnchorEl)}
        onClose={handleOutstandingMenuClose}
        PaperProps={{
          sx: {
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            minWidth: 160,
          },
        }}
      >
        <MenuItem onClick={handleOutstandingView} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Visibility fontSize="small" sx={{ color: '#3f51b5' }} />
          </ListItemIcon>
          <ListItemText>View</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleOutstandingUpdateAmount} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <AttachMoney fontSize="small" sx={{ color: '#10b981' }} />
          </ListItemIcon>
          <ListItemText>Update Amount</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleOutstandingDelete} sx={{ py: 1.5 }}>
          <ListItemIcon>
            <Delete fontSize="small" sx={{ color: '#ef4444' }} />
          </ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>

      {/* Link Quotation Modal */}
      <Dialog
        open={openLinkQuotationModal}
        onClose={() => {
          setOpenLinkQuotationModal(false);
          setSelectedQuotation(null);
          setSelectedOrderForLink('');
        }}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              Link Quotation to Order
            </Typography>
            <IconButton
              onClick={() => {
                setOpenLinkQuotationModal(false);
                setSelectedQuotation(null);
                setSelectedOrderForLink('');
              }}
              sx={{ color: 'white' }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          <Box sx={{ p: 3 }}>
            <Typography variant="body2" sx={{ mb: 3, color: 'text.secondary' }}>
              Select an "On Process" order to link quotation <strong>{selectedQuotation?.quotationNo}</strong>
            </Typography>

            <Autocomplete
              value={orders.find(o => o.id === selectedOrderForLink) || null}
              onChange={(event, newValue) => {
                console.log('Autocomplete onChange triggered');
                console.log('Selected order:', newValue);
                console.log('Order ID:', newValue?.id);
                const orderId = newValue?.id || '';
                console.log('Setting selectedOrderForLink to:', orderId);
                setSelectedOrderForLink(orderId);
              }}
              options={orders.filter(o => o.status === 'On Process')}
              getOptionLabel={(option) => `${option.jobNo} - ${option.customer}`}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Select Order"
                  placeholder="Choose an order..."
                  required
                />
              )}
              renderOption={(props, option) => (
                <Box component="li" {...props} key={option.id}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {option.jobNo}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {option.customer} • {option.date}
                    </Typography>
                  </Box>
                </Box>
              )}
            />

            <Box sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
              <Button
                onClick={() => {
                  setOpenLinkQuotationModal(false);
                  setSelectedQuotation(null);
                  setSelectedOrderForLink('');
                }}
                sx={{ textTransform: 'none' }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleLinkQuotation}
                disabled={!selectedOrderForLink || saving}
                sx={{
                  textTransform: 'none',
                  background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  },
                }}
              >
                {saving ? 'Linking...' : 'Link Quotation'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* View Order Modal */}
      <Dialog
        open={openViewModal}
        onClose={handleCloseViewModal}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '700px',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogContent sx={{ p: 0, overflow: 'hidden' }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Job Details
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Complete job information
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseViewModal}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          {viewOrder && (
            <Box sx={{ p: 4, backgroundColor: '#f9fafb', overflowY: 'auto', maxHeight: 'calc(90vh - 100px)' }}>
              <Grid container spacing={2.5}>
                {/* Job Information Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#fef2f2', 
                    border: '1px solid #fecaca', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Job Information
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Job No.
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#3f51b5', fontSize: '0.95rem', mt: 0.5 }}>
                          {viewOrder.jobNo}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Invoice No.
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#3f51b5', fontSize: '0.95rem', mt: 0.5 }}>
                          {viewOrder.invoiceNo}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Date
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {viewOrder.date}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Customer Details Card */}
                <Grid item xs={12} md={6}>
                  {(() => {
                    const { customer, totalOrders, totalSpent } = getCustomerDetails(viewOrder.customer);
                    return (
                      <Card sx={{ 
                        backgroundColor: '#eff6ff', 
                        border: '1px solid #bfdbfe', 
                        borderRadius: '12px', 
                        p: 2.5,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column'
                      }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                          <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                            Customer Details
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                          <Box>
                            <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                              Name
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 700, color: '#374151', fontSize: '1rem', mt: 0.5 }}>
                              {viewOrder.customer}
                            </Typography>
                          </Box>
                          {customer?.email && (
                            <Box>
                              <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                                Email
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#3f51b5', fontSize: '0.85rem', mt: 0.5 }}>
                                {customer.email}
                              </Typography>
                            </Box>
                          )}
                          {customer?.phone && (
                            <Box>
                              <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                                Phone
                              </Typography>
                              <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.85rem', mt: 0.5 }}>
                                {customer.phone}
                              </Typography>
                            </Box>
                          )}
                          <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
                            <Box>
                              <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.65rem' }}>
                                Total Orders
                              </Typography>
                              <Typography variant="h6" sx={{ fontWeight: 700, color: '#1565c0', fontSize: '1.1rem' }}>
                                {totalOrders}
                              </Typography>
                            </Box>
                            <Box>
                              <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.65rem' }}>
                                Total Spent
                              </Typography>
                              <Typography variant="h6" sx={{ fontWeight: 700, color: '#10b981', fontSize: '1.1rem' }}>
                                QAR {totalSpent.toFixed(2)}
                              </Typography>
                            </Box>
                          </Box>
                        </Box>
                      </Card>
                    );
                  })()}
                </Grid>

                {/* Pickup Location Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#f0fdf4', 
                    border: '1px solid #bbf7d0', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Pickup Location
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem' }}>
                        {viewOrder.pickup}
                      </Typography>
                    </Box>
                  </Card>
                </Grid>

                {/* Delivery Location Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#fff7ed', 
                    border: '1px solid #fed7aa', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Delivery Location
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem' }}>
                        {viewOrder.delivery}
                      </Typography>
                    </Box>
                  </Card>
                </Grid>

                {/* Assigned Drivers Card */}
                {viewOrder.drivers && viewOrder.drivers.length > 0 && (
                  <Grid item xs={12}>
                    <Card sx={{ 
                      backgroundColor: '#f0f9ff', 
                      border: '1px solid #bae6fd', 
                      borderRadius: '12px', 
                      p: 2.5,
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                          Assigned Drivers ({viewOrder.drivers.length})
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                        {viewOrder.drivers.map((driverName, index) => {
                          const driver = getDriverDetails(driverName);
                          return (
                            <Card key={index} sx={{ 
                              flex: '1 1 calc(50% - 8px)',
                              minWidth: '250px',
                              backgroundColor: 'white',
                              border: '1px solid #e5e7eb',
                              borderRadius: '8px',
                              p: 2,
                            }}>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Box>
                                  <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                                    Driver Name
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.95rem', mt: 0.5 }}>
                                    {driverName}
                                  </Typography>
                                </Box>
                                {driver && (
                                  <>
                                    <Box>
                                      <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                                        Phone
                                      </Typography>
                                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.85rem', mt: 0.5 }}>
                                        {driver.phone}
                                      </Typography>
                                    </Box>
                                    <Box>
                                      <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                                        Vehicle
                                      </Typography>
                                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#3f51b5', fontSize: '0.85rem', mt: 0.5 }}>
                                        {driver.vehicle || 'Not assigned'}
                                      </Typography>
                                    </Box>
                                    {driver.status && (
                                      <Box>
                                        <Chip
                                          label={driver.status}
                                          size="small"
                                          color={driver.status === 'Active' ? 'success' : driver.status === 'Busy' ? 'error' : 'default'}
                                          sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                                        />
                                      </Box>
                                    )}
                                  </>
                                )}
                              </Box>
                            </Card>
                          );
                        })}
                      </Box>
                    </Card>
                  </Grid>
                )}

                {/* Job Status Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#f5f5f5', 
                    border: '1px solid #e0e0e0', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Circle sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Job Status
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                      <Chip
                        label={viewOrder.status}
                        color={getStatusColor(viewOrder.status)}
                        sx={{ fontWeight: 600, fontSize: '0.85rem' }}
                      />
                    </Box>
                  </Card>
                </Grid>

                {/* Receipt Card */}
                {viewOrder.receiptUrl && (
                  <Grid item xs={12} md={6}>
                    <Card sx={{ 
                      backgroundColor: '#fef3c7', 
                      border: '1px solid #fcd34d', 
                      borderRadius: '12px', 
                      p: 2.5,
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <PictureAsPdf sx={{ fontSize: 18, color: '#3f51b5' }} />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                          Documents
                        </Typography>
                      </Box>
                      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                        <Button
                          variant="outlined"
                          href={viewOrder.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          startIcon={<PictureAsPdf />}
                          sx={{
                            textTransform: 'none',
                            borderRadius: '8px',
                            borderColor: '#f59e0b',
                            color: '#92400e',
                            fontWeight: 600,
                            '&:hover': {
                              borderColor: '#d97706',
                              backgroundColor: '#fef3c7',
                            },
                          }}
                        >
                          View Documents
                        </Button>
                      </Box>
                    </Card>
                  </Grid>
                )}

                {/* Total Amount Card */}
                <Grid item xs={12} md={4}>
                  <Card sx={{ 
                    backgroundColor: '#1e293b', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <AttachMoney sx={{ fontSize: 18, color: 'white' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
                        Total Amount
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <Typography variant="h4" sx={{ fontWeight: 700, color: 'white', fontSize: '2rem' }}>
                        {viewOrder.amount}
                      </Typography>
                    </Box>
                  </Card>
                </Grid>

                {/* Paid Amount Card */}
                <Grid item xs={12} md={4}>
                  <Card sx={{ 
                    backgroundColor: '#10b981', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <CheckCircle sx={{ fontSize: 18, color: 'white' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
                        Paid Amount
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <Typography variant="h4" sx={{ fontWeight: 700, color: 'white', fontSize: '2rem' }}>
                        {viewOrder.paidAmount || 'QAR 0'}
                      </Typography>
                    </Box>
                  </Card>
                </Grid>

                {/* Outstanding Card */}
                <Grid item xs={12} md={4}>
                  <Card sx={{ 
                    backgroundColor: viewOrder.outstanding && parseFloat(viewOrder.outstanding.replace('QAR', '').trim()) > 0 ? '#ef4444' : '#6b7280',
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Circle sx={{ fontSize: 18, color: 'white' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
                        Outstanding
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <Typography variant="h4" sx={{ fontWeight: 700, color: 'white', fontSize: '2rem' }}>
                        {viewOrder.outstanding || 'QAR 0'}
                      </Typography>
                      {viewOrder.outstanding && parseFloat(viewOrder.outstanding.replace('QAR', '').trim()) === 0 && (
                        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', mt: 0.5 }}>
                          Fully paid
                        </Typography>
                      )}
                    </Box>
                  </Card>
                </Grid>

                {/* Progress Updates Section */}
                {viewOrder.progress && viewOrder.progress.length > 0 && (
                  <Grid item xs={12}>
                    <Card sx={{ 
                      backgroundColor: 'white', 
                      borderRadius: '12px', 
                      p: 3,
                      border: '2px solid #e3f2fd',
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
                        <Timeline sx={{ fontSize: 22, color: '#3f51b5' }} />
                        <Typography variant="h6" sx={{ fontWeight: 700, color: '#374151' }}>
                          Progress Updates
                        </Typography>
                        <Chip 
                          label={`${viewOrder.progress.length} Update${viewOrder.progress.length !== 1 ? 's' : ''}`}
                          size="small"
                          sx={{ 
                            ml: 1,
                            backgroundColor: '#e3f2fd',
                            color: '#1565c0',
                            fontWeight: 600,
                          }}
                        />
                      </Box>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {viewOrder.progress.map((progress, index) => (
                          <Card 
                            key={progress.id}
                            sx={{ 
                              p: 2.5, 
                              backgroundColor: '#fafafa',
                              borderLeft: '4px solid #3f51b5',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', mb: 1.5 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Chip 
                                  label={`Update ${index + 1}`}
                                  size="small"
                                  sx={{ 
                                    backgroundColor: '#1e293b',
                                    color: 'white',
                                    fontWeight: 600,
                                    fontSize: '0.75rem',
                                  }}
                                />
                                <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600 }}>
                                  {progress.timestamp}
                                </Typography>
                              </Box>
                            </Box>
                            <Typography variant="body2" sx={{ color: '#374151', mb: 1.5, fontSize: '0.95rem' }}>
                              {progress.description}
                            </Typography>
                            <Box sx={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: 0.5, 
                              backgroundColor: '#e3f2fd',
                              px: 1.5,
                              py: 0.75,
                              borderRadius: '6px',
                              width: 'fit-content',
                            }}>
                              <LocationOn sx={{ fontSize: 18, color: '#1565c0' }} />
                              <Typography variant="body2" sx={{ color: '#1565c0', fontWeight: 600, fontSize: '0.9rem' }}>
                                {progress.location}
                              </Typography>
                            </Box>
                          </Card>
                        ))}
                      </Box>
                    </Card>
                  </Grid>
                )}

                {/* Linked Quotation Section */}
                {viewOrder.linkedQuotationId && (
                  <Grid item xs={12}>
                    <Card sx={{ 
                      backgroundColor: 'white', 
                      borderRadius: '12px', 
                      p: 3,
                      border: '2px solid #dbeafe',
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Receipt sx={{ fontSize: 22, color: '#2563eb' }} />
                          <Typography variant="h6" sx={{ fontWeight: 700, color: '#374151' }}>
                            Linked Quotation
                          </Typography>
                          <Chip 
                            label="Attached"
                            size="small"
                            sx={{ 
                              ml: 1,
                              backgroundColor: '#dbeafe',
                              color: '#1e40af',
                              fontWeight: 600,
                            }}
                          />
                        </Box>
                        <Button
                          variant="outlined"
                          size="small"
                          onClick={() => {
                            const linkedQuotation = quotations.find(q => q.id === viewOrder.linkedQuotationId);
                            if (linkedQuotation) {
                              setSelectedQuotation(linkedQuotation);
                              setOpenViewQuotationModal(true);
                            }
                          }}
                          sx={{
                            textTransform: 'none',
                            borderRadius: '8px',
                            borderColor: '#2563eb',
                            color: '#2563eb',
                            fontWeight: 600,
                            '&:hover': {
                              borderColor: '#1d4ed8',
                              backgroundColor: '#eff6ff',
                            },
                          }}
                        >
                          View Quotation
                        </Button>
                      </Box>
                      {(() => {
                        const linkedQuotation = quotations.find(q => q.id === viewOrder.linkedQuotationId);
                        if (!linkedQuotation) return <Typography variant="body2" color="text.secondary">Quotation not found</Typography>;
                        return (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <Grid container spacing={2}>
                              <Grid item xs={12} sm={4}>
                                <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600 }}>
                                  Quotation Number
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                  {linkedQuotation.quotationNo}
                                </Typography>
                              </Grid>
                              <Grid item xs={12} sm={4}>
                                <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600 }}>
                                  Date
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 600, color: '#374151' }}>
                                  {linkedQuotation.date}
                                </Typography>
                              </Grid>
                              <Grid item xs={12} sm={4}>
                                <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600 }}>
                                  Validity
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 600, color: '#374151' }}>
                                  {linkedQuotation.validity}
                                </Typography>
                              </Grid>
                            </Grid>
                            <Divider />
                            <Box>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: '#374151' }}>
                                Locations ({linkedQuotation.locations.length})
                              </Typography>
                              {linkedQuotation.locations.map((loc, idx) => (
                                <Typography key={idx} variant="body2" sx={{ color: '#6b7280', mb: 0.5 }}>
                                  • {loc.location} - {loc.truckType} ({loc.commodity})
                                </Typography>
                              ))}
                            </Box>
                          </Box>
                        );
                      })()}
                    </Card>
                  </Grid>
                )}
              </Grid>

              {/* Modal Footer */}
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'space-between', mt: 4 }}>
                <Button
                  variant="contained"
                  startIcon={<Download />}
                  onClick={exportToPDF}
                  sx={{
                    textTransform: 'none',
                    borderRadius: '8px',
                    px: 3,
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    },
                  }}
                >
                  Export as PDF
                </Button>
                <Button
                  variant="contained"
                  onClick={handleCloseViewModal}
                  sx={{
                    textTransform: 'none',
                    borderRadius: '8px',
                    px: 3,
                    background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                    },
                  }}
                >
                  Close
                </Button>
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* Outstanding Update Amount Modal */}
      <Dialog
        open={openOutstandingUpdateModal}
        onClose={handleCloseOutstandingUpdateModal}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AttachMoney sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Update Payment
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Apply payment to outstanding orders
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseOutstandingUpdateModal}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          {selectedOutstandingCustomer && (
            <Box sx={{ p: 4, backgroundColor: 'white' }}>
              <Grid container spacing={3}>
                {/* Customer Info */}
                <Grid item xs={12}>
                  <Card sx={{ 
                    backgroundColor: '#f8fafc', 
                    border: '1px solid #e2e8f0', 
                    borderRadius: '12px', 
                    p: 2.5,
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                      <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                        Customer
                      </Typography>
                    </Box>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b', mb: 2 }}>
                      {selectedOutstandingCustomer.customer}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 3 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                          Outstanding Orders
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 700, color: '#dc2626', fontSize: '1.1rem', mt: 0.5 }}>
                          {selectedOutstandingCustomer.orders.length}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                          Total Outstanding
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 700, color: '#dc2626', fontSize: '1.1rem', mt: 0.5 }}>
                          QAR {selectedOutstandingCustomer.orders.reduce((sum, order) => {
                            const outstanding = parseFloat(order.outstanding.replace('QAR', '').trim());
                            return sum + outstanding;
                          }, 0).toLocaleString()}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Payment Amount Input */}
                <Grid item xs={12}>
                  <Box sx={{ mb: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                      <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                        Payment Amount (QAR)
                      </Typography>
                    </Box>
                    <TextField
                      fullWidth
                      type="number"
                      value={updatePaymentAmount}
                      onChange={(e) => setUpdatePaymentAmount(e.target.value)}
                      onWheel={(e) => (e.target as HTMLElement).blur()}
                      placeholder="Enter payment amount"
                      InputProps={{
                        startAdornment: (
                          <Typography sx={{ color: '#64748b', mr: 1, fontWeight: 600 }}>QAR</Typography>
                        ),
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: '8px',
                          backgroundColor: '#f8fafc',
                          '& fieldset': {
                            borderColor: '#e2e8f0',
                          },
                          '&:hover fieldset': {
                            borderColor: '#3f51b5',
                          },
                          '&.Mui-focused fieldset': {
                            borderColor: '#3f51b5',
                          },
                        },
                        '& input': {
                          fontSize: '1.2rem',
                          fontWeight: 700,
                          color: '#1e293b',
                        },
                      }}
                    />
                  </Box>
                </Grid>

                {/* Info Note */}
                <Grid item xs={12}>
                  <Card sx={{ 
                    backgroundColor: '#eff6ff', 
                    border: '1px solid #93c5fd', 
                    borderRadius: '8px', 
                    p: 2,
                  }}>
                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                      <InfoOutlined sx={{ fontSize: 20, color: '#3f51b5' }} />
                      <Box>
                        <Typography variant="body2" sx={{ color: '#1e40af', fontWeight: 600, mb: 0.5 }}>
                          Payment Distribution
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#1e3a8a', lineHeight: 1.6 }}>
                          The payment will be automatically distributed across outstanding orders, starting with the oldest orders first.
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Order Preview */}
                <Grid item xs={12}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b', mb: 1.5 }}>
                    Outstanding Orders
                  </Typography>
                  <Box sx={{ 
                    maxHeight: '200px', 
                    overflowY: 'auto',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    p: 1.5,
                    backgroundColor: '#f8fafc',
                  }}>
                    {selectedOutstandingCustomer.orders.map((order, index) => (
                      <Box 
                        key={index}
                        sx={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center',
                          py: 1,
                          px: 1.5,
                          mb: index < selectedOutstandingCustomer.orders.length - 1 ? 1 : 0,
                          backgroundColor: 'white',
                          borderRadius: '6px',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                            {order.jobNo}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#64748b' }}>
                            {order.date}
                          </Typography>
                        </Box>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#dc2626' }}>
                          {order.outstanding}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Grid>

                {/* Action Buttons */}
                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 1 }}>
                    <Button
                      variant="outlined"
                      onClick={handleCloseOutstandingUpdateModal}
                      disabled={saving}
                      startIcon={<Close />}
                      sx={{
                        textTransform: 'none',
                        borderRadius: '8px',
                        px: 3,
                        color: '#6b7280',
                        borderColor: '#d1d5db',
                        '&:hover': {
                          borderColor: '#9ca3af',
                          backgroundColor: '#f9fafb',
                        },
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="contained"
                      onClick={handleSavePaymentUpdate}
                      disabled={saving || !updatePaymentAmount}
                      startIcon={saving ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : <AttachMoney />}
                      sx={{
                        textTransform: 'none',
                        borderRadius: '8px',
                        px: 3,
                        color: '#fff !important',
                        background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                        },
                        '& .MuiButton-startIcon': {
                          color: '#fff',
                        },
                      }}
                    >
                      {saving ? 'Updating...' : 'Apply Payment'}
                    </Button>
                  </Box>
                </Grid>
              </Grid>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* Outstanding View Modal */}
      <Dialog
        open={openOutstandingViewModal}
        onClose={handleCloseOutstandingViewModal}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '700px',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogContent sx={{ p: 0, overflow: 'hidden' }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Outstanding Payments
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Customer outstanding orders summary
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseOutstandingViewModal}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          {(() => {
            console.log('[Outstanding Modal Body] Rendering, selectedOutstandingCustomer:', selectedOutstandingCustomer);
            console.log('[Outstanding Modal Body] Has customer?', !!selectedOutstandingCustomer);
            if (selectedOutstandingCustomer) {
              console.log('[Outstanding Modal Body] Customer:', selectedOutstandingCustomer.customer);
              console.log('[Outstanding Modal Body] Number of orders:', selectedOutstandingCustomer.orders.length);
            }
            return selectedOutstandingCustomer ? (
            <Box sx={{ p: 4, backgroundColor: 'white', overflowY: 'auto', maxHeight: 'calc(90vh - 100px)' }}>
              <Grid container spacing={2.5}>
                {/* Customer Details Card */}
                <Grid item xs={12}>
                  {(() => {
                    const { customer, totalOrders, totalSpent } = getCustomerDetails(selectedOutstandingCustomer.customer);
                    const totalOutstanding = selectedOutstandingCustomer.orders.reduce((sum, order) => {
                      const outstanding = parseFloat(order.outstanding.replace('QAR', '').trim());
                      return sum + outstanding;
                    }, 0);
                    
                    return (
                      <Card sx={{ 
                        backgroundColor: '#f8fafc', 
                        border: '1px solid #e2e8f0', 
                        borderRadius: '12px', 
                        p: 2.5,
                      }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                          <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b', fontSize: '0.9rem' }}>
                            Customer Details
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                          <Box>
                            <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                              Name
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 700, color: '#1e293b', fontSize: '1rem', mt: 0.5 }}>
                              {selectedOutstandingCustomer.customer}
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', gap: 3 }}>
                            {customer?.email && (
                              <Box>
                                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                  Email
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600, color: '#3f51b5', fontSize: '0.85rem', mt: 0.5 }}>
                                  {customer.email}
                                </Typography>
                              </Box>
                            )}
                            {customer?.phone && (
                              <Box>
                                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                  Phone
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem', mt: 0.5 }}>
                                  {customer.phone}
                                </Typography>
                              </Box>
                            )}
                          </Box>
                        </Box>
                      </Card>
                    );
                  })()}
                </Grid>

                {/* Payment Summary Cards */}
                <Grid item xs={12} md={4}>
                  <Card sx={{ 
                    backgroundColor: '#fef2f2', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    border: '1px solid #fecaca',
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Receipt sx={{ fontSize: 18, color: '#dc2626' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b', fontSize: '0.9rem' }}>
                        Total Orders
                      </Typography>
                    </Box>
                    <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <Typography variant="h4" sx={{ fontWeight: 700, color: '#dc2626', fontSize: '2rem' }}>
                        {selectedOutstandingCustomer.orders.length}
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.75rem', mt: 0.5 }}>
                        Outstanding Orders
                      </Typography>
                    </Box>
                  </Card>
                </Grid>

                <Grid item xs={12} md={4}>
                  {(() => {
                    const totalAmount = selectedOutstandingCustomer.orders.reduce((sum, order) => {
                      const amount = parseFloat(order.amount.replace('QAR', '').trim());
                      return sum + amount;
                    }, 0);
                    
                    return (
                      <Card sx={{ 
                        backgroundColor: '#1e293b', 
                        borderRadius: '12px', 
                        p: 2.5,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column'
                      }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                          <AttachMoney sx={{ fontSize: 18, color: 'white' }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
                            Total Amount
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <Typography variant="h4" sx={{ fontWeight: 700, color: 'white', fontSize: '2rem' }}>
                            QAR {totalAmount.toLocaleString()}
                          </Typography>
                        </Box>
                      </Card>
                    );
                  })()}
                </Grid>

                <Grid item xs={12} md={4}>
                  {(() => {
                    const totalOutstanding = selectedOutstandingCustomer.orders.reduce((sum, order) => {
                      const outstanding = parseFloat(order.outstanding.replace('QAR', '').trim());
                      return sum + outstanding;
                    }, 0);
                    
                    return (
                      <Card sx={{ 
                        backgroundColor: '#ef4444',
                        borderRadius: '12px', 
                        p: 2.5,
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)',
                      }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                          <Circle sx={{ fontSize: 18, color: 'white' }} />
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
                            Total Outstanding
                          </Typography>
                        </Box>
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <Typography variant="h4" sx={{ fontWeight: 700, color: 'white', fontSize: '2rem' }}>
                            QAR {totalOutstanding.toLocaleString()}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.9)', fontSize: '0.75rem', mt: 1 }}>
                            Payment Required
                          </Typography>
                        </Box>
                      </Card>
                    );
                  })()}
                </Grid>

                {/* Orders List */}
                <Grid item xs={12}>
                  <Card sx={{ 
                    backgroundColor: '#f8fafc', 
                    borderRadius: '12px', 
                    p: 3,
                    border: '1px solid #e2e8f0',
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
                      <Receipt sx={{ fontSize: 22, color: '#3f51b5' }} />
                      <Typography variant="h6" sx={{ fontWeight: 700, color: '#1e293b' }}>
                        Outstanding Orders
                      </Typography>
                      <Chip 
                        label={`${selectedOutstandingCustomer.orders.length} Order${selectedOutstandingCustomer.orders.length !== 1 ? 's' : ''}`}
                        size="small"
                        sx={{ 
                          ml: 1,
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          fontWeight: 600 
                        }}
                      />
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {selectedOutstandingCustomer.orders.map((order, index) => (
                        <Card 
                          key={index}
                          sx={{ 
                            p: 2.5, 
                            backgroundColor: 'white',
                            borderLeft: '4px solid #dc2626',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                            border: '1px solid #f1f5f9',
                          }}
                        >
                          <Grid container spacing={2}>
                            <Grid item xs={12} md={6}>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                <Box>
                                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                    Job No.
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#dc2626', fontSize: '0.95rem', mt: 0.3 }}>
                                    {order.jobNo}
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                    Date
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 600, color: '#1e293b', fontSize: '0.85rem', mt: 0.3 }}>
                                    {order.date}
                                  </Typography>
                                </Box>
                              </Box>
                            </Grid>
                            <Grid item xs={12} md={6}>
                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                <Box>
                                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                    Total Amount
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem', mt: 0.3 }}>
                                    {order.amount}
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                    Outstanding
                                  </Typography>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#ef4444', fontSize: '0.95rem', mt: 0.3 }}>
                                    {order.outstanding}
                                  </Typography>
                                </Box>
                              </Box>
                            </Grid>
                            <Grid item xs={12}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.7rem' }}>
                                  Status:
                                </Typography>
                                <Chip
                                  label={order.status}
                                  size="small"
                                  sx={{
                                    height: '22px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    bgcolor: order.status === 'Completed' ? '#d1fae5' : order.status === 'On Process' ? '#fef3c7' : '#dbeafe',
                                    color: order.status === 'Completed' ? '#065f46' : order.status === 'On Process' ? '#92400e' : '#1e40af',
                                  }}
                                />
                              </Box>
                            </Grid>
                          </Grid>
                        </Card>
                      ))}
                    </Box>
                  </Card>
                </Grid>

                {/* Action Buttons */}
                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                    <Button
                      variant="outlined"
                      onClick={handleCloseOutstandingViewModal}
                      sx={{
                        borderRadius: '8px',
                        textTransform: 'none',
                        fontWeight: 600,
                      }}
                    >
                      Close
                    </Button>
                  </Box>
                </Grid>
              </Grid>
            </Box>
            ) : (
              <Box sx={{ p: 4, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  No order data available
                </Typography>
              </Box>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* View Quotation Modal (Read-only) */}
      <Dialog
        open={openViewQuotationModal}
        onClose={() => {
          console.log('Closing view quotation modal');
          setOpenViewQuotationModal(false);
          setSelectedQuotation(null);
        }}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '12px',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {selectedQuotation && (
            <Box sx={{ position: 'relative' }}>
              {/* Close Button */}
              <IconButton
                onClick={() => {
                  console.log('Close button clicked in view quotation modal');
                  setOpenViewQuotationModal(false);
                  setSelectedQuotation(null);
                }}
                sx={{
                  position: 'absolute',
                  right: 8,
                  top: 8,
                  zIndex: 1,
                  bgcolor: 'white',
                  boxShadow: 2,
                  '&:hover': { bgcolor: '#f5f5f5' },
                }}
              >
                <Close />
              </IconButton>

              {/* Header Image */}
              <Box
                component="img"
                src="/quotation media/header.png"
                alt="Header"
                sx={{
                  width: '100%',
                  display: 'block',
                }}
              />

              {/* Quotation Title */}
              <Box
                sx={{
                  bgcolor: '#d1d5db',
                  py: 2,
                  textAlign: 'center',
                }}
              >
                <Typography variant="h4" sx={{ fontWeight: 700, color: '#000' }}>
                  Quotation
                </Typography>
              </Box>

              {/* Date, Quotation #, Validity - Read Only */}
              <Box sx={{ px: 4, py: 2, bgcolor: '#e5e7eb' }}>
                <Grid container spacing={2}>
                  <Grid item xs={4}>
                    <Typography variant="body2" sx={{ textAlign: 'center', fontStyle: 'italic', mb: 0.5 }}>
                      Date
                    </Typography>
                    <Box sx={{ bgcolor: 'white', p: 1, borderRadius: '4px', textAlign: 'center' }}>
                      <Typography variant="body2">{selectedQuotation.date}</Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, mb: 0.5 }}>
                      Quotation #
                    </Typography>
                    <Box sx={{ bgcolor: 'white', p: 1, borderRadius: '4px', textAlign: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedQuotation.quotationNo}</Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, mb: 0.5 }}>
                      Validity
                    </Typography>
                    <Box sx={{ bgcolor: 'white', p: 1, borderRadius: '4px', textAlign: 'center' }}>
                      <Typography variant="body2">{selectedQuotation.validity}</Typography>
                    </Box>
                  </Grid>
                </Grid>
              </Box>

              {/* Enquiry Text */}
              <Box sx={{ px: 4, py: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  As per your enquiry, we are pleased to offer you the best possible land freight charges are below.
                </Typography>
              </Box>

              {/* Locations Table - Read Only */}
              {selectedQuotation.locations && selectedQuotation.locations.length > 0 && (
                <Box sx={{ px: 4, pb: 2 }}>
                  <Table size="small" sx={{ border: '1px solid #d1d5db' }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#d1d5db' }}>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Location</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Truck Type</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Commodity</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Unit Rate</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedQuotation.locations.map((loc, index) => (
                        <TableRow key={index}>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{loc.location}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{loc.truckType}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{loc.commodity}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{loc.unitRate}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}

              {/* Descriptions Table - Read Only */}
              {selectedQuotation.descriptions && selectedQuotation.descriptions.length > 0 && (
                <Box sx={{ px: 4, pb: 2 }}>
                  <Table size="small" sx={{ border: '1px solid #d1d5db' }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#d1d5db' }}>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Description</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Truck Type</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Unit</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Qty</TableCell>
                        <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Net Total</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedQuotation.descriptions.map((desc, index) => (
                        <TableRow key={index}>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{desc.description}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{desc.truckType}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{desc.unit}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{desc.qty}</TableCell>
                          <TableCell sx={{ border: '1px solid #d1d5db' }}>{desc.netTotal}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}

              {/* Terms and Conditions - Read Only */}
              <Box sx={{ px: 4, pb: 2 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                  Terms and Conditions
                </Typography>
                <Box sx={{ bgcolor: '#f9fafb', p: 2, borderRadius: '4px', border: '1px solid #e5e7eb' }}>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                    {selectedQuotation.termsAndConditions}
                  </Typography>
                </Box>
              </Box>

              {/* Signature and Seal */}
              <Box sx={{ px: 4, pb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <Box component="img" src="/quotation media/signature.png" alt="Signature" sx={{ height: 80 }} />
                <Box component="img" src="/quotation media/Seal.png" alt="Seal" sx={{ height: 100 }} />
              </Box>

              {/* Bottom Image */}
              <Box component="img" src="/quotation media/bottom.png" alt="Footer" sx={{ width: '100%', display: 'block' }} />

              {/* Export Button */}
              <Box sx={{ p: 3, display: 'flex', justifyContent: 'center', bgcolor: '#f9fafb' }}>
                <Button
                  variant="contained"
                  startIcon={<PictureAsPdf />}
                  onClick={exportQuotationToPDF}
                  sx={{
                    textTransform: 'none',
                    borderRadius: '8px',
                    px: 4,
                    py: 1.5,
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    },
                  }}
                >
                  Export as PDF
                </Button>
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* Quotation Modal */}
      <Dialog
        open={openQuotationModal}
        onClose={() => setOpenQuotationModal(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '12px',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          <Box sx={{ position: 'relative' }}>
            {/* Close Button */}
            <IconButton
              onClick={() => setOpenQuotationModal(false)}
              sx={{
                position: 'absolute',
                right: 8,
                top: 8,
                zIndex: 1,
                bgcolor: 'white',
                boxShadow: 2,
                '&:hover': { bgcolor: '#f5f5f5' },
              }}
            >
              <Close />
            </IconButton>

            {/* Header Image */}
            <Box
              component="img"
              src="/quotation media/header.png"
              alt="Header"
              sx={{
                width: '100%',
                display: 'block',
              }}
            />

            {/* Quotation Title */}
            <Box
              sx={{
                bgcolor: '#d1d5db',
                py: 2,
                textAlign: 'center',
              }}
            >
              <Typography variant="h4" sx={{ fontWeight: 700, color: '#000' }}>
                {selectedQuotation ? 'Edit Quotation' : 'Create Quotation'}
              </Typography>
            </Box>

            {/* Date, Quotation #, Validity */}
            <Box sx={{ px: 4, py: 2, bgcolor: '#e5e7eb' }}>
              <Grid container spacing={2}>
                <Grid item xs={4}>
                  <Typography variant="body2" sx={{ textAlign: 'center', fontStyle: 'italic', mb: 0.5 }}>
                    Date
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    value={quotationData.date}
                    onChange={(e) => setQuotationData({ ...quotationData, date: e.target.value })}
                    sx={{ bgcolor: 'white' }}
                  />
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, mb: 0.5 }}>
                    Quotation #
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    value={quotationData.quotationNo}
                    onChange={(e) => setQuotationData({ ...quotationData, quotationNo: e.target.value })}
                    sx={{ bgcolor: 'white' }}
                  />
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="body2" sx={{ textAlign: 'center', fontWeight: 700, mb: 0.5 }}>
                    Validity
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    value={quotationData.validity}
                    onChange={(e) => setQuotationData({ ...quotationData, validity: e.target.value })}
                    sx={{ bgcolor: 'white' }}
                  />
                </Grid>
              </Grid>
            </Box>

            {/* Enquiry Text */}
            <Box sx={{ px: 4, py: 2 }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                As per your enquiry, we are pleased to offer you the best possible land freight charges are below.
              </Typography>
            </Box>

            {/* First Table - Location, Truck Type, Commodity, Unit Rate */}
            <Box sx={{ px: 4, pb: 2 }}>
              <Table size="small" sx={{ border: '1px solid #d1d5db' }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: '#d1d5db' }}>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Location</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Truck Type</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Commodity</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Unit Rate</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {quotationData.locations.map((loc, index) => (
                    <TableRow key={index}>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={loc.location}
                          onChange={(e) => {
                            const newLocations = [...quotationData.locations];
                            newLocations[index].location = e.target.value;
                            setQuotationData({ ...quotationData, locations: newLocations });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={loc.truckType}
                          onChange={(e) => {
                            const newLocations = [...quotationData.locations];
                            newLocations[index].truckType = e.target.value;
                            setQuotationData({ ...quotationData, locations: newLocations });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={loc.commodity}
                          onChange={(e) => {
                            const newLocations = [...quotationData.locations];
                            newLocations[index].commodity = e.target.value;
                            setQuotationData({ ...quotationData, locations: newLocations });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={loc.unitRate}
                          onChange={(e) => {
                            const newLocations = [...quotationData.locations];
                            newLocations[index].unitRate = e.target.value;
                            setQuotationData({ ...quotationData, locations: newLocations });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Button
                size="small"
                startIcon={<Add />}
                onClick={() => setQuotationData({
                  ...quotationData,
                  locations: [...quotationData.locations, { location: '', truckType: '', commodity: '', unitRate: '' }]
                })}
                sx={{ mt: 1 }}
              >
                Add Row
              </Button>
            </Box>

            {/* Second Table - Descriptions */}
            <Box sx={{ px: 4, pb: 2 }}>
              <Table size="small" sx={{ border: '1px solid #d1d5db' }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: '#d1d5db' }}>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Descriptions</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Truck Type</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Unit</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Qty</TableCell>
                    <TableCell sx={{ fontWeight: 700, border: '1px solid #9ca3af' }}>Net Total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {quotationData.descriptions.map((desc, index) => (
                    <TableRow key={index}>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={desc.description}
                          onChange={(e) => {
                            const newDescriptions = [...quotationData.descriptions];
                            newDescriptions[index].description = e.target.value;
                            setQuotationData({ ...quotationData, descriptions: newDescriptions });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={desc.truckType}
                          onChange={(e) => {
                            const newDescriptions = [...quotationData.descriptions];
                            newDescriptions[index].truckType = e.target.value;
                            setQuotationData({ ...quotationData, descriptions: newDescriptions });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={desc.unit}
                          onChange={(e) => {
                            const newDescriptions = [...quotationData.descriptions];
                            newDescriptions[index].unit = e.target.value;
                            setQuotationData({ ...quotationData, descriptions: newDescriptions });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={desc.qty}
                          onChange={(e) => {
                            const newDescriptions = [...quotationData.descriptions];
                            newDescriptions[index].qty = e.target.value;
                            setQuotationData({ ...quotationData, descriptions: newDescriptions });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ border: '1px solid #d1d5db', p: 0.5 }}>
                        <TextField
                          fullWidth
                          size="small"
                          value={desc.netTotal}
                          onChange={(e) => {
                            const newDescriptions = [...quotationData.descriptions];
                            newDescriptions[index].netTotal = e.target.value;
                            setQuotationData({ ...quotationData, descriptions: newDescriptions });
                          }}
                          variant="standard"
                          InputProps={{ disableUnderline: true }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Button
                size="small"
                startIcon={<Add />}
                onClick={() => setQuotationData({
                  ...quotationData,
                  descriptions: [...quotationData.descriptions, { description: '', truckType: '', unit: '', qty: '', netTotal: '' }]
                })}
                sx={{ mt: 1 }}
              >
                Add Row
              </Button>
            </Box>

            {/* Terms and Conditions */}
            <Box sx={{ px: 4, pb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Terms and Conditions
                </Typography>
                <Button
                  size="small"
                  startIcon={editingTerms ? <CheckCircle /> : <Edit />}
                  onClick={() => setEditingTerms(!editingTerms)}
                  sx={{ textTransform: 'none' }}
                >
                  {editingTerms ? 'Save' : 'Edit'}
                </Button>
              </Box>
              {editingTerms ? (
                <TextField
                  fullWidth
                  multiline
                  rows={10}
                  value={quotationData.termsAndConditions}
                  onChange={(e) => setQuotationData({ ...quotationData, termsAndConditions: e.target.value })}
                  variant="outlined"
                  sx={{
                    '& .MuiOutlinedinput-root': {
                      fontSize: '0.75rem',
                    },
                  }}
                />
              ) : (
                <Typography variant="body2" sx={{ fontSize: '0.75rem', lineHeight: 1.4, whiteSpace: 'pre-line' }}>
                  {quotationData.termsAndConditions}
                </Typography>
              )}
            </Box>

            {/* Signature and Seal */}
            <Box sx={{ px: 4, pb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <Box
                component="img"
                src="/quotation media/signature.png"
                alt="Signature"
                sx={{
                  height: 60,
                  objectFit: 'contain',
                }}
              />
              <Box
                component="img"
                src="/quotation media/Seal.png"
                alt="Seal"
                sx={{
                  height: 80,
                  objectFit: 'contain',
                }}
              />
            </Box>

            {/* Bottom Image */}
            <Box
              component="img"
              src="/quotation media/bottom.png"
              alt="Bottom"
              sx={{
                width: '100%',
                display: 'block',
              }}
            />

            {/* Action Buttons */}
            <Box sx={{ p: 3, display: 'flex', gap: 2, justifyContent: 'center', borderTop: '1px solid #e5e7eb' }}>
              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={handleCreateQuotation}
                disabled={saving}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  },
                }}
              >
                {saving 
                  ? (selectedQuotation ? 'Updating...' : 'Creating...') 
                  : (selectedQuotation ? 'Update Quotation' : 'Create Quotation')
                }
              </Button>
              <Button
                variant="contained"
                startIcon={<PictureAsPdf />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  },
                }}
              >
                Export as PDF
              </Button>
              <Button
                variant="contained"
                onClick={() => setOpenQuotationModal(false)}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #3949ab 100%)',
                  },
                }}
              >
                Close
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Voucher Modal */}
      <Dialog
        open={openVoucherModal}
        onClose={() => { setOpenVoucherModal(false); resetVoucherForm(); }}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxHeight: '95vh',
            maxWidth: '1000px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          <Box sx={{ position: 'relative' }}>
            {/* Header */}
            <Box
              sx={{
                background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                p: 3,
                color: 'white',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Box
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: '12px',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Receipt sx={{ fontSize: 28 }} />
              </Box>
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  Cash Voucher
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.9 }}>
                  Create a new expense voucher
                </Typography>
              </Box>
              <IconButton
                onClick={() => { setOpenVoucherModal(false); resetVoucherForm(); }}
                sx={{ position: 'absolute', right: 16, top: 16, color: 'white' }}
              >
                <Close />
              </IconButton>
            </Box>

            {/* Content */}
            <Box sx={{ p: 4, maxHeight: 'calc(95vh - 200px)', overflowY: 'auto' }}>
              {/* Row 1: Date, Voucher No, Payment Mode, Time */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={3}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Date</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={voucherFormData.date}
                    onChange={(e) => handleVoucherInputChange('date', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Voucher No.</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter voucher number"
                    value={voucherFormData.voucherNo}
                    onChange={(e) => handleVoucherInputChange('voucherNo', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Payment Mode</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    select
                    value={voucherFormData.paymentMode}
                    onChange={(e) => handleVoucherInputChange('paymentMode', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  >
                    <MenuItem value="CASH">CASH</MenuItem>
                    <MenuItem value="BANK TRANSFER">BANK TRANSFER</MenuItem>
                    <MenuItem value="CHEQUE">CHEQUE</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Time</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter time"
                    value={voucherFormData.time}
                    onChange={(e) => handleVoucherInputChange('time', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
              </Grid>

              {/* Row 2: Payable To, ID # */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Payable To *</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter recipient name"
                    value={voucherFormData.payableTo}
                    onChange={(e) => handleVoucherInputChange('payableTo', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>ID #</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter ID number"
                    value={voucherFormData.idNumber}
                    onChange={(e) => handleVoucherInputChange('idNumber', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
              </Grid>

              {/* Row 3: Truck Number, INV Number, Container */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Truck Number</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter truck number"
                    value={voucherFormData.truckNumber}
                    onChange={(e) => handleVoucherInputChange('truckNumber', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>INV Number</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter invoice number"
                    value={voucherFormData.invNumber}
                    onChange={(e) => handleVoucherInputChange('invNumber', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Container</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter container number"
                    value={voucherFormData.container}
                    onChange={(e) => handleVoucherInputChange('container', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
              </Grid>

              {/* Row 4: Customer Name, Origin, Destination */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Customer Name</Typography>
                  </Box>
                  <Autocomplete
                    freeSolo
                    options={customers.map(c => c.company || c.name)}
                    value={voucherFormData.customerName}
                    onInputChange={(_, value) => handleVoucherInputChange('customerName', value)}
                    renderInput={(params) => (
                      <TextField {...params} placeholder="Select or enter customer" sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }} />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Origin Location</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="e.g., DOHA"
                    value={voucherFormData.originLocation}
                    onChange={(e) => handleVoucherInputChange('originLocation', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Destination</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="e.g., BAHRAIN"
                    value={voucherFormData.destinationLocation}
                    onChange={(e) => handleVoucherInputChange('destinationLocation', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
              </Grid>

              <Divider sx={{ my: 3 }} />

              {/* Items Table */}
              <Box sx={{ mb: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#1e293b' }}>
                    Voucher Items
                  </Typography>
                  <Button
                    variant="text"
                    size="small"
                    startIcon={<Add />}
                    onClick={addVoucherItem}
                    sx={{
                      textTransform: 'none',
                      fontSize: '0.75rem',
                      color: '#3f51b5',
                      '&:hover': { backgroundColor: '#e8eaf6' },
                    }}
                  >
                    Add Row
                  </Button>
                </Box>
                <TableContainer sx={{ border: '1px solid #d1d5db', borderRadius: '2px' }}>
                  <Table size="small" sx={{ '& .MuiTableCell-root': { border: '1px solid #d1d5db', padding: '2px 4px' } }}>
                    <TableHead>
                      <TableRow sx={{ backgroundColor: '#f3f4f6' }}>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 30, textAlign: 'center' }}>SN</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', minWidth: 100 }}>Description</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 70 }}>Cust Inv#</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 60, textAlign: 'center' }}>VH-Rent</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 55, textAlign: 'center' }}>Border 1</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 55, textAlign: 'center' }}>Border 2</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 55, textAlign: 'center' }}>Border 3</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 55, textAlign: 'center' }}>Border 4</TableCell>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.7rem', width: 65, textAlign: 'center' }}>Amount</TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 30 }}></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {voucherFormData.items.map((item, index) => (
                        <TableRow key={index} sx={{ '&:hover': { backgroundColor: '#f9fafb' } }}>
                          <TableCell sx={{ textAlign: 'center', fontSize: '0.75rem', backgroundColor: '#f9fafb' }}>{item.sn}</TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="text"
                              placeholder=""
                              value={item.description}
                              onChange={(e) => handleVoucherItemChange(index, 'description', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="text"
                              placeholder=""
                              value={item.customerInv}
                              onChange={(e) => handleVoucherItemChange(index, 'customerInv', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.vhRent}
                              onChange={(e) => handleVoucherItemChange(index, 'vhRent', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.border1}
                              onChange={(e) => handleVoucherItemChange(index, 'border1', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.border2}
                              onChange={(e) => handleVoucherItemChange(index, 'border2', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.border3}
                              onChange={(e) => handleVoucherItemChange(index, 'border3', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0 }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.border4}
                              onChange={(e) => handleVoucherItemChange(index, 'border4', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent' }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0, backgroundColor: '#fefce8' }}>
                            <input
                              type="number"
                              placeholder="0"
                              value={item.amount || ''}
                              onChange={(e) => handleVoucherItemChange(index, 'amount', e.target.value)}
                              style={{ width: '100%', border: 'none', outline: 'none', padding: '4px 6px', fontSize: '0.75rem', textAlign: 'right', backgroundColor: 'transparent', fontWeight: 600 }}
                            />
                          </TableCell>
                          <TableCell sx={{ p: 0, textAlign: 'center' }}>
                            <IconButton
                              size="small"
                              onClick={() => removeVoucherItem(index)}
                              disabled={voucherFormData.items.length === 1}
                              sx={{ color: '#ef4444', padding: '2px', '&:hover': { backgroundColor: '#fee2e2' } }}
                            >
                              <Delete sx={{ fontSize: 14 }} />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>

              <Divider sx={{ my: 3 }} />

              {/* Totals Section */}
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Total Amount</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0"
                    value={voucherFormData.totalAmount || ''}
                    onChange={(e) => handleVoucherInputChange('totalAmount', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Paid In Advance</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0"
                    value={voucherFormData.paidInAdvance}
                    onChange={(e) => handleVoucherInputChange('paidInAdvance', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>Balance</Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="0"
                    value={voucherFormData.balance || ''}
                    onChange={(e) => handleVoucherInputChange('balance', e.target.value)}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Grid>
              </Grid>

              {/* Terms & Conditions */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', mb: 1 }}>Terms & Conditions</Typography>
                <TextField
                  fullWidth
                  multiline
                  rows={3}
                  placeholder="Enter terms and conditions"
                  value={voucherFormData.termsAndConditions}
                  onChange={(e) => handleVoucherInputChange('termsAndConditions', e.target.value)}
                  sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                />
              </Box>
            </Box>

            {/* Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', p: 3, borderTop: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
              <Button
                variant="outlined"
                onClick={() => { setOpenVoucherModal(false); resetVoucherForm(); }}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  color: '#6b7280',
                  borderColor: '#d1d5db',
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveVoucher}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : null}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 4,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #303f9f 100%)',
                  },
                }}
              >
                {saving ? 'Saving...' : 'Save Voucher'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* View Voucher Modal */}
      <Dialog
        open={openViewVoucherModal}
        onClose={() => setOpenViewVoucherModal(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '800px',
            maxHeight: '90vh',
          },
        }}
      >
        <DialogContent sx={{ p: 0, overflow: 'hidden' }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Voucher Details
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Complete voucher information
              </Typography>
            </Box>
            <IconButton
              onClick={() => setOpenViewVoucherModal(false)}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          {selectedVoucher && (
            <Box sx={{ p: 4, backgroundColor: '#f9fafb', overflowY: 'auto', maxHeight: 'calc(90vh - 100px)' }}>
              <Grid container spacing={2.5}>
                {/* Voucher Information Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#fef2f2', 
                    border: '1px solid #fecaca', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Voucher Information
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Voucher No.
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#3f51b5', fontSize: '0.95rem', mt: 0.5 }}>
                          {selectedVoucher.voucherNo}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Date
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.date}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Time
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.time || '-'}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Payee Details Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#eff6ff', 
                    border: '1px solid #bfdbfe', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Payee Details
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Payable To
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.95rem', mt: 0.5 }}>
                          {selectedVoucher.payableTo}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          ID Number
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.idNumber || '-'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Payment Mode
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#10b981', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.paymentMode}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Transport Details Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#f0fdf4', 
                    border: '1px solid #bbf7d0', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Transport Details
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Truck Number
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.95rem', mt: 0.5 }}>
                          {selectedVoucher.truckNumber || '-'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Container
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.container || '-'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Inv Number
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.invNumber || '-'}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Route Details Card */}
                <Grid item xs={12} md={6}>
                  <Card sx={{ 
                    backgroundColor: '#fff7ed', 
                    border: '1px solid #fed7aa', 
                    borderRadius: '12px', 
                    p: 2.5,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Route Details
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flex: 1 }}>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Customer Name
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.95rem', mt: 0.5 }}>
                          {selectedVoucher.customerName || '-'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Origin
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.originLocation || '-'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                          Destination
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151', fontSize: '0.9rem', mt: 0.5 }}>
                          {selectedVoucher.destinationLocation || '-'}
                        </Typography>
                      </Box>
                    </Box>
                  </Card>
                </Grid>

                {/* Items Table Card */}
                <Grid item xs={12}>
                  <Card sx={{ 
                    backgroundColor: '#f5f5f5', 
                    border: '1px solid #e0e0e0', 
                    borderRadius: '12px', 
                    p: 2.5,
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Items
                      </Typography>
                    </Box>
                    <TableContainer component={Paper} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow sx={{ backgroundColor: '#f8fafc' }}>
                            <TableCell sx={{ fontWeight: 600, width: 50 }}>S/N</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Description</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Customer Inv</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>VH Rent</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Border 1</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Border 2</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Border 3</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Border 4</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>Amount</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {selectedVoucher.items?.map((item: any, index: number) => (
                            <TableRow key={index}>
                              <TableCell>{item.sn}</TableCell>
                              <TableCell>{item.description}</TableCell>
                              <TableCell>{item.customerInv}</TableCell>
                              <TableCell>{item.vhRent}</TableCell>
                              <TableCell>{item.border1}</TableCell>
                              <TableCell>{item.border2}</TableCell>
                              <TableCell>{item.border3}</TableCell>
                              <TableCell>{item.border4}</TableCell>
                              <TableCell>{item.amount}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Card>
                </Grid>

                {/* Payment Summary Card */}
                <Grid item xs={12}>
                  <Card sx={{ 
                    backgroundColor: '#faf5ff', 
                    border: '1px solid #e9d5ff', 
                    borderRadius: '12px', 
                    p: 2.5,
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                        Payment Summary
                      </Typography>
                    </Box>
                    <Grid container spacing={3}>
                      <Grid item xs={4}>
                        <Box>
                          <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                            Total Amount
                          </Typography>
                          <Typography variant="h6" sx={{ fontWeight: 700, color: '#10b981', mt: 0.5 }}>
                            QAR {selectedVoucher.totalAmount || '0'}
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={4}>
                        <Box>
                          <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                            Paid in Advance
                          </Typography>
                          <Typography variant="h6" sx={{ fontWeight: 700, color: '#3f51b5', mt: 0.5 }}>
                            QAR {selectedVoucher.paidInAdvance || '0'}
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={4}>
                        <Box>
                          <Typography variant="caption" sx={{ color: '#6b7280', fontWeight: 600, fontSize: '0.7rem' }}>
                            Balance
                          </Typography>
                          <Typography variant="h6" sx={{ fontWeight: 700, color: '#ef4444', mt: 0.5 }}>
                            QAR {selectedVoucher.balance || '0'}
                          </Typography>
                        </Box>
                      </Grid>
                    </Grid>
                  </Card>
                </Grid>

                {/* Terms & Conditions Card */}
                {selectedVoucher.termsAndConditions && (
                  <Grid item xs={12}>
                    <Card sx={{ 
                      backgroundColor: '#f0f9ff', 
                      border: '1px solid #bae6fd', 
                      borderRadius: '12px', 
                      p: 2.5,
                    }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <Description sx={{ fontSize: 18, color: '#3f51b5' }} />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#374151', fontSize: '0.9rem' }}>
                          Terms & Conditions
                        </Typography>
                      </Box>
                      <Typography variant="body2" sx={{ color: '#475569' }}>
                        {selectedVoucher.termsAndConditions}
                      </Typography>
                    </Card>
                  </Grid>
                )}

                {/* Action Buttons */}
                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 2 }}>
                    <Button
                      variant="contained"
                      startIcon={<PictureAsPdf />}
                      onClick={() => generateVoucherPDF(selectedVoucher)}
                      sx={{
                        textTransform: 'none',
                        borderRadius: '8px',
                        px: 3,
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                        },
                      }}
                    >
                      Export as PDF
                    </Button>
                    <Button
                      variant="contained"
                      onClick={() => setOpenViewVoucherModal(false)}
                      sx={{
                        textTransform: 'none',
                        borderRadius: '8px',
                        px: 3,
                        background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                        '&:hover': {
                          background: 'linear-gradient(135deg, #0f172a 0%, #303f9f 100%)',
                        },
                      }}
                    >
                      Close
                    </Button>
                  </Box>
                </Grid>
              </Grid>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Voucher Modal */}
      <Dialog
        open={openEditVoucherModal}
        onClose={() => setOpenEditVoucherModal(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '16px',
            maxWidth: '800px',
          },
        }}
      >
        <DialogContent sx={{ p: 0 }}>
          {/* Modal Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
              p: 3,
              color: 'white',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Box
              sx={{
                width: 48,
                height: 48,
                borderRadius: '12px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Edit sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Edit Voucher
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Update voucher information
              </Typography>
            </Box>
            <IconButton
              onClick={() => setOpenEditVoucherModal(false)}
              sx={{
                position: 'absolute',
                right: 16,
                top: 16,
                color: 'white',
              }}
            >
              <Close />
            </IconButton>
          </Box>

          {/* Modal Body */}
          <Box sx={{ p: 4, maxHeight: 'calc(90vh - 150px)', overflowY: 'auto' }}>
            <Grid container spacing={3}>
              {/* Voucher No */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Voucher No.
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter voucher number"
                    value={voucherFormData.voucherNo}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, voucherNo: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Date */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Date
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={voucherFormData.date}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, date: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Payable To */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Payable To
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter payee name"
                    value={voucherFormData.payableTo}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, payableTo: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* ID Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Tag sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      ID Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter ID number"
                    value={voucherFormData.idNumber}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, idNumber: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Truck Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Truck Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter truck number"
                    value={voucherFormData.truckNumber}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, truckNumber: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Inv Number */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Inv Number
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter invoice number"
                    value={voucherFormData.invNumber}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, invNumber: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Payment Mode */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Payment Mode
                    </Typography>
                  </Box>
                  <FormControl fullWidth>
                    <Select
                      value={voucherFormData.paymentMode}
                      onChange={(e) => setVoucherFormData({ ...voucherFormData, paymentMode: e.target.value })}
                      sx={{ borderRadius: '8px' }}
                    >
                      <MenuItem value="CASH">CASH</MenuItem>
                      <MenuItem value="BANK TRANSFER">BANK TRANSFER</MenuItem>
                      <MenuItem value="CHEQUE">CHEQUE</MenuItem>
                    </Select>
                  </FormControl>
                </Box>
              </Grid>

              {/* Time */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AccessTime sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Time
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="time"
                    value={voucherFormData.time}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, time: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Container */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Inventory sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Container
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter container number"
                    value={voucherFormData.container}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, container: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Customer Name */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Person sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Customer Name
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter customer name"
                    value={voucherFormData.customerName}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, customerName: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Origin */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Origin
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter origin"
                    value={voucherFormData.originLocation}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, originLocation: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Destination */}
              <Grid item xs={12} sm={6}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocalShipping sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Destination
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter destination"
                    value={voucherFormData.destinationLocation}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, destinationLocation: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Items Table */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 2 }}>
                    <Receipt sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Items
                    </Typography>
                  </Box>
                  <TableContainer component={Paper} sx={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ backgroundColor: '#f8fafc' }}>
                          <TableCell sx={{ fontWeight: 600, width: 50 }}>S/N</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Description</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Customer Inv</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>VH Rent</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Border 1</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Border 2</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Border 3</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Border 4</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Amount</TableCell>
                          <TableCell sx={{ width: 50 }}></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {voucherFormData.items.map((item, index) => (
                          <TableRow key={index}>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.sn}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].sn = Number(e.target.value);
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 50, '& .MuiInputBase-input': { p: 0.5, textAlign: 'center' } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.description}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].description = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                fullWidth
                                sx={{ '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.customerInv}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].customerInv = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 80, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.vhRent}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].vhRent = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 70, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.border1}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].border1 = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 70, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.border2}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].border2 = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 70, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.border3}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].border3 = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 70, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.border4}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].border4 = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 70, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                value={item.amount}
                                onChange={(e) => {
                                  const newItems = [...voucherFormData.items];
                                  newItems[index].amount = e.target.value;
                                  setVoucherFormData({ ...voucherFormData, items: newItems });
                                }}
                                sx={{ width: 80, '& .MuiInputBase-input': { p: 0.5 } }}
                              />
                            </TableCell>
                            <TableCell>
                              {voucherFormData.items.length > 1 && (
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    const newItems = voucherFormData.items.filter((_, i) => i !== index);
                                    setVoucherFormData({ ...voucherFormData, items: newItems });
                                  }}
                                >
                                  <Delete fontSize="small" sx={{ color: '#ef4444' }} />
                                </IconButton>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                  <Button
                    size="small"
                    startIcon={<Add />}
                    onClick={() => {
                      const newItems = [...voucherFormData.items, { sn: voucherFormData.items.length + 1, description: '', customerInv: '', vhRent: '', border1: '', border2: '', border3: '', border4: '', amount: '' }];
                      setVoucherFormData({ ...voucherFormData, items: newItems });
                    }}
                    sx={{ mt: 1 }}
                  >
                    Add Row
                  </Button>
                </Box>
              </Grid>

              {/* Total Amount */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Total Amount
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter total amount"
                    value={voucherFormData.totalAmount}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, totalAmount: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Paid in Advance */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CheckCircle sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Paid in Advance
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter paid amount"
                    value={voucherFormData.paidInAdvance}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, paidInAdvance: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Balance */}
              <Grid item xs={12} sm={4}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Balance
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter balance"
                    value={voucherFormData.balance}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, balance: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>

              {/* Terms & Conditions */}
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Description sx={{ fontSize: 18, color: '#3f51b5' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Terms & Conditions
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    placeholder="Enter terms and conditions"
                    value={voucherFormData.termsAndConditions}
                    onChange={(e) => setVoucherFormData({ ...voucherFormData, termsAndConditions: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
                  />
                </Box>
              </Grid>
            </Grid>

            {/* Action Buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 4 }}>
              <Button
                variant="outlined"
                onClick={() => setOpenEditVoucherModal(false)}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 4,
                }}
              >
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleUpdateVoucher}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : null}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 4,
                  background: 'linear-gradient(135deg, #1e293b 0%, #3f51b5 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #0f172a 0%, #303f9f 100%)',
                  },
                }}
              >
                {saving ? 'Updating...' : 'Update Voucher'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
