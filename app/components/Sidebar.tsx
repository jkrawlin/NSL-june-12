'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Avatar,
  Typography,
  Divider,
  IconButton,
  Tooltip,
  Badge,
  Menu,
  MenuItem,
  ListItemAvatar,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  ShoppingCart as OrdersIcon,
  LocationOn as TrackerIcon,
  People as DriversIcon,
  DirectionsCar as VehiclesIcon,
  Group as CustomersIcon,
  BarChart as StatsIcon,
  Logout as LogoutIcon,
  Badge as EmployeesIcon,
  AttachMoney as PayrollIcon,
  Notifications as NotificationsIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const drawerWidth = 260;

const menuItems = [
  { text: 'Dashboard', icon: <DashboardIcon />, path: '/' },
  { text: 'Orders', icon: <OrdersIcon />, path: '/orders' },
  { text: 'Drivers / Vendors', icon: <DriversIcon />, path: '/drivers' },
  { text: 'Customers', icon: <CustomersIcon />, path: '/customers' },
  { text: 'Vehicles', icon: <VehiclesIcon />, path: '/vehicles' },
  { text: 'Employees', icon: <EmployeesIcon />, path: '/employees' },
  { text: 'Payroll', icon: <PayrollIcon />, path: '/payroll' },
  { text: 'Statistics', icon: <StatsIcon />, path: '/statistics' },
];

interface SidebarProps {
  selectedIndex: number;
  onSelect: (index: number) => void;
}

interface Employee {
  id: string;
  name: string;
  qatarIdRenewalDate?: string;
  qatarIdExpirationDate?: string;
}

interface Notification {
  id: string;
  employeeName: string;
  type: 'renewal' | 'expiration';
  date: string;
  daysRemaining: number;
}

export default function Sidebar({ selectedIndex, onSelect }: SidebarProps) {
  const { logout, user } = useAuth();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  useEffect(() => {
    checkQatarIdExpirations();
    // Check every hour
    const interval = setInterval(checkQatarIdExpirations, 3600000);
    return () => clearInterval(interval);
  }, []);

  const checkQatarIdExpirations = async () => {
    try {
      const employeesSnapshot = await getDocs(collection(db, 'employees'));
      const now = new Date();
      const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const alerts: Notification[] = [];

      employeesSnapshot.forEach((doc) => {
        const employee = { id: doc.id, ...doc.data() } as Employee;
        
        // Check renewal date
        if (employee.qatarIdRenewalDate) {
          const renewalDate = new Date(employee.qatarIdRenewalDate);
          if (renewalDate <= thirtyDaysFromNow && renewalDate >= now) {
            const daysRemaining = Math.ceil((renewalDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            alerts.push({
              id: `${employee.id}-renewal`,
              employeeName: employee.name,
              type: 'renewal',
              date: employee.qatarIdRenewalDate,
              daysRemaining,
            });
          }
        }

        // Check expiration date
        if (employee.qatarIdExpirationDate) {
          const expirationDate = new Date(employee.qatarIdExpirationDate);
          if (expirationDate <= thirtyDaysFromNow && expirationDate >= now) {
            const daysRemaining = Math.ceil((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            alerts.push({
              id: `${employee.id}-expiration`,
              employeeName: employee.name,
              type: 'expiration',
              date: employee.qatarIdExpirationDate,
              daysRemaining,
            });
          }
        }
      });

      setNotifications(alerts);
    } catch (error) {
      console.error('Error checking Qatar ID expirations:', error);
    }
  };

  const handleNotificationClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setAnchorEl(null);
  };

  const handleNotificationItemClick = () => {
    handleNotificationClose();
    onSelect(5); // Navigate to Employees tab
  };

  const handleLogout = async () => {
    try {
      await logout();
      router.push('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  // Check if user is restricted (nsladmin@gmail.com)
  const isRestrictedUser = user?.email === 'nsladmin@gmail.com';
  
  // Filter menu items based on user restrictions and keep original indices
  const filteredMenuItems = isRestrictedUser 
    ? menuItems
        .map((item, index) => ({ ...item, originalIndex: index }))
        .filter(item => item.text !== 'Dashboard' && item.text !== 'Statistics' && item.text !== 'Employees' && item.text !== 'Payroll')
    : menuItems.map((item, index) => ({ ...item, originalIndex: index }));

  return (
    <Drawer
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: drawerWidth,
          boxSizing: 'border-box',
          backgroundColor: '#2c3e9f',
          color: 'white',
        },
      }}
      variant="permanent"
      anchor="left"
    >
      {/* Logo Section */}
      <Box sx={{ p: 3, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: '12px',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: '4px',
          }}
        >
          <img 
            src={`/sidebar-logo.png?v=${Date.now()}`}
            alt="NSL Logo" 
            style={{ 
              width: '100%', 
              height: '100%', 
              objectFit: 'contain' 
            }} 
          />
        </Box>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2, fontSize: '1rem' }}>
            NSL Transport
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.8, fontSize: '0.75rem' }}>
            & Services
          </Typography>
        </Box>
        <Tooltip title="Notifications">
          <IconButton
            onClick={handleNotificationClick}
            sx={{
              color: 'white',
              '&:hover': {
                backgroundColor: 'rgba(255,255,255,0.1)',
              },
            }}
          >
            <Badge badgeContent={notifications.length} color="error">
              <NotificationsIcon />
            </Badge>
          </IconButton>
        </Tooltip>
      </Box>

      {/* Notifications Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleNotificationClose}
        PaperProps={{
          sx: {
            width: 320,
            maxHeight: 400,
            mt: 1,
          },
        }}
      >
        {notifications.length === 0 ? (
          <MenuItem disabled>
            <Typography variant="body2" color="text.secondary">
              No notifications
            </Typography>
          </MenuItem>
        ) : (
          notifications.map((notification) => (
            <MenuItem
              key={notification.id}
              onClick={handleNotificationItemClick}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                whiteSpace: 'normal',
                py: 1.5,
                borderBottom: '1px solid #f0f0f0',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', width: '100%', mb: 0.5 }}>
                <WarningIcon sx={{ color: notification.daysRemaining <= 7 ? '#ef4444' : '#f59e0b', mr: 1, fontSize: 20 }} />
                <Typography variant="body2" fontWeight={600}>
                  {notification.employeeName}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ pl: 3.5 }}>
                Qatar ID {notification.type === 'renewal' ? 'Renewal' : 'Expiration'} in {notification.daysRemaining} day{notification.daysRemaining !== 1 ? 's' : ''}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ pl: 3.5, fontSize: '0.7rem' }}>
                Due: {new Date(notification.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </Typography>
            </MenuItem>
          ))
        )}
      </Menu>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />

      {/* Menu Items */}
      <List sx={{ px: 1.5, py: 2 }}>
        {filteredMenuItems.map((item) => (
          <ListItem key={item.text} disablePadding sx={{ mb: 0.5 }}>
            <ListItemButton
              selected={selectedIndex === item.originalIndex}
              onClick={() => onSelect(item.originalIndex)}
              sx={{
                borderRadius: '8px',
                '&.Mui-selected': {
                  backgroundColor: '#ef4444',
                  '&:hover': {
                    backgroundColor: '#dc2626',
                  },
                },
                '&:hover': {
                  backgroundColor: 'rgba(255,255,255,0.08)',
                },
              }}
            >
              <ListItemIcon sx={{ color: 'white', minWidth: 40 }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={item.text}
                primaryTypographyProps={{
                  fontSize: '0.9rem',
                  fontWeight: selectedIndex === item.originalIndex ? 600 : 400,
                }}
              />
            </ListItemButton>
          </ListItem>
        ))}
      </List>

      {/* User Profile Section */}
      <Box sx={{ mt: 'auto', p: 2, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar
            src="/profile.jpg"
            alt={user?.email || 'User'}
            sx={{ width: 40, height: 40, bgcolor: '#5c6bc0' }}
          >
            {user?.email?.[0].toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {user?.email?.split('@')[0] || 'User'}
            </Typography>
            <Typography variant="caption" sx={{ opacity: 0.7 }}>
              Administrator
            </Typography>
          </Box>
          <Tooltip title="Logout">
            <IconButton
              onClick={handleLogout}
              sx={{
                color: 'white',
                '&:hover': {
                  backgroundColor: 'rgba(255,255,255,0.1)',
                },
              }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Drawer>
  );
}
