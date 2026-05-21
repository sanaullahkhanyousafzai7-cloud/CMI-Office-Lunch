import React, { useState, useEffect, useRef } from 'react';
import { 
  BrowserRouter, 
  Routes, 
  Route, 
  Navigate, 
  Link, 
  useLocation, 
  useNavigate 
} from 'react-router-dom';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie,
  AreaChart,
  Area
} from 'recharts';
import { 
  LayoutDashboard, 
  UtensilsCrossed, 
  ShoppingCart, 
  Settings, 
  Plus, 
  Trash2, 
  Edit2, 
  Search, 
  X, 
  Lock,
  CheckCircle2, 
  Upload,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calendar,
  TrendingUp,
  History,
  Store,
  Clock,
  User,
  Coffee,
  LogOut,
  ShieldCheck,
  FileSpreadsheet,
  Users,
  DollarSign,
  Activity,
  PieChart as PieChartIcon,
  BarChart3,
  Minus,
  Bell,
  BellRing,
  Link2,
  Smartphone,
  Home,
  Share2,
  AlertTriangle,
  Download,
  MessageSquare,
  Send
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Papa from 'papaparse';
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy,
  addDoc,
  runTransaction,
  getDoc
} from 'firebase/firestore';
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { db, auth, handleFirestoreError, OperationType } from './lib/firebase';

// --- Types ---
interface LunchItem {
  id: string;
  name: string;
  price: number;
  category: string;
  image: string;
}

interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface Order {
  id: string;
  date: string;
  employeeName: string;
  employeeId: string;
  userId: string;
  items: OrderItem[];
  total: number;
  status: 'Pending' | 'Preparing' | 'Ready' | 'Delivered';
}

interface RealTimeNotification {
  id: string;
  title: string;
  message: string;
  timestamp: Date;
  order?: Order;
  read: boolean;
}

interface Employee {
  id: string;
  name: string;
  balance: number;
}

interface UserProfile {
  userId: string;
  email: string;
  role: 'admin' | 'user';
}

interface CmiSettings {
  officeName: string;
  branch: string;
  timing: string;
  startTime: string;
  endTime: string;
  currency: string;
  logo: string;
  categories: string[];
  disableTimeRestrictions?: boolean;
  googleChatWebhookUrl?: string;
  selectedChatSpace?: string;
  selectedChatSpaceTitle?: string;
  autoPostOrdersToChat?: boolean;
  autoPostBroadcastToChat?: boolean;
}

// --- Initial Data ---
const INITIAL_SETTINGS: CmiSettings = {
  officeName: 'CMI Office Lunch',
  branch: 'Main Floor',
  timing: '12:00 PM - 02:00 PM',
  startTime: '12:00',
  endTime: '14:00',
  currency: 'Rs.',
  logo: '',
  categories: ['Pakistani', 'Chinese', 'Fast Food', 'Dessert', 'Beverage'],
  disableTimeRestrictions: false,
  googleChatWebhookUrl: '',
  selectedChatSpace: '',
  selectedChatSpaceTitle: '',
  autoPostOrdersToChat: false,
  autoPostBroadcastToChat: false,
};

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

const MenuItemImage = ({ src, alt, size = 48, className = "" }: { src?: string; alt: string; size?: number; className?: string }) => {
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
  }, [src]);

  if (src && !error) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        onError={() => setError(true)}
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50 text-gray-400">
      <UtensilsCrossed size={size} strokeWidth={1.5} className="text-blue-500/20 mb-1" />
      <span className="text-[9px] font-black uppercase tracking-widest text-gray-400/80">No Photo</span>
    </div>
  );
};

function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();

  const urlParams = new URLSearchParams(location.search);
  const view = urlParams.get('view');
  const isSelfServiceMode = view === 'self-service' || location.pathname === '/self-service';
  const isKioskMode = location.pathname === '/kiosk' || isSelfServiceMode;
  const isPosView = location.pathname === '/pos' || location.pathname === '/kiosk' || isSelfServiceMode;

  const adminMockUser = {
    uid: 'admin-default-id',
    displayName: 'Admin Manager',
    photoURL: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=150&auto=format&fit=crop',
    email: 'sanaullahkhanyousafzai7@gmail.com'
  };

  const adminProfile: UserProfile = {
    userId: 'admin-default-id',
    email: 'sanaullahkhanyousafzai7@gmail.com',
    role: 'admin'
  };

  // --- Admin Password Authentication state ---
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    if (isSelfServiceMode) return false;
    return localStorage.getItem('cmi_admin_authenticated') === 'true';
  });
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [adminPasswordError, setAdminPasswordError] = useState('');

  // --- Auth State ---
  const [user, setUser] = useState<any>(!isSelfServiceMode && isAdminAuthenticated ? adminMockUser : null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(!isSelfServiceMode && isAdminAuthenticated ? adminProfile : null);
  const [isAuthLoading, setIsAuthLoading] = useState(() => {
    try {
      // If we already have cached settings and products, we do not need to show the full-screen loading blocker
      return !(localStorage.getItem('cmi_settings') && localStorage.getItem('cmi_products'));
    } catch {
      return true;
    }
  });
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(!isSelfServiceMode && isAdminAuthenticated);

  // Sync auth and profiles when admin authentication changes
  useEffect(() => {
    const isAuth = !isSelfServiceMode && isAdminAuthenticated;
    setIsAdmin(isAuth);
    if (isAuth) {
      setUser(adminMockUser);
      setUserProfile(adminProfile);
    } else {
      setUser(null);
      setUserProfile(null);
    }
  }, [isAdminAuthenticated, isSelfServiceMode]);

  // --- App State ---
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isProductsLoading, setIsProductsLoading] = useState(() => {
    try {
      return !localStorage.getItem('cmi_products');
    } catch {
      return true;
    }
  });
  const [isEmployeesLoading, setIsEmployeesLoading] = useState(() => {
    try {
      return !localStorage.getItem('cmi_employees');
    } catch {
      return true;
    }
  });
  const [activeTab, setActiveTab] = useState<'dashboard' | 'pos' | 'menu' | 'history' | 'employees' | 'settings'>('dashboard');
  const [products, setProducts] = useState<LunchItem[]>(() => {
    try {
      const cached = localStorage.getItem('cmi_products');
      const parsed = cached ? JSON.parse(cached) : [];
      if (parsed.length > 0) return parsed;
      return [
        { id: 'backup-1', name: "Standard Chicken Biryani", price: 250, category: "Desi", image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?q=80&w=600" },
        { id: 'backup-2', name: "Club Sandwich with Fries", price: 200, category: "Fast Food", image: "https://images.unsplash.com/photo-1532469060546-4eb37b460481?q=80&w=600" }
      ];
    } catch {
      return [
        { id: 'backup-1', name: "Standard Chicken Biryani", price: 250, category: "Desi", image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?q=80&w=600" },
        { id: 'backup-2', name: "Club Sandwich with Fries", price: 200, category: "Fast Food", image: "https://images.unsplash.com/photo-1532469060546-4eb37b460481?q=80&w=600" }
      ];
    }
  });
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const cached = localStorage.getItem('cmi_orders');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [allEmployees, setAllEmployees] = useState<Employee[]>(() => {
    try {
      const cached = localStorage.getItem('cmi_employees');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [settings, setSettings] = useState<CmiSettings>(() => {
    try {
      const cached = localStorage.getItem('cmi_settings');
      return cached ? JSON.parse(cached) : INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [employeeInfo, setEmployeeInfo] = useState({ name: '', id: '' });
  const [currentEmployee, setCurrentEmployee] = useState<Employee | null>(null);
  const [isFetchingEmployee, setIsFetchingEmployee] = useState(false);

  // --- Google Chat State ---
  const [chatToken, setChatToken] = useState<string | null>(null);
  const [chatUser, setChatUser] = useState<any>(null);
  const [chatSpaces, setChatSpaces] = useState<any[]>([]);
  const [isFetchingSpaces, setIsFetchingSpaces] = useState(false);
  
  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [isConfirmOrderModalOpen, setIsConfirmOrderModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [editingItem, setEditingItem] = useState<LunchItem | null>(null);
  const [modalImage, setModalImage] = useState<string>('');
  const [imageInputMode, setImageInputMode] = useState<'file' | 'url'>('file');
  const [urlInput, setUrlInput] = useState('');
  const [imageError, setImageError] = useState(false);

  // Credit adjustment states
  const [isCreditAdjustModalOpen, setIsCreditAdjustModalOpen] = useState(false);
  const [creditAdjustEmployee, setCreditAdjustEmployee] = useState<Employee | null>(null);
  const [adjustType, setAdjustType] = useState<'add' | 'deduct'>('add');
  const [adjustAmount, setAdjustAmount] = useState('');

  // --- Notifications State ---
  const [notifications, setNotifications] = useState<RealTimeNotification[]>([]);
  const [activeToasts, setActiveToasts] = useState<RealTimeNotification[]>([]);
  const [isNotificationPaneOpen, setIsNotificationPaneOpen] = useState(false);
  const initialLoadRef = useRef(true);
  const unreadCount = notifications.filter(n => !n.read).length;

  useEffect(() => {
    setImageError(false);
  }, [modalImage, urlInput, isItemModalOpen]);

  // Fast fail-safe database connection timer to prevent infinite spinner (1.5s for self-service, 10s for admin)
  useEffect(() => {
    const timeoutDuration = isSelfServiceMode ? 1500 : 10000;
    const timer = setTimeout(() => {
      if (isAuthLoading) {
        setIsAuthLoading(false);
        if (!isSelfServiceMode) {
          setConnectionError("Connection timeout. Please check your internet or Firebase rules.");
        }
      }
    }, timeoutDuration);
    return () => clearTimeout(timer);
  }, [isAuthLoading, isSelfServiceMode]);

  // All subscriptions are directly initialized and managed without needing old real auth listeners
  useEffect(() => {
    // Reset initial load flag
    initialLoadRef.current = true;
    setIsProductsLoading(true);
    if (isAdmin) {
      setIsEmployeesLoading(true);
    } else {
      setIsEmployeesLoading(false);
    }

    const backupProducts = [
      { id: 'backup-1', name: "Standard Chicken Biryani", price: 250, category: "Desi", image: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?q=80&w=600" },
      { id: 'backup-2', name: "Club Sandwich with Fries", price: 200, category: "Fast Food", image: "https://images.unsplash.com/photo-1532469060546-4eb37b460481?q=80&w=600" }
    ];

    // Fetch Products
    const unsubscribeProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      console.log("Fetched products:", snapshot.size);
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as LunchItem));
      
      if (items.length === 0) {
        setProducts(backupProducts);
        try {
          localStorage.setItem('cmi_products', JSON.stringify(backupProducts));
        } catch (e) {
          console.error("Local storage sync error:", e);
        }
      } else {
        setProducts(items);
        try {
          localStorage.setItem('cmi_products', JSON.stringify(items));
        } catch (e) {
          console.error("Local storage sync error:", e);
        }
      }
      setIsProductsLoading(false);
      setIsAuthLoading(false); // Stop loading spinner as soon as database syncing starts completing
    }, (error) => {
      console.warn("Firestore error loading products, using local fallback: ", error);
      setIsProductsLoading(false);
      setIsAuthLoading(false);
      
      // Auto fall back to the 2 default backup items
      setProducts(prevProducts => prevProducts && prevProducts.length > 0 ? prevProducts : backupProducts);
      
      // Hide error alert from blocking employee ordering view
      if (!isSelfServiceMode) {
        setConnectionError("Database Connection Error: Failed to sync products with central database.");
      }
    });

    // Fetch Orders (only if authenticated user is present or we are Admin)
    let unsubscribeOrders = () => {};
    if (user || isAdmin) {
      const ordersQuery = isAdmin 
        ? query(collection(db, 'orders'), orderBy('date', 'desc'))
        : query(collection(db, 'orders'), where('userId', '==', user ? user.uid : ''));
      
      unsubscribeOrders = onSnapshot(ordersQuery, (snapshot) => {
        const parsedOrders = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            items: data.items || []
          } as Order;
        });

        if (isAdmin && !initialLoadRef.current) {
          snapshot.docChanges().forEach(change => {
            if (change.type === 'added') {
              const data = change.doc.data();
              const addedOrder = {
                id: change.doc.id,
                ...data,
                items: data.items || []
              } as Order;
              addOrderNotification(addedOrder);
            }
          });
        }

        setOrders(parsedOrders);
        try {
          localStorage.setItem('cmi_orders', JSON.stringify(parsedOrders));
        } catch (e) {
          console.error("Local storage sync error:", e);
        }
        initialLoadRef.current = false;
        setIsAuthLoading(false);
      }, (error) => {
        console.error("Firestore error loading orders: ", error);
        setIsAuthLoading(false);
        setConnectionError("Database Connection Error: Failed to synchronization active orders.");
      });
    }

    // Fetch Settings
    const unsubscribeSettings = onSnapshot(doc(db, 'settings', 'config'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        const mergedSettings = {
          ...INITIAL_SETTINGS,
          ...data,
          categories: data.categories || INITIAL_SETTINGS.categories,
        } as CmiSettings;
        setSettings(mergedSettings);
        try {
          localStorage.setItem('cmi_settings', JSON.stringify(mergedSettings));
        } catch (e) {
          console.error("Local storage sync error:", e);
        }
      }
      setIsAuthLoading(false);
    }, (error) => {
      console.error("Firestore error loading settings: ", error);
      setIsAuthLoading(false);
      setConnectionError("Database Connection Error: Failed to load office config settings.");
    });

    // Fetch All Employees (for Admin)
    let unsubscribeEmployees = () => {};
    if (isAdmin) {
      unsubscribeEmployees = onSnapshot(collection(db, 'employees'), (snapshot) => {
        const emps = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Employee));
        setAllEmployees(emps);
        try {
          localStorage.setItem('cmi_employees', JSON.stringify(emps));
        } catch (e) {
          console.error("Local storage sync error:", e);
        }
        setIsEmployeesLoading(false);
        setIsAuthLoading(false);
      }, (error) => {
        console.error("Firestore error loading employees: ", error);
        setIsAuthLoading(false);
        setIsEmployeesLoading(false);
        setConnectionError("Database Connection Error: Failed to sync employee records.");
      });
    }

    return () => {
      unsubscribeProducts();
      unsubscribeOrders();
      unsubscribeSettings();
      unsubscribeEmployees();
    };
  }, [user, isAdmin]);

  // --- Auth Actions (Cleaned up as auth is removed) ---
  const login = async () => {};
  const logout = () => {
    localStorage.removeItem('cmi_admin_authenticated');
    setIsAdminAuthenticated(false);
    navigate('/');
  };

  // --- Employee Wallet Fetch ---
  useEffect(() => {
    if (!employeeInfo.id) {
      setCurrentEmployee(null);
      return;
    }

    const fetchEmployee = async () => {
      setIsFetchingEmployee(true);
      try {
        const empRef = doc(db, 'employees', employeeInfo.id);
        const empSnap = await getDoc(empRef);
        if (empSnap.exists()) {
          setCurrentEmployee(empSnap.data() as Employee);
          setEmployeeInfo(prev => ({ ...prev, name: empSnap.data().name }));
        } else {
          setCurrentEmployee(null);
        }
      } catch (e) {
        console.error("Error fetching employee:", e);
      } finally {
        setIsFetchingEmployee(false);
      }
    };

    const timeoutId = setTimeout(fetchEmployee, 500);
    return () => clearTimeout(timeoutId);
  }, [employeeInfo.id]);

  // --- Helpers ---
  const formatCurrency = (amount: number) => {
    return `${settings.currency} ${amount.toLocaleString()}`;
  };

  // --- Notifications Helper ---
  const playNotificationSound = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const now = ctx.currentTime;
      
      // Chime note 1 (D5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.12, now + 0.04);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      // Chime note 2 (A5)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880.00, now + 0.1);
      gain2.gain.setValueAtTime(0, now + 0.1);
      gain2.gain.linearRampToValueAtTime(0.18, now + 0.14);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.55);
    } catch (err) {
      console.warn('Audio note feedback failed:', err);
    }
  };

  const addOrderNotification = (order: Order) => {
    const newNotif: RealTimeNotification = {
      id: Math.random().toString(36).substr(2, 9),
      title: 'New Lunch Order Received! 🍽️',
      message: `${order.employeeName} placed an order for ${order.items.length} item(s) totalling ${formatCurrency(order.total)}.`,
      timestamp: new Date(),
      order,
      read: false
    };

    setNotifications(prev => [newNotif, ...prev].slice(0, 50));
    setActiveToasts(prev => [...prev, newNotif]);
    playNotificationSound();

    // Auto dismiss toast after 6 seconds
    setTimeout(() => {
      setActiveToasts(prev => prev.filter(t => t.id !== newNotif.id));
    }, 6000);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, callback: (base64: string) => void) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_DIM = 400;

          if (width > height) {
            if (width > MAX_DIM) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            }
          } else {
            if (height > MAX_DIM) {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
            callback(compressedBase64);
          } else {
            callback(reader.result as string);
          }
        };
        img.onerror = () => {
          callback(reader.result as string);
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  // --- Actions ---
  const addToCart = (item: LunchItem) => {
    setCart(prev => {
      const existing = prev.find(cartItem => cartItem.id === item.id);
      if (existing) {
        return prev.map(cartItem => cartItem.id === item.id ? { ...cartItem, quantity: cartItem.quantity + 1 } : cartItem);
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, quantity: 1 }];
    });
  };

  const updateCartQuantity = (id: string, delta: number) => {
    setCart(prev => {
      return prev.map(item => {
        if (item.id === id) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : item;
        }
        return item;
      }).filter(item => item.quantity > 0);
    });
  };

  const placeOrder = async () => {
    if (cart.length === 0) return;
    if (!user && !isKioskMode) return;
    
    const orderName = employeeInfo.name || (user ? user.displayName : 'Public Kiosk');
    const orderEmpId = employeeInfo.id || (user ? user.uid : 'kiosk-anonymous');
    
    const totalOrderCost = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    
    const orderId = Math.random().toString(36).substr(2, 9).toUpperCase();
    const newOrder: Order = {
      id: orderId,
      date: new Date().toISOString(),
      employeeName: orderName,
      employeeId: orderEmpId,
      userId: user ? user.uid : 'anonymous-kiosk',
      items: [...cart],
      total: totalOrderCost,
      status: 'Pending'
    };

    try {
      if (user || !isKioskMode || orderEmpId !== 'kiosk-anonymous') {
        // Wallet logic for authenticated users or kiosk guests who provide an Employee ID
        await runTransaction(db, async (transaction) => {
          const empRef = doc(db, 'employees', orderEmpId);
          const empSnap = await transaction.get(empRef);
          
          let newBalance = 2000 - totalOrderCost; 
          
          if (empSnap.exists()) {
            const empData = empSnap.data() as Employee;
            if (empData.balance < totalOrderCost) {
              throw new Error("Insufficient Balance");
            }
            newBalance = empData.balance - totalOrderCost;
            transaction.update(empRef, { balance: newBalance });
          } else {
            transaction.set(empRef, {
              id: orderEmpId,
              name: orderName,
              balance: newBalance
            });
          }
          
          const orderRef = doc(db, 'orders', orderId);
          transaction.set(orderRef, newOrder);
        });
      } else {
        // Simple submission for public kiosk
        await setDoc(doc(db, 'orders', orderId), newOrder);
      }

      // Trigger Google Chat Order Notification if enabled
      if (settings.autoPostOrdersToChat) {
        const orderSummaryList = newOrder.items.map(i => `• *${i.name}* (x${i.quantity}) — ${settings.currency} ${(i.price * i.quantity).toFixed(2)}`).join('\n');
        const chatMsg = `🔔 *New CMI Lunch Order* 🔔\n\n` +
          `👤 *Employee:* ${orderName} (ID: ${orderEmpId})\n` +
          `📝 *Order ID:* \`${orderId}\`\n` +
          `📋 *Items Ordered:*\n${orderSummaryList}\n\n` +
          `💳 *Total Value:* *${settings.currency} ${totalOrderCost.toFixed(2)}*\n` +
          `🕒 *Placed at:* ${new Date().toLocaleTimeString()}`;
        sendChatMessage(chatMsg);
      }

      setCart([]);
      setEmployeeInfo({ name: '', id: '' });
      setCurrentEmployee(null);
      navigate('/');
      alert('Order Placed Successfully!');
    } catch (e: any) {
      if (e.message === "Insufficient Balance") {
        alert("Insufficient Balance in Wallet!");
      } else {
        handleFirestoreError(e, OperationType.CREATE, `orders/${orderId}`);
      }
    }
  };

  const saveItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const price = parseFloat(formData.get('price') as string);
    const category = formData.get('category') as string;
    const image = modalImage || urlInput;

    const itemId = editingItem ? editingItem.id : Math.random().toString(36).substr(2, 9);
    const itemData = { id: itemId, name, price, category, image };

    try {
      await setDoc(doc(db, 'products', itemId), itemData);
      setIsItemModalOpen(false);
      setEditingItem(null);
      setModalImage('');
      setUrlInput('');
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `products/${itemId}`);
    }
  };

  const deleteItem = async (id: string) => {
    if (confirm('Delete this food item from menu?')) {
      try {
        await deleteDoc(doc(db, 'products', id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `products/${id}`);
      }
    }
  };

  const updateSettings = async (newSettings: CmiSettings) => {
    try {
      await setDoc(doc(db, 'settings', 'config'), newSettings);
      alert('CMI Lunch Settings Updated');
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'settings/config');
    }
  };

  const linkGoogleChat = async () => {
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/chat.spaces.readonly');
      provider.addScope('https://www.googleapis.com/auth/chat.messages');
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const accessToken = credential?.accessToken;
      if (!accessToken) {
        throw new Error('Access token not found in Google Sign In response.');
      }
      setChatToken(accessToken);
      setChatUser(result.user);
      fetchChatSpaces(accessToken);
    } catch (err: any) {
      console.error('Google Chat login failed:', err);
      alert(`Google Chat integration authentication failed: ${err.message || err}`);
    }
  };

  const fetchChatSpaces = async (token: string) => {
    setIsFetchingSpaces(true);
    try {
      const res = await fetch('https://chat.googleapis.com/v1/spaces', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        throw new Error(`Google Chat Spaces fetch failed: ${res.statusText}`);
      }
      const data = await res.json();
      setChatSpaces(data.spaces || []);
    } catch (err: any) {
      console.error('Failed to fetch rooms:', err);
    } finally {
      setIsFetchingSpaces(false);
    }
  };

  const sendChatMessage = async (markdownText: string) => {
    let success = false;
    
    // Attempt 1: OAuth token + Selected Space Card
    if (chatToken && settings.selectedChatSpace) {
      try {
        const response = await fetch(`https://chat.googleapis.com/v1/${settings.selectedChatSpace}/messages`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${chatToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ text: markdownText })
        });
        if (response.ok) {
          success = true;
          console.log("Announcement broadcasted via Google Chat Space API successfully.");
        }
      } catch (err) {
        console.error("Failed to post message to selected Google Chat room:", err);
      }
    }

    // Attempt 2: Webhook URL fallback
    if (!success && settings.googleChatWebhookUrl) {
      try {
        const response = await fetch(settings.googleChatWebhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ text: markdownText })
        });
        if (response.ok) {
          success = true;
          console.log("Notification sent via Incoming Webhook successfully.");
        }
      } catch (err) {
        console.error("Failed to post message to Google Chat webhook:", err);
      }
    }

    return success;
  };

  const updateOrderStatus = async (id: string, status: Order['status']) => {
    try {
      await setDoc(doc(db, 'orders', id), { status }, { merge: true });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `orders/${id}`);
    }
  };

  const cancelOrder = async (order: Order) => {
    if (!isAdmin) {
      alert("Only administrators can cancel orders.");
      return;
    }

    if (order.status !== 'Pending' && order.status !== 'Preparing') {
      alert("Only 'Pending' or 'Preparing' orders can be cancelled.");
      return;
    }

    if (!confirm(`Are you sure you want to cancel order #${order.id} for ${order.employeeName} and refund ${formatCurrency(order.total)} to their wallet?`)) {
      return;
    }

    try {
      if (order.employeeId && order.employeeId !== 'kiosk-anonymous' && order.total > 0) {
        await runTransaction(db, async (transaction) => {
          const empRef = doc(db, 'employees', order.employeeId);
          const empSnap = await transaction.get(empRef);
          const orderRef = doc(db, 'orders', order.id);

          if (empSnap.exists()) {
            const empData = empSnap.data() as Employee;
            const newBalance = (empData.balance || 0) + order.total;
            transaction.update(empRef, { balance: newBalance });
          } else {
            transaction.set(empRef, {
              id: order.employeeId,
              name: order.employeeName,
              balance: order.total
            });
          }

          transaction.update(orderRef, { status: 'Cancelled' });
        });
      } else {
        await setDoc(doc(db, 'orders', order.id), { status: 'Cancelled' }, { merge: true });
      }

      alert(`Order #${order.id} was successfully cancelled and refunded.`);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const saveEmployee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const id = formData.get('id') as string;
    const name = formData.get('name') as string;
    const balance = parseFloat(formData.get('balance') as string);

    try {
      await setDoc(doc(db, 'employees', id), { id, name, balance });
      setIsEmployeeModalOpen(false);
      setEditingEmployee(null);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `employees/${id}`);
    }
  };

  const adjustEmployeeCredit = async (employeeId: string, type: 'add' | 'deduct', amountStr: string) => {
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) return;

    const emp = allEmployees.find(e => e.id === employeeId);
    if (!emp) return;

    const currentBalance = emp.balance || 0;
    const newBalance = type === 'add' ? currentBalance + amount : Math.max(0, currentBalance - amount);

    try {
      await setDoc(doc(db, 'employees', employeeId), { balance: newBalance }, { merge: true });
      setIsCreditAdjustModalOpen(false);
      setCreditAdjustEmployee(null);
      setAdjustAmount('');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `employees/${employeeId}`);
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const csvText = event.target?.result as string;
      if (!csvText) {
        alert("The uploaded file is empty.");
        return;
      }

      Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        complete: async (results) => {
          const data = results.data as any[];
          let successCount = 0;
          let errorCount = 0;

          for (const row of data) {
            // Find columns flexibly mapping Item Name, Food Name, Name, price, rate
            const nameKey = Object.keys(row).find(k => 
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'itemname' ||
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'foodname' ||
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'name' ||
              k.toLowerCase().trim() === 'item name'
            );
            
            const priceKey = Object.keys(row).find(k => 
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'price' ||
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'rate'
            );

            const categoryKey = Object.keys(row).find(k => 
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'category'
            );

            const imageKey = Object.keys(row).find(k => 
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'image' ||
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'url' ||
              k.toLowerCase().replace(/[^a-z0-9]/g, '') === 'img'
            );

            const name = nameKey ? row[nameKey] : null;
            const priceVal = priceKey ? parseFloat(row[priceKey]) : NaN;
            const category = categoryKey ? row[categoryKey] : 'Main Course';
            const image = imageKey ? row[imageKey] : '';

            if (name && !isNaN(priceVal)) {
              const itemId = Math.random().toString(36).substr(2, 9);
              const itemData = { 
                id: itemId, 
                name: String(name).trim(), 
                price: priceVal, 
                category: String(category).trim(), 
                image: String(image).trim() 
              };
              try {
                await setDoc(doc(db, 'products', itemId), itemData);
                successCount++;
              } catch (err) {
                console.error('Error uploading item:', err);
                errorCount++;
              }
            } else {
              errorCount++;
            }
          }

          if (successCount > 0) {
            setSuccessToast(`Menu Uploaded Successfully! (${successCount} items imported)`);
            setTimeout(() => setSuccessToast(null), 5000);
          } else {
            alert('Upload failed: Please make sure the CSV has headers like "Item Name" and "Price".');
          }
          e.target.value = ''; // Reset input to allow uploading same file again
        },
        error: (err) => {
          console.error('CSV Parse Error:', err);
          alert('Error parsing CSV content.');
          e.target.value = '';
        }
      });
    };

    reader.onerror = () => {
      alert("Error reading file.");
    };

    reader.readAsText(file);
  };

  // --- Views ---

  const AdminDashboardView = () => {
    const totalSales = orders.reduce((sum, o) => sum + o.total, 0);
    const totalOrders = orders.length;
    const avgOrder = totalOrders > 0 ? totalSales / totalOrders : 0;
    const totalEmployees = allEmployees.length;

    // Filter active and recently delivered
    const activeOrders = orders.filter(o => o.status !== 'Delivered' && o.status !== undefined);

    // Most Selling Item
    const itemSalesMap: Record<string, { count: number, name: string }> = {};
    orders.forEach(o => {
      o.items.forEach(item => {
        if (!itemSalesMap[item.id]) {
          itemSalesMap[item.id] = { count: 0, name: item.name };
        }
        itemSalesMap[item.id].count += item.quantity;
      });
    });
    
    let mostSellingItem = { name: 'N/A', count: 0 };
    Object.values(itemSalesMap).forEach(item => {
      if (item.count > mostSellingItem.count) {
        mostSellingItem = item;
      }
    });

    // Sales by Category
    const categoryDataMap: Record<string, number> = {};
    orders.forEach(o => {
      o.items.forEach(item => {
        categoryDataMap[item.category] = (categoryDataMap[item.category] || 0) + (item.price * item.quantity);
      });
    });
    const categoryData = Object.entries(categoryDataMap).map(([name, value]) => ({ name, value }));

    // Last 7 Days Sales
    const last7Days = [...Array(7)].map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return d.toISOString().split('T')[0];
    }).reverse();

    const salesTrendData = last7Days.map(date => {
      const daySales = orders
        .filter(o => o.date.startsWith(date))
        .reduce((sum, o) => sum + o.total, 0);
      return { 
        date: new Date(date).toLocaleDateString([], { weekday: 'short' }), 
        sales: daySales 
      };
    });

    const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

    return (
      <div className="space-y-8 pb-12">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-black text-gray-900 tracking-tight">Admin Insights</h1>
            <p className="text-gray-500 font-medium">Real-time lunch management overview</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsNotificationPaneOpen(true)}
              className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-600 px-4 py-2.5 rounded-2xl text-[10px] uppercase font-black tracking-widest transition-all active:scale-95 border border-blue-100/50"
              title="Open Notifications Queue"
            >
              <Bell size={14} className={unreadCount > 0 ? 'animate-bounce text-blue-600' : ''} />
              <span>Alerts ({unreadCount})</span>
            </button>
            <div className="flex bg-white rounded-2xl shadow-sm border border-gray-100 italic text-[10px] uppercase font-black tracking-widest text-blue-600 px-4 py-2.5 h-[38px] items-center">
              System Online • Real-time Sync
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
          {[
            { label: 'Total Revenue', value: formatCurrency(totalSales), icon: DollarSign, color: 'blue', trend: '+12%' },
            { label: 'Total Orders', value: totalOrders, icon: ShoppingCart, color: 'orange', trend: '+5%' },
            { label: 'Avg Order', value: formatCurrency(avgOrder), icon: TrendingUp, color: 'green', trend: '-2%' },
            { label: 'Employees', value: totalEmployees, icon: Users, color: 'purple', trend: '+1' },
            { label: 'Top Product', value: mostSellingItem.name, icon: Coffee, color: 'rose', trend: `${mostSellingItem.count} Sold` },
          ].map((stat, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-white p-6 rounded-[32px] shadow-sm border border-gray-100 relative overflow-hidden"
            >
              <div className={`p-3 rounded-2xl inline-flex bg-${stat.color}-50 text-${stat.color}-600 mb-4`}>
                <stat.icon size={24} />
              </div>
              <p className="text-sm font-bold text-gray-500 mb-1">{stat.label}</p>
              <h3 className="text-2xl font-black text-gray-900 leading-none">{stat.value}</h3>
              <div className="absolute top-6 right-6">
                <span className={`text-[10px] font-black px-2 py-1 rounded-lg ${stat.trend.startsWith('+') ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                  {stat.trend}
                </span>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Live Order Tracker */}
        <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-blue-50/30">
            <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
              <Clock size={20} className="text-blue-600 animate-pulse" />
              Live Order Queue
              <span className="ml-2 bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-full">{activeOrders.length} ACTIVE</span>
            </h3>
            <div className="flex items-center gap-4">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest hidden md:block">Real-time Kitchen Monitor</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                <tr>
                  <th className="px-8 py-4">Reference</th>
                  <th className="px-8 py-4">Staff Member</th>
                  <th className="px-8 py-4">Items</th>
                  <th className="px-8 py-4">Status Update</th>
                  <th className="px-8 py-4 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {activeOrders.length > 0 ? (
                  activeOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-blue-50/10 transition-colors animate-in fade-in slide-in-from-left-2 transition-all">
                      <td className="px-8 py-5">
                        <span className="font-mono text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-1 rounded-lg">#{o.id}</span>
                      </td>
                      <td className="px-8 py-5">
                        <div className="flex flex-col">
                          <span className="font-black text-gray-900 leading-none">{o.employeeName}</span>
                          <span className="text-[9px] font-bold text-gray-400 mt-1 uppercase">ID: {o.employeeId}</span>
                        </div>
                      </td>
                      <td className="px-8 py-5 text-gray-500 font-bold text-xs">
                        <div className="flex flex-wrap gap-1">
                          {o.items.map((it, idx) => (
                            <span key={idx} className="bg-gray-100 px-2 py-0.5 rounded-md text-gray-600">
                              {it.name} <span className="opacity-40">x{it.quantity}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-8 py-5">
                        <div className="relative group">
                          <select 
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o.id, e.target.value as any)}
                            className={`pl-4 pr-10 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest appearance-none border-2 transition-all cursor-pointer outline-none
                              ${o.status === 'Pending' ? 'bg-orange-50 text-orange-600 border-orange-100 hover:bg-orange-100' : ''}
                              ${o.status === 'Preparing' ? 'bg-blue-50 text-blue-600 border-blue-100 hover:bg-blue-100' : ''}
                              ${o.status === 'Ready' ? 'bg-green-50 text-green-600 border-green-100 hover:bg-green-100' : ''}
                            `}
                          >
                            <option value="Pending">Pending</option>
                            <option value="Preparing">Preparing</option>
                            <option value="Ready">Ready</option>
                            <option value="Delivered">Delivered</option>
                          </select>
                          <ChevronRight size={14} className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-40 rotate-90" />
                        </div>
                      </td>
                      <td className="px-8 py-5 text-right font-black text-gray-900">{formatCurrency(o.total)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-8 py-16 text-center">
                      <div className="flex flex-col items-center gap-3 grayscale opacity-30">
                        <span className="text-4xl text-gray-300">🍽️</span>
                        <p className="font-black text-xs uppercase tracking-widest text-gray-400">All orders have been served!</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Sales Trend Chart */}
          <div className="lg:col-span-2 bg-white p-8 rounded-[40px] shadow-sm border border-gray-100">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <BarChart3 size={20} className="text-blue-600" />
                Weekly Sales Revenue
              </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesTrendData}>
                  <defs>
                    <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F3F4F6" />
                  <XAxis 
                    dataKey="date" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 700, fill: '#9CA3AF' }}
                    dy={10}
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 700, fill: '#9CA3AF' }}
                  />
                  <Tooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 'bold' }}
                  />
                  <Area type="monotone" dataKey="sales" stroke="#3B82F6" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category Distribution */}
          <div className="bg-white p-8 rounded-[40px] shadow-sm border border-gray-100">
            <h3 className="text-lg font-black text-gray-900 mb-8 flex items-center gap-2">
              <PieChartIcon size={20} className="text-purple-600" />
              Category Mix
            </h3>
            <div className="h-[300px] w-full flex flex-col items-center">
              <ResponsiveContainer width="100%" height="200">
                <PieChart>
                  <Pie
                    data={categoryData}
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="w-full mt-6 space-y-2">
                {categoryData.map((cat, i) => (
                  <div key={cat.name} className="flex justify-between items-center text-xs font-bold">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-gray-500">{cat.name}</span>
                    </div>
                    <span className="text-gray-900">{formatCurrency(cat.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const DashboardView = () => {
    if (isAdmin) return <AdminDashboardView />;

    const today = new Date().toISOString().split('T')[0];
    const todaysOrders = orders.filter(o => o.date.startsWith(today)).length;
    const totalLunchItems = products.length;
    // Simulate active users based on unique employee IDs in orders
    const activeUsers = new Set(orders.map(o => o.employeeId)).size;

    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm font-medium text-gray-500 bg-white px-4 py-2 rounded-xl shadow-sm border border-gray-100 flex items-center gap-2">
            <Clock size={16} /> {settings.timing}
          </p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-4">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl">
              <UtensilsCrossed size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-bold">Today's Orders</p>
              <p className="text-2xl font-black text-gray-900">{todaysOrders}</p>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-4">

            <div>
              <p className="text-sm text-gray-500 font-bold">Lunch Items</p>
              <p className="text-2xl font-black text-gray-900">{totalLunchItems}</p>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center gap-4">
            <div className="p-3 bg-green-50 text-green-600 rounded-2xl">
              <User size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-bold">Active Employees</p>
              <p className="text-2xl font-black text-gray-900">{activeUsers}</p>
            </div>
          </motion.div>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 border-b border-gray-100 flex justify-between items-center">
            <h2 className="font-bold text-lg">Recent Lunch Orders</h2>
            <button onClick={() => setActiveTab('history')} className="text-sm text-blue-600 font-bold hover:underline">View All</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-[10px] text-gray-400 uppercase font-bold tracking-widest">
                <tr>
                  <th className="px-6 py-4">Employee</th>
                  <th className="px-6 py-4">Items</th>
                  <th className="px-6 py-4">Total Cost</th>
                  <th className="px-6 py-4 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {orders.slice(0, 5).map(o => (
                  <tr key={o.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-sm text-gray-900">{o.employeeName}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase">{o.employeeId}</p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {o.items.map((item, i) => (
                          <span key={i} className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-bold">
                            {item.name} x{item.quantity}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-sm text-gray-900">{formatCurrency(o.total)}</td>
                    <td className="px-6 py-4 text-right text-xs text-gray-400 font-medium">
                      {new Date(o.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const MenuView = () => {
    const csvInputRef = React.useRef<HTMLInputElement>(null);
    const [searchValue, setSearchValue] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    useEffect(() => {
      const handler = setTimeout(() => {
        setDebouncedSearch(searchValue);
      }, 300);
      return () => {
        clearTimeout(handler);
      };
    }, [searchValue]);

    const downloadSampleCsv = () => {
      const headers = "Item Name,Price,Category,Image\n";
      const sampleRows = [
        "Chicken Biryani,350.00,Main Course,https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?q=80&w=600",
        "Beef Seekh Kebab,280.00,Main Course,",
        "Club Sandwich,180.00,Snacks,",
        "Soft Drink,60.00,Beverages,"
      ].join("\n");
      const blob = new Blob([headers + sampleRows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", "cmi_lunch_menu_template.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    const exportMenuToCsv = () => {
      if (products.length === 0) {
        alert("The inventory is empty. There are no items to download.");
        return;
      }
      const csvRows = [
        ["Item Name", "Price", "Category", "Image"]
      ];
      products.forEach(item => {
        csvRows.push([
          `"${item.name.replace(/"/g, '""')}"`,
          String(item.price),
          `"${item.category.replace(/"/g, '""')}"`,
          `"${(item.image || '').replace(/"/g, '""')}"`
        ]);
      });
      const csvString = csvRows.map(e => e.join(",")).join("\n");
      const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", "cmi_lunch_menu_export.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    const filteredProducts = products.filter(item => 
      item.name.toLowerCase().includes(debouncedSearch.toLowerCase()) || 
      item.category.toLowerCase().includes(debouncedSearch.toLowerCase())
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 leading-none">Lunch Menu Management</h1>
            <button 
              type="button"
              onClick={downloadSampleCsv}
              className="mt-2 text-[10px] font-black text-blue-600 hover:text-blue-700 uppercase tracking-widest hover:underline flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={12} strokeWidth={2.5} />
              <span>Download Sample Template (.csv)</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-4">
            <input 
              type="file" 
              accept=".csv" 
              className="hidden" 
              ref={csvInputRef}
              onChange={handleCsvUpload} 
            />
            <button 
              onClick={() => csvInputRef.current?.click()}
              className="bg-white text-gray-700 px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all shadow-sm border border-gray-100 cursor-pointer"
            >
              <FileSpreadsheet size={20} className="text-blue-600" />
              <span>Bulk Upload Menu (CSV)</span>
            </button>
            <button 
              onClick={exportMenuToCsv}
              className="bg-white text-gray-700 px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-gray-50 transition-all shadow-sm border border-gray-100 cursor-pointer"
            >
              <Download size={20} className="text-emerald-600" />
              <span>Bulk Download Menu</span>
            </button>
            <button 
              onClick={() => {
                setEditingItem(null);
                setModalImage('');
                setUrlInput('');
                setIsItemModalOpen(true);
              }}
              className="bg-blue-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 cursor-pointer"
            >
              <Plus size={20} />
              <span>Add Lunch Item</span>
            </button>
          </div>
        </div>

        {/* Debounced Search Bar */}
        <div className="relative max-w-md w-full">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-405 opacity-60" />
          <input 
            type="text"
            placeholder="Search items by name or category..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="w-full pl-12 pr-4 py-3.5 bg-white border border-gray-100 rounded-2xl font-bold text-xs text-gray-900 placeholder:text-gray-400 outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-200 transition-all shadow-sm"
          />
        </div>

        {isProductsLoading ? (
          <div className="flex flex-col items-center justify-center p-20 bg-white rounded-3xl border border-gray-100 shadow-sm">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-xs font-black text-gray-400 uppercase tracking-widest animate-pulse">Syncing Lunch Catalog...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProducts.map(item => (
              <motion.div layout key={item.id} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden group">
                <div className="aspect-video bg-gray-50 relative overflow-hidden">
                  <MenuItemImage 
                    src={item.image} 
                    alt={item.name} 
                    size={40} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                  />
                  <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-all">
                    <button 
                      onClick={() => { 
                        setEditingItem(item); 
                        setModalImage(item.image || ''); 
                        setUrlInput(item.image && !item.image.startsWith('data:') && !item.image.startsWith('blob:') ? item.image : '');
                        setImageInputMode(item.image && !item.image.startsWith('data:') && !item.image.startsWith('blob:') ? 'url' : 'file');
                        setIsItemModalOpen(true); 
                      }} 
                      className="p-2 bg-white rounded-xl shadow-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => deleteItem(item.id)} className="p-2 bg-white rounded-xl shadow-lg text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 size={16} /></button>
                  </div>
                  <div className="absolute bottom-3 left-3">
                    <span className="text-[10px] font-black text-white px-2 py-1 bg-black/40 backdrop-blur-md rounded-lg uppercase tracking-widest">{item.category}</span>
                  </div>
                </div>
                <div className="p-5 flex justify-between items-center">
                  <div>
                    <h3 className="font-black text-gray-900 leading-tight">{item.name}</h3>
                    <p className="text-blue-600 font-bold text-sm mt-1">{formatCurrency(item.price)}</p>
                  </div>
                </div>
              </motion.div>
            ))}

            {products.length > 0 && filteredProducts.length === 0 && (
              <div className="col-span-full py-24 flex flex-col items-center justify-center text-center bg-white rounded-[40px] border border-gray-100 shadow-xl shadow-gray-500/5 p-8">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-6">
                  <Search size={28} />
                </div>
                <h3 className="text-lg font-black text-gray-900 uppercase tracking-tight">No results found</h3>
                <p className="text-xs text-gray-400 font-bold max-w-xs mt-1">We couldn&apos;t find any lunch items aligning with &quot;{debouncedSearch}&quot;.</p>
              </div>
            )}

            {products.length === 0 && (
              <div className="col-span-full py-20 flex flex-col items-center justify-center text-gray-300">
                <UtensilsCrossed size={64} strokeWidth={1} className="opacity-20 mb-4" />
                <p className="text-xl font-bold">Menu is currently empty</p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const BookingView = () => {
    const [search, setSearch] = useState('');
    const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

    useEffect(() => {
      const handleToggle = () => {
        setIsMobileCartOpen(prev => !prev);
      };
      window.addEventListener('toggle-mobile-cart', handleToggle);
      return () => window.removeEventListener('toggle-mobile-cart', handleToggle);
    }, []);

    const filtered = products.filter(item => item.name.toLowerCase().includes(search.toLowerCase()) || item.category.toLowerCase().includes(search.toLowerCase()));
    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

    return (
      <div className="flex flex-col lg:flex-row gap-8 h-full relative">
        {/* Selection Area */}
        <div className="flex-1 space-y-6">
          <div className="relative">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input 
              type="text" 
              placeholder="Search lunch items or categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-14 pr-6 py-4 bg-white border border-gray-100 rounded-3xl shadow-sm focus:ring-4 focus:ring-blue-500/5 transition-all outline-none"
            />
          </div>
          
          {isProductsLoading ? (
            <div className="flex flex-col items-center justify-center p-20 bg-white rounded-3xl border border-gray-100 shadow-sm">
              <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="mt-4 text-xs font-black text-gray-400 uppercase tracking-widest animate-pulse">Syncing Lunch Catalog...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-20 bg-amber-50/40 rounded-[35px] border border-dashed border-amber-200 shadow-sm text-center">
              <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-3xl flex items-center justify-center mb-4">
                <UtensilsCrossed size={32} />
              </div>
              <h3 className="text-lg font-bold text-amber-900 leading-none uppercase tracking-tight">Lunch Menu Empty</h3>
              <p className="mt-2 text-xs text-amber-700/80 font-bold max-w-sm mx-auto leading-relaxed">
                Menu is currently empty. Please add items from Admin Panel.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6">
              {filtered.map(item => (
                <button 
                  key={item.id}
                  onClick={() => {
                    addToCart(item);
                    setIsMobileCartOpen(true);
                  }}
                  className="text-left bg-white rounded-3xl p-3 border border-gray-100 hover:shadow-xl hover:shadow-blue-500/5 transition-all active:scale-95 group flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-square rounded-2xl bg-gray-50 overflow-hidden mb-3 relative">
                      <MenuItemImage 
                        src={item.image} 
                        alt={item.name} 
                        size={28} 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                      />
                      <div className="absolute inset-0 bg-blue-600/0 group-hover:bg-blue-600/10 transition-colors" />
                    </div>
                  </div>
                  <div className="px-1 pb-1 flex justify-between items-end w-full">
                    <div className="min-w-0 pr-2">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest truncate">{item.category}</p>
                      <h4 className="font-bold text-gray-900 truncate mt-0.5">{item.name}</h4>
                      <p className="text-blue-600 font-black text-sm mt-1">{formatCurrency(item.price)}</p>
                    </div>
                    <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center font-black text-lg shadow-sm group-hover:bg-blue-600 group-hover:text-white transition-all shrink-0 cursor-pointer">
                      <Plus size={18} strokeWidth={3} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Order Details Panel (Sticky Column) - Hidden on Mobile */}
        <div className="hidden lg:flex lg:w-[400px] flex-col bg-white rounded-[40px] shadow-2xl shadow-blue-900/5 border border-gray-100 lg:h-[calc(100vh-160px)] sticky top-8">
          <div className="p-8 border-b border-gray-50 flex justify-between items-center">
            <h2 className="text-2xl font-black tracking-tight text-gray-900">New Booking</h2>
            <button onClick={() => setCart([])} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
              <Trash2 size={22} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {/* Cart Items */}
            <div className="space-y-3 pt-4">
              {cart.map(item => (
                <div key={item.id} className="flex items-center gap-4 group">
                  <div className="flex-1">
                    <h5 className="font-bold text-sm text-gray-900">{item.name}</h5>
                    <p className="text-xs text-blue-600 font-bold">{formatCurrency(item.price)}</p>
                  </div>
                  <div className="flex items-center gap-3 bg-gray-50 px-2 py-1 rounded-xl">
                    <button onClick={() => updateCartQuantity(item.id, -1)} className="p-1 hover:bg-white rounded-lg transition-colors"><ChevronLeft size={16} /></button>
                    <span className="text-xs font-black w-4 text-center">{item.quantity}</span>
                    <button onClick={() => updateCartQuantity(item.id, 1)} className="p-1 hover:bg-white rounded-lg transition-colors"><ChevronRight size={16} /></button>
                  </div>
                </div>
              ))}
              {cart.length === 0 && (
                <div className="py-12 flex flex-col items-center justify-center text-gray-300 opacity-50">
                  <ShoppingCart size={48} strokeWidth={1} className="mb-2" />
                  <p className="text-sm font-bold">Booking cart is empty</p>
                </div>
              )}
            </div>
          </div>

          <div className="p-8 bg-gray-50/50 rounded-t-[40px] border-t border-gray-100 space-y-6">
            <div className="flex justify-between items-end">
              <p className="text-gray-500 font-bold">Total Cost</p>
              <p className="text-3xl font-black text-gray-900 tracking-tighter">{formatCurrency(total)}</p>
            </div>
            <button 
              onClick={() => setIsConfirmOrderModalOpen(true)}
              disabled={cart.length === 0 || (!user && !isKioskMode)}
              className="w-full bg-blue-600 text-white py-5 rounded-3xl font-black text-lg flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none"
            >
              <CheckCircle2 size={24} />
              Confirm Order
            </button>
          </div>
        </div>

        {/* Floating Bottom Cart Bar for Mobile */}
        {cart.length > 0 && !isMobileCartOpen && (
          <div className="fixed bottom-20 left-4 right-4 z-[90] lg:hidden hover:scale-102 active:scale-98 transition-all animate-bounce-short">
            <button
              onClick={() => setIsMobileCartOpen(true)}
              className="w-full bg-blue-600 text-white px-6 py-4 rounded-2xl shadow-xl shadow-blue-500/30 font-black flex justify-between items-center border border-blue-500/30 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center font-mono text-xs font-black">
                  {cart.reduce((sum, item) => sum + item.quantity, 0)}
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#E0F2FE]">Review Basket</span>
              </div>
              <div className="flex items-center gap-1 font-mono text-sm">
                <span className="font-extrabold">{formatCurrency(total)}</span>
                <ChevronRight size={16} strokeWidth={3} />
              </div>
            </button>
          </div>
        )}

        {/* Mobile bottom sheet Cart Drawer */}
        <AnimatePresence>
          {isMobileCartOpen && cart.length > 0 && (
            <div className="fixed inset-0 z-[110] flex items-end lg:hidden">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMobileCartOpen(false)}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                className="relative w-full bg-white rounded-t-[40px] shadow-2xl flex flex-col max-h-[85vh] z-[111] overflow-hidden"
              >
                <div className="p-2 flex justify-center">
                  <div className="w-12 h-1.5 bg-gray-200 rounded-full" />
                </div>
                
                <div className="p-6 pb-4 border-b border-gray-50 flex justify-between items-center">
                  <div>
                    <h3 className="text-xl font-black tracking-tight flex items-center gap-2 text-gray-900">
                      <ShoppingCart className="text-blue-600" size={20} />
                      Order Basket
                    </h3>
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-0.5">Please review your items</p>
                  </div>
                  <button onClick={() => setCart([])} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
                    <Trash2 size={20} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {cart.map(item => (
                    <div key={item.id} className="flex items-center justify-between p-3.5 bg-gray-50 rounded-2xl border border-gray-100">
                      <div className="min-w-0 flex-1 pr-4">
                        <h5 className="font-bold text-sm text-gray-900 truncate">{item.name}</h5>
                        <p className="text-xs text-blue-600 font-extrabold mt-0.5">{formatCurrency(item.price)}</p>
                      </div>
                      <div className="flex items-center gap-3 bg-white px-3 py-1.5 rounded-xl border border-gray-100 shadow-sm shrink-0">
                        <button onClick={() => updateCartQuantity(item.id, -1)} className="p-1 hover:bg-gray-50 rounded-lg transition-colors text-gray-500"><ChevronLeft size={16} strokeWidth={3} /></button>
                        <span className="text-xs font-black w-4 text-center">{item.quantity}</span>
                        <button onClick={() => updateCartQuantity(item.id, 1)} className="p-1 hover:bg-gray-50 rounded-lg transition-colors text-gray-500"><ChevronRight size={16} strokeWidth={3} /></button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-6 bg-gray-50/80 rounded-t-[32px] border-t border-gray-100 space-y-4 pb-8">
                  <div className="flex justify-between items-end">
                    <p className="text-gray-400 font-black text-[10px] uppercase tracking-widest">Basket Total</p>
                    <p className="text-2xl font-black text-gray-900 tracking-tighter">{formatCurrency(total)}</p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      setIsMobileCartOpen(false);
                      setIsConfirmOrderModalOpen(true);
                    }}
                    disabled={cart.length === 0 || (!user && !isKioskMode)}
                    className="w-full bg-blue-600 text-white py-4 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl font-black text-md flex items-center justify-center gap-2 hover:from-blue-700 hover:to-indigo-700 transition-all shadow-xl shadow-blue-500/20 active:scale-[0.98] disabled:opacity-50 disabled:shadow-none cursor-pointer"
                  >
                    <CheckCircle2 size={22} />
                    Place Order Info
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const HistoryView = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});

    const toggleExpand = (orderId: string) => {
      setExpandedOrders(prev => ({
        ...prev,
        [orderId]: !prev[orderId]
      }));
    };

    const deliveredOrders = orders;

    const filteredOrders = deliveredOrders.filter(o => {
      const matchesSearch = 
        o.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        o.employeeId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        o.id.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesDate = !dateFilter || o.date.startsWith(dateFilter);
      
      return matchesSearch && matchesDate;
    });

    const filteredTotal = filteredOrders.reduce((sum, o) => sum + o.total, 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-black text-gray-900 tracking-tight">Order Audit</h1>
            <p className="text-gray-500 font-bold text-xs uppercase tracking-widest mt-1">
              Showing {filteredOrders.length} transactions • Total: {formatCurrency(filteredTotal)}
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="text"
                placeholder="Search Employee or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-blue-500/5 shadow-sm"
              />
            </div>
            <div className="relative">
              <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-sm font-bold outline-none focus:ring-4 focus:ring-blue-500/5 shadow-sm"
              />
            </div>
            { (searchTerm || dateFilter) && (
              <button 
                onClick={() => { setSearchTerm(''); setDateFilter(''); }}
                className="p-3 bg-gray-100 text-gray-500 rounded-2xl hover:bg-gray-200 transition-all shadow-sm"
                title="Clear Filters"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-[40px] shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-[10px] text-gray-400 font-black uppercase tracking-widest">
                <tr>
                  <th className="w-14 px-6 py-6 text-center"></th>
                  <th className="px-8 py-6">Reference</th>
                  <th className="px-8 py-6">Staff Member</th>
                  <th className="px-8 py-6">Items Purchased</th>
                  <th className="px-8 py-6">Status</th>
                  <th className="px-8 py-6 text-right">Credit Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredOrders.length > 0 ? (
                  filteredOrders.map(o => (
                    <React.Fragment key={o.id}>
                      <tr className="hover:bg-gray-50/50 transition-colors group">
                        <td className="px-6 py-6 text-center">
                          <button 
                            type="button"
                            onClick={() => toggleExpand(o.id)}
                            className="p-1.5 hover:bg-blue-55 hover:bg-blue-50 text-gray-400 hover:text-blue-600 rounded-xl transition-all active:scale-95 flex items-center justify-center mx-auto"
                            title={expandedOrders[o.id] ? "Collapse item breakdown" : "Expand item breakdown"}
                          >
                            <ChevronDown 
                              size={16} 
                              className={`transform transition-transform duration-200 ${expandedOrders[o.id] ? 'rotate-180 text-blue-600' : ''}`} 
                            />
                          </button>
                        </td>
                        <td className="px-8 py-6">
                          <span className="font-mono text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-1 rounded-lg">#{o.id}</span>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-black text-gray-400">
                              {o.employeeName.charAt(0)}
                            </div>
                            <div>
                              <p className="font-black text-sm text-gray-900 leading-none">{o.employeeName}</p>
                              <p className="text-[10px] font-bold text-gray-400 mt-1 uppercase tracking-tighter">ID: {o.employeeId}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="max-w-xs">
                            <p className="text-xs text-gray-600 font-bold leading-relaxed line-clamp-1">
                              {o.items.map(i => `${i.name} (x${i.quantity})`).join(', ')}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5 opacity-60">
                              <Clock size={10} />
                              <p className="text-[10px] font-black uppercase tracking-tighter">
                                {new Date(o.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-2">
                            <div className="relative group/status min-w-[140px]">
                              <select 
                                value={o.status || 'Delivered'}
                                onChange={(e) => {
                                  const newStatus = e.target.value as any;
                                  if (newStatus === 'Cancelled') {
                                    cancelOrder(o);
                                  } else {
                                    updateOrderStatus(o.id, newStatus);
                                  }
                                }}
                                className={`pl-3 pr-8 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest appearance-none border-2 transition-all cursor-pointer outline-none w-full
                                  ${o.status === 'Pending' ? 'bg-orange-50 text-orange-600 border-orange-100 hover:bg-orange-100' : ''}
                                  ${o.status === 'Preparing' ? 'bg-blue-50 text-blue-600 border-blue-100 hover:bg-blue-100' : ''}
                                  ${o.status === 'Ready' ? 'bg-green-50 text-green-600 border-green-100 hover:bg-green-100' : ''}
                                  ${o.status === 'Cancelled' ? 'bg-red-50 text-red-650 border-red-100 hover:bg-red-100' : ''}
                                  ${(o.status === 'Delivered' || !o.status) ? 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100' : ''}
                                `}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Preparing">Preparing</option>
                                <option value="Ready">Ready</option>
                                <option value="Delivered">Delivered</option>
                                <option value="Cancelled" disabled={o.status !== 'Pending' && o.status !== 'Preparing' && o.status !== 'Cancelled'}>Cancelled</option>
                              </select>
                              <ChevronRight size={12} className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-40 rotate-90" />
                            </div>
                            {isAdmin && (o.status === 'Pending' || o.status === 'Preparing') && (
                              <button
                                onClick={() => cancelOrder(o)}
                                className="px-2.5 py-1.5 bg-red-55 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center gap-1 border border-red-100 transition-all active:scale-95 shadow-sm shrink-0"
                                title="Cancel Order & Refund Wallet"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-8 py-6 text-right">
                          <p className="font-black text-gray-900 text-lg">{formatCurrency(o.total)}</p>
                          <p className="text-[9px] font-black text-gray-300 uppercase tracking-widest mt-0.5">Paid via Wallet</p>
                        </td>
                      </tr>
                      {expandedOrders[o.id] && (
                        <tr className="bg-slate-50/45">
                          <td colSpan={6} className="px-8 py-4 border-t border-b border-gray-100/70">
                            <div className="bg-white rounded-[24px] border border-gray-100/80 p-6 space-y-4 shadow-sm">
                              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                                <h4 className="font-extrabold text-xs text-gray-700 uppercase tracking-wider flex items-center gap-2">
                                  <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                                    <ShoppingCart size={12} />
                                  </span>
                                  Purchase breakdown ({o.items.length} {o.items.length === 1 ? 'item' : 'items'})
                                </h4>
                                <span className="text-[10px] font-mono text-gray-400 bg-gray-50 px-2 py-0.5 rounded-md">ID: {o.id}</span>
                              </div>
                              
                              <div className="divide-y divide-gray-50">
                                {o.items.map((item, idx) => {
                                  const matchedProduct = products.find(p => p.id === item.id);
                                  return (
                                    <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between py-3.5 first:pt-0 last:pb-0 gap-3">
                                      <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                                          <MenuItemImage 
                                            src={matchedProduct?.image} 
                                            alt={item.name} 
                                            size={20} 
                                            className="w-full h-full object-cover" 
                                          />
                                        </div>
                                        <div>
                                          <p className="font-extrabold text-sm text-gray-950">{item.name}</p>
                                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter mt-0.5">
                                            Category: {matchedProduct?.category || 'Lunch Menu'}
                                          </p>
                                        </div>
                                      </div>
                                      
                                      <div className="flex items-center justify-between sm:justify-end gap-8 sm:gap-12">
                                        <div className="text-right">
                                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Unit Price</p>
                                          <p className="font-mono text-xs font-black text-gray-700 mt-0.5">{formatCurrency(item.price)}</p>
                                        </div>
                                        <div className="text-right">
                                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Qty</p>
                                          <p className="font-mono text-xs font-black text-gray-700 mt-0.5">x{item.quantity}</p>
                                        </div>
                                        <div className="text-right min-w-[100px]">
                                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Subtotal</p>
                                          <p className="font-mono text-sm font-black text-blue-600 mt-0.5">{formatCurrency(item.price * item.quantity)}</p>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              
                              <div className="flex justify-between items-center bg-gray-50/50 rounded-2xl p-4 mt-2 border border-gray-100/40">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Aggregate Total</span>
                                <span className="font-mono font-black text-lg text-gray-900">{formatCurrency(o.total)}</span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-8 py-20 text-center">
                      <div className="flex flex-col items-center gap-3 grayscale opacity-30">
                        <Search size={48} />
                        <p className="font-black text-sm uppercase tracking-widest">No matching logs found</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const EmployeesView = () => {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold">Employee Wallets</h1>
          <button 
            onClick={() => {
              setEditingEmployee(null);
              setIsEmployeeModalOpen(true);
            }}
            className="group flex items-center gap-3 bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 rounded-3xl font-black transition-all shadow-xl shadow-blue-500/25 active:scale-95"
          >
            <div className="bg-white/20 p-1.5 rounded-xl group-hover:rotate-90 transition-transform">
              <Plus size={18} strokeWidth={3} />
            </div>
            <span>New Employee</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Total Managed Wallets</p>
            <p className="text-4xl font-black text-gray-900">{allEmployees.length}</p>
          </div>
          <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Total Orders Logged</p>
            <p className="text-4xl font-black text-blue-600">{orders.length}</p>
          </div>
          <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Global Employee Spend</p>
            <p className="text-4xl font-black text-gray-900">{formatCurrency(orders.reduce((sum, o) => sum + o.total, 0))}</p>
          </div>
        </div>

        <div className="bg-white rounded-[32px] shadow-sm border border-gray-50 overflow-hidden">
          {isEmployeesLoading ? (
            <div className="flex flex-col items-center justify-center p-20 bg-white">
              <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mr-2"></div>
              <p className="mt-4 text-xs font-black text-gray-400 uppercase tracking-widest animate-pulse">Syncing Employee Database...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 text-[10px] text-gray-400 font-black uppercase tracking-widest">
                  <tr>
                    <th className="px-8 py-5">ID</th>
                    <th className="px-8 py-5">Full Name</th>
                    <th className="px-8 py-5">Wallet Balance</th>
                    <th className="px-8 py-5">Total Orders</th>
                    <th className="px-8 py-5">Total Spent</th>
                    <th className="px-8 py-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {allEmployees.map(emp => {
                    const empOrders = orders.filter(o => o.employeeId === emp.id);
                    const totalSpent = empOrders.reduce((sum, o) => sum + o.total, 0);

                    return (
                      <tr key={emp.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="px-8 py-5 font-mono text-xs font-bold text-gray-500">#{emp.id}</td>
                        <td className="px-8 py-5">
                          <p className="font-bold text-sm text-gray-900">{emp.name}</p>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex items-center gap-3">
                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${emp.balance > 500 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                              {formatCurrency(emp.balance)}
                            </span>
                            <button 
                              onClick={() => {
                                setCreditAdjustEmployee(emp);
                                setIsCreditAdjustModalOpen(true);
                                setAdjustType('add');
                                setAdjustAmount('');
                              }}
                              className="p-1.5 px-3 bg-blue-50 hover:bg-blue-100/80 text-blue-600 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 border border-blue-100"
                              title="Adjust Credits (Add/Deduct)"
                            >
                              <Plus size={10} strokeWidth={3} />
                              <Minus size={10} strokeWidth={3} />
                              <span>Adjust</span>
                            </button>
                          </div>
                        </td>
                        <td className="px-8 py-5">
                          <p className="font-black text-sm text-gray-900">{empOrders.length}</p>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Orders Placed</p>
                        </td>
                        <td className="px-8 py-5">
                          <p className="font-black text-sm text-blue-600">{formatCurrency(totalSpent)}</p>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Life-time Spend</p>
                        </td>
                        <td className="px-8 py-5 text-right flex justify-end gap-2">
                        <button 
                          onClick={() => { setEditingEmployee(emp); setIsEmployeeModalOpen(true); }}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={async () => {
                            if (confirm(`Delete ${emp.name}?`)) {
                              await deleteDoc(doc(db, 'employees', emp.id));
                            }
                          }}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-xl"
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>
    );
  };

  const SettingsView = () => {
    const [newCategory, setNewCategory] = useState('');
    const [copied, setCopied] = useState(false);

    const addCategory = () => {
      if (!newCategory.trim()) return;
      if (settings.categories.includes(newCategory.trim())) return;
      const updated = {
        ...settings,
        categories: [...settings.categories, newCategory.trim()]
      };
      setSettings(updated);
      updateSettings(updated);
      setNewCategory('');
    };

    const removeCategory = (cat: string) => {
      const updated = {
        ...settings,
        categories: settings.categories.filter(c => c !== cat)
      };
      setSettings(updated);
      updateSettings(updated);
    };

    const clearAllOrders = async () => {
      if (!window.confirm('Are you sure you want to delete ALL order history? This cannot be undone.')) return;
      try {
        const batch = orders.map(o => deleteDoc(doc(db, 'orders', o.id)));
        await Promise.all(batch);
        alert('All orders cleared successfully!');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'orders');
      }
    };

    const resetApp = async () => {
      if (!window.confirm('CRITICAL: This will reset all settings, categories, and wallet balances. Continue?')) return;
      try {
        await setDoc(doc(db, 'settings', 'config'), INITIAL_SETTINGS);
        alert('App reset successfully!');
        window.location.reload();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'settings/config');
      }
    };

    return (
      <div className="max-w-5xl mx-auto pb-20 space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <h1 className="text-4xl font-black tracking-tight text-gray-900">System Center</h1>
            <p className="text-gray-500 font-bold text-xs uppercase tracking-widest mt-1">Manage global office lunch configurations</p>
          </div>
          <div className="flex gap-3">
            <button onClick={clearAllOrders} className="px-6 py-3 bg-orange-50 text-orange-600 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-orange-100 transition-all border border-orange-100">Purge Orders</button>
            <button onClick={resetApp} className="px-6 py-3 bg-red-50 text-red-600 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-red-100 transition-all border border-red-100">Factory Reset</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Identity & Visuals */}
          <section className="bg-white p-10 rounded-[40px] shadow-sm border border-gray-100 space-y-8">
            <h2 className="text-xl font-black flex items-center gap-3">
              <div className="p-2 bg-blue-50 text-blue-600 rounded-xl"><Store size={20} /></div>
              Office Identity
            </h2>
            
            <div className="flex flex-col items-center gap-6 p-8 bg-gray-50 rounded-[32px] border border-dashed border-gray-200 relative group">
              <div className="w-32 h-32 rounded-[40px] bg-white shadow-xl flex items-center justify-center overflow-hidden border-4 border-white relative">
                {settings.logo ? (
                  <img src={settings.logo} className="w-full h-full object-cover" alt="Logo" />
                ) : (
                  <div className="text-gray-200 flex flex-col items-center">
                    <UtensilsCrossed size={40} />
                    <span className="text-[10px] font-black uppercase mt-2">Upload Logo</span>
                  </div>
                )}
                <label className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer backdrop-blur-sm">
                  <div className="text-center">
                    <Upload className="text-white mx-auto mb-2" size={24} />
                    <p className="text-[10px] font-black text-white uppercase px-4">New Asset</p>
                  </div>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, (logo) => {
                    const updated = { ...settings, logo };
                    setSettings(updated);
                    updateSettings(updated);
                  })} />
                </label>
              </div>

              {settings.logo && (
                <button
                  type="button"
                  onClick={() => {
                    const updated = { ...settings, logo: '' };
                    setSettings(updated);
                    updateSettings(updated);
                  }}
                  className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-[9px] font-black uppercase tracking-widest hover:bg-red-100 transition-all border border-red-100 shadow-sm"
                >
                  Remove Logo
                </button>
              )}
            </div>

            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">Workplace Name</label>
                <input 
                  type="text" 
                  value={settings.officeName}
                  onChange={(e) => {
                    const updated = { ...settings, officeName: e.target.value };
                    setSettings(updated);
                    updateSettings(updated);
                  }}
                  className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all shadow-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">Active Currency</label>
                    <select 
                      value={settings.currency}
                      onChange={(e) => {
                        const updated = { ...settings, currency: e.target.value };
                        setSettings(updated);
                        updateSettings(updated);
                      }}
                      className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all appearance-none"
                    >
                      <option value="Rs.">PKR (Rs.)</option>
                      <option value="$">USD ($)</option>
                      <option value="AED">AED (dh)</option>
                    </select>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">Branch / Sector</label>
                    <input 
                      type="text" 
                      value={settings.branch}
                      onChange={(e) => {
                        const updated = { ...settings, branch: e.target.value };
                        setSettings(updated);
                        updateSettings(updated);
                      }}
                      className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all shadow-sm"
                    />
                 </div>
              </div>
            </div>
          </section>

          {/* Operational Policy */}
          <section className="bg-white p-10 rounded-[40px] shadow-sm border border-gray-100 space-y-8">
            <h2 className="text-xl font-black flex items-center gap-3">
              <div className="p-2 bg-green-50 text-green-600 rounded-xl"><Clock size={20} /></div>
              Operations & Timings
            </h2>

            <div className="p-6 bg-green-50/50 rounded-3xl border border-green-100 flex gap-4 items-start animate-in fade-in duration-300">
               <div className="p-2.5 bg-green-600 text-white rounded-xl shadow-lg shadow-green-500/20 shrink-0">
                 <Clock size={18} />
               </div>
               <div>
                  <h4 className="font-black text-xs text-green-900 uppercase tracking-wider">24/7 Open Ordering Active</h4>
                  <p className="text-[11px] text-green-800 font-medium leading-relaxed mt-1">
                    All lunch booking time-window restrictions (including 12:00 PM to 2:00 PM) have been successfully retired. Employees can now view active menus and place orders at any hour of the day or night uninterrupted.
                  </p>
               </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-gray-50">
               <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">Global Menu Categories</h3>
               <div className="flex flex-wrap gap-2">
                  {settings.categories.map(cat => (
                    <div key={cat} className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 bg-gray-50 rounded-xl border border-gray-100 group hover:border-red-200 hover:bg-red-50 transition-all">
                      <span className="text-[11px] font-black text-gray-600 group-hover:text-red-700 uppercase tracking-tighter">{cat}</span>
                      <button onClick={() => removeCategory(cat)} className="p-1 text-gray-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"><X size={14} /></button>
                    </div>
                  ))}
               </div>
               <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="E.g. Fresh Juices" 
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addCategory()}
                    className="flex-1 px-5 py-4 bg-gray-50 border border-gray-100 rounded-2xl text-xs font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all shadow-inner"
                  />
                  <button onClick={addCategory} className="px-5 bg-blue-600 text-white rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20">
                    <Plus size={20} strokeWidth={3} />
                  </button>
               </div>
            </div>
          </section>

          {/* Employee Self-Service Link Generator */}
          <section className="lg:col-span-2 bg-white p-10 rounded-[40px] shadow-sm border border-gray-100 space-y-6">
            <h2 className="text-xl font-black flex items-center gap-3">
              <div className="p-2 bg-blue-50 text-blue-600 rounded-xl"><Link2 size={20} /></div>
              Employee Self-Service Portal
            </h2>
            <p className="text-xs text-gray-400 font-bold">
              Generate and share this link with your employees. Anyone opening this link will be redirected directly to the live food menu ordering portal without needing an administrator login.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4">
              <input 
                type="text" 
                readOnly 
                value={`${window.location.origin}${window.location.pathname}?view=self-service`}
                className="flex-1 px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-mono text-xs text-blue-600 outline-none select-all"
              />
              <button 
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}${window.location.pathname}?view=self-service`;
                  navigator.clipboard.writeText(link)
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 3000);
                    })
                    .catch(err => {
                      console.error('Failed to copy link: ', err);
                    });
                }}
                className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-blue-500/20 shrink-0 cursor-pointer"
              >
                Copy Portal Link
              </button>
            </div>
          </section>

          {/* Google Chat Workspace & Broadcast Settings Card */}
          <section className="lg:col-span-2 bg-white p-10 rounded-[40px] shadow-sm border border-gray-100 space-y-8 animate-in fade-in slide-in-from-bottom-3 duration-500">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h2 className="text-xl font-black flex items-center gap-3">
                  <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                    <MessageSquare size={20} />
                  </div>
                  Google Chat & Announcement Integration
                </h2>
                <p className="text-xs text-gray-400 font-bold mt-1">
                  Connect your Google Workspace and automatically post lunch orders or menu broadcasts to your Google Chat spaces.
                </p>
              </div>
              
              {/* Login Button / Connected Status */}
              <div>
                {chatToken ? (
                  <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-100 px-5 py-3 rounded-2xl shadow-sm">
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <div>
                      <p className="text-[10px] font-black text-indigo-900 uppercase tracking-widest leading-none">Workspace Connected</p>
                      <p className="text-[9px] text-indigo-500 font-bold mt-1">{chatUser?.email || "Admin Account"}</p>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={linkGoogleChat}
                    className="gsi-material-button text-xs font-bold shrink-0 shadow-sm"
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="gsi-material-button-state"></div>
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block" }}>
                          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                          <path fill="none" d="M0 0h48v48H0z"></path>
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents" style={{ fontSize: '12px' }}>Connect Workspace</span>
                    </div>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
              {/* Column 1: Config and automation Settings */}
              <div className="space-y-6">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 px-1">Automation Options</h3>
                
                {/* Checkbox 1: Auto post order notifications */}
                <div className="flex items-start gap-4 p-5 bg-gray-50 rounded-3xl border border-gray-100">
                  <input
                    type="checkbox"
                    id="auto-post-orders"
                    checked={!!settings.autoPostOrdersToChat}
                    onChange={(e) => {
                      const updated = { ...settings, autoPostOrdersToChat: e.target.checked };
                      setSettings(updated);
                      updateSettings(updated);
                    }}
                    className="mt-1 w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0"
                  />
                  <label htmlFor="auto-post-orders" className="cursor-pointer">
                    <h4 className="font-black text-xs text-gray-900 uppercase tracking-wider">Auto-Post Order Alerts</h4>
                    <p className="text-[11px] text-gray-400 font-bold mt-1 leading-relaxed">
                      Instantly send a detailed receipt card of new employee checkouts to the active Google room.
                    </p>
                  </label>
                </div>

                {/* Backwards-compatible custom Webhook input */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">
                    Fallback Incoming Webhook URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://chat.googleapis.com/v1/spaces/.../webhooks/..."
                    value={settings.googleChatWebhookUrl || ''}
                    onChange={(e) => {
                      const updated = { ...settings, googleChatWebhookUrl: e.target.value };
                      setSettings(updated);
                    }}
                    onBlur={() => {
                      updateSettings(settings);
                    }}
                    className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-mono text-xs text-blue-700 outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all shadow-inner"
                  />
                  <p className="text-[9px] text-gray-405 font-bold px-2 leading-normal">
                    Provides seamless backdrop support on employee kiosks and guest devices without requiring an active browser login.
                  </p>
                </div>
              </div>

              {/* Column 2: Space Picker and Manual broadcast */}
              <div className="space-y-6 bg-gray-50 p-6 sm:p-8 rounded-[32px] border border-gray-100/80">
                <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-200/50 pb-2 px-1">Active Target Channel</h3>
                
                {chatToken ? (
                  <div className="space-y-4">
                    {isFetchingSpaces ? (
                      <div className="flex items-center gap-3 text-gray-400 font-bold text-xs animate-pulse">
                        <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                        <span>Scanning Google Chat Spaces...</span>
                      </div>
                    ) : chatSpaces.length === 0 ? (
                      <div className="p-4 bg-amber-50 rounded-2xl border border-amber-100 text-[11px] text-amber-700 font-bold">
                        No active Google Chat spaces found. Create a space or verify OAuth.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-gray-450 uppercase tracking-widest px-2">Pick Announcement Room</label>
                        <select
                          value={settings.selectedChatSpace || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const matched = chatSpaces.find(s => s.name === val);
                            const updated = {
                              ...settings,
                              selectedChatSpace: val,
                              selectedChatSpaceTitle: matched ? matched.displayName : ''
                            };
                            setSettings(updated);
                            updateSettings(updated);
                          }}
                          className="w-full px-5 py-4 bg-white border border-gray-200 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 appearance-none cursor-pointer"
                        >
                          <option value="">-- Choose Space --</option>
                          {chatSpaces.map((space: any) => (
                            <option key={space.name} value={space.name}>{space.displayName || space.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-6 text-gray-400/90">
                    <MessageSquare size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Not Workspace Connected</p>
                    <p className="text-[10px] text-gray-450 font-bold max-w-[200px] mx-auto mt-1 leading-relaxed">
                      Connect your Workplace account to browse and bind available target Chat Spaces.
                    </p>
                  </div>
                )}

                {/* Manual Push Broadcast action */}
                <div className="pt-4 border-t border-gray-200/40">
                  <button
                    type="button"
                    disabled={(!chatToken || !settings.selectedChatSpace) && !settings.googleChatWebhookUrl}
                    onClick={async () => {
                      if (products.length === 0) {
                        alert("Your active menu catalog is empty. Setup food items first!");
                        return;
                      }
                      
                      const confirmedResult = window.confirm("Are you sure you want to broadcast today's available lunch index to the Google Chat space? This action sends notifications to your entire Workspace team.");
                      if (!confirmedResult) return;
                      
                      const menuListing = products.map(p => `• *${p.name}* — ${settings.currency} ${p.price.toFixed(2)} (${p.category})`).join('\n');
                      const broadcastText = `📢 *CMI Office Lunch Broadcast* 🍛\n\n` +
                        `Hello team! Today's active food booking window is now unlocked:\n` +
                        `⏰ *Timings:* ${settings.timing}\n` +
                        `🏢 *Sector:* ${settings.branch}\n\n` +
                        `*🍲 TODAY'S AVAILABLE DISHES:*\n${menuListing}\n\n` +
                        `👉 Go directly to the Self-Service portal to secure your booking today!`;
                      
                      const sent = await sendChatMessage(broadcastText);
                      if (sent) {
                        alert("Successfully broadcasted lunch list card to Google Chat room!");
                      } else {
                        alert("Could not post announcement. Double check access token, room settings or fallback webhooks.");
                      }
                    }}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-100 disabled:text-gray-300 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest rounded-3xl transition-all shadow-md active:scale-[98] flex items-center justify-center gap-3 cursor-pointer"
                  >
                    <Send size={16} />
                    <span>Broadcast Today's Menu</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <AnimatePresence>
          {copied && (
            <motion.div 
              initial={{ opacity: 0, y: 50, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed bottom-24 sm:bottom-6 right-6 bg-emerald-500 text-white font-black text-xs uppercase tracking-widest px-6 py-4 rounded-2xl shadow-xl z-[150] flex items-center gap-3 border border-emerald-600"
            >
              <CheckCircle2 size={18} />
              <span>Link Copied!</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-blue-600">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-4 border-current border-t-transparent rounded-full animate-spin" />
          <p className="font-black text-[10px] uppercase tracking-widest opacity-50">Syncing with Central Database...</p>
        </div>
      </div>
    );
  }

  // 1. STRICT ROUTING LOGIC: If a self-service link is detected (?view=self-service),
  // immediately render the Employee view and hide the entire Admin Panel to guarantee strict view separation.
  if (isSelfServiceMode) {
    return (
      <div className="min-h-screen flex flex-col bg-gray-50/10 text-gray-900 font-sans selection:bg-blue-100 selection:text-blue-900">
        <main className="flex-1 p-4 md:p-6 lg:p-12 pb-24 lg:pb-12 overflow-y-auto w-full">
          <div className="max-w-7xl mx-auto w-full">
            {/* Suppress connection error alerts on employee self-service view */}
            {false && connectionError && (
              <div className="p-5 mb-6 bg-amber-50 rounded-3xl border border-amber-200 shadow-xl shadow-amber-500/5 flex items-start gap-4 animate-in fade-in duration-300">
                <div className="p-2.5 bg-amber-500 text-white rounded-2xl shrink-0 shadow-md shadow-amber-500/20">
                  <AlertTriangle size={20} />
                 </div>
                 <div className="flex-1 min-w-0">
                   <h4 className="font-extrabold text-sm text-amber-900 uppercase tracking-tight">Database Connectivity Error</h4>
                   <p className="text-xs text-amber-700/95 font-bold mt-1 leading-relaxed">{connectionError}</p>
                 </div>
                 <button 
                   type="button"
                   onClick={() => setConnectionError(null)} 
                   className="p-1.5 px-3 bg-amber-100/50 hover:bg-amber-100 text-amber-800 rounded-xl font-black text-xs uppercase tracking-wider transition-all shrink-0 active:scale-95 cursor-pointer"
                 >
                   Dismiss
                 </button>
               </div>
            )}
            
            <div className="flex justify-between items-center mb-6 w-full">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-600 rounded-2xl shadow-xl shadow-blue-500/20 flex items-center justify-center text-white overflow-hidden shrink-0">
                  {settings.logo ? <img src={settings.logo} className="w-full h-full object-cover" /> : <Store size={24} />}
                </div>
                <div>
                  <h1 className="text-2xl font-black text-gray-900 tracking-tighter uppercase leading-tight">{settings.officeName}</h1>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Self-Service Lunch Ordering</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-100 shadow-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 block animate-pulse"></span>
                  <span className="text-[10px] font-black text-emerald-650 uppercase tracking-wider">24/7 Ordering Open</span>
                </div>
              </div>
            </div>
            
            <div className="w-full">
              <BookingView />
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 2. ADMIN ACCESS SECURITY GATE: If the URL has no self-service parameter, and the user hasn't successfully
  // completed the admin login, require the Secure Password.
  if (!isAdminAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FBFDFF] flex items-center justify-center p-6 font-sans">
        <motion.div 
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="max-w-md w-full bg-white p-12 rounded-[50px] shadow-2xl shadow-blue-500/10 border border-gray-100 space-y-8 text-center"
        >
          <div className="w-24 h-24 bg-blue-600 rounded-[35px] mx-auto flex items-center justify-center text-white shadow-2xl shadow-blue-600/30">
            <Lock size={40} />
          </div>
          <div>
            <h1 className="text-4xl font-black tracking-tighter text-gray-900 leading-none uppercase">Admin Access</h1>
            <p className="text-gray-400 font-bold mt-4 text-xs uppercase tracking-widest leading-relaxed">Enter secure administrator password to continue.</p>
          </div>
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              if (adminPasswordInput === 'admin123') {
                setIsAdminAuthenticated(true);
                localStorage.setItem('cmi_admin_authenticated', 'true');
                setAdminPasswordError('');
              } else {
                setAdminPasswordError('Invalid administrator password. Please try again.');
              }
            }}
            className="space-y-4 text-left"
          >
            <div className="space-y-1.5">
              <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2">Password</label>
              <input 
                type="password"
                placeholder="••••••••"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:bg-white transition-all shadow-sm text-center"
              />
            </div>
            {adminPasswordError && (
              <p className="text-[10px] font-black text-red-500 uppercase tracking-wide text-center text-xs">{adminPasswordError}</p>
            )}
            <button 
              type="submit"
              className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20 active:scale-[0.98] text-xs cursor-pointer"
            >
              Sign In
            </button>
          </form>
          <div className="text-center pt-2 border-t border-gray-50">
             <a 
               href="?view=self-service" 
               className="text-[10px] font-black text-blue-600 uppercase tracking-widest hover:underline"
             >
               Switch to Employee Self-Service instead
             </a>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col lg:flex-row bg-[#FBFDFF] text-gray-900 font-sans selection:bg-blue-100 selection:text-blue-900 ${isKioskMode ? 'justify-center' : ''}`}>
      {/* Dynamic Sidebar */}
      {!isPosView && !isKioskMode && (
        <aside className="lg:w-80 bg-white border-r border-gray-100 flex flex-col sticky top-0 lg:h-screen z-50 overflow-hidden">
          <div className="p-8 pb-4">
            <div className="flex items-center justify-between mb-10 gap-2">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 bg-blue-600 rounded-[20px] shadow-xl shadow-blue-600/20 flex items-center justify-center text-white overflow-hidden shrink-0">
                  {settings.logo ? <img src={settings.logo} className="w-full h-full object-cover" /> : <Store size={24} />}
                </div>
                <div className="leading-tight overflow-hidden">
                  <h2 className="font-black text-xl tracking-tighter uppercase truncate">{settings.officeName}</h2>
                  <div className="flex items-center gap-1">
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest truncate">{settings.branch}</p>
                  </div>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsNotificationPaneOpen(true)}
                  className="relative p-2.5 rounded-2xl bg-gray-50 hover:bg-[#F0F7FF] hover:text-blue-600 border border-gray-100/80 text-gray-400 cursor-pointer active:scale-95 transition-all outline-none shrink-0"
                  title="Notifications Panel"
                  id="sidebar-bell-btn"
                >
                  <Bell size={18} className={unreadCount > 0 ? 'animate-bounce text-blue-600' : ''} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-blue-600 text-white font-mono text-[8px] font-black border-2 border-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            <nav className="space-y-1.5">
              {[
                { id: 'dashboard', icon: LayoutDashboard, label: 'Admin Home', path: '/', adminOnly: true },
                { id: 'dashboard_emp', icon: LayoutDashboard, label: 'My Dashboard', path: '/', employeeOnly: true },
                { id: 'pos', icon: ShoppingCart, label: 'Open POS / Order', path: '/pos' },
                { id: 'history', icon: History, label: 'Order Records', path: '/history' },
                { id: 'menu', icon: UtensilsCrossed, label: 'Manage Menu', path: '/admin/menu', adminOnly: true },
                { id: 'employees', icon: User, label: 'Manage Wallets', path: '/admin/employees', adminOnly: true },
                { id: 'settings', icon: Settings, label: 'App Settings', path: '/admin/settings', adminOnly: true },
              ].filter(tab => {
                if (tab.adminOnly && !isAdmin) return false;
                if (tab.employeeOnly && isAdmin) return false;
                return true;
              }).map(tab => (
                <Link
                  key={tab.id}
                  to={tab.path}
                  className={`flex items-center justify-between px-6 py-4 rounded-[22px] font-black text-sm transition-all ${
                    location.pathname === tab.path 
                      ? 'bg-blue-600 text-white shadow-2xl shadow-blue-600/25' 
                      : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <tab.icon size={20} strokeWidth={location.pathname === tab.path ? 3 : 2} />
                    <span>{tab.label}</span>
                  </div>
                  {tab.id === 'pos' && cart.length > 0 && (
                    <motion.span 
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        location.pathname === tab.path ? 'bg-white text-blue-600' : 'bg-blue-600 text-white'
                      }`}
                    >
                      {cart.length}
                    </motion.span>
                  )}
                </Link>
              ))}
            </nav>
          </div>

          <div className="mt-auto p-8">
            <div className="bg-gray-50 rounded-[35px] p-6 text-center border border-gray-100">
              <div className="flex items-center gap-3 text-left mb-5">
                <div className="w-12 h-12 rounded-2xl bg-white border border-gray-100 overflow-hidden shadow-sm">
                  <img src={user?.photoURL || ''} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="leading-none overflow-hidden">
                  <p className="text-sm font-black truncate">{user?.displayName || 'Guest User'}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${isAdmin ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'}`}>
                      {isAdmin ? 'System Admin' : 'Staff Member'}
                    </span>
                  </div>
                </div>
              </div>
              <button 
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 py-4 bg-white border border-gray-100 rounded-2xl text-[10px] font-black text-red-500 hover:bg-red-50 hover:border-red-100 transition-all uppercase tracking-widest shadow-sm"
              >
                <LogOut size={16} />
                Secure Logout
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Routing Surface */}
      <main className={`flex-1 overflow-y-auto ${isPosView ? 'bg-white' : 'p-6 lg:p-12'} pb-24 lg:pb-12`}>
        <div className={isPosView ? '' : 'max-w-7xl mx-auto'}>
          {connectionError && (
            <div className={`p-5 mb-6 bg-amber-50 rounded-3xl border border-amber-200 shadow-xl shadow-amber-500/5 flex items-start gap-4 animate-in fade-in duration-300 ${isPosView ? 'm-6' : ''}`}>
              <div className="p-2.5 bg-amber-500 text-white rounded-2xl shrink-0 shadow-md shadow-amber-500/20">
                <AlertTriangle size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-extrabold text-sm text-amber-900 uppercase tracking-tight">Database Connectivity Error</h4>
                <p className="text-xs text-amber-700/95 font-bold mt-1 leading-relaxed">{connectionError}</p>
              </div>
              <button 
                type="button"
                onClick={() => setConnectionError(null)} 
                className="p-1.5 px-3 bg-amber-100/50 hover:bg-amber-100 text-amber-800 rounded-xl font-black text-xs uppercase tracking-wider transition-all shrink-0 active:scale-95 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
          <AnimatePresence mode="wait">
            <Routes>
              <Route path="/" element={isSelfServiceMode ? (
                <div className="min-h-screen flex flex-col p-4 md:p-6 lg:p-12 bg-gray-50/10">
                   <div className="flex justify-between items-center mb-6 max-w-7xl mx-auto w-full">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-600 rounded-2xl shadow-xl shadow-blue-500/20 flex items-center justify-center text-white">
                          <Store size={24} />
                        </div>
                        <div>
                          <h1 className="text-2xl font-black text-gray-900 tracking-tighter uppercase leading-tight">{settings.officeName}</h1>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Self-Service Lunch Ordering</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="hidden sm:flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-gray-100 shadow-sm">
                          <Clock size={14} className="text-blue-600" />
                          <span className="text-[10px] font-black text-gray-900 uppercase">{settings.timing}</span>
                        </div>
                      </div>
                   </div>
                   <div className="max-w-7xl mx-auto w-full flex-1">
                      <BookingView />
                   </div>
                </div>
              ) : <DashboardView />} />
              <Route path="/self-service" element={
                <div className="min-h-screen flex flex-col p-4 md:p-6 lg:p-12 bg-gray-50/10">
                   <div className="flex justify-between items-center mb-6 max-w-7xl mx-auto w-full">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-600 rounded-2xl shadow-xl shadow-blue-500/20 flex items-center justify-center text-white">
                          <Store size={24} />
                        </div>
                        <div>
                          <h1 className="text-2xl font-black text-gray-900 tracking-tighter uppercase leading-tight">{settings.officeName}</h1>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Self-Service Lunch Ordering</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="hidden sm:flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-gray-100 shadow-sm">
                          <Clock size={14} className="text-blue-600" />
                          <span className="text-[10px] font-black text-gray-900 uppercase">{settings.timing}</span>
                        </div>
                      </div>
                   </div>
                   <div className="max-w-7xl mx-auto w-full flex-1">
                      <BookingView />
                   </div>
                </div>
              } />
              <Route path="/kiosk" element={
                <div className="min-h-screen flex flex-col p-6 lg:p-12 bg-gray-50/10">
                   <div className="flex justify-between items-center mb-10 max-w-7xl mx-auto w-full">
                      <div className="flex items-center gap-6">
                        <div className="w-14 h-14 bg-blue-600 rounded-3xl shadow-xl shadow-blue-500/20 flex items-center justify-center text-white">
                          <Store size={28} />
                        </div>
                        <div>
                          <h1 className="text-3xl font-black text-gray-900 tracking-tighter uppercase">{settings.officeName}</h1>
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Self-Service Lunch Ordering</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="hidden lg:flex items-center gap-3 bg-white px-5 py-3 rounded-2xl border border-gray-100 shadow-sm">
                          <Clock size={16} className="text-blue-600" />
                          <span className="text-xs font-black text-gray-900 uppercase">{settings.timing}</span>
                        </div>
                      </div>
                   </div>
                   <div className="max-w-7xl mx-auto w-full flex-1">
                      <BookingView />
                   </div>
                </div>
              } />
              <Route path="/pos" element={
                <div className="min-h-screen flex flex-col p-6 lg:p-12 bg-gray-50/30">
                   <div className="flex justify-between items-center mb-10 max-w-7xl mx-auto w-full">
                      <div className="flex items-center gap-6">
                        <Link to="/" className="p-4 bg-white rounded-2xl shadow-sm border border-gray-100 text-gray-400 hover:text-blue-600 transition-all hover:scale-105 active:scale-95">
                          <ChevronLeft size={24} />
                        </Link>
                        <div>
                          <h1 className="text-3xl font-black text-gray-900 tracking-tighter uppercase">Self-Service</h1>
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Select items and confirm with ID</p>
                        </div>
                      </div>
                      <div className="hidden lg:flex items-center gap-3 bg-white px-5 py-3 rounded-2xl border border-gray-100 shadow-sm">
                        <Clock size={16} className="text-blue-600" />
                        <span className="text-xs font-black text-gray-900">{settings.timing}</span>
                      </div>
                   </div>
                   <div className="max-w-7xl mx-auto w-full flex-1">
                      <BookingView />
                   </div>
                </div>
              } />
              <Route path="/history" element={<HistoryView />} />
              
              {/* Protected Admin Routes */}
              <Route path="/admin/menu" element={isAdmin ? <MenuView /> : <Navigate to="/" />} />
              <Route path="/admin/employees" element={isAdmin ? <EmployeesView /> : <Navigate to="/" />} />
              <Route path="/admin/history" element={isAdmin ? <HistoryView /> : <Navigate to="/" />} />
              <Route path="/admin/settings" element={isAdmin ? <SettingsView /> : <Navigate to="/" />} />

              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </AnimatePresence>
        </div>
      </main>

      {/* Shared Overlays */}
      <AnimatePresence>
        {isItemModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsItemModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-[40px] shadow-2xl relative w-full max-w-xl overflow-hidden border border-white/20">
              <div className="p-8 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <h2 className="text-2xl font-black tracking-tight">{editingItem ? 'Edit Lunch Item' : 'New Lunch Item'}</h2>
                <button onClick={() => setIsItemModalOpen(false)} className="p-3 hover:bg-white rounded-[20px] transition-all"><X size={24} /></button>
              </div>
              <form onSubmit={saveItem} className="p-8 space-y-8">
                <div className="flex flex-col lg:flex-row gap-8">
                  {/* Image Preview & Upload */}
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-40 h-40 rounded-[32px] bg-gray-50 border-4 border-dashed border-gray-100 flex items-center justify-center overflow-hidden relative">
                      {((modalImage || urlInput) && !imageError) ? (
                        <img 
                          src={modalImage || urlInput} 
                          className="w-full h-full object-cover animate-in fade-in duration-300" 
                          onError={() => setImageError(true)} 
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-gray-400">
                          <UtensilsCrossed size={40} strokeWidth={1.5} className="text-blue-500/20 mb-1" />
                          <span className="text-[10px] font-black uppercase tracking-widest text-gray-400/80">No Photo</span>
                        </div>
                      )}
                    </div>
                    
                    <div className="flex gap-2 p-1 bg-gray-100 rounded-2xl w-full">
                      <button type="button" onClick={() => setImageInputMode('file')} className={`flex-1 py-2 text-[10px] font-black rounded-xl transition-all ${imageInputMode === 'file' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400'}`}>FILE</button>
                      <button type="button" onClick={() => setImageInputMode('url')} className={`flex-1 py-2 text-[10px] font-black rounded-xl transition-all ${imageInputMode === 'url' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400'}`}>URL</button>
                    </div>
                  </div>

                  <div className="flex-1 space-y-4">
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Item Name</label>
                      <input name="name" defaultValue={editingItem?.name} required className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Price</label>
                        <input name="price" type="number" step="0.01" defaultValue={editingItem?.price} required className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5" />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Category</label>
                        <select name="category" defaultValue={editingItem?.category} className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 appearance-none">
                          {settings.categories.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>
                    {imageInputMode === 'file' ? (
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Upload Photo</label>
                        <div className="relative">
                          <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, setModalImage)} className="absolute inset-0 opacity-0 cursor-pointer" />
                          <div className="w-full px-6 py-4 bg-blue-50 text-blue-600 rounded-2xl font-bold flex items-center justify-center gap-2 border-2 border-dashed border-blue-200">
                            <Upload size={20} />
                            <span>Select Image File</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Image URL</label>
                        <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://..." className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5" />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-4 pt-4">
                  <button type="button" onClick={() => setIsItemModalOpen(false)} className="flex-1 py-5 bg-gray-100 text-gray-500 rounded-3xl font-black text-lg hover:bg-gray-200 transition-all">Cancel</button>
                  <button type="submit" className="flex-[2] py-5 bg-blue-600 text-white rounded-3xl font-black text-lg hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20">Save Lunch Item</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Modal - Employee Wallet */}
        {isEmployeeModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsEmployeeModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-[40px] shadow-2xl relative w-full max-w-md overflow-hidden">
              <div className="p-8 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <h2 className="text-2xl font-black tracking-tight">{editingEmployee ? 'Edit Wallet' : 'New Employee Wallet'}</h2>
                <button onClick={() => setIsEmployeeModalOpen(false)} className="p-3 hover:bg-white rounded-[20px] transition-all"><X size={24} /></button>
              </div>
      <form onSubmit={saveEmployee} key={editingEmployee?.id || 'new-employee'} className="p-8 space-y-6">
        <div className="space-y-4">
          <div className="relative group">
            <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest block mb-2 px-1">Employee Unique ID</label>
            <div className="relative">
              <User className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={18} />
              <input 
                name="id" 
                defaultValue={editingEmployee?.id} 
                placeholder="e.g. EMP-2024-001" 
                required 
                readOnly={!!editingEmployee} 
                className={`w-full pl-14 pr-6 py-4 bg-gray-50 border border-gray-100 rounded-[24px] font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-200 transition-all ${editingEmployee ? 'bg-gray-100/50 text-gray-400 cursor-not-allowed' : ''}`} 
              />
            </div>
            {!editingEmployee && <p className="text-[9px] font-bold text-gray-400 mt-2 px-1">ID cannot be changed after creation.</p>}
          </div>

          <div className="relative group">
            <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest block mb-2 px-1">Full Name</label>
            <div className="relative">
              <Activity className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={18} />
              <input 
                name="name" 
                defaultValue={editingEmployee?.name} 
                placeholder="e.g. Sanaullah Khan" 
                required 
                className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-gray-100 rounded-[24px] font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-200 transition-all" 
              />
            </div>
          </div>

          <div className="relative group">
            <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest block mb-2 px-1">
              {editingEmployee ? 'Current Wallet Balance' : 'Opening Wallet Balance'} ({settings.currency})
            </label>
            <div className="relative">
              <DollarSign className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={18} />
              <input 
                name="balance" 
                type="number" 
                step="1" 
                defaultValue={editingEmployee?.balance || 2000} 
                required 
                className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-gray-100 rounded-[24px] font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-200 transition-all font-mono" 
              />
            </div>
            <p className="text-[9px] font-bold text-gray-400 mt-2 px-1 uppercase tracking-tighter">
              {editingEmployee ? 'Adjust the existing credits for this staff member.' : 'Enter the initial credits for this employee.'}
            </p>
          </div>
        </div>
        <div className="flex gap-4 pt-4">
          <button type="button" onClick={() => setIsEmployeeModalOpen(false)} className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-[24px] font-black hover:bg-gray-200 transition-all active:scale-95">Discard</button>
          <button type="submit" className="flex-[2] py-4 bg-blue-600 text-white rounded-[24px] font-black shadow-xl shadow-blue-500/20 hover:bg-blue-700 transition-all active:scale-95">
            {editingEmployee ? 'Update Wallet' : 'Create Record'}
          </button>
        </div>
      </form>
            </motion.div>
          </div>
        )}

        {/* Modal - Adjust Wallet Balance */}
        {isCreditAdjustModalOpen && creditAdjustEmployee && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { setIsCreditAdjustModalOpen(false); setCreditAdjustEmployee(null); }} className="absolute inset-0 bg-black/60 backdrop-blur-xl" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-[40px] shadow-2xl relative w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-8 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <div>
                  <h2 className="text-2xl font-black tracking-tight">Adjust Balance</h2>
                  <p className="text-xs font-bold text-gray-400 mt-1 uppercase tracking-widest">{creditAdjustEmployee.name}</p>
                </div>
                <button onClick={() => { setIsCreditAdjustModalOpen(false); setCreditAdjustEmployee(null); }} className="p-3 hover:bg-white rounded-[20px] transition-all"><X size={24} /></button>
              </div>
              
              <div className="p-8 space-y-6">
                <div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">Current Balance</p>
                  <p className="text-2xl font-black text-gray-900">{formatCurrency(creditAdjustEmployee.balance)}</p>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest block">Adjustment Type</label>
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      type="button" 
                      onClick={() => setAdjustType('add')} 
                      className={`py-3.5 rounded-2xl font-black text-sm border-2 transition-all flex items-center justify-center gap-2 ${adjustType === 'add' ? 'bg-green-50 text-green-700 border-green-200 shadow-sm' : 'bg-white text-gray-500 border-gray-100 hover:bg-gray-50'}`}
                    >
                      <Plus size={16} strokeWidth={3} />
                      <span>Add Credit</span>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setAdjustType('deduct')} 
                      className={`py-3.5 rounded-2xl font-black text-sm border-2 transition-all flex items-center justify-center gap-2 ${adjustType === 'deduct' ? 'bg-red-50 text-red-700 border-red-200 shadow-sm' : 'bg-white text-gray-500 border-gray-100 hover:bg-gray-50'}`}
                    >
                      <Minus size={16} strokeWidth={3} />
                      <span>Deduct Credit</span>
                    </button>
                  </div>
                </div>

                <div className="relative group">
                  <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest block mb-2 px-1">Amount ({settings.currency})</label>
                  <div className="relative">
                    <DollarSign className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={18} />
                    <input 
                      type="number" 
                      step="1" 
                      min="1"
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      placeholder="Enter amount"
                      required 
                      className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-gray-100 rounded-[24px] font-bold outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-200 transition-all font-mono text-lg" 
                    />
                  </div>
                </div>

                <div className="flex gap-4 pt-4 border-t border-gray-50">
                  <button 
                    type="button" 
                    onClick={() => { setIsCreditAdjustModalOpen(false); setCreditAdjustEmployee(null); }} 
                    className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-[24px] font-black hover:bg-gray-200 transition-all active:scale-95"
                  >
                    Cancel
                  </button>
                  <button 
                    type="button"
                    disabled={!adjustAmount || parseFloat(adjustAmount) <= 0}
                    onClick={() => adjustEmployeeCredit(creditAdjustEmployee.id, adjustType, adjustAmount)}
                    className={`flex-[2] py-4 rounded-[24px] font-black transition-all text-white shadow-xl active:scale-95 flex items-center justify-center gap-2
                      ${!adjustAmount || parseFloat(adjustAmount) <= 0 ? 'bg-gray-300 shadow-none cursor-not-allowed' : (adjustType === 'add' ? 'bg-green-600 hover:bg-green-700 shadow-green-500/20' : 'bg-red-600 hover:bg-red-700 shadow-red-500/20')}
                    `}
                  >
                    <span>Confirm Adjustment</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* Modal - Confirm Order */}
        {isConfirmOrderModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsConfirmOrderModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-xl" />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.95, opacity: 0 }} 
              className="bg-white rounded-[40px] shadow-2xl relative w-full max-w-lg overflow-hidden"
            >
              <div className="p-8 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <div>
                  <h2 className="text-2xl font-black tracking-tight">Review Order</h2>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">
                    Final confirmation from {employeeInfo.name || (user ? user.displayName : 'Guest User')}
                  </p>
                </div>
                <button onClick={() => setIsConfirmOrderModalOpen(false)} className="p-3 hover:bg-white rounded-[20px] transition-all"><X size={24} /></button>
              </div>
              
              <div className="p-8 space-y-6">
                {/* Employee Info for Kiosk / Self-Service */}
                {isKioskMode && (
                  <div className="space-y-4 p-6 bg-blue-50/50 rounded-2xl border border-blue-100/55 shadow-inner">
                    <h3 className="text-xs font-black text-blue-800 uppercase tracking-wider flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <User size={14} className="text-blue-600" />
                        Employee Identification
                      </span>
                      {isFetchingEmployee && (
                        <span className="text-[10px] font-bold text-blue-500 tracking-wider lowercase animate-pulse flex items-center gap-1 shrink-0">
                          <span className="w-2.5 h-2.5 border border-blue-500 border-t-transparent rounded-full animate-spin"></span>
                          validating...
                        </span>
                      )}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-1">Your Name</label>
                        <input 
                          type="text" 
                          placeholder="Sanaullah Khan"
                          value={employeeInfo.name}
                          onChange={(e) => setEmployeeInfo(prev => ({ ...prev, name: e.target.value }))}
                          className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 text-xs text-gray-900"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-1">Employee ID / Card Code</label>
                        <input 
                          type="text" 
                          placeholder="EMP-2024-001"
                          value={employeeInfo.id}
                          onChange={(e) => setEmployeeInfo(prev => ({ ...prev, id: e.target.value.trim().toUpperCase() }))}
                          className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl font-bold outline-none focus:ring-4 focus:ring-blue-500/5 text-xs text-gray-900"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Cart Summary */}
                <div className="space-y-3">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Order Summary</p>
                  <div className="bg-gray-50 rounded-3xl p-6 space-y-4">
                    {cart.map(item => (
                      <div key={item.id} className="flex justify-between items-center">
                        <div>
                          <p className="font-bold text-gray-900">{item.name}</p>
                          <p className="text-xs text-gray-400">Qty: {item.quantity} x {formatCurrency(item.price)}</p>
                        </div>
                        <p className="font-black text-gray-900">{formatCurrency(item.price * item.quantity)}</p>
                      </div>
                    ))}
                    <div className="pt-4 border-t border-gray-200 flex justify-between items-center">
                      <p className="font-black text-gray-400 text-sm uppercase tracking-widest">Order Total</p>
                      <p className="text-2xl font-black text-blue-600">
                        {formatCurrency(cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Wallet Impact */}
                {!isKioskMode && (
                  <div className="space-y-3">
                    <p className="text-[10px] font-black text-orange-500 uppercase tracking-widest">Wallet Impact</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100">
                        <p className="text-[10px] font-black text-orange-400 uppercase mb-1">Current Balance</p>
                        <p className="font-black text-orange-700">{formatCurrency(currentEmployee?.balance || 2000)}</p>
                      </div>
                      <div className="bg-red-50 p-4 rounded-2xl border border-red-100">
                        <p className="text-[10px] font-black text-red-400 uppercase mb-1">After Purchase</p>
                        <p className="font-black text-red-700">
                          {formatCurrency((currentEmployee?.balance || 2000) - cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-4 pt-4">
                  <button 
                    type="button" 
                    onClick={() => setIsConfirmOrderModalOpen(false)} 
                    className="flex-1 py-5 bg-gray-100 text-gray-500 rounded-3xl font-black text-lg hover:bg-gray-200 transition-all"
                  >
                    Go Back
                  </button>
                  <button 
                    onClick={async () => {
                      setIsConfirmOrderModalOpen(false);
                      await placeOrder();
                    }}
                    className="flex-[2] py-5 bg-blue-600 text-white rounded-3xl font-black text-lg hover:bg-blue-700 transition-all shadow-xl shadow-blue-500/20 flex items-center justify-center gap-3"
                  >
                    <CheckCircle2 size={24} />
                    <span>{isKioskMode ? 'Confirm Order' : 'Confirm & Pay'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Real-time Toast Notifications Stack */}
      <div className="fixed top-6 right-6 z-[120] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
        <AnimatePresence>
          {successToast && (
            <motion.div 
              initial={{ opacity: 0, y: -20, scale: 0.9, x: 20 }}
              animate={{ opacity: 1, y: 0, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.2 } }}
              className="bg-emerald-500 rounded-3xl p-5 shadow-2xl border border-emerald-600 pointer-events-auto flex gap-4 overflow-hidden relative text-white"
            >
              <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <h4 className="text-xs font-black tracking-widest text-emerald-100 uppercase">Notification</h4>
                  <button 
                    onClick={() => setSuccessToast(null)}
                    className="p-1 hover:bg-white/10 rounded text-emerald-100 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p className="font-black text-sm text-white mt-1">Success</p>
                <p className="text-xs text-emerald-100/90 font-medium mt-0.5">
                  {successToast}
                </p>
              </div>
            </motion.div>
          )}

          {activeToasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -20, scale: 0.9, x: 20 }}
              animate={{ opacity: 1, y: 0, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.2 } }}
              className="bg-white rounded-3xl p-5 shadow-2xl border border-gray-100 pointer-events-auto flex gap-4 overflow-hidden relative"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <BellRing className="animate-pulse" size={24} />
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <h4 className="text-xs font-black tracking-widest text-blue-600 uppercase">New Order Alert</h4>
                  <span className="text-[9px] font-black text-gray-400 font-mono">Just Now</span>
                </div>
                <p className="font-black text-sm text-gray-900 mt-1">{toast.order?.employeeName || 'Staff Member'}</p>
                <p className="text-xs text-gray-500 font-medium mt-0.5 line-clamp-2">
                  Placed an order for {toast.order?.items.map(i => `${i.name} (x${i.quantity})`).join(', ') || 'lunch items'} totalling{' '}
                  <strong className="text-gray-900 font-black">{formatCurrency(toast.order?.total || 0)}</strong>.
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => {
                      setIsNotificationPaneOpen(true);
                      setActiveToasts(prev => prev.filter(t => t.id !== toast.id));
                    }}
                    className="p-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[9px] font-black uppercase tracking-wider transition-all active:scale-95"
                  >
                    Review Details
                  </button>
                  <button
                    onClick={() => {
                      setActiveToasts(prev => prev.filter(t => t.id !== toast.id));
                    }}
                    className="p-1.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all active:scale-95"
                  >
                    Dismiss
                  </button>
                </div>
              </div>

              <motion.div 
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: 6, ease: 'linear' }}
                className="absolute bottom-0 left-0 h-1 bg-blue-500" 
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Real-time In-App Notification Sidebar Drawer */}
      <AnimatePresence>
        {isNotificationPaneOpen && (
          <div className="fixed inset-0 z-[110] flex justify-end">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => setIsNotificationPaneOpen(false)} 
              className="absolute inset-0 bg-black/50 backdrop-blur-md" 
            />
            <motion.div 
              initial={{ x: '100%' }} 
              animate={{ x: 0 }} 
              exit={{ x: '100%' }} 
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col pt-6"
            >
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <div>
                  <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
                    <Bell className="text-blue-600" size={24} />
                    Central Alerts
                  </h2>
                  <p className="text-xs font-bold text-gray-400 mt-1 uppercase tracking-widest">Real-time Lunch Notifications</p>
                </div>
                <button 
                  onClick={() => setIsNotificationPaneOpen(false)} 
                  className="p-3 hover:bg-gray-100 rounded-2xl transition-all"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {notifications.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-gray-300 py-20 space-y-4">
                    <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-3xl flex items-center justify-center border border-gray-100">
                      <BellRing size={28} className="opacity-40 animate-pulse" />
                    </div>
                    <div>
                      <p className="font-black text-xs uppercase tracking-widest">Zero Notifications</p>
                      <p className="text-xs text-gray-400 font-bold mt-1">New incoming orders will trigger real-time alerts.</p>
                    </div>
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div 
                      key={notif.id} 
                      className={`p-5 rounded-[24px] border transition-all flex flex-col gap-3 ${
                        notif.read ? 'bg-white border-gray-100' : 'bg-blue-50/20 border-blue-100 shadow-sm'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${notif.read ? 'bg-gray-300' : 'bg-blue-600'}`} />
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                            {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        {!notif.read && (
                          <button 
                            onClick={() => {
                              setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
                            }}
                            className="text-[9px] font-black text-blue-600 uppercase tracking-widest hover:underline"
                          >
                            Mark as Read
                          </button>
                        )}
                      </div>

                      <div>
                        <p className="font-black text-sm text-gray-950">{notif.title}</p>
                        <p className="text-xs text-gray-500 font-semibold mt-1 leading-relaxed">
                          {notif.message}
                        </p>
                      </div>

                      {notif.order && (
                        <div className="bg-gray-50/50 rounded-2xl p-3 text-xs border border-gray-100 space-y-2">
                          <div className="flex justify-between font-bold text-gray-500">
                            <span>Total Spent</span>
                            <span className="text-gray-900 font-black">{formatCurrency(notif.order.total)}</span>
                          </div>
                          <div className="text-gray-400 font-medium overflow-hidden text-ellipsis line-clamp-1">
                            Items: {notif.order.items.map(it => `${it.name} (${it.quantity}x)`).join(', ')}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {notifications.length > 0 && (
                <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
                    }}
                    className="flex-1 py-3 bg-white border border-gray-100 rounded-xl text-[10px] font-black text-blue-600 hover:bg-gray-50 uppercase tracking-widest shadow-sm transition-all"
                  >
                    Mark All Read
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifications([]);
                    }}
                    className="flex-1 py-3 bg-red-50 hover:bg-red-100 text-[10px] font-black text-red-600 border border-red-100 rounded-xl uppercase tracking-widest transition-all"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

