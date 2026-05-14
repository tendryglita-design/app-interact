import { useState, useMemo, useEffect } from 'react';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { Search, Info, AlertTriangle, ShieldCheck, Zap, Activity, ChevronRight, X, FlaskConical, Plus, Trash2, BookOpen, Database, RefreshCw, Sparkles, User as UserIcon, LogOut, Check, Download, Share2, Copy, Bell, History, ArrowUpRight, Microscope, Smartphone, Moon, Sun, Star, Camera, FileText, Pill, LayoutGrid, Printer, FileDown, PieChart as PieIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import Fuse from 'fuse.js';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { MOCK_DRUGS } from './data/mockDrugs';
import { ANSM_RULES } from './data/ansmRules';
import { Drug, InteractionResult, Severity, Role, ConstraintLevel } from './types';
import { analyzeInteractions } from './services/cypEngine';
import { fetchDrugs, fetchRules, seedDatabase, saveDrug } from './services/dbService';
import { testFirestoreConnection, auth } from './lib/firebase';
import { discoverDrugProfile, analyzeInteractionsWithAI } from './services/geminiService';

export default function App() {
  const [activeTab, setActiveTab] = useState<'search' | 'compare' | 'glossary' | 'interactions'>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDrug, setSelectedDrug] = useState<Drug | null>(null);
  const [prescription, setPrescription] = useState<Drug[]>([]);
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dbStatus, setDbStatus] = useState<'connected' | 'error' | 'syncing'>('connected');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [serverStats, setServerStats] = useState<{ activeUsers: number; serverVersion: string; syncStatus?: string; sources?: string[] } | null>(null);

  // AI Discovery States
  const [aiDiscoveredDrug, setAiDiscoveredDrug] = useState<Partial<Drug> | null>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [aiInteractions, setAiInteractions] = useState<InteractionResult[]>([]);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [showUpdates, setShowUpdates] = useState(false);
  const [expandedRule, setExpandedRule] = useState<number | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(JSON.parse(localStorage.getItem('pharmailaka_favorites') || '[]'));
  const [isScanning, setIsScanning] = useState(false);
  const [searchFilter, setSearchFilter] = useState<'all' | 'drug' | 'category'>('all');
  
  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());
    const savedTheme = localStorage.getItem('pharmailaka_theme');
    if (savedTheme === 'dark') setIsDarkMode(true);
  }, []);

  useEffect(() => {
    localStorage.setItem('pharmailaka_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('pharmailaka_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('pharmailaka_theme', 'light');
    }
  }, [isDarkMode]);

  const toggleFavorite = (drugName: string) => {
    setFavorites(prev => 
      prev.includes(drugName) 
        ? prev.filter(name => name !== drugName) 
        : [...prev, drugName]
    );
  };
  const [hasNewUpdates, setHasNewUpdates] = useState(false);
  const [updates] = useState([
    { id: 1, date: '1 Mai 2026', title: 'Mise à jour ANSM 2026', desc: 'Intégration des nouvelles règles sur les anticoagulants oraux directs (AOD).', type: 'clinical' },
    { id: 2, date: '28 Avril 2026', title: 'Moteur IA v2.5', desc: 'Amélioration de la détection des substrats mineurs du CYP3A4.', type: 'tech' },
    { id: 3, date: '25 Avril 2026', title: 'Base HUG Synchro', desc: 'Synchronisation complète avec la carte des cytochrome P450 des Hôpitaux Universitaires de Genève.', type: 'clinical' }
  ]);

  const ADMIN_EMAILS = ['tendryglita@gmail.com'];

  // Handle online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const checkStandalone = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;
      setIsStandalone(standalone);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    checkStandalone();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      setShowInstallGuide(true);
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: 'Pharmailaka',
      text: 'Analyseur expert des interactions médicamenteuses cliniques.',
      url: window.location.origin
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.origin);
        alert('Lien copié dans le presse-papier !');
      }
    } catch (err) {
      console.error('Share failed:', err);
    }
  };

  // Fetch backend stats
  useEffect(() => {
    fetch('/api/stats')
      .then(res => res.json())
      .then(data => setServerStats(data))
      .catch(err => console.error("Backend Error:", err));
  }, []);

  const initDb = async (retryCount = 0) => {
    try {
      setDbStatus('syncing');
      setIsLoading(true);

      // Fast check - if we have drugs already, we're probably fine to start showing them
      if (drugs.length === 0) {
        setDrugs(MOCK_DRUGS);
        setRules(ANSM_RULES);
      }

      const isConnected = await testFirestoreConnection();
      
      if (!isConnected && retryCount < 1) {
        console.log(`Retrying connection... (${retryCount + 1}/1)`);
        setTimeout(() => initDb(retryCount + 1), 1000);
        return;
      }
      
      // If we are offline, we still try to fetch but Firestore will return cached data if available
      // Seed if first time (only if online to avoid error loop)
      if (isOnline) {
        await seedDatabase();
      }
      
      const [cloudDrugs, cloudRules] = await Promise.all([
        fetchDrugs(),
        fetchRules()
      ]);
      
      // Update state with cloud data, but only if they are not empty (handled by fetch fallbacks now)
      setDrugs(cloudDrugs);
      setRules(cloudRules as any[]);
      
      setDbStatus(isOnline ? 'connected' : 'syncing');
    } catch (error) {
      console.error("DB Init error:", error);
      setDbStatus('error');
    } finally {
      setIsLoading(false);
    }
  };

  // Load from DB
  useEffect(() => {
    console.log("App mounted. Starting DB initialization (v2.1)...");
    initDb();
  }, []);

  // Auth observer
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAdmin(user?.email ? ADMIN_EMAILS.includes(user.email) : false);
    });
    return () => unsubscribe();
  }, []);

  const handleRetry = () => {
    initDb();
  };

  const handleLogin = async () => {
    if (isLoading) return;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("Login failed:", error);
      if (error.code === 'auth/popup-blocked') {
        alert("Le pop-up de connexion a été bloqué par votre navigateur. Veuillez l'autoriser.");
      } else {
        alert("Erreur de connexion : " + error.message);
      }
    }
  };

  const handleLogout = () => auth.signOut();

  const [isAiConfigured, setIsAiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    const checkAi = async () => {
      try {
        // Strategy for origin detection:
        // 1. VITE_APP_URL if defined
        // 2. window.location.origin if it looks like a real server
        // 3. Fallback to current origin for standard web
        let apiBase = import.meta.env.VITE_APP_URL || '';
        
        if (!apiBase && typeof window !== 'undefined') {
          const origin = window.location.origin;
          // If on mobile/capacitor, origin might be localhost or capacitor://
          // If on web preview, origin is the .run.app URL
          if (origin.startsWith('http') && !origin.includes('localhost:3000')) {
             apiBase = origin;
          }
        }
        
        const baseUrl = apiBase.replace(/\/$/, '');
        const healthUrl = baseUrl ? `${baseUrl}/api/ai/health` : '/api/ai/health';
        
        console.log("AI System Check:", healthUrl);
        
        const res = await fetch(healthUrl);
        if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
        
        const data = await res.json();
        setIsAiConfigured(data.hasKey);
        
        if (data.mode === 'proxy' && data.hasKey) {
           console.log("AI Proxy is operational via:", baseUrl || 'default origin');
        }
      } catch (e) {
        console.warn("AI Health check failed from this device:", e);
        // On mobile, if we can't reach the server, it's a config issue
        setIsAiConfigured(false);
      }
    };
    checkAi();
  }, []);

  const handleAIDiscovery = async () => {
    if (!searchQuery) return;
    if (!isOnline) {
      setDiscoveryError("La recherche IA nécessite une connexion internet.");
      return;
    }
    setIsDiscovering(true);
    setDiscoveryError(null);
    setAiDiscoveredDrug(null);
    
    try {
      const profileResult = await discoverDrugProfile(searchQuery);
      if (profileResult) {
        setAiDiscoveredDrug(profileResult);
      } else {
        setDiscoveryError("L'IA n'a pas pu identifier cette molécule. Assurez-vous d'avoir entré un nom de médicament valide.");
      }
    } catch (err: any) {
      console.error("Discovery trigger error:", err);
      setDiscoveryError(`Erreur IA : ${err.message || "Problème de connexion"}`);
    }
    setIsDiscovering(false);
  };

  const handleSaveDiscoveredDrug = async () => {
    if (!aiDiscoveredDrug) return;
    if (!isOnline) {
      alert("L'enregistrement nécessite une connexion internet.");
      return;
    }
    const success = await saveDrug(aiDiscoveredDrug as Drug);
    if (success) {
      setDrugs([...drugs, aiDiscoveredDrug as Drug]);
      setSelectedDrug(aiDiscoveredDrug as Drug);
      setAiDiscoveredDrug(null);
      setSearchQuery('');
    }
  };

  const handleAIAnalysis = async () => {
    if (prescription.length < 2) return;
    if (!isOnline) {
      alert("L'analyse approfondie IA nécessite une connexion internet.");
      return;
    }
    setIsAnalyzingAI(true);
    try {
      const results = await analyzeInteractionsWithAI(prescription);
      if (results && results.length > 0) {
        setAiInteractions(results);
      } else {
        alert("L'analyse IA n'a détecté aucune interaction supplémentaire notable.");
      }
    } catch (err: any) {
      console.error("AI Analysis error:", err);
      alert(`Erreur lors de l'analyse IA : ${err.message || "Problème technique"}`);
    }
    setIsAnalyzingAI(false);
  };

  // Comprehensive drug list including unique substances from rules
  // Optimisation de la performance : On calcule la liste globale une seule fois ou quand les data changent
  const allSearchableEntities = useMemo(() => {
    const namesMap = new Map<string, { formatted: string, type: 'drug' | 'category' }>();
    
    // 1. Add real drugs first (molecules)
    drugs.forEach(d => {
      namesMap.set(d.name.toLowerCase().trim(), { formatted: d.name, type: 'drug' });
    });

    // 2. Add targets from rules (categories or substances not in primary list)
    // We only add them if they look like molecules (not categories) to avoid confusion
    // Generally, if it's in the rules and not in our drugs list, we try to see if it's a specific substance
    rules.forEach(r => {
      [r.targetA, r.targetB].forEach(name => {
        if (!name) return;
        const lower = name.toLowerCase().trim();
        
        // If it's already exactly in namesMap, skip
        if (namesMap.has(lower)) return;

        // Special case: Avoid adding if it's a substring of an existing drug name (e.g. "Fer" vs "Fer (sels de)")
        // but only if it's very similar
        let isRedundant = false;
        namesMap.forEach((val, key) => {
          if (key.includes(lower) && Math.abs(key.length - lower.length) < 15) isRedundant = true;
          if (lower.includes(key) && Math.abs(lower.length - key.length) < 15) isRedundant = true;
        });

        // Heuristic to detect categories vs molecules: 
        // Categories usually have "S", plural form, or multiple words
        // We still keep them but mark as category
        if (!isRedundant) {
          namesMap.set(lower, { 
            formatted: name.charAt(0).toUpperCase() + name.slice(1), 
            type: 'category' // Defaults to category if not in drugs list
          });
        }
      });
    });

    const drugsMap = new Map<string, Drug>();
    drugs.forEach(d => drugsMap.set(d.name.toLowerCase(), d));
    
    return Array.from(namesMap.entries())
      .map(([lower, info]) => {
        const existing = drugsMap.get(lower);
        const normalized = (info.formatted || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

        if (existing) {
          return {
            id: existing.id,
            name: existing.name,
            classes: existing.classes,
            interactions: existing.interactions,
            normalizedName: normalized,
            entityType: 'drug' as const
          };
        }
        
        return {
          id: `gen-${lower.replace(/\s+/g, '-')}`,
          name: info.formatted,
          normalizedName: normalized,
          classes: [],
          interactions: [],
          entityType: 'category' as const
        };
      })
      .filter(item => item.entityType === 'drug'); // AS REQUESTED: Only show real drugs to avoid confusion with classes
  }, [drugs, rules]);

  // Debounce search query for expensive Fuse operations
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(searchQuery);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fuse = useMemo(() => new Fuse(allSearchableEntities, {
    keys: ['name', 'normalizedName', 'classes'],
    threshold: 0.3, 
    distance: 100,
    minMatchCharLength: 2, 
    ignoreLocation: true,
    useExtendedSearch: true,
    includeScore: true
  }), [allSearchableEntities]);

  const filteredDrugs = useMemo(() => {
    if (!debouncedSearchQuery.trim()) return [];
    
    const results = fuse.search(debouncedSearchQuery);
    
    // Custom Sort: 
    // 1. Exact matches / Highest relevance score first
    return results.sort((a, b) => {
      // Small score is better in Fuse
      const scoreA = a.score || 0;
      const scoreB = b.score || 0;
      return scoreA - scoreB;
    }).map(r => r.item).slice(0, 25);
  }, [debouncedSearchQuery, fuse]);

  useEffect(() => {
    // Auto-discovery: If local search finds nothing after a delay
    // and input is significant, try smart discovery
    const timer = setTimeout(() => {
      if (searchQuery.length >= 3 && filteredDrugs.length === 0 && !selectedDrug && !isDiscovering && !aiDiscoveredDrug) {
        handleAIDiscovery();
      }
    }, 1200); // Wait 1.2s after typing stops

    return () => clearTimeout(timer);
  }, [searchQuery, filteredDrugs.length, isDiscovering, aiDiscoveredDrug, selectedDrug]);

  const drugSuggestions = useMemo(() => {
    // Show a few random or common drugs when no search is active
    return drugs.slice(0, 5);
  }, [drugs]);

  // Initialize Fuse instance for rules
  const rulesFuse = useMemo(() => new Fuse(rules, {
    keys: ['targetA', 'targetB', 'type', 'mechanism'],
    threshold: 0.4,
    minMatchCharLength: 2,
    shouldSort: true
  }), [rules]);

  const filteredRules = useMemo(() => {
    if (!searchQuery) return rules;
    // If querying in the interactions tab, use rules search
    if (activeTab === 'interactions') {
      return rulesFuse.search(searchQuery).map(r => r.item);
    }
    return rules;
  }, [searchQuery, rulesFuse, activeTab, rules]);

  const interactions = useMemo(() => {
    return analyzeInteractions(prescription, rules);
  }, [prescription, rules]);

  const activeRedundancies = useMemo(() => {
    const classGroups: Record<string, string[]> = {};
    prescription.forEach(drug => {
      drug.classes.forEach(cls => {
        if (!classGroups[cls]) classGroups[cls] = [];
        classGroups[cls].push(drug.name);
      });
    });
    return Object.entries(classGroups).filter(([_, list]) => list.length > 1);
  }, [prescription]);

  const severityStats = useMemo(() => {
    const stats = [
      { name: 'Faible', value: interactions.filter(i => i.severity === Severity.LOW).length, color: '#94a3b8' },
      { name: 'Modéré', value: interactions.filter(i => i.severity === Severity.MODERATE).length, color: '#3b82f6' },
      { name: 'Élevé', value: interactions.filter(i => i.severity === Severity.HIGH).length, color: '#ef4444' },
    ];
    return stats.filter(s => s.value > 0);
  }, [interactions]);

  const getSafetyScore = () => {
    if (prescription.length === 0) return 100;
    const highRisk = interactions.filter(i => i.severity === Severity.HIGH).length;
    const medRisk = interactions.filter(i => i.severity === Severity.MODERATE).length;
    const score = 100 - (highRisk * 25) - (medRisk * 10);
    return Math.max(0, score);
  };

  const maxSeverity = useMemo(() => {
    if (interactions.length === 0) return null;
    if (interactions.some(i => i.severity === Severity.HIGH || i.constraintLevel === ConstraintLevel.CI || i.constraintLevel === ConstraintLevel.ASDEC)) return Severity.HIGH;
    return Severity.MODERATE;
  }, [interactions]);

  const handlePrint = () => {
    window.print();
  };

  const getSourceIcon = (interaction: InteractionResult) => {
    if (interaction.constraintLevel) {
      return <BookOpen className="w-3 h-3 text-blue-500" />;
    }
    return <FlaskConical className="w-3 h-3 text-purple-500" />;
  };

  const getConstraintBadge = (interaction: InteractionResult) => {
    if (interaction.constraintLevel) {
      const level = interaction.constraintLevel;
      const colors = {
        [ConstraintLevel.CI]: 'bg-red-600 text-white',
        [ConstraintLevel.ASDEC]: 'bg-orange-600 text-white',
        [ConstraintLevel.PE]: 'bg-amber-400 text-slate-900',
        [ConstraintLevel.APEC]: 'bg-blue-100 text-blue-800'
      };
      return <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${colors[level]}`}>{level}</span>;
    }
    
    return (
      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${
        interaction.severity === Severity.HIGH ? 'border-red-200 bg-red-50 text-red-600' : 'border-orange-200 bg-orange-50 text-orange-600'
      }`}>
        GRAVITÉ {interaction.severity}
      </span>
    );
  };

  const addToPrescription = (drug: Drug) => {
    if (!prescription.find(d => d.id === drug.id)) {
      setPrescription([...prescription, drug]);
    }
  };

  const removeFromPrescription = (drugId: string) => {
    setPrescription(prescription.filter(d => d.id !== drugId));
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-slate-950' : 'bg-white'} font-sans text-slate-800 dark:text-slate-100 select-none selection:bg-blue-100 transition-colors duration-300`}>
      {/* Header - Minimalist */}
      <header className="bg-white/95 dark:bg-slate-900/98 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800 sticky top-0 z-40 px-4 py-3 sm:px-6 safe-area-inset-top shadow-[0_1px_3px_rgba(0,0,0,0.02)] dark:shadow-none">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-blue-600 dark:bg-blue-500 p-2.5 rounded-2xl shadow-lg shadow-blue-600/20 dark:shadow-blue-500/10 overflow-hidden w-11 h-11 flex items-center justify-center group relative">
              <Microscope className="w-5 h-5 text-white transition-transform group-hover:scale-110" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-none flex items-center gap-2" id="app-title">
                Pharmailaka
                {isNative && <Smartphone className="w-3.5 h-3.5 text-blue-500" />}
              </h1>
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mt-1.5 flex items-center gap-1">
                Pharmaco-Expertise
              </span>
            </div>
          </div>

          {/* Desktop Nav - Integrated */}
          <nav className="hidden lg:flex bg-slate-100/80 dark:bg-slate-800/50 p-1 rounded-2xl text-[13px] font-semibold border border-slate-200/60 dark:border-slate-700/50">
            <button 
              onClick={() => setActiveTab('search')}
              className={`px-5 py-2 rounded-xl transition-all flex items-center gap-2 ${activeTab === 'search' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
            >
              <Search className="w-4 h-4" /> Consultation
            </button>
            <button 
              onClick={() => setActiveTab('compare')}
              className={`px-5 py-2 rounded-xl transition-all flex items-center gap-2 ${activeTab === 'compare' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
            >
              <Activity className="w-4 h-4" /> Ordonnance
            </button>
            <button 
              onClick={() => setActiveTab('interactions')}
              className={`px-5 py-2 rounded-xl transition-all flex items-center gap-2 ${activeTab === 'interactions' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
            >
              <AlertTriangle className="w-4 h-4" /> Risques
            </button>
            <button 
              onClick={() => setActiveTab('glossary')}
              className={`px-5 py-2 rounded-xl transition-all flex items-center gap-2 ${activeTab === 'glossary' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`}
            >
              <BookOpen className="w-4 h-4" /> Glossaire
            </button>
          </nav>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2.5 text-slate-400 hover:text-blue-600 dark:hover:text-amber-400 hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-all shadow-sm border border-slate-200 dark:border-slate-700 hover:border-slate-100 dark:hover:border-slate-600"
            >
              {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block"></div>

            {currentUser ? (
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-end">
                  <span className="text-[11px] font-black text-slate-900 dark:text-slate-100 leading-none uppercase tracking-wider">{currentUser.displayName?.split(' ')[0]}</span>
                </div>
                <button onClick={handleLogout} className="p-2.5 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl text-slate-400 hover:text-red-500 transition-all border border-transparent hover:border-red-100 dark:hover:border-red-900/30">
                   <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button 
                onClick={handleLogin} 
                className="bg-slate-900 dark:bg-blue-600 text-white px-5 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest hover:opacity-90 transition-all shadow-md active:scale-95"
              >
                Connexion
              </button>
            )}
          </div>
        </div>

        
        {/* Mobile Nav */}
        <div className="lg:hidden mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-center">
          <nav className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl text-xs font-semibold w-full max-w-sm border border-slate-200/50 dark:border-slate-700/50">
            <button 
              onClick={() => setActiveTab('search')}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${activeTab === 'search' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}
            >
              <Search className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Consultation</span>
            </button>
            <button 
              onClick={() => setActiveTab('compare')}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${activeTab === 'compare' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}
            >
              <Activity className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Ordonnance</span>
            </button>
            <button 
              onClick={() => setActiveTab('interactions')}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${activeTab === 'interactions' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Risques</span>
            </button>
            <button 
              onClick={() => setActiveTab('glossary')}
              className={`flex-1 py-3 rounded-xl transition-all flex items-center justify-center gap-1.5 ${activeTab === 'glossary' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}
            >
              <BookOpen className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Glossaire</span>
            </button>
          </nav>
        </div>
      </header>


      {/* Offline Notice - Native App Feel */}
      {!isOnline && (
        <div className="bg-blue-600 px-4 py-1.5 flex items-center justify-center gap-2 text-white text-[9px] font-bold uppercase tracking-widest sticky top-0 z-50">
          <Database className="w-3 h-3 animate-pulse" /> 
          <span>HORS LIGNE — CONSULTATION DU CACHE LOCAL</span>
        </div>
      )}

      <main className="max-w-5xl mx-auto p-4 sm:p-6 pb-24">
        <AnimatePresence mode="wait">
          {activeTab === 'search' ? (
            <motion.div 
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Search Section First */}
              <section className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 sm:p-8 text-center relative overflow-hidden border border-slate-100 dark:border-slate-800 shadow-sm transition-all">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(59,130,246,0.05),transparent_70%)] pointer-events-none" />
                <div className="relative z-10 max-w-xl mx-auto">
                  <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight text-slate-900 dark:text-white leading-tight">Expertise <span className="text-blue-600 dark:text-blue-500">Pharmaceutique</span></h2>
                  <p className="text-slate-500 dark:text-slate-400 text-base mb-8 font-medium">Référentiel certifié ANSM & HUG d'aide à la décision.</p>
                  
                  <div className="relative group mx-auto">
                    <div className="absolute -inset-2 bg-gradient-to-r from-blue-600/10 to-indigo-600/10 rounded-[2rem] blur-xl opacity-0 group-focus-within:opacity-100 transition duration-500"></div>
                    <div className="relative">
                      <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-5 h-5 transition-colors group-focus-within:text-blue-600" />
                      <input 
                        type="text"
                        placeholder="Rechercher une molécule..."
                        className="w-full bg-slate-50/50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-[1.5rem] py-4 pl-14 pr-6 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white dark:focus:bg-slate-800 transition-all text-base font-bold shadow-sm"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (selectedDrug) setSelectedDrug(null);
                        }}
                      />
                    </div>
                  </div>

                  {/* Suggestions Rapid Access - JUST BELOW SEARCH */}
                  {!searchQuery && !selectedDrug && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                       <span className="w-full text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">Accès Rapide</span>
                       {drugSuggestions.map(drug => (
                         <button 
                          key={drug.id}
                          onClick={() => setSelectedDrug(drug)}
                          className="bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 text-slate-600 dark:text-slate-300 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-tight border border-slate-200 dark:border-slate-700 transition-all active:scale-95"
                         >
                           {drug.name}
                         </button>
                       ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Patient & Insights Highlighting - Moved Below Search */}
              {!searchQuery && !selectedDrug && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-100 dark:border-slate-800 flex items-center gap-4 group cursor-pointer hover:border-blue-200 transition-all shadow-sm" onClick={() => setActiveTab('compare')}>
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold text-lg group-hover:scale-110 transition-transform">
                      {prescription.length}
                    </div>
                    <div>
                      <h3 className="text-sm font-black dark:text-slate-100">Prescription active</h3>
                      <p className="text-slate-400 text-[10px] font-medium uppercase tracking-tight">Cliquer pour voir le détail</p>
                    </div>
                  </div>

                  <div className="bg-slate-900 dark:bg-slate-800/80 p-6 rounded-3xl border border-transparent flex items-center gap-4 group cursor-pointer hover:border-blue-500/30 transition-all shadow-xl" onClick={() => setActiveTab('compare')}>
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">Analyse Polymorphique</h3>
                      <p className="text-slate-500 text-[10px] font-medium uppercase tracking-tight">Configuration des CYP patients</p>
                    </div>
                  </div>
                </div>
              )}

              {searchQuery && !selectedDrug && (
                <div className="grid gap-6" id="search-results">
                  {/* Smart Identification Section */}
                  {(isDiscovering || aiDiscoveredDrug || discoveryError) && (
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 px-2">
                        <Sparkles className="w-4 h-4 text-blue-500" />
                        <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Identification Intelligente</h4>
                      </div>
                      
                      {isDiscovering && (
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-10 rounded-3xl text-center">
                          <RefreshCw className="w-6 h-6 text-blue-500 animate-spin mx-auto mb-3" />
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Reconnaissance de molécule...</p>
                        </div>
                      )}

                      {discoveryError && (
                        <div className="bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 p-4 rounded-xl text-[10px] uppercase font-black tracking-widest text-center border border-red-100 dark:border-red-900/30">
                          Profil inexistant dans le référentiel expert
                        </div>
                      )}

                      {aiDiscoveredDrug && (
                        <motion.div 
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-gradient-to-br from-blue-600 to-indigo-700 dark:from-blue-600 dark:to-blue-800 rounded-3xl p-6 shadow-xl relative overflow-hidden"
                        >
                          <div className="absolute top-0 right-0 p-3 opacity-20">
                             <Sparkles className="w-12 h-12 text-white" />
                          </div>
                          
                          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 relative z-10">
                            <div>
                              <h4 className="text-xl font-black text-white break-words">{aiDiscoveredDrug.name}</h4>
                              <p className="text-[10px] text-blue-100 italic mt-1 uppercase tracking-wider font-bold">Profil Génomique Identifié</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => addToPrescription(aiDiscoveredDrug as Drug)}
                                className="bg-white text-blue-600 px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-50 flex items-center gap-2 shadow-lg transition-all active:scale-95"
                              >
                                <Plus className="w-3.5 h-3.5 font-black" /> Prescrire
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 relative z-10">
                            <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
                              <span className="text-[9px] font-black text-blue-100 uppercase tracking-widest">Substrat</span>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.SUBSTRATE).map((i, idx) => (
                                  <span key={idx} className="bg-white/20 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg">{i.cypName}</span>
                                ))}
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.SUBSTRATE).length === 0 && <span className="text-white/40 text-[10px]">Indéterminé</span>}
                              </div>
                            </div>
                            <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
                              <span className="text-[9px] font-black text-blue-100 uppercase tracking-widest">Inhibition</span>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INHIBITOR).map((i, idx) => (
                                  <span key={idx} className="bg-red-400/30 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg border border-red-400/30">{i.cypName}</span>
                                ))}
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INHIBITOR).length === 0 && <span className="text-white/40 text-[10px]">Aucune</span>}
                              </div>
                            </div>
                            <div className="bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10">
                              <span className="text-[9px] font-black text-blue-100 uppercase tracking-widest">Induction</span>
                              <div className="flex flex-wrap gap-1 mt-2">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INDUCER).map((i, idx) => (
                                  <span key={idx} className="bg-indigo-400/30 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg border border-indigo-400/30">{i.cypName}</span>
                                ))}
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INDUCER).length === 0 && <span className="text-white/40 text-[10px]">Aucune</span>}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  )}

                  {/* Principal Results Section */}
                  <div className="space-y-4">
      {/* Search Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2 mb-4">
        <div className="flex items-center gap-2">
           <Database className="w-4 h-4 text-slate-400" />
           <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Bibliothèque ANSM / HUG</h4>
        </div>
      </div>

      {filteredDrugs.length > 0 ? (
        <div className="grid gap-2">
          {filteredDrugs.map(drug => (
                          <div key={drug.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 rounded-2xl flex items-center justify-between hover:border-blue-400 dark:hover:border-blue-500 transition-all group shadow-sm">
                            <div className="flex items-center gap-2 flex-1">
                              <button 
                                onClick={() => toggleFavorite(drug.name)}
                                className={`p-2 rounded-xl transition-all ${favorites.includes(drug.name) ? 'bg-amber-50 text-amber-500' : 'text-slate-300 hover:bg-slate-50'}`}
                              >
                                <Star className={`w-4 h-4 ${favorites.includes(drug.name) ? 'fill-amber-500' : ''}`} />
                              </button>
                              <button 
                                onClick={() => setSelectedDrug(drug as Drug)}
                                className="flex-1 flex items-center justify-between p-2 text-left"
                              >
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm dark:text-slate-100">{drug.name}</span>
                                    <span className={`text-[7px] font-black uppercase px-2 py-0.5 rounded-md ${(drug as any).entityType === 'drug' ? 'bg-blue-50 text-blue-500 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'}`}>
                                      {(drug as any).entityType === 'drug' ? 'Molécule' : 'Classe / Groupe'}
                                    </span>
                                  </div>
                                  {drug.classes.length > 0 && (
                                    <p className="text-[10px] text-slate-400 font-medium uppercase tracking-tight">{drug.classes[0]}</p>
                                  )}
                                </div>
                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 transition-colors" />
                              </button>
                            </div>
                            <button 
                              onClick={() => addToPrescription(drug as Drug)}
                              className="bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-600 dark:text-slate-400 p-2.5 rounded-xl transition-all mr-1 active:scale-90"
                              title="Ajouter à l'ordonnance"
                            >
                              <Plus className="w-5 h-5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : !isDiscovering && !aiDiscoveredDrug && !discoveryError ? (
                      <div className="text-center py-20 text-slate-500 bg-white dark:bg-slate-900 rounded-[3rem] border border-dashed border-slate-200 dark:border-slate-800 shadow-inner">
                        <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Search className="w-6 h-6 text-slate-200" />
                        </div>
                        <p className="font-black text-lg text-slate-900 dark:text-slate-100">Molécule non indexée localement.</p>
                        <p className="text-xs mt-2 text-slate-400 max-w-[200px] mx-auto uppercase tracking-widest font-bold">L'expert clinique recherche un profil génomique...</p>
                      </div>
                    ) : (
                      filteredDrugs.length === 0 && (
                        <div className="text-center py-10 opacity-20">
                          <p className="text-[10px] font-black uppercase tracking-[0.3em]">Fin des résultats locaux</p>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {selectedDrug && (
                <motion.div 
                   initial={{ opacity: 0, y: 10 }}
                   animate={{ opacity: 1, y: 0 }}
                   className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden"
                   id="drug-profile"
                >
                  <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">{selectedDrug.name}</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{selectedDrug.classes.join(' • ')}</p>
                    </div>
                    <div className="flex gap-2">
                       <button 
                        onClick={() => addToPrescription(selectedDrug)}
                        className="bg-blue-600 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:opacity-90 flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" /> Ajouter
                      </button>
                      <button onClick={() => setSelectedDrug(null)} className="p-1.5 text-slate-400 hover:text-slate-600">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-6 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                       <div className="space-y-6">
                          <div>
                             <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" /> Profil Enzymatique
                             </h4>
                             <div className="h-48 w-full bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700 flex items-center justify-center">
                                {selectedDrug.interactions.length > 0 ? (
                                   <ResponsiveContainer width="100%" height="100%">
                                      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={[
                                         { subject: 'CYP3A4', A: selectedDrug.interactions.some(i => i.cypName?.includes('3A4')) ? 100 : 20 },
                                         { subject: 'CYP2D6', A: selectedDrug.interactions.some(i => i.cypName?.includes('2D6')) ? 100 : 20 },
                                         { subject: 'CYP2C9', A: selectedDrug.interactions.some(i => i.cypName?.includes('2C9')) ? 100 : 20 },
                                         { subject: 'CYP2C19', A: selectedDrug.interactions.some(i => i.cypName?.includes('2C19')) ? 100 : 20 },
                                         { subject: 'P-gp', A: selectedDrug.interactions.some(i => i.cypName === 'PGP') ? 100 : 20 },
                                      ]}>
                                         <PolarGrid stroke="#e2e8f0" />
                                         <PolarAngleAxis dataKey="subject" tick={{ fontSize: 8, fontWeight: 'bold', fill: '#94a3b8' }} />
                                         <Radar name="Affinité" dataKey="A" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} />
                                      </RadarChart>
                                   </ResponsiveContainer>
                                ) : (
                                   <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest italic">Données pharmacocinétiques restreintes</p>
                                )}
                             </div>
                          </div>
                       </div>

                       <div className="grid grid-cols-1 gap-6">
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-600">Métabolisme</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.SUBSTRATE).map((i, idx) => (
                              <span key={idx} className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-100 dark:border-slate-700">
                                {i.cypName}
                              </span>
                            ))}
                            {selectedDrug.interactions.filter(i => i.role === Role.SUBSTRATE).length === 0 && <span className="text-[10px] text-slate-300 italic">Aucun substrat majeur</span>}
                          </div>
                        </div>
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-600">Inhibition</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).map((i, idx) => (
                              <span key={idx} className="bg-red-50/50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-[11px] font-bold px-2 py-1 rounded-lg border border-red-100/50 dark:border-red-900/30">
                                {i.cypName}
                              </span>
                            ))}
                            {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).length === 0 && <span className="text-[10px] text-slate-300 italic">Aucun inhibiteur majeur</span>}
                          </div>
                        </div>
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-600">Induction</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.INDUCER).map((i, idx) => (
                              <span key={idx} className="bg-blue-50/50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 text-[11px] font-bold px-2 py-1 rounded-lg border border-blue-100/50 dark:border-blue-900/30">
                                {i.cypName}
                              </span>
                            ))}
                            {selectedDrug.interactions.filter(i => i.role === Role.INDUCER).length === 0 && <span className="text-[10px] text-slate-300 italic">Aucun inducteur majeur</span>}
                          </div>
                        </div>
                       </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </motion.div>
          ) : activeTab === 'compare' ? (
            <motion.div 
              key="analyzer"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="bg-white dark:bg-slate-900/50 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Activity className="w-5 h-5 text-blue-600" />
                    Ordonnance active
                  </h3>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">{prescription.length} molécules</p>
                </div>
                
                {prescription.length === 0 ? (
                  <div className="text-center py-8 border-2 border-dashed border-slate-100 rounded-2xl">
                    <p className="text-slate-400 text-sm mb-4">Votre ordonnance est vide.</p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                      <button 
                        onClick={() => setActiveTab('search')}
                        className="text-blue-600 font-bold text-sm bg-blue-50 px-4 py-2 rounded-xl border border-blue-100"
                      >
                        Ajouter des médicaments
                      </button>
                        <button 
                          onClick={() => {
                            const aspirine = drugs.find(d => d.id === 'aspirine');
                            const apixaban = drugs.find(d => d.id === 'apixaban');
                            if (aspirine && apixaban) setPrescription([aspirine, apixaban]);
                          }}
                          className="text-slate-600 font-bold text-sm bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm hover:bg-slate-50 transition-colors"
                        >
                          Exemple: Aspirine + Apixaban
                        </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-3">
                      {prescription.map(drug => (
                        <div key={drug.id} className="bg-white dark:bg-slate-800 pl-4 pr-2 py-3 rounded-2xl flex items-center gap-3 group transition-all border border-slate-100 dark:border-slate-700 shadow-sm">
                          <span className="font-bold text-[13px] text-slate-800 dark:text-slate-200 leading-none">{drug.name}</span>
                          <button 
                            onClick={() => removeFromPrescription(drug.id)}
                            className="text-slate-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    
                    <div className="flex justify-end pt-2">
                      <button 
                        onClick={handleAIAnalysis}
                        disabled={isAnalyzingAI || prescription.length < 2}
                        className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-600 px-6 py-3 rounded-xl hover:bg-blue-100 transition-all disabled:opacity-50 shadow-sm border border-blue-100"
                      >
                        {isAnalyzingAI ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        Analyse approfondie par IA
                      </button>
                    </div>

                    {activeRedundancies.length > 0 && (
                      <div className="p-5 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50 rounded-2xl flex items-start gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                        <div className="p-2 bg-white dark:bg-amber-900/40 rounded-xl border border-amber-200 dark:border-amber-800 shrink-0 shadow-sm">
                          <AlertTriangle className="w-5 h-5 text-amber-500" />
                        </div>
                        <div className="space-y-2">
                           <h4 className="text-[11px] font-black uppercase tracking-widest text-amber-800 dark:text-amber-400">Doublon thérapeutique détecté</h4>
                           <div className="space-y-3">
                              {activeRedundancies.map(([cls, drugs], idx) => (
                                <div key={idx} className="bg-white/60 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-100 dark:border-amber-900/30">
                                   <p className="text-[10px] font-bold text-amber-900/70 dark:text-amber-400 mb-1">Classe : {cls}</p>
                                   <p className="text-xs font-bold text-amber-900 dark:text-amber-200">{drugs.join(' + ')}</p>
                                   <p className="text-[9px] text-amber-700/60 font-medium mt-1 uppercase tracking-tight">Risque d'addition des effets indésirables ou de toxicité.</p>
                                </div>
                              ))}
                           </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* OCR Scanner Section - Interchanged to bottom */}
              <div className="bg-white dark:bg-slate-900 p-8 sm:p-10 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white shadow-sm relative overflow-hidden group">
                <div className="flex flex-col md:flex-row items-center gap-6 sm:gap-10">
                  <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700">
                    <Camera className="w-7 h-7 text-slate-400" />
                  </div>
                  <div className="text-center md:text-left flex-1">
                    <h2 className="text-2xl font-bold mb-2 tracking-tight">Scanner d'Ordonnance</h2>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium leading-relaxed max-w-sm">Extrayez automatiquement les molécules à partir d'une photo pour analyse immédiate.</p>
                  </div>
                  <div className="shrink-0 w-full md:w-auto">
                    <label className="cursor-pointer block">
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setIsScanning(true);
                            setTimeout(() => {
                              setIsScanning(false);
                              alert("Analyse de l'image en cours... Cette fonctionnalité nécessite une connexion directe à Gemini Vision.");
                            }, 2000);
                          }
                        }}
                      />
                      <div className="bg-slate-900 dark:bg-blue-600 text-white px-8 py-4 rounded-2xl font-bold text-sm uppercase tracking-widest hover:opacity-90 transition-all shadow-md flex items-center justify-center gap-2">
                        {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                        {isScanning ? "Analyse..." : "Importer Photo"}
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* AI Analysis Results */}
              {aiInteractions.length > 0 && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="flex items-center justify-between px-2">
                    <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-500" /> Analyse IA Complémentaire
                    </h4>
                    <button onClick={() => setAiInteractions([])} className="text-[10px] text-slate-400 hover:text-slate-600">Effacer</button>
                  </div>
                  {aiInteractions.map((interaction, idx) => (
                    <div key={`ai-${idx}`} className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-blue-100 dark:border-blue-900/40 shadow-sm relative overflow-hidden group">
                      <div className="bg-blue-600 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-bl-xl absolute top-0 right-0 tracking-widest">Alerte IA</div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">{interaction.type}</span>
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${interaction.severity === 'high' ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'}`}>{interaction.severity}</span>
                      </div>
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-100 mb-1 leading-tight">{interaction.mechanism}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 font-medium">{interaction.recommendation}</p>
                    </div>
                  ))}
                </div>
              )}

              {interactions.length > 0 ? (
                <div className="space-y-4" id="interaction-alerts">
                  <div className={`p-6 rounded-3xl border flex items-start gap-4 shadow-sm ${maxSeverity === Severity.HIGH ? 'bg-red-50 dark:bg-red-950/20 border-red-100 dark:border-red-900/30' : 'bg-orange-50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900/30'}`}>
                    <AlertTriangle className={`w-10 h-10 shrink-0 ${maxSeverity === Severity.HIGH ? 'text-red-500 dark:text-red-400' : 'text-orange-500 dark:text-orange-400'}`} />
                    <div>
                      <h3 className={`text-xl font-bold mb-1 ${maxSeverity === Severity.HIGH ? 'text-red-800 dark:text-red-200' : 'text-orange-800 dark:text-orange-200'}`}>
                        {interactions.length} Alerte(s) Détectée(s)
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400 text-sm font-medium">Analyse croisée multicritères (ANSM / HUG) des interactions cliniques.</p>
                    </div>
                  </div>
                  
                  {interactions.map((interaction, idx) => (
                    <motion.div 
                      key={idx} 
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden group hover:border-blue-200 dark:hover:border-blue-800 transition-all"
                    >
                      {(interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) && (
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-red-600" />
                      )}
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest ${
                            interaction.cypName === '3A4/5' ? 'bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400' :
                            interaction.cypName === '2D6' ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400' :
                            interaction.cypName === '2C9' ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400' :
                            'bg-blue-50/50 dark:bg-slate-800 text-blue-700 dark:text-slate-300'
                          }`}>
                            {interaction.cypName || 'ANSM Rule'}
                          </span>
                          {getConstraintBadge(interaction)}
                          <span className="flex items-center gap-1 text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter bg-blue-50/30 dark:bg-slate-800/40 px-2 py-1 rounded border border-blue-100/50 dark:border-slate-800 italic">
                            {getSourceIcon(interaction)} {interaction.type}
                          </span>
                        </div>
                      </div>
                      <div className="grid gap-4">
                        <div className="flex gap-3">
                          <Info className="w-5 h-5 text-slate-300 dark:text-slate-700 shrink-0 mt-1" />
                          <div>
                            <p className="font-bold text-slate-400 dark:text-slate-600 text-[10px] uppercase tracking-widest mb-2 flex items-center gap-2">
                              {interaction.involvedDrugs?.join(' + ')}
                              {interaction.targetA && interaction.targetB && (
                                <span className="text-slate-300 dark:text-slate-700 font-medium">
                                  triggered via rule: {interaction.targetA} / {interaction.targetB}
                                </span>
                              )}
                            </p>
                            <p className="font-bold text-slate-900 dark:text-slate-100 text-sm mb-1 leading-none uppercase tracking-tight">Mécanisme :</p>
                            <p className="text-slate-600 dark:text-slate-400 italic leading-relaxed text-sm font-medium">{interaction.mechanism}</p>
                          </div>
                        </div>
                        <div className={`p-4 rounded-2xl border transition-colors ${
                          (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'bg-red-50/50 dark:bg-red-950/10 border-red-100 dark:border-red-900/20' : 
                          (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'bg-orange-50/50 dark:bg-orange-950/10 border-orange-100 dark:border-orange-900/20' :
                          'bg-blue-50/50 dark:bg-blue-950/10 border-blue-100 dark:border-blue-900/20'
                        }`}>
                          <p className={`font-bold text-sm mb-1 flex items-center gap-2 ${
                            (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-800 dark:text-red-300' : 
                            (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-800 dark:text-orange-300' :
                            'text-blue-800 dark:text-blue-300'
                          }`}>
                            <ShieldCheck className="w-4 h-4" /> Recommandation :
                          </p>
                          <p className={`text-sm font-medium ${
                            (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-700 dark:text-red-400/90' : 
                            (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-700 dark:text-orange-400/90' :
                            'text-blue-700 dark:text-blue-400/90'
                          }`}>{interaction.recommendation}</p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                  
                  <div className="bg-blue-50/20 dark:bg-slate-900/60 p-4 rounded-2xl border border-blue-100/30 dark:border-slate-800 flex items-center gap-3">
                    <Info className="w-5 h-5 text-slate-400 shrink-0" />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold leading-relaxed italic uppercase tracking-wider">
                      L'absence d'interaction signalée ici ne signifie pas systématiquement qu'il n'existe aucun risque. 
                      Veuillez impérativement consulter le <span className="font-black text-slate-800 dark:text-slate-200 border-b border-slate-400 dark:border-slate-500">RCP officiel</span> avant toute décision clinique.
                    </p>
                  </div>
                </div>
              ) : prescription.length >= 2 ? (
                <div className="bg-white dark:bg-slate-900 p-16 rounded-[3rem] border border-slate-100 dark:border-slate-800 text-center space-y-6 shadow-sm relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(34,197,94,0.03),transparent)] pointer-events-none" />
                  <div className="bg-green-500 w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-xl shadow-green-500/20 relative z-10">
                    <ShieldCheck className="text-white w-8 h-8" />
                  </div>
                  <div className="relative z-10">
                    <h3 className="text-2xl font-bold text-slate-900 dark:text-white">Sécurité Validée</h3>
                    <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto text-[15px] mt-2 leading-relaxed font-medium">
                      Aucun chevauchement enzymatique critique n'a été détecté pour cette association.
                    </p>
                  </div>
                </div>
              ) : null}
            </motion.div>
          ) : activeTab === 'interactions' ? (
            <motion.div 
              key="interactions"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              {/* Risks Dashboard */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                 {/* Safety Score Card */}
                 <div className="md:col-span-1 bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-slate-100 dark:bg-slate-800" />
                    <div className="relative w-32 h-32 mb-4">
                       <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                             <Pie
                                data={[
                                   { name: 'Score', value: getSafetyScore() },
                                   { name: 'Risk', value: 100 - getSafetyScore() }
                                ]}
                                innerRadius={45}
                                outerRadius={60}
                                startAngle={90}
                                endAngle={450}
                                dataKey="value"
                             >
                                <Cell fill={getSafetyScore() > 70 ? '#10b981' : getSafetyScore() > 40 ? '#f59e0b' : '#ef4444'} />
                                <Cell fill="#f1f5f9" />
                             </Pie>
                          </PieChart>
                       </ResponsiveContainer>
                       <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-2xl font-black text-slate-900 dark:text-white leading-none">{getSafetyScore()}</span>
                          <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1">Score</span>
                       </div>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight">Sécurité Ordonnance</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-2 px-4 italic leading-relaxed">Evaluation automatisée des interactions & redondances</p>
                 </div>

                 {/* Severity Distribution Card */}
                 <div className="md:col-span-2 bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-6">
                       <h4 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Analyse Statistique</h4>
                       <div className="flex items-center gap-4">
                          <div className="flex items-center gap-1.5">
                             <div className="w-2 h-2 rounded-full bg-red-500" />
                             <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">Élevé</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                             <div className="w-2 h-2 rounded-full bg-blue-500" />
                             <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">Modéré</span>
                          </div>
                       </div>
                    </div>
                    
                    <div className="h-24 w-full">
                       {severityStats.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                             <BarChart data={severityStats} layout="vertical" margin={{ left: -30 }}>
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" hide />
                                <Tooltip 
                                   contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase' }}
                                   cursor={{ fill: 'transparent' }}
                                />
                                <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={20}>
                                   {severityStats.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.color} />
                                   ))}
                                </Bar>
                             </BarChart>
                          </ResponsiveContainer>
                       ) : (
                          <div className="h-full flex items-center justify-center">
                             <p className="text-[10px] font-bold text-slate-300 uppercase tracking-widest italic">Aucune donnée à visualiser</p>
                          </div>
                       )}
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-slate-50 dark:border-slate-800">
                       <div className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-500" />
                          <span className="text-[10px] font-bold text-slate-900 dark:text-white uppercase tracking-tight">Validation ANSM Active</span>
                       </div>
                       <button 
                        onClick={handlePrint}
                        className="flex items-center gap-2 text-[9px] font-black uppercase text-slate-400 hover:text-blue-600 transition-colors"
                       >
                          <Printer className="w-3.5 h-3.5" /> Impression
                       </button>
                    </div>
                 </div>
              </div>

              <div className="bg-white dark:bg-slate-900/50 p-8 rounded-[2rem] border border-slate-100 dark:border-slate-800 relative overflow-hidden">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 relative z-10">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-red-600 dark:bg-red-500 rounded-2xl flex items-center justify-center shrink-0 shadow-lg shadow-red-500/10">
                      <AlertTriangle className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">Risques Cliniques</h2>
                      <div className="flex items-center gap-4 mt-1">
                        <p className="text-slate-500 dark:text-slate-400 text-xs font-medium">Référentiel expert des interactions.</p>
                        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                          <Database className="w-3 h-3 text-blue-500" />
                          <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-tighter">
                            {drugs.length} Molécules • {rules.length} Règles
                            {rules.length < 700 && (
                              <span className="ml-1 text-amber-500 font-black animate-pulse" title="Mise à jour disponible">[*]</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:max-w-md">
                    <div className="relative flex-1 group">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 w-3.5 h-3.5 group-focus-within:text-blue-500 transition-colors" />
                      <input 
                        type="text"
                        placeholder="Filtrer par molécule ou classe..."
                        className="w-full bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-blue-500/10 transition-all text-xs font-bold shadow-sm"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                    {isAdmin && (
                      <button
                        onClick={async () => {
                          if (confirm(`Voulez-vous synchroniser la base ?\n\nDonnées locales:\n- ${MOCK_DRUGS.length} Molécules\n- ${ANSM_RULES.length} Règles\n\nCeci corrigera le décalage (actuellement ${rules.length} règles en ligne).`)) {
                            setDbStatus('syncing');
                            const success = await seedDatabase(true);
                            if (success) {
                              await initDb();
                              alert("✅ Base de données synchronisée avec succès !");
                            } else {
                              alert("❌ Erreur lors de la synchronisation. Vérifiez votre connexion.");
                              setDbStatus('error');
                            }
                          }
                        }}
                        className="flex items-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-600/20 transition-all active:scale-95 whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Synchroniser
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 relative z-10">
                  {rules.length > 0 ? (
                    filteredRules.map((rule, idx) => (
                      <div 
                        key={idx} 
                        className={`bg-white dark:bg-slate-800 border transition-all overflow-hidden rounded-2xl ${expandedRule === idx ? 'border-blue-200 dark:border-blue-700' : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'}`}
                      >
                        <button 
                          onClick={() => setExpandedRule(expandedRule === idx ? null : idx)}
                          className="w-full px-5 py-4 text-left flex items-center justify-between gap-4"
                        >
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm tracking-tight mb-1">
                              {rule.targetA} / {rule.targetB}
                            </h4>
                            <div className="flex items-center gap-3">
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                rule.constraintLevel === 'CI' ? 'bg-red-500 text-white' : 
                                rule.constraintLevel === 'ASDEC' ? 'bg-orange-500 text-white' : 
                                'bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-400'
                              }`}>
                                {rule.constraintLevel}
                              </span>
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{rule.type}</span>
                            </div>
                          </div>
                          <ChevronRight className={`w-4 h-4 text-slate-300 transition-transform ${expandedRule === idx ? 'rotate-90' : ''}`} />
                        </button>

                        <AnimatePresence>
                          {expandedRule === idx && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="border-t border-slate-50 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-800/30 p-5"
                            >
                              <div className="space-y-4">
                                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Mécanisme</span>
                                  {rule.mechanism}
                                </p>
                                
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="space-y-1">
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{rule.targetA}</span>
                                    <div className="flex flex-wrap gap-1">
                                      {drugs.filter(d => d.name.toUpperCase() === rule.targetA.toUpperCase() || d.classes.some(c => c.toUpperCase() === rule.targetA.toUpperCase()))
                                        .slice(0, 5).map(d => (
                                          <span key={d.id} className="text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-1.5 py-0.5 rounded border border-blue-100 dark:border-blue-800">{d.name}</span>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="space-y-1">
                                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{rule.targetB}</span>
                                    <div className="flex flex-wrap gap-1">
                                      {drugs.filter(d => d.name.toUpperCase() === rule.targetB.toUpperCase() || d.classes.some(c => c.toUpperCase() === rule.targetB.toUpperCase()))
                                        .slice(0, 5).map(d => (
                                          <span key={d.id} className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-1.5 py-0.5 rounded border border-emerald-100 dark:border-emerald-800">{d.name}</span>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">{rule.recommendation}</p>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-full py-20 text-center">
                      <RefreshCw className="w-10 h-10 text-slate-200 animate-spin mx-auto mb-4" />
                      <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Chargement du catalogue expert...</p>
                    </div>
                  )}
                </div>
              </div>

                  <div className="bg-slate-900 dark:bg-slate-900 p-12 rounded-[2.5rem] text-white border border-slate-800 shadow-2xl">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                  <div className="space-y-6">
                    <h5 className="text-blue-400 font-black uppercase tracking-[0.3em] text-[10px]">Taxonomie des Risques</h5>
                    <div className="space-y-8">
                      <div className="flex gap-4 group">
                        <div className="bg-white/5 p-3 rounded-2xl border border-white/10 group-hover:bg-blue-500/10 transition-colors">
                          <History className="w-5 h-5 text-slate-300 group-hover:text-blue-400" />
                        </div>
                        <div>
                          <p className="font-bold text-base tracking-tight">Pharmacocinétique</p>
                          <p className="text-xs text-slate-400 mt-2 leading-relaxed font-medium">Altération de la concentration plasmatique par modification de l'absorption, du métabolisme (CYP) ou de l'excrétion.</p>
                        </div>
                      </div>
                      <div className="flex gap-4 group">
                        <div className="bg-white/5 p-3 rounded-2xl border border-white/10 group-hover:bg-emerald-500/10 transition-colors">
                          <Activity className="w-5 h-5 text-slate-300 group-hover:text-emerald-400" />
                        </div>
                        <div>
                          <p className="font-bold text-base tracking-tight">Pharmacodynamique</p>
                          <p className="text-xs text-slate-400 mt-2 leading-relaxed font-medium">Modification de la réponse tissulaire (synergie ou antagonisme) sans changement des concentrations.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-6">
                    <h5 className="text-amber-400 font-black uppercase tracking-[0.3em] text-[10px]">Échelle de Contrainte</h5>
                    <div className="grid grid-cols-1 gap-3">
                      <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-red-500/30 transition-all group">
                        <span className="text-xs font-black text-red-500 w-16 group-hover:scale-110 transition-transform">CI</span>
                        <span className="text-xs font-bold text-slate-200">Contre-indication</span>
                      </div>
                      <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-orange-500/30 transition-all group">
                        <span className="text-xs font-black text-orange-500 w-16 group-hover:scale-110 transition-transform">ASDEC</span>
                        <span className="text-xs font-bold text-slate-200">Association déconseillée</span>
                      </div>
                      <div className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500/30 transition-all group">
                        <span className="text-xs font-black text-blue-500 w-16 group-hover:scale-110 transition-transform">PE</span>
                        <span className="text-xs font-bold text-slate-200">Précaution d'emploi</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="glossary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200/60 dark:border-slate-800 p-8 shadow-sm space-y-8 transition-all"
            >
              <div className="flex items-center gap-3 border-b border-slate-50 dark:border-slate-800 pb-6">
                <Activity className="w-5 h-5 text-blue-600" />
                <h2 className="text-xl font-bold tracking-tight">Glossaire Médical</h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl border border-slate-100 dark:border-slate-700">
                    <h4 className="font-bold text-slate-900 dark:text-white mb-2">Substrat</h4>
                    <p className="text-slate-600 dark:text-slate-400 text-xs font-medium leading-relaxed">Molécule métabolisée par une enzyme spécifique.</p>
                  </div>
                  <div className="bg-red-50/30 dark:bg-red-950/10 p-5 rounded-2xl border border-red-100/50">
                    <h4 className="font-bold text-red-900 dark:text-red-400 mb-2">Inhibiteur</h4>
                    <p className="text-red-800/70 text-xs font-medium leading-relaxed">Agent réduisant l'activité enzymatique (risque de surdosage).</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="bg-blue-50/30 dark:bg-blue-950/10 p-5 rounded-2xl border border-blue-100/50">
                    <h4 className="font-bold text-blue-900 dark:text-blue-400 mb-2">Inducteur</h4>
                    <p className="text-blue-800/70 text-xs font-medium leading-relaxed">Agent stimulant l'expression enzymatique (risque de sous-dosage).</p>
                  </div>
                  <div className="p-5 rounded-2xl border border-slate-100 dark:border-slate-700">
                    <h4 className="font-bold text-slate-900 dark:text-white mb-2">P-glycoprotéine (Pgp)</h4>
                    <p className="text-slate-600 dark:text-slate-400 text-xs font-medium leading-relaxed">Régule l'efflux intestinal des xénobiotiques.</p>
                  </div>
                </div>
              </div>

              <div className="pt-8 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200 mb-6 flex items-center gap-2">
                   <Database className="w-5 h-5 text-blue-600" />
                   Référentiels Experts
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2 text-sm">
                      <ShieldCheck className="w-4 h-4 text-green-500" /> ANSM
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-medium">Référence nationale pour les niveaux de contrainte (CI, ASDEC, PE, APEC).</p>
                  </div>
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-100 dark:border-slate-700">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2 text-sm">
                      <Activity className="w-4 h-4 text-blue-500" /> HUG
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-medium">Référentiel suisse de pharmacogénomique sur les enzymes CYP450.</p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {showInstallGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl relative overflow-hidden"
            >
              <button 
                onClick={() => setShowInstallGuide(false)}
                className="absolute top-4 right-4 p-1 hover:bg-slate-100 rounded-full text-slate-400 z-10"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center space-y-4">
                    <div className="w-16 h-16 bg-blue-600 dark:bg-blue-500 rounded-2xl flex items-center justify-center mx-auto mb-2 shadow-lg shadow-blue-600/20">
                  <ShieldCheck className="w-10 h-10 text-blue-600" />
                </div>
                <h3 className="text-xl font-black text-slate-900">Installer Pharmailaka</h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Pour une expérience "App" optimale et un accès hors ligne, installez Pharmailaka sur votre écran d'accueil.
                </p>

                <div className="space-y-6 pt-4">
                  <div className="flex items-start gap-4 text-left">
                    <div className="w-6 h-6 bg-slate-100 rounded-full flex items-center justify-center text-xs font-bold text-slate-600 shrink-0">1</div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900 uppercase">iPhone / iPad (Safari)</p>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Appuyez sur le bouton de partage <Share2 className="inline w-3 h-3 mx-0.5" /> dans le navigateur, puis <span className="font-semibold text-slate-900">"Sur l'écran d'accueil"</span>.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 text-left border-t border-slate-50 pt-4">
                    <div className="w-6 h-6 bg-slate-100 rounded-full flex items-center justify-center text-xs font-bold text-slate-600 shrink-0">2</div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900 uppercase">Application Native (Android/iOS)</p>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Ce projet est maintenant configuré avec <span className="font-semibold text-blue-600">Capacitor</span> pour être transformé en véritable application mobile.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-6">
                  <button 
                    onClick={() => {
                      const url = window.location.origin;
                      navigator.clipboard.writeText(url);
                      alert('Lien copié dans le presse-papier !');
                      setShowInstallGuide(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-slate-900 text-white py-3 rounded-2xl text-sm font-bold hover:bg-slate-800 transition-all shadow-lg"
                  >
                    <Copy className="w-4 h-4" /> Copier l'URL directe
                  </button>
                  <p className="text-[10px] text-slate-400 mt-4 uppercase font-bold tracking-widest text-center">Structure Capacitor Native Prête</p>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showUpdates && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[2.5rem] p-8 max-w-md w-full shadow-2xl relative overflow-hidden border border-slate-100"
            >
              <div className="absolute top-0 right-0 p-6 z-10">
                <button 
                  onClick={() => setShowUpdates(false)}
                  className="p-2 bg-slate-50 hover:bg-slate-100 rounded-full text-slate-400 transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col items-center text-center space-y-6">
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center">
                  <Bell className="w-8 h-8 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-slate-900">Mises à jour</h3>
                  <p className="text-slate-500 text-sm mt-1">Nouvelles cliniques et techniques</p>
                </div>

                <div className="w-full space-y-4 pt-2 max-h-[50vh] overflow-y-auto pr-2 scrollbar-hide">
                  {updates.map(update => (
                    <div key={update.id} className="text-left p-4 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-blue-100 dark:hover:border-blue-900 transition-all bg-white dark:bg-slate-900 group shadow-sm">
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded ${update.type === 'clinical' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                          {update.type === 'clinical' ? 'Clinique' : 'Système'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">{update.date}</span>
                      </div>
                      <h4 className="font-bold text-slate-900 mb-1 group-hover:text-blue-600 transition-colors uppercase text-xs tracking-tight">{update.title}</h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed font-medium">{update.desc}</p>
                    </div>
                  ))}
                </div>

                <button 
                  onClick={() => setShowUpdates(false)}
                  className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-slate-800 transition-all shadow-lg active:scale-95"
                >
                  Fermer la notification
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer / Disclaimer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 py-10 px-4">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-widest">Pharmailaka Expert</span>
          </div>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 max-w-lg leading-relaxed uppercase tracking-wider font-semibold">
            Aide à la prescription basée sur ANSM & HUG. L'expertise clinique humaine prévaut sur toute donnée automatisée.
          </p>
          <div className="text-[8px] font-black text-slate-300 dark:text-slate-700 tracking-[0.3em] uppercase">
            © 2026 Pharmacopée Numérique
          </div>
        </div>
      </footer>
    </div>
  );
}
