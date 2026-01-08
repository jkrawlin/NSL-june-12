'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  InputBase,
  Paper,
  IconButton,
  Tabs,
  Tab,
  Button,
  Dialog,
  DialogContent,
  TextField,
  MenuItem,
  Snackbar,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Divider,
} from '@mui/material';
import { Search, Notifications, Settings, TrendingUp, TrendingDown, Add, Close, AttachMoney, Description, CalendarToday, Category, Edit, Delete, Receipt, FileDownload } from '@mui/icons-material';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { db } from '@/lib/firebase';
import { collection, addDoc, getDocs, query, orderBy, deleteDoc, doc, getDoc, updateDoc } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const monthlyRevenue = [
  { month: 'Jan', revenue: 45000 },
  { month: 'Feb', revenue: 52000 },
  { month: 'Mar', revenue: 48000 },
  { month: 'Apr', revenue: 61000 },
  { month: 'May', revenue: 55000 },
  { month: 'Jun', revenue: 67000 },
];

const deliveryStats = [
  { name: 'On Time', value: 78, color: '#10b981' },
  { name: 'Delayed', value: 15, color: '#f59e0b' },
  { name: 'Cancelled', value: 7, color: '#ef4444' },
];

const vehicleUtilization = [
  { day: 'Mon', utilized: 85 },
  { day: 'Tue', utilized: 92 },
  { day: 'Wed', utilized: 78 },
  { day: 'Thu', utilized: 88 },
  { day: 'Fri', utilized: 95 },
  { day: 'Sat', utilized: 72 },
  { day: 'Sun', utilized: 65 },
];

export default function Statistics() {
  const [activeTab, setActiveTab] = useState(0);
  const [openIncomeModal, setOpenIncomeModal] = useState(false);
  const [openExpenseModal, setOpenExpenseModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [incomeRecords, setIncomeRecords] = useState<any[]>([]);
  const [expenseRecords, setExpenseRecords] = useState<any[]>([]);
  const [payrollStats, setPayrollStats] = useState<any[]>([]);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' });
  const [dateFilter, setDateFilter] = useState({
    startDate: '',
    endDate: '',
  });
  const [incomeFormData, setIncomeFormData] = useState({
    amount: '',
    category: '',
    description: '',
    date: new Date().toISOString().split('T')[0],
  });
  const [expenseFormData, setExpenseFormData] = useState({
    amount: '',
    category: '',
    description: '',
    date: new Date().toISOString().split('T')[0],
    voucherNo: '',
  });

  useEffect(() => {
    loadRecords();
  }, []);

  const loadRecords = async () => {
    setLoading(true);
    try {
      console.log('=== LOADING STATISTICS DATA ===');
      
      // Load income records
      const incomeQuery = query(collection(db, 'income'), orderBy('date', 'desc'));
      const incomeSnapshot = await getDocs(incomeQuery);
      const incomeData = incomeSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setIncomeRecords(incomeData);
      console.log('Income records loaded:', incomeData.length);

      // Load expense records
      const expenseQuery = query(collection(db, 'expenses'), orderBy('date', 'desc'));
      const expenseSnapshot = await getDocs(expenseQuery);
      const expenseData = expenseSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setExpenseRecords(expenseData);
      console.log('Expense records loaded:', expenseData.length);
      console.log('Expense records:', expenseData);
      expenseData.forEach((exp: any, idx) => {
        console.log(`Expense ${idx}: amount="${exp.amount}" type=${typeof exp.amount}`);
      });

      // Load payroll statistics
      const payrollStatsQuery = query(collection(db, 'statistics'), orderBy('createdAt', 'desc'));
      const payrollStatsSnapshot = await getDocs(payrollStatsQuery);
      const payrollStatsData = payrollStatsSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setPayrollStats(payrollStatsData);
      console.log('Payroll statistics loaded:', payrollStatsData.length);
      console.log('Payroll stats data:', payrollStatsData);
      
    } catch (error) {
      console.error('Error loading records:', error);
      setSnackbar({ open: true, message: 'Failed to load records', severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  const handleOpenIncomeModal = () => {
    setOpenIncomeModal(true);
  };

  const handleCloseIncomeModal = () => {
    setOpenIncomeModal(false);
    setIncomeFormData({
      amount: '',
      category: '',
      description: '',
      date: new Date().toISOString().split('T')[0],
    });
  };

  const handleOpenExpenseModal = () => {
    setOpenExpenseModal(true);
  };

  const handleCloseExpenseModal = () => {
    setOpenExpenseModal(false);
    setExpenseFormData({
      amount: '',
      category: '',
      description: '',
      date: new Date().toISOString().split('T')[0],
      voucherNo: '',
    });
  };

  const handleIncomeInputChange = (field: string, value: string) => {
    setIncomeFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleExpenseInputChange = (field: string, value: string) => {
    setExpenseFormData(prev => ({ ...prev, [field]: value }));
  };

  // Filter records based on date range
  const getFilteredRecords = () => {
    let filteredIncome = incomeRecords;
    let filteredExpense = expenseRecords.map(r => {
      // Build description with voucher number
      let desc = '';
      if (r.expenseType) {
        desc = `${r.vehicleType || ''} Vehicle ${r.vehicle || ''} - ${r.expenseType}${r.rentalCompany ? ` (${r.rentalCompany})` : ''}${r.description ? ` - ${r.description}` : ''}`;
      } else {
        desc = r.description || '—';
      }
      // Append voucher number if present
      if (r.voucherNo) {
        desc = `[Voucher: ${r.voucherNo}] ${desc}`;
      }
      return {
        ...r,
        // Enhanced category and description for vehicle expenses
        category: r.expenseType || r.category || 'Expense',
        description: desc
      };
    });

    // Add payroll statistics as expenses
    const payrollExpenses = payrollStats.map(stat => ({
      id: stat.id,
      amount: stat.totalAmount || 0,
      category: 'Payroll',
      description: stat.description || `${stat.employeePayments || 0} employee(s) + ${stat.driverPayments || 0} driver(s) payment - ${stat.paymentMethod || 'Cash'}`,
      date: stat.date,
      type: 'payroll',
    }));
    
    filteredExpense = [...filteredExpense, ...payrollExpenses];

    if (dateFilter.startDate) {
      filteredIncome = filteredIncome.filter(r => r.date >= dateFilter.startDate);
      filteredExpense = filteredExpense.filter(r => r.date >= dateFilter.startDate);
    }

    if (dateFilter.endDate) {
      filteredIncome = filteredIncome.filter(r => r.date <= dateFilter.endDate);
      filteredExpense = filteredExpense.filter(r => r.date <= dateFilter.endDate);
    }

    return { filteredIncome, filteredExpense };
  };

  const handleDeleteIncome = async (id: string) => {
    console.log('[Delete Income] Attempting to delete income record with ID:', id);
    
    if (!id) {
      console.error('[Delete Income] No ID provided');
      setSnackbar({ open: true, message: 'Cannot delete: Invalid record ID', severity: 'error' });
      return;
    }
    
    if (!confirm('Are you sure you want to delete this income record?')) {
      console.log('[Delete Income] User cancelled deletion');
      return;
    }
    
    try {
      console.log('[Delete Income] Deleting from Firestore...');
      await deleteDoc(doc(db, 'income', id));
      console.log('[Delete Income] ✓ Successfully deleted from Firestore');
      setSnackbar({ open: true, message: 'Income record deleted successfully', severity: 'success' });
      loadRecords();
    } catch (error) {
      console.error('[Delete Income] ✗ Error deleting income:', error);
      setSnackbar({ open: true, message: 'Failed to delete income record', severity: 'error' });
    }
  };

  const handleDeleteExpense = async (id: string) => {
    console.log('[Delete Expense] Attempting to delete expense record with ID:', id);
    
    if (!id) {
      console.error('[Delete Expense] No ID provided');
      setSnackbar({ open: true, message: 'Cannot delete: Invalid record ID', severity: 'error' });
      return;
    }
    
    if (!confirm('Are you sure you want to delete this expense record?')) {
      console.log('[Delete Expense] User cancelled deletion');
      return;
    }
    
    try {
      console.log('[Delete Expense] Deleting from Firestore...');
      await deleteDoc(doc(db, 'expenses', id));
      console.log('[Delete Expense] ✓ Successfully deleted from Firestore');
      setSnackbar({ open: true, message: 'Expense record deleted successfully', severity: 'success' });
      loadRecords();
    } catch (error) {
      console.error('[Delete Expense] ✗ Error deleting expense:', error);
      setSnackbar({ open: true, message: 'Failed to delete expense record', severity: 'error' });
    }
  };

  const handleDeletePayroll = async (id: string) => {
    console.log('[Delete Payroll] Attempting to delete payroll record with ID:', id);
    
    if (!id) {
      console.error('[Delete Payroll] No ID provided');
      setSnackbar({ open: true, message: 'Cannot delete: Invalid record ID', severity: 'error' });
      return;
    }
    
    if (!confirm('Are you sure you want to delete this payroll record? This will revert the payment amount back to the balance.')) {
      console.log('[Delete Payroll] User cancelled deletion');
      return;
    }
    
    try {
      console.log('[Delete Payroll] Getting record data from Firestore...');
      
      // First get the statistics record to find the payrollId and amount
      const statsDocRef = doc(db, 'statistics', id);
      const statsDocSnap = await getDoc(statsDocRef);
      
      if (!statsDocSnap.exists()) {
        console.error('[Delete Payroll] Statistics record not found');
        setSnackbar({ open: true, message: 'Record not found', severity: 'error' });
        return;
      }
      
      const statsData = statsDocSnap.data();
      const payrollId = statsData.payrollId;
      const deletedAmount = parseFloat(statsData.totalAmount) || 0;
      const employeeId = statsData.employeeId;
      const driverId = statsData.driverId;
      
      console.log('[Delete Payroll] Stats data:', { payrollId, deletedAmount, employeeId, driverId });
      
      // Revert the salary balance for the employee or driver
      if (employeeId) {
        const employeeRef = doc(db, 'employees', employeeId);
        const employeeDoc = await getDoc(employeeRef);
        
        if (employeeDoc.exists()) {
          const employeeData = employeeDoc.data();
          const currentBalance = employeeData.salaryBalance !== undefined ? employeeData.salaryBalance : 0;
          const newBalance = currentBalance + deletedAmount;
          
          console.log('[Delete Payroll] Reverting employee balance:', currentBalance, '->', newBalance);
          
          await updateDoc(employeeRef, {
            salaryBalance: newBalance,
            payrollStatus: 'Pending',
          });
        }
      } else if (driverId) {
        const driverRef = doc(db, 'drivers', driverId);
        const driverDoc = await getDoc(driverRef);
        
        if (driverDoc.exists()) {
          const driverData = driverDoc.data();
          const currentBalance = driverData.salaryBalance !== undefined ? driverData.salaryBalance : 0;
          const newBalance = currentBalance + deletedAmount;
          
          console.log('[Delete Payroll] Reverting driver balance:', currentBalance, '->', newBalance);
          
          await updateDoc(driverRef, {
            salaryBalance: newBalance,
            payrollStatus: 'Pending',
          });
        }
      }
      
      // Delete the payroll record if payrollId exists
      if (payrollId) {
        try {
          await deleteDoc(doc(db, 'payroll', payrollId));
          console.log('[Delete Payroll] ✓ Deleted from payroll collection');
        } catch (payrollError) {
          console.error('[Delete Payroll] Error deleting from payroll collection:', payrollError);
          // Continue even if payroll record doesn't exist
        }
      }
      
      // Delete from statistics collection
      await deleteDoc(statsDocRef);
      console.log('[Delete Payroll] ✓ Successfully deleted from statistics collection');
      
      setSnackbar({ open: true, message: 'Payroll record deleted and balance reverted successfully', severity: 'success' });
      loadRecords();
    } catch (error) {
      console.error('[Delete Payroll] ✗ Error deleting payroll:', error);
      setSnackbar({ open: true, message: 'Failed to delete payroll record', severity: 'error' });
    }
  };

  const handleExportOverviewPDF = async () => {
    try {
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      
      const primaryColor: [number, number, number] = [63, 81, 181];
      const darkColor: [number, number, number] = [30, 41, 59];
      const lightBg: [number, number, number] = [239, 246, 255];
    
      // Add header image (full width)
      try {
        const img = new Image();
        img.src = '/logo.png';
        await new Promise((resolve) => {
          img.onload = () => {
            const imgWidth = 180;
            const imgHeight = 35;
            const xPos = 15;
            doc.addImage(img, 'PNG', xPos, 10, imgWidth, imgHeight);
            resolve(true);
          };
          img.onerror = () => resolve(false);
        });
      } catch (error) {
        console.log('Header image not loaded');
      }
      
      // Title bar
      doc.setFillColor(...darkColor);
      doc.rect(0, 52, pageWidth, 12, 'F');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text('GENERAL LEDGER - OVERVIEW REPORT', pageWidth / 2, 60, { align: 'center' });
    
      let yPos = 70;
      
      const totalIncome = incomeRecords.reduce((sum, r) => sum + (r.amount || 0), 0);
      const totalExpense = expenseRecords.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
      const netBalance = totalIncome - totalExpense;
      
      // Financial Summary Section - Left Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('FINANCIAL SUMMARY', 15, yPos);
      
      yPos += 6;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Income', 15, yPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${totalIncome.toLocaleString()}`, 15, yPos + 4);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Expenses', 15, yPos + 11);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${totalExpense.toLocaleString()}`, 15, yPos + 15);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Net Balance', 15, yPos + 22);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${netBalance.toLocaleString()}`, 15, yPos + 26);
      
      // Report Details - Right Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORT DETAILS', 110, 70);
      
      let rightYPos = 76;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Generated', 110, rightYPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.text(`${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 110, rightYPos + 4);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Transactions', 110, rightYPos + 11);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`${incomeRecords.length + expenseRecords.length}`, 110, rightYPos + 15);
      
      // Divider line
      yPos = 105;
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(15, yPos, pageWidth - 15, yPos);
      
      yPos += 7;
    
      // Transaction Table with Running Balance
      const allTransactions = [
        ...incomeRecords.map(r => ({ ...r, type: 'Income' })),
        ...expenseRecords.map(r => ({ ...r, type: 'Expense' }))
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      let runningBalance = 0;
      const tableData = allTransactions.reverse().map(record => {
        const income = record.type === 'Income' ? record.amount : 0;
        const expense = record.type === 'Expense' ? record.amount : 0;
        runningBalance += income - expense;
        
        return [
          new Date(record.date).toLocaleDateString(),
          record.type,
          record.category,
          record.description || '—',
          record.type === 'Income' ? record.amount.toLocaleString() : '—',
          record.type === 'Expense' ? record.amount.toLocaleString() : '—',
          runningBalance.toLocaleString(),
        ];
      });
      
      tableData.push([
        { content: 'TOTAL', colSpan: 4, styles: { fontStyle: 'bold', fontSize: 10, fillColor: [241, 245, 249] } },
        { content: totalIncome.toLocaleString(), styles: { fontStyle: 'bold', fontSize: 10, textColor: [5, 150, 105], fillColor: [241, 245, 249] } },
        { content: totalExpense.toLocaleString(), styles: { fontStyle: 'bold', fontSize: 10, textColor: [220, 38, 38], fillColor: [241, 245, 249] } },
        { content: netBalance.toLocaleString(), styles: { fontStyle: 'bold', fontSize: 10, textColor: [30, 58, 138], fillColor: [241, 245, 249] } },
      ]);
      
      autoTable(doc, {
        startY: yPos,
        head: [['Date', 'Type', 'Category', 'Description', 'Income (QAR)', 'Expense (QAR)', 'Balance (QAR)']],
        body: tableData,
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
        margin: { left: 15, right: 15 }
      });
      
      doc.save(`Overview-Report-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error exporting PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    }
  };

  const handleExportLedgerPDF = async () => {
    try {
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
      
      const primaryColor: [number, number, number] = [63, 81, 181];
      const darkColor: [number, number, number] = [30, 41, 59];
      const lightBg: [number, number, number] = [239, 246, 255];

      const { filteredIncome, filteredExpense } = getFilteredRecords();
    
      // Add header image (full width)
      try {
        const img = new Image();
        img.src = '/logo.png';
        await new Promise((resolve) => {
          img.onload = () => {
            const imgWidth = 180;
            const imgHeight = 35;
            const xPos = 15;
            doc.addImage(img, 'PNG', xPos, 10, imgWidth, imgHeight);
            resolve(true);
          };
          img.onerror = () => resolve(false);
        });
      } catch (error) {
        console.log('Header image not loaded');
      }
      
      // Title bar
      doc.setFillColor(...darkColor);
      doc.rect(0, 52, pageWidth, 12, 'F');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.text('TRANSACTION LEDGER REPORT', pageWidth / 2, 60, { align: 'center' });
      
      let yPos = 70;
      
      const totalIncome = filteredIncome.reduce((sum, r) => sum + (r.amount || 0), 0);
      const totalExpense = filteredExpense.reduce((sum, r) => sum + (r.amount || 0), 0);
      const totalTransactions = filteredIncome.length + filteredExpense.length;
      
      // Financial Summary Section - Left Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('FINANCIAL SUMMARY', 15, yPos);
      
      yPos += 6;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Income', 15, yPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${totalIncome.toLocaleString()}`, 15, yPos + 4);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Expenses', 15, yPos + 11);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${totalExpense.toLocaleString()}`, 15, yPos + 15);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Net Balance', 15, yPos + 22);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`QAR ${(totalIncome - totalExpense).toLocaleString()}`, 15, yPos + 26);
      
      // Report Details - Right Column
      doc.setFontSize(11);
      doc.setTextColor(...primaryColor);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORT DETAILS', 110, 70);
      
      let rightYPos = 76;
      
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Generated', 110, rightYPos);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.text(`${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 110, rightYPos + 4);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Total Transactions', 110, rightYPos + 11);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'bold');
      doc.text(`${totalTransactions}`, 110, rightYPos + 15);
      
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.text('Income Records', 110, rightYPos + 22);
      doc.setTextColor(0, 0, 0);
      doc.setFont('helvetica', 'normal');
      doc.text(`${filteredIncome.length}`, 110, rightYPos + 26);
      
      // Divider line
      yPos = 105;
      doc.setDrawColor(220, 220, 220);
      doc.setLineWidth(0.5);
      doc.line(15, yPos, pageWidth - 15, yPos);
      
      yPos += 7;
    
    const allTransactions = [
      ...filteredIncome.map(r => ({ ...r, type: 'Income' })),
      ...filteredExpense.map(r => ({ ...r, type: 'Expense' }))
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    const tableData = allTransactions.map(record => [
      new Date(record.date).toLocaleDateString(),
      record.type,
      record.category,
      record.description || '—',
      record.type === 'Income' ? record.amount.toLocaleString() : '—',
      record.type === 'Expense' ? record.amount.toLocaleString() : '—',
    ]);
    
    tableData.push([
      { content: 'TOTAL', colSpan: 4, styles: { fontStyle: 'bold', fontSize: 10, fillColor: [241, 245, 249] } },
      { content: totalIncome.toLocaleString(), styles: { fontStyle: 'bold', fontSize: 10, textColor: [5, 150, 105], fillColor: [241, 245, 249] } },
      { content: totalExpense.toLocaleString(), styles: { fontStyle: 'bold', fontSize: 10, textColor: [220, 38, 38], fillColor: [241, 245, 249] } },
    ]);
    
    autoTable(doc, {
      startY: yPos,
      head: [['Date', 'Type', 'Category', 'Description', 'Income (QAR)', 'Expense (QAR)']],
      body: tableData,
      theme: 'grid',
      headStyles: {
        fillColor: primaryColor,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 10,
      },
      bodyStyles: {
        fontSize: 9,
        textColor: [0, 0, 0],
      },
      alternateRowStyles: {
        fillColor: [249, 250, 251],
      },
      margin: { left: 15, right: 15 },
    });
    
    
    doc.save(`Ledger-Report-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    }
  };

  const handleExportSummaryPDF = async () => {
    try {
      const jsPDF = (await import('jspdf')).default;
      const autoTable = (await import('jspdf-autotable')).default;
      
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = doc.internal.pageSize.getWidth();
    
    const primaryColor: [number, number, number] = [63, 81, 181];
    const darkColor: [number, number, number] = [30, 41, 59];
    const lightBg: [number, number, number] = [239, 246, 255];

    const { filteredIncome, filteredExpense } = getFilteredRecords();
    
    // Add header image (full width)
    try {
      const img = new Image();
      img.src = '/logo.png';
      await new Promise((resolve) => {
        img.onload = () => {
          const imgWidth = 180;
          const imgHeight = 35;
          const xPos = 15;
          doc.addImage(img, 'PNG', xPos, 10, imgWidth, imgHeight);
          resolve(true);
        };
        img.onerror = () => resolve(false);
      });
    } catch (error) {
      console.log('Header image not loaded');
    }
    
    // Title bar
    doc.setFillColor(...darkColor);
    doc.rect(0, 52, pageWidth, 12, 'F');
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('FINANCIAL SUMMARY REPORT', pageWidth / 2, 60, { align: 'center' });
    
    let yPos = 70;
    
    const totalIncome = filteredIncome.reduce((sum, r) => sum + (r.amount || 0), 0);
    const totalExpense = filteredExpense.reduce((sum, r) => sum + (r.amount || 0), 0);
    const netBalance = totalIncome - totalExpense;
    
    // Financial Overview Section - Left Column
    doc.setFontSize(11);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('FINANCIAL OVERVIEW', 15, yPos);
    
    yPos += 6;
    
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Total Income', 15, yPos);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text(`QAR ${totalIncome.toLocaleString()}`, 15, yPos + 4);
    
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Total Expenses', 15, yPos + 11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text(`QAR ${totalExpense.toLocaleString()}`, 15, yPos + 15);
    
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Net Balance', 15, yPos + 22);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.text(`QAR ${netBalance.toLocaleString()}`, 15, yPos + 26);
    
    // Report Details - Right Column
    doc.setFontSize(11);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORT DETAILS', 110, 70);
    
    let rightYPos = 76;
    
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Generated', 110, rightYPos);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.text(`${new Date().toLocaleDateString()}`, 110, rightYPos + 4);
    
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Income Transactions', 110, rightYPos + 11);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.text(`${filteredIncome.length}`, 110, rightYPos + 15);
    
    doc.setTextColor(100, 100, 100);
    doc.setFont('helvetica', 'normal');
    doc.text('Expense Transactions', 110, rightYPos + 22);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'normal');
    doc.text(`${filteredExpense.length}`, 110, rightYPos + 26);
    
    // Divider line
    yPos = 105;
    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.5);
    doc.line(15, yPos, pageWidth - 15, yPos);
    
    yPos += 7;
    
    // Income by Category
    doc.setFontSize(10);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('INCOME BY CATEGORY', 15, yPos);
    
    yPos += 8;
    
    const incomeByCategory = filteredIncome.reduce((acc: any, record) => {
      acc[record.category] = (acc[record.category] || 0) + record.amount;
      return acc;
    }, {});
    
    Object.entries(incomeByCategory).forEach(([category, amount]: [string, any]) => {
      const percentage = (amount / totalIncome) * 100;
      doc.setFillColor(239, 246, 255);
      doc.rect(15, yPos, 180, 8, 'F');
      doc.setFillColor(16, 185, 129);
      doc.rect(15, yPos, (percentage / 100) * 180, 8, 'F');
      
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(category, 18, yPos + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 150, 105);
      doc.text(`QAR ${amount.toLocaleString()}`, 192, yPos + 5.5, { align: 'right' });
      
      yPos += 10;
    });
    
    yPos += 5;
    
    // Expenses by Category
    doc.setFontSize(10);
    doc.setTextColor(...primaryColor);
    doc.setFont('helvetica', 'bold');
    doc.text('EXPENSES BY CATEGORY', 15, yPos);
    
    yPos += 8;
    
    const expenseByCategory = filteredExpense.reduce((acc: any, record) => {
      acc[record.category] = (acc[record.category] || 0) + record.amount;
      return acc;
    }, {});
    
    Object.entries(expenseByCategory).forEach(([category, amount]: [string, any]) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      if (yPos > pageHeight - 30) {
        doc.addPage();
        yPos = 20;
      }
      
      const percentage = (amount / totalExpense) * 100;
      doc.setFillColor(239, 246, 255);
      doc.rect(15, yPos, 180, 8, 'F');
      doc.setFillColor(239, 68, 68);
      doc.rect(15, yPos, (percentage / 100) * 180, 8, 'F');
      
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(category, 18, yPos + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(220, 38, 38);
      doc.text(`QAR ${amount.toLocaleString()}`, 192, yPos + 5.5, { align: 'right' });
      
      yPos += 10;
    });
    
    doc.save(`Summary-Report-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
    }
  };

  const handleSaveIncome = async () => {
    if (!incomeFormData.amount || !incomeFormData.category || !incomeFormData.date) {
      setSnackbar({ open: true, message: 'Please fill in all required fields', severity: 'error' });
      return;
    }

    try {
      setSaving(true);
      // Save to Firestore
      await addDoc(collection(db, 'income'), {
        amount: parseFloat(incomeFormData.amount),
        category: incomeFormData.category,
        description: incomeFormData.description,
        date: incomeFormData.date,
        createdAt: new Date(),
      });
      setSnackbar({ open: true, message: 'Income added successfully!', severity: 'success' });
      handleCloseIncomeModal();
      loadRecords(); // Reload records
    } catch (error) {
      console.error('Error saving income:', error);
      setSnackbar({ open: true, message: 'Failed to save income', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveExpense = async () => {
    if (!expenseFormData.amount || !expenseFormData.category || !expenseFormData.date) {
      setSnackbar({ open: true, message: 'Please fill in all required fields', severity: 'error' });
      return;
    }

    try {
      setSaving(true);
      // Save to Firestore
      await addDoc(collection(db, 'expenses'), {
        amount: parseFloat(expenseFormData.amount),
        category: expenseFormData.category,
        description: expenseFormData.description,
        date: expenseFormData.date,
        voucherNo: expenseFormData.voucherNo,
        createdAt: new Date(),
      });
      setSnackbar({ open: true, message: 'Expense added successfully!', severity: 'success' });
      handleCloseExpenseModal();
      loadRecords(); // Reload records
    } catch (error) {
      console.error('Error saving expense:', error);
      setSnackbar({ open: true, message: 'Failed to save expense', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // Calculate today's income and expenses
  const getTodayStats = () => {
    const today = new Date().toISOString().split('T')[0];
    const todayIncome = incomeRecords
      .filter(r => r.date === today)
      .reduce((sum, r) => sum + (r.amount || 0), 0);
    
    const todayExpense = expenseRecords
      .filter(r => r.date === today)
      .reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
    
    const todayPayroll = payrollStats
      .filter(r => r.date === today)
      .reduce((sum, r) => sum + (r.totalAmount || 0), 0);
    
    return { todayIncome, todayExpense: todayExpense + todayPayroll };
  };

  // Calculate this month's income and expenses
  const getMonthStats = () => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    const monthIncome = incomeRecords
      .filter(r => {
        const recordDate = new Date(r.date);
        return recordDate.getMonth() === currentMonth && recordDate.getFullYear() === currentYear;
      })
      .reduce((sum, r) => sum + (r.amount || 0), 0);
    
    const monthExpense = expenseRecords
      .filter(r => {
        const recordDate = new Date(r.date);
        return recordDate.getMonth() === currentMonth && recordDate.getFullYear() === currentYear;
      })
      .reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
    
    const monthPayroll = payrollStats
      .filter(r => {
        const recordDate = new Date(r.date);
        return recordDate.getMonth() === currentMonth && recordDate.getFullYear() === currentYear;
      })
      .reduce((sum, r) => sum + (r.totalAmount || 0), 0);
    
    return { monthIncome, monthExpense: monthExpense + monthPayroll };
  };

  const { todayIncome, todayExpense } = getTodayStats();
  const { monthIncome, monthExpense } = getMonthStats();

  return (
    <>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
            Statistics & Analytics
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Comprehensive insights and performance metrics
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
            <InputBase placeholder="Search..." sx={{ flex: 1 }} />
          </Paper>
        </Box>
      </Box>

      {/* Tabs */}
      <Card sx={{ borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Tabs
            value={activeTab}
            onChange={handleTabChange}
            sx={{
              borderBottom: 1,
              borderColor: 'divider',
              flex: 1,
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 600,
                fontSize: '0.95rem',
                minWidth: 120,
              },
              '& .Mui-selected': {
                color: '#3f51b5',
              },
            }}
          >
            <Tab label="Overview" />
            <Tab label="Ledger" />
            <Tab label="Summary" />
          </Tabs>
          <Box sx={{ display: 'flex', gap: 2, pr: 2 }}>
            <Button
              variant="outlined"
              startIcon={<FileDownload />}
              onClick={
                activeTab === 0 ? handleExportOverviewPDF :
                activeTab === 1 ? handleExportLedgerPDF :
                handleExportSummaryPDF
              }
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
                borderColor: '#6366f1',
                color: '#6366f1',
                '&:hover': {
                  borderColor: '#4f46e5',
                  backgroundColor: '#eef2ff',
                },
              }}
            >
              Export PDF
            </Button>
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={handleOpenIncomeModal}
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                },
              }}
            >
              Income
            </Button>
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={handleOpenExpenseModal}
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                },
              }}
            >
              Expense
            </Button>
          </Box>
        </Box>
      </Card>

      {/* Tab Content - Overview */}
      {activeTab === 0 && (
        <Card sx={{ borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
          {/* Book Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
              p: 3,
              color: 'white',
            }}
          >
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
              General Ledger - Overview
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Complete transaction history
            </Typography>
          </Box>

          {/* Summary Cards */}
          <Box sx={{ p: 3, backgroundColor: '#f9fafb' }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={4}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#2c3e9f',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    Total Income
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 700 }}>
                    QAR {incomeRecords.reduce((sum, r) => sum + (r.amount || 0), 0).toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={4}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#dc2626',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    Total Expenses
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 700 }}>
                    QAR {(() => {
                      const expTotal = expenseRecords.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
                      const payrollTotal = payrollStats.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
                      const total = expTotal + payrollTotal;
                      console.log('[Total Expenses Card] expTotal:', expTotal, 'payrollTotal:', payrollTotal, 'total:', total);
                      return total.toLocaleString();
                    })()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={4}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#2c3e9f',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    Net Balance
                  </Typography>
                  <Typography variant="h4" sx={{ fontWeight: 700 }}>
                    QAR {(
                      incomeRecords.reduce((sum, r) => sum + (r.amount || 0), 0) -
                      expenseRecords.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0) -
                      payrollStats.reduce((sum, r) => sum + (r.totalAmount || 0), 0)
                    ).toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#2c3e9f',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    Today In
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    QAR {todayIncome.toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#dc2626',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    Today Out
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    QAR {todayExpense.toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#2c3e9f',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    This Month In
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    QAR {monthIncome.toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '10px',
                    backgroundColor: '#dc2626',
                    color: 'white',
                  }}
                >
                  <Typography variant="body2" sx={{ opacity: 0.9, mb: 1 }}>
                    This Month Out
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 700 }}>
                    QAR {monthExpense.toLocaleString()}
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          </Box>

          {/* Ledger Table */}
          <TableContainer sx={{ maxHeight: 600 }}>
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Date</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Type</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Category</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Description</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Income</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Expense</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Balance</TableCell>
                  <TableCell align="center" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 8 }}>
                      <CircularProgress />
                    </TableCell>
                  </TableRow>
                ) : (
                  [
                    ...incomeRecords.map(r => ({ ...r, type: 'income' })), 
                    ...expenseRecords.map(r => {
                      // Build description with voucher number
                      let desc = '';
                      if (r.expenseType) {
                        desc = `${r.vehicleType || ''} Vehicle ${r.vehicle || ''} - ${r.expenseType}${r.rentalCompany ? ` (${r.rentalCompany})` : ''}${r.description ? ` - ${r.description}` : ''}`;
                      } else {
                        desc = r.description || '—';
                      }
                      // Append voucher number if present
                      if (r.voucherNo) {
                        desc = `[Voucher: ${r.voucherNo}] ${desc}`;
                      }
                      return { 
                        ...r, 
                        type: 'expense',
                        // Enhanced category and description for vehicle expenses
                        category: r.expenseType || r.category || 'Expense',
                        description: desc
                      };
                    }),
                    ...payrollStats.map(r => ({ 
                      ...r, 
                      type: 'payroll',
                      amount: r.totalAmount || 0,
                      category: 'Payroll',
                      description: r.description || `${r.employeePayments || 0} employee(s) + ${r.driverPayments || 0} driver(s) payment - ${r.paymentMethod || 'Cash'}`
                    }))
                  ]
                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                    .reduce((acc, record, index) => {
                      const prevBalance = index === 0 ? 0 : acc[index - 1].balance;
                      const income = record.type === 'income' ? (parseFloat(record.amount) || 0) : 0;
                      const expense = (record.type === 'expense' || record.type === 'payroll') ? (parseFloat(record.amount) || 0) : 0;
                      const balance = prevBalance + income - expense;
                      acc.push({ ...record, balance });
                      return acc;
                    }, [] as any[])
                    .map((record: any, index: number) => (
                      <TableRow
                        key={record.id}
                        sx={{
                          '&:nth-of-type(odd)': { backgroundColor: '#fafafa' },
                          '&:hover': { backgroundColor: '#f0f9ff' },
                        }}
                      >
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.9rem' }}>
                          {new Date(record.date).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={record.type === 'income' ? 'Income' : record.type === 'payroll' ? 'Payroll' : 'Expense'}
                            size="small"
                            sx={{
                              backgroundColor: record.type === 'income' ? '#d1fae5' : record.type === 'payroll' ? '#fef3c7' : '#fee2e2',
                              color: record.type === 'income' ? '#065f46' : record.type === 'payroll' ? '#92400e' : '#991b1b',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                            }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{record.category}</TableCell>
                        <TableCell sx={{ color: '#64748b', fontSize: '0.9rem' }}>
                          {record.description || '—'}
                        </TableCell>
                        <TableCell align="right" sx={{ color: '#059669', fontWeight: 600, fontFamily: 'monospace' }}>
                          {record.type === 'income' ? `QAR ${(parseFloat(record.amount) || 0).toLocaleString()}` : '—'}
                        </TableCell>
                        <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 600, fontFamily: 'monospace' }}>
                          {(record.type === 'expense' || record.type === 'payroll') ? `QAR ${(parseFloat(record.amount) || 0).toLocaleString()}` : '—'}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '0.95rem' }}>
                          QAR {record.balance.toLocaleString()}
                        </TableCell>
                        <TableCell align="center">
                          <IconButton
                            size="small"
                            onClick={() => {
                              console.log('[Overview Delete] Clicked for record:', record.id, 'Type:', record.type);
                              if (record.type === 'income') {
                                handleDeleteIncome(record.id);
                              } else if (record.type === 'payroll') {
                                handleDeletePayroll(record.id);
                              } else {
                                handleDeleteExpense(record.id);
                              }
                            }}
                            sx={{
                              color: '#ef4444',
                              '&:hover': { backgroundColor: '#fee2e2' },
                            }}
                          >
                            <Delete fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                )}
                {!loading && incomeRecords.length === 0 && expenseRecords.length === 0 && payrollStats.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 8, color: '#94a3b8' }}>
                      No transactions recorded yet. Click Income or Expense to add entries.
                    </TableCell>
                  </TableRow>
                )}
                {!loading && (incomeRecords.length > 0 || expenseRecords.length > 0 || payrollStats.length > 0) && (
                  <TableRow sx={{ backgroundColor: '#f1f5f9', borderTop: '2px solid #cbd5e1' }}>
                    <TableCell colSpan={4} sx={{ fontWeight: 700, fontSize: '1rem', py: 2.5 }}>
                      TOTAL
                    </TableCell>
                    <TableCell align="right" sx={{ color: '#059669', fontWeight: 700, fontFamily: 'monospace', fontSize: '1.1rem', py: 2.5 }}>
                      QAR {incomeRecords.reduce((sum, r) => sum + (r.amount || 0), 0).toLocaleString()}
                    </TableCell>
                    <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 700, fontFamily: 'monospace', fontSize: '1.1rem', py: 2.5 }}>
                      QAR {(
                        expenseRecords.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0) +
                        payrollStats.reduce((sum, r) => sum + (r.totalAmount || 0), 0)
                      ).toLocaleString()}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '1.1rem', py: 2.5, color: '#1e3a8a' }}>
                      QAR {(
                        incomeRecords.reduce((sum, r) => sum + (r.amount || 0), 0) -
                        expenseRecords.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0) -
                        payrollStats.reduce((sum, r) => sum + (r.totalAmount || 0), 0)
                      ).toLocaleString()}
                    </TableCell>
                    <TableCell />
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Tab Content - Ledger */}
      {activeTab === 1 && (
        <Card sx={{ borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
          {/* Book Header */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
              p: 3,
              color: 'white',
            }}
          >
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
              Transaction Ledger
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              All income and expense transaction records
            </Typography>
          </Box>

          {/* Date Filter */}
          <Box sx={{ p: 3, backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  type="date"
                  label="Start Date"
                  value={dateFilter.startDate}
                  onChange={(e) => setDateFilter(prev => ({ ...prev, startDate: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  type="date"
                  label="End Date"
                  value={dateFilter.endDate}
                  onChange={(e) => setDateFilter(prev => ({ ...prev, endDate: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  size="small"
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <Button
                  fullWidth
                  variant="outlined"
                  onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                  size="small"
                >
                  Clear Filter
                </Button>
              </Grid>
            </Grid>
          </Box>

          {/* Summary */}
          <Box sx={{ p: 3, backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={4}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <AttachMoney sx={{ fontSize: 40, color: '#059669' }} />
                  <Box>
                    <Typography variant="body2" sx={{ color: '#065f46', mb: 0.5 }}>
                      Total Income
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700, color: '#047857' }}>
                      QAR {getFilteredRecords().filteredIncome.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
              <Grid item xs={12} md={4}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <AttachMoney sx={{ fontSize: 40, color: '#dc2626' }} />
                  <Box>
                    <Typography variant="body2" sx={{ color: '#991b1b', mb: 0.5 }}>
                      Total Expenses
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700, color: '#b91c1c' }}>
                      QAR {getFilteredRecords().filteredExpense.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
              <Grid item xs={12} md={4}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Receipt sx={{ fontSize: 40, color: '#6366f1' }} />
                  <Box>
                    <Typography variant="body2" sx={{ color: '#4338ca', mb: 0.5 }}>
                      Total Transactions
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700, color: '#4f46e5' }}>
                      {getFilteredRecords().filteredIncome.length + getFilteredRecords().filteredExpense.length}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            </Grid>
          </Box>

          {/* Combined Income & Expense Table */}
          <TableContainer sx={{ maxHeight: 600 }}>
            <Table stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Date</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Type</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Category</TableCell>
                  <TableCell sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Description</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0', color: '#059669' }}>Income (QAR)</TableCell>
                  <TableCell align="right" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0', color: '#dc2626' }}>Expense (QAR)</TableCell>
                  <TableCell align="center" sx={{ backgroundColor: '#f8fafc', fontWeight: 700, borderBottom: '2px solid #e2e8f0' }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 8 }}>
                      <CircularProgress sx={{ color: '#6366f1' }} />
                    </TableCell>
                  </TableRow>
                ) : getFilteredRecords().filteredIncome.length === 0 && getFilteredRecords().filteredExpense.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 8, color: '#94a3b8' }}>
                      No transactions found for the selected date range.
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {(() => {
                      const combinedRecords = [
                        ...getFilteredRecords().filteredIncome.map(r => ({ ...r, type: 'income' })), 
                        ...getFilteredRecords().filteredExpense.map(r => ({ ...r, type: r.type || 'expense' }))
                      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                      
                      console.log('[Ledger Table] Rendering combined records:', combinedRecords.length);
                      combinedRecords.forEach((rec, idx) => {
                        if (idx < 3) { // Log first 3 for debugging
                          console.log(`[Ledger Table] Record ${idx}: ID=${rec.id}, Type=${rec.type}, Amount=${rec.amount}`);
                        }
                      });
                      
                      return combinedRecords.map((record: any) => (
                        <TableRow
                          key={record.id}
                          sx={{
                            '&:nth-of-type(odd)': { backgroundColor: '#fafafa' },
                            '&:hover': { backgroundColor: record.type === 'income' ? '#f0fdf4' : '#fef2f2' },
                          }}
                        >
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.9rem', fontWeight: 500 }}>
                            {new Date(record.date).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={record.type === 'income' ? 'Income' : 'Expense'}
                              size="small"
                              sx={{
                                backgroundColor: record.type === 'income' ? '#d1fae5' : '#fee2e2',
                                color: record.type === 'income' ? '#065f46' : '#991b1b',
                                fontWeight: 600,
                                fontSize: '0.75rem',
                              }}
                            />
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={record.category}
                              size="small"
                              variant="outlined"
                              sx={{
                                borderColor: record.type === 'income' ? '#10b981' : '#ef4444',
                                color: record.type === 'income' ? '#059669' : '#dc2626',
                                fontWeight: 500,
                                fontSize: '0.75rem',
                              }}
                            />
                          </TableCell>
                          <TableCell sx={{ color: '#64748b', fontSize: '0.9rem' }}>
                            {record.description || '—'}
                          </TableCell>
                          <TableCell align="right" sx={{ color: '#059669', fontWeight: 700, fontFamily: 'monospace', fontSize: '1rem' }}>
                            {record.type === 'income' ? (parseFloat(record.amount) || 0).toLocaleString() : '—'}
                          </TableCell>
                          <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 700, fontFamily: 'monospace', fontSize: '1rem' }}>
                            {(record.type === 'expense' || record.type === 'payroll') ? (parseFloat(record.amount) || 0).toLocaleString() : '—'}
                          </TableCell>
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              onClick={() => {
                                console.log('[Delete Button] Clicked for record:', record.id, 'Type:', record.type);
                                if (record.type === 'income') {
                                  handleDeleteIncome(record.id);
                                } else if (record.type === 'payroll') {
                                  handleDeletePayroll(record.id);
                                } else {
                                  handleDeleteExpense(record.id);
                                }
                              }}
                              sx={{
                                color: '#ef4444',
                                '&:hover': { backgroundColor: '#fee2e2' },
                              }}
                            >
                              <Delete fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ));
                    })()}
                    {/* Total Row */}
                    <TableRow sx={{ backgroundColor: '#f1f5f9', borderTop: '2px solid #cbd5e1' }}>
                      <TableCell colSpan={4} sx={{ fontWeight: 700, fontSize: '1rem', py: 2 }}>
                        Total
                      </TableCell>
                      <TableCell align="right" sx={{ color: '#059669', fontWeight: 700, fontFamily: 'monospace', fontSize: '1.1rem', py: 2 }}>
                        {getFilteredRecords().filteredIncome.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                      </TableCell>
                      <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 700, fontFamily: 'monospace', fontSize: '1.1rem', py: 2 }}>
                        {getFilteredRecords().filteredExpense.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  </>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Tab Content - Summary */}
      {activeTab === 2 && (
        <Box>
          {/* Summary Header Card */}
          <Card sx={{ borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', overflow: 'hidden', mb: 3 }}>
            <Box
              sx={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
                p: 3,
                color: 'white',
              }}
            >
              <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5 }}>
                Financial Summary
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Overview of income, expenses, and net balance
              </Typography>
            </Box>

            {/* Date Filter */}
            <Box sx={{ p: 3, backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    type="date"
                    label="Start Date"
                    value={dateFilter.startDate}
                    onChange={(e) => setDateFilter(prev => ({ ...prev, startDate: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                    size="small"
                  />
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    type="date"
                    label="End Date"
                    value={dateFilter.endDate}
                    onChange={(e) => setDateFilter(prev => ({ ...prev, endDate: e.target.value }))}
                    InputLabelProps={{ shrink: true }}
                    size="small"
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                    size="small"
                  >
                    Clear Filter
                  </Button>
                </Grid>
              </Grid>
            </Box>

            {/* Financial Summary Cards */}
            <Box sx={{ p: 3 }}>
              <Grid container spacing={3}>
                <Grid item xs={12} md={4}>
                  <Box
                    sx={{
                      p: 3,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: 'white',
                      height: '100%',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <AttachMoney sx={{ fontSize: 48 }} />
                      <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        Total Income
                      </Typography>
                    </Box>
                    <Typography variant="h3" sx={{ fontWeight: 700, mb: 1 }}>
                      QAR {getFilteredRecords().filteredIncome.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                    </Typography>
                    <Typography variant="body2" sx={{ opacity: 0.9 }}>
                      {getFilteredRecords().filteredIncome.length} transactions
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Box
                    sx={{
                      p: 3,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      color: 'white',
                      height: '100%',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <AttachMoney sx={{ fontSize: 48 }} />
                      <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        Total Expenses
                      </Typography>
                    </Box>
                    <Typography variant="h3" sx={{ fontWeight: 700, mb: 1 }}>
                      QAR {getFilteredRecords().filteredExpense.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString()}
                    </Typography>
                    <Typography variant="body2" sx={{ opacity: 0.9 }}>
                      {getFilteredRecords().filteredExpense.length} transactions
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Box
                    sx={{
                      p: 3,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                      color: 'white',
                      height: '100%',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                      <Receipt sx={{ fontSize: 48 }} />
                      <Typography variant="h6" sx={{ fontWeight: 600 }}>
                        Net Balance
                      </Typography>
                    </Box>
                    <Typography variant="h3" sx={{ fontWeight: 700, mb: 1 }}>
                      QAR {(
                        getFilteredRecords().filteredIncome.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0) -
                        getFilteredRecords().filteredExpense.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0)
                      ).toLocaleString()}
                    </Typography>
                    <Typography variant="body2" sx={{ opacity: 0.9 }}>
                      {getFilteredRecords().filteredIncome.length + getFilteredRecords().filteredExpense.length} total transactions
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </Box>
          </Card>

          {/* Category Breakdown */}
          <Grid container spacing={3}>
            {/* Income by Category */}
            <Grid item xs={12} md={6}>
              <Card sx={{ borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <Box sx={{ p: 3, borderBottom: '1px solid #e2e8f0' }}>
                  <Typography variant="h6" sx={{ fontWeight: 600, color: '#059669' }}>
                    Income by Category
                  </Typography>
                </Box>
                <Box sx={{ p: 3 }}>
                  {loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                      <CircularProgress />
                    </Box>
                  ) : getFilteredRecords().filteredIncome.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 4 }}>
                      No income records for selected period
                    </Typography>
                  ) : (
                    Object.entries(
                      getFilteredRecords().filteredIncome.reduce((acc: any, record) => {
                        acc[record.category] = (acc[record.category] || 0) + record.amount;
                        return acc;
                      }, {})
                    ).map(([category, amount]: [string, any]) => (
                      <Box key={category} sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {category}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: '#059669' }}>
                            QAR {amount.toLocaleString()}
                          </Typography>
                        </Box>
                        <Box
                          sx={{
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: '#d1fae5',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              height: '100%',
                              width: `${(amount / getFilteredRecords().filteredIncome.reduce((sum, r) => sum + r.amount, 0)) * 100}%`,
                              backgroundColor: '#10b981',
                              borderRadius: 4,
                            }}
                          />
                        </Box>
                      </Box>
                    ))
                  )}
                </Box>
              </Card>
            </Grid>

            {/* Expenses by Category */}
            <Grid item xs={12} md={6}>
              <Card sx={{ borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <Box sx={{ p: 3, borderBottom: '1px solid #e2e8f0' }}>
                  <Typography variant="h6" sx={{ fontWeight: 600, color: '#dc2626' }}>
                    Expenses by Category
                  </Typography>
                </Box>
                <Box sx={{ p: 3 }}>
                  {loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                      <CircularProgress />
                    </Box>
                  ) : getFilteredRecords().filteredExpense.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 4 }}>
                      No expense records for selected period
                    </Typography>
                  ) : (
                    Object.entries(
                      getFilteredRecords().filteredExpense.reduce((acc: any, record) => {
                        acc[record.category] = (acc[record.category] || 0) + record.amount;
                        return acc;
                      }, {})
                    ).map(([category, amount]: [string, any]) => (
                      <Box key={category} sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {category}
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: '#dc2626' }}>
                            QAR {amount.toLocaleString()}
                          </Typography>
                        </Box>
                        <Box
                          sx={{
                            height: 8,
                            borderRadius: 4,
                            backgroundColor: '#fee2e2',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              height: '100%',
                              width: `${(amount / getFilteredRecords().filteredExpense.reduce((sum, r) => sum + r.amount, 0)) * 100}%`,
                              backgroundColor: '#ef4444',
                              borderRadius: 4,
                            }}
                          />
                        </Box>
                      </Box>
                    ))
                  )}
                </Box>
              </Card>
            </Grid>
          </Grid>
        </Box>
      )}

      {/* Income Modal */}
      <Dialog
        open={openIncomeModal}
        onClose={handleCloseIncomeModal}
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
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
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
              <Add sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Add Income
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Record a new income transaction
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseIncomeModal}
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
            <Grid container spacing={2.5}>
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Amount *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="Enter amount"
                    value={incomeFormData.amount}
                    onChange={(e) => handleIncomeInputChange('amount', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Category sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Category *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    select
                    value={incomeFormData.category}
                    onChange={(e) => handleIncomeInputChange('category', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  >
                    <MenuItem value="Order Payment">Order Payment</MenuItem>
                    <MenuItem value="Service Fee">Service Fee</MenuItem>
                    <MenuItem value="Delivery Fee">Delivery Fee</MenuItem>
                    <MenuItem value="Other Income">Other Income</MenuItem>
                  </TextField>
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Date *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={incomeFormData.date}
                    onChange={(e) => handleIncomeInputChange('date', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Description sx={{ fontSize: 18, color: '#10b981' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Description
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    placeholder="Enter description (optional)"
                    value={incomeFormData.description}
                    onChange={(e) => handleIncomeInputChange('description', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>
            </Grid>

            {/* Modal Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="outlined"
                onClick={handleCloseIncomeModal}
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
                onClick={handleSaveIncome}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <Add />}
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
                {saving ? 'Saving...' : 'Add Income'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Expense Modal */}
      <Dialog
        open={openExpenseModal}
        onClose={handleCloseExpenseModal}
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
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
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
              <Add sx={{ fontSize: 28 }} />
            </Box>
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>
                Add Expense
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.9 }}>
                Record a new expense transaction
              </Typography>
            </Box>
            <IconButton
              onClick={handleCloseExpenseModal}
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
            <Grid container spacing={2.5}>
              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <AttachMoney sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Amount *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="number"
                    placeholder="Enter amount"
                    value={expenseFormData.amount}
                    onChange={(e) => handleExpenseInputChange('amount', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Category sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Category *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    select
                    value={expenseFormData.category}
                    onChange={(e) => handleExpenseInputChange('category', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  >
                    <MenuItem value="Fuel">Fuel</MenuItem>
                    <MenuItem value="Maintenance">Maintenance</MenuItem>
                    <MenuItem value="Salaries">Salaries</MenuItem>
                    <MenuItem value="Vehicle Rental">Vehicle Rental</MenuItem>
                    <MenuItem value="Insurance">Insurance</MenuItem>
                    <MenuItem value="Office Expenses">Office Expenses</MenuItem>
                    <MenuItem value="Advance">Advance</MenuItem>
                    <MenuItem value="Other Expense">Other Expense</MenuItem>
                  </TextField>
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <CalendarToday sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Date *
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    type="date"
                    value={expenseFormData.date}
                    onChange={(e) => handleExpenseInputChange('date', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Receipt sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Voucher No.
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    placeholder="Enter voucher number (optional)"
                    value={expenseFormData.voucherNo}
                    onChange={(e) => handleExpenseInputChange('voucherNo', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>

              <Grid item xs={12}>
                <Box sx={{ mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <Description sx={{ fontSize: 18, color: '#ef4444' }} />
                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#374151' }}>
                      Description
                    </Typography>
                  </Box>
                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    placeholder="Enter description (optional)"
                    value={expenseFormData.description}
                    onChange={(e) => handleExpenseInputChange('description', e.target.value)}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '8px',
                      },
                    }}
                  />
                </Box>
              </Grid>
            </Grid>

            {/* Modal Footer */}
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 4 }}>
              <Button
                variant="outlined"
                onClick={handleCloseExpenseModal}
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
                onClick={handleSaveExpense}
                disabled={saving}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <Add />}
                sx={{
                  textTransform: 'none',
                  borderRadius: '8px',
                  px: 3,
                  background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                  },
                }}
              >
                {saving ? 'Saving...' : 'Add Expense'}
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ width: '100%', borderRadius: '8px' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
