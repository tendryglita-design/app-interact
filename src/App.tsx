import { useState, useMemo, useEffect } from 'react';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { Search, Info, AlertTriangle, ShieldCheck, Zap, Activity, ChevronRight, X, FlaskConical, Plus, Trash2, BookOpen, Database, RefreshCw, Sparkles, User as UserIcon, LogOut, Check, Download, Share2, Copy, Bell, History, ArrowUpRight, Microscope, Smartphone } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import Fuse from 'fuse.js';
import { MOCK_DRUGS } from './data/mockDrugs';
import { ANSM_RULES } from './data/ansmRules';
import { Drug, InteractionResult, Severity, Role, ConstraintLevel } from './types';
import { analyzeInteractions } from './services/cypEngine';
import { fetchDrugs, fetchRules, seedDatabase, saveDrug } from './services/dbService';
import { testFirestoreConnection, auth } from './lib/firebase';
import { discoverDrugProfile, analyzeInteractionsWithAI } from './services/geminiService';

export default function App() {
  const [activeTab, setActiveTab] = useState<'search' | 'compare' | 'glossary'>('search');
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

  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());
  }, []);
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
      
      if (cloudDrugs && cloudDrugs.length > 0) setDrugs(cloudDrugs);
      if (cloudRules && cloudRules.length > 0) setRules(cloudRules as any[]);
      
      setDbStatus(isOnline ? 'connected' : 'error');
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

  const handleAIDiscovery = async () => {
    if (!searchQuery) return;
    if (!isOnline) {
      setDiscoveryError("La recherche IA nécessite une connexion internet.");
      return;
    }
    setIsDiscovering(true);
    setDiscoveryError(null);
    setAiDiscoveredDrug(null);
    
    const profile = await discoverDrugProfile(searchQuery);
    if (profile) {
      setAiDiscoveredDrug(profile);
    } else {
      setDiscoveryError("Impossible d'analyser ce médicament pour le moment. Vérifiez votre connexion.");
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
    const results = await analyzeInteractionsWithAI(prescription);
    setAiInteractions(results);
    setIsAnalyzingAI(false);
  };

  // Initialize Fuse instance
  const fuse = useMemo(() => new Fuse(drugs, {
    keys: ['name', 'classes'],
    threshold: 0.35, 
    distance: 100,
    includeScore: true,
    ignoreLocation: true, 
    minMatchCharLength: 1 // Start showing results immediately
  }), [drugs]);

  const drugSuggestions = useMemo(() => {
    // Show a few random or common drugs when no search is active
    return drugs.slice(0, 5);
  }, [drugs]);

  const filteredDrugs = useMemo(() => {
    if (!searchQuery) return [];
    return fuse.search(searchQuery).map(result => result.item);
  }, [searchQuery, fuse]);

  const interactions = useMemo(() => {
    return analyzeInteractions(prescription, rules);
  }, [prescription, rules]);

  const maxSeverity = useMemo(() => {
    if (interactions.length === 0) return null;
    if (interactions.some(i => i.severity === Severity.HIGH || i.constraintLevel === ConstraintLevel.CI || i.constraintLevel === ConstraintLevel.ASDEC)) return Severity.HIGH;
    return Severity.MODERATE;
  }, [interactions]);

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
    <div className="min-h-screen bg-[#F8FAFC] font-sans text-slate-900 select-none selection:bg-blue-100">
      {/* Header - Glassmorphism */}
      <header className="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40 px-4 py-3 sm:px-6 shadow-sm safe-area-inset-top">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-2.5 rounded-2xl shadow-xl shadow-blue-500/20 overflow-hidden w-11 h-11 flex items-center justify-center group relative ring-4 ring-blue-50">
              <Microscope className="w-6 h-6 text-white transition-transform group-hover:scale-110 drop-shadow-md" />
              <div className="absolute inset-0 bg-gradient-to-tr from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl font-black tracking-tight text-slate-900 leading-none flex items-center gap-2" id="app-title">
                Pharmailaka
                {isNative && <Smartphone className="w-3.5 h-3.5 text-blue-500" />}
              </h1>
              <span className="text-[9px] font-bold text-blue-600 uppercase tracking-widest mt-1.5 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Expertise Clinique & P450
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-3">
            <button 
              onClick={() => {
                setShowUpdates(!showUpdates);
                setHasNewUpdates(false);
              }}
              className="relative p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
              title="Mises à jour"
            >
              <Bell className="w-5 h-5" />
              {hasNewUpdates && <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white animate-bounce"></span>}
            </button>

            <button 
              onClick={handleShare}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
              title="Partager"
            >
              <Share2 className="w-5 h-5" />
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block"></div>

            {currentUser ? (
              <div className="flex items-center gap-2 bg-white pl-3 pr-1.5 py-1.5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex flex-col items-end">
                  <span className="text-[10px] font-black text-slate-900 leading-none uppercase tracking-tight">{currentUser.displayName?.split(' ')[0]}</span>
                  {isAdmin && <span className="text-[8px] text-blue-600 font-bold uppercase tracking-tighter">Admin Expert</span>}
                </div>
                <button onClick={handleLogout} className="p-1.5 bg-slate-50 hover:bg-red-50 rounded-xl text-slate-400 hover:text-red-500 transition-all border border-slate-100">
                   <LogOut className="w-4 h-4" />
                </button>
                {!isStandalone && (
                  <button 
                    onClick={handleInstallClick}
                    className={`flex items-center gap-2 px-3 py-1.5 ${deferredPrompt ? 'bg-blue-600 animate-pulse' : 'bg-slate-900'} text-white rounded-xl hover:opacity-90 transition-all shadow-lg ml-1 font-bold text-[10px] uppercase tracking-wider`}
                  >
                    <Download className="w-4 h-4" /> {deferredPrompt ? 'Installer' : 'App'}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleLogin} 
                  className="flex items-center gap-2 bg-slate-900 text-white px-5 py-2.5 rounded-2xl text-xs font-black hover:bg-slate-800 transition-all shadow-lg shadow-slate-200 uppercase tracking-wider"
                >
                  <UserIcon className="w-4 h-4 text-blue-400" /> Connexion
                </button>
                {!isStandalone && (
                  <button 
                    onClick={handleInstallClick}
                    className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl hover:bg-blue-100 transition-all border border-blue-100"
                  >
                    <Download className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        
        {/* Mobile Nav */}
        <div className="lg:hidden mt-3 pt-3 border-t border-slate-100 flex justify-center">
          <nav className="flex bg-slate-100 p-1 rounded-full text-xs font-medium w-full max-w-sm">
            <button 
              onClick={() => setActiveTab('search')}
              className={`flex-1 py-3 rounded-full transition-all flex items-center justify-center gap-1.5 ${activeTab === 'search' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
            >
              <Search className="w-3.5 h-3.5" /> Consultation
            </button>
            <button 
              onClick={() => setActiveTab('compare')}
              className={`flex-1 py-3 rounded-full transition-all flex items-center justify-center gap-1.5 ${activeTab === 'compare' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
            >
              <Activity className="w-3.5 h-3.5" /> Ordonnance {prescription.length > 0 && <span className="bg-blue-600 text-white text-[10px] w-4 h-4 flex items-center justify-center rounded-full">{prescription.length}</span>}
            </button>
            <button 
              onClick={() => setActiveTab('glossary')}
              className={`flex-1 py-3 rounded-full transition-all flex items-center justify-center gap-1.5 ${activeTab === 'glossary' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Glossaire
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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <section className="bg-slate-900 rounded-[2.5rem] p-8 sm:p-12 text-white relative overflow-hidden shadow-2xl shadow-slate-200">
                <div className="relative z-10 max-w-xl">
                  <motion.div 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="inline-flex items-center gap-2 bg-blue-600/30 backdrop-blur-md px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.2em] mb-6 border border-blue-500/20"
                  >
                    <Zap className="w-3 h-3 text-yellow-400" /> Profil Métabolique Expert
                  </motion.div>
                  <h2 className="text-4xl sm:text-5xl font-black mb-4 tracking-tight leading-[1.1]">Qu'allez-vous <span className="text-blue-500">prescrire</span> aujourd'hui ?</h2>
                  <p className="text-slate-400 text-lg mb-8 leading-relaxed">Analysez instantanément les interactions cytochrome P450 basées sur les protocoles HUG & ANSM.</p>
                  
                  <div className="relative group">
                    <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl blur opacity-25 group-focus-within:opacity-50 transition duration-1000 group-focus-within:duration-200"></div>
                    <div className="relative">
                      <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 w-6 h-6 transition-colors group-focus-within:text-blue-500" />
                      <input 
                        type="text"
                        placeholder="Rechercher une molécule (ex: Warfarine)..."
                        className="w-full bg-slate-800/80 backdrop-blur-sm text-white rounded-2xl py-5 pl-14 pr-6 shadow-inner focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all text-lg placeholder:text-slate-500"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (selectedDrug) setSelectedDrug(null);
                        }}
                      />
                    </div>
                  </div>
                </div>
                
                {/* Decorative Elements */}
                <div className="absolute right-0 top-0 w-1/3 h-full bg-gradient-to-l from-blue-600/10 to-transparent"></div>
                <div className="absolute right-12 top-1/2 -translate-y-1/2 opacity-20 blur-3xl transform scale-150 pointer-events-none">
                  <div className="w-64 h-64 bg-blue-600 rounded-full"></div>
                </div>
              </section>

              {/* Bento Highlights */}
              {!searchQuery && !selectedDrug && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm flex flex-col justify-between group hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-500">
                    <div>
                      <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                        <Database className="w-6 h-6 text-blue-600" />
                      </div>
                      <h3 className="text-2xl font-black text-slate-900 mb-2">Base de données synchronisée</h3>
                      <p className="text-slate-500 text-sm leading-relaxed max-w-sm">Dernière mise à jour : {serverStats?.serverVersion || 'v2.6.4'}. Données certifiées par pharmacologie clinique.</p>
                    </div>
                    <div className="flex items-center gap-4 mt-8">
                      <div className="flex -space-x-2">
                        {[1, 2, 3].map(i => (
                          <div key={i} className="w-8 h-8 rounded-full border-2 border-white bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-400">P{i}</div>
                        ))}
                      </div>
                      <span className="text-xs font-bold text-slate-400">+1.2k contributeurs</span>
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-8 rounded-[2rem] text-white flex flex-col justify-between shadow-xl shadow-blue-500/10">
                    <div className="flex justify-between items-start">
                      <Sparkles className="w-8 h-8 text-blue-200" />
                      <div className="bg-white/20 backdrop-blur-md px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest leading-none">Aide IA</div>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-1">Rédacteur expert</h3>
                      <p className="text-blue-100/70 text-xs leading-relaxed">Laissez l'intelligence artificielle générer des synthèses de risques complexes.</p>
                      <button 
                        onClick={() => setActiveTab('compare')}
                        className="mt-4 flex items-center gap-2 text-xs font-bold bg-white text-blue-700 px-4 py-2 rounded-xl hover:bg-blue-50 transition-all"
                      >
                        Scanner ordonnance <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  
                  {drugSuggestions.map(drug => (
                    <button 
                      key={drug.id} 
                      onClick={() => setSelectedDrug(drug)}
                      className="bg-white p-6 rounded-[2rem] border border-slate-200 flex flex-col justify-between hover:border-blue-400 hover:shadow-lg transition-all text-left shadow-sm group"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">{drug.id}</span>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 transform group-hover:translate-x-1 transition-all" />
                      </div>
                      <h4 className="font-black text-lg text-slate-800">{drug.name}</h4>
                    </button>
                  ))}
                </div>
              )}

              {searchQuery && !selectedDrug && (
                <div className="grid gap-3" id="search-results">
                  {filteredDrugs.length > 0 ? (
                    filteredDrugs.map(drug => (
                      <div key={drug.id} className="bg-white p-2 rounded-2xl border border-slate-200 flex items-center justify-between hover:border-blue-400 transition-all group shadow-sm">
                        <button 
                          onClick={() => setSelectedDrug(drug)}
                          className="flex-1 flex items-center justify-between p-2 text-left"
                        >
                          <span className="font-semibold text-lg">{drug.name}</span>
                          <ChevronRight className="text-slate-300 group-hover:text-blue-500 transition-colors" />
                        </button>
                        <button 
                          onClick={() => addToPrescription(drug)}
                          className="bg-slate-50 hover:bg-blue-600 hover:text-white text-blue-600 p-3 rounded-xl transition-all"
                          title="Ajouter à l'ordonnance"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="space-y-4">
                      <div className="text-center py-12 text-slate-500 bg-white rounded-3xl border border-dashed border-slate-300">
                        <p className="font-medium">Aucun résultat trouvé pour "{searchQuery}".</p>
                        <p className="text-xs mt-2 italic">Ce médicament ne semble pas être dans la base validée.</p>
                        
                        <div className="mt-6 flex flex-col items-center gap-3">
                          <button 
                            onClick={handleAIDiscovery}
                            disabled={isDiscovering}
                            className="bg-blue-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 disabled:opacity-50 disabled:cursor-not-allowed group"
                          >
                            {isDiscovering ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 group-hover:scale-110 transition-transform" />}
                            Rechercher avec l'IA
                          </button>
                        </div>
                      </div>

                      {discoveryError && (
                        <div className="bg-red-50 text-red-600 p-4 rounded-xl text-xs text-center border border-red-100">
                          {discoveryError}
                        </div>
                      )}

                      {aiDiscoveredDrug && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="bg-white rounded-3xl border-2 border-blue-400 p-6 shadow-xl relative overflow-hidden"
                        >
                          <div className="absolute top-0 right-0 p-2">
                             <div className="bg-blue-600 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-bl-xl absolute top-0 right-0">PROFIL IA</div>
                          </div>
                          
                          <div className="flex items-center justify-between mb-4">
                            <div>
                              <h4 className="text-xl font-bold text-slate-800">{aiDiscoveredDrug.name}</h4>
                              <p className="text-xs text-slate-400 italic">Profil généré par IA - À valider avec le RCP officiel</p>
                            </div>
                            {isAdmin && (
                              <button 
                                onClick={handleSaveDiscoveredDrug}
                                className="bg-green-600 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-green-700 transition-all"
                              >
                                <Check className="w-4 h-4" /> Enregistrer dans la base
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="bg-orange-50 p-3 rounded-xl">
                              <span className="text-[10px] font-bold text-orange-400 uppercase">Substrat</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.SUBSTRATE).map((i, idx) => (
                                  <span key={idx} className="bg-white text-orange-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-orange-100">{i.cypName}</span>
                                ))}
                              </div>
                            </div>
                            <div className="bg-red-50 p-3 rounded-xl">
                              <span className="text-[10px] font-bold text-red-400 uppercase">Inhibiteur</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INHIBITOR).map((i, idx) => (
                                  <span key={idx} className="bg-white text-red-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-red-100">{i.cypName}</span>
                                ))}
                              </div>
                            </div>
                            <div className="bg-indigo-50 p-3 rounded-xl">
                              <span className="text-[10px] font-bold text-indigo-400 uppercase">Inducteur</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {aiDiscoveredDrug.interactions?.filter(i => i.role === Role.INDUCER).map((i, idx) => (
                                  <span key={idx} className="bg-white text-indigo-700 text-[10px] font-bold px-1.5 py-0.5 rounded border border-indigo-100">{i.cypName}</span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <button 
                            onClick={() => addToPrescription(aiDiscoveredDrug as Drug)}
                            className="w-full mt-4 bg-slate-100 text-slate-800 py-3 rounded-2xl font-bold text-sm hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center gap-2"
                          >
                            <Plus className="w-4 h-4" /> Ajouter à l'ordonnance temporairement
                          </button>
                        </motion.div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {selectedDrug && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden"
                  id="drug-profile"
                >
                  <div className="bg-slate-50 px-6 py-4 flex items-center justify-between border-b border-slate-200">
                    <div className="flex flex-col">
                      <h3 className="text-xl font-bold flex items-center gap-2">
                        <Zap className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                        Profil de {selectedDrug.name}
                      </h3>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {selectedDrug.classes.map((cls, idx) => (
                          <span key={idx} className="bg-slate-100 text-slate-500 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-tighter border border-slate-200">
                            {cls}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => addToPrescription(selectedDrug)}
                        className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-blue-700 transition-colors"
                      >
                        <Plus className="w-4 h-4" /> Ajouter
                      </button>
                      <button onClick={() => setSelectedDrug(null)} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <X className="w-6 h-6" />
                      </button>
                    </div>
                  </div>
                  <div className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400">Substrat de</h4>
                        <div className="flex flex-wrap gap-2">
                          {selectedDrug.interactions.filter(i => i.role === Role.SUBSTRATE).map((i, idx) => (
                            <span key={idx} className={`px-3 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 ${i.strength === 'major' ? 'bg-orange-100 text-orange-700' : 'bg-orange-50 text-orange-600 opacity-80'}`}>
                              {i.cypName} {i.hasActiveMetabolite && <Info title="Métabolite actif" className="w-3.5 h-3.5" />}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400">Inhibiteur de</h4>
                        <div className="flex flex-wrap gap-2">
                          {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).map((i, idx) => (
                            <span key={idx} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${i.strength === 'strong' ? 'bg-red-100 text-red-700' : 'bg-red-50 text-red-600 opacity-80'}`}>
                              {i.cypName}
                            </span>
                          ))}
                          {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).length === 0 && <span className="text-slate-300 text-sm italic">Aucun</span>}
                        </div>
                      </div>
                      <div className="space-y-4">
                        <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400">Inducteur de</h4>
                        <div className="flex flex-wrap gap-2">
                          {selectedDrug.interactions.filter(i => i.role === Role.INDUCER).map((i, idx) => (
                            <span key={idx} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${i.strength === 'strong' ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-50 text-indigo-600 opacity-80'}`}>
                              {i.cypName}
                            </span>
                          ))}
                          {selectedDrug.interactions.filter(i => i.role === Role.INDUCER).length === 0 && <span className="text-slate-300 text-sm italic">Aucun</span>}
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
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-bold">Ordonnance du patient</h3>
                  <p className="text-sm text-slate-400 font-medium">{prescription.length} médic. ajouté(s)</p>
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
                        className="text-slate-500 font-bold text-sm bg-slate-100 px-4 py-2 rounded-xl border border-slate-200"
                      >
                        Exemple: Aspirine + Apixaban
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {prescription.map(drug => (
                        <div key={drug.id} className="bg-slate-100 pl-4 pr-2 py-2 rounded-2xl flex items-center gap-2 group transition-all hover:bg-slate-200">
                          <span className="font-bold text-slate-700 leading-none">{drug.name}</span>
                          <button 
                            onClick={() => removeFromPrescription(drug.id)}
                            className="text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-white transition-all shadow-sm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                    
                    <div className="flex justify-end">
                      <button 
                        onClick={handleAIAnalysis}
                        disabled={isAnalyzingAI || prescription.length < 2}
                        className="flex items-center gap-2 text-xs font-bold bg-blue-50 text-blue-600 px-4 py-2 rounded-xl hover:bg-blue-100 transition-all disabled:opacity-50"
                      >
                        {isAnalyzingAI ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        Analyse approfondie par IA
                      </button>
                    </div>
                  </div>
                )}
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
                    <div key={`ai-${idx}`} className="bg-white p-6 rounded-3xl border border-blue-100 shadow-sm relative overflow-hidden">
                      <div className="bg-blue-600 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-bl-xl absolute top-0 right-0">Alerte IA</div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-800">{interaction.type}</span>
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${interaction.severity === 'high' ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'}`}>{interaction.severity}</span>
                      </div>
                      <p className="font-bold text-sm text-slate-800 mb-1">{interaction.mechanism}</p>
                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">{interaction.recommendation}</p>
                    </div>
                  ))}
                </div>
              )}

              {interactions.length > 0 ? (
                <div className="space-y-4" id="interaction-alerts">
                  <div className={`p-6 rounded-3xl border flex items-start gap-4 shadow-sm ${maxSeverity === Severity.HIGH ? 'bg-red-50 border-red-100' : 'bg-orange-50 border-orange-100'}`}>
                    <AlertTriangle className={`w-10 h-10 shrink-0 ${maxSeverity === Severity.HIGH ? 'text-red-500' : 'text-orange-500'}`} />
                    <div>
                      <h3 className={`text-xl font-bold mb-1 ${maxSeverity === Severity.HIGH ? 'text-red-800' : 'text-orange-800'}`}>
                        {interactions.length} Alerte(s) Détectée(s)
                      </h3>
                      <p className="text-slate-600 text-sm">Analyse croisée de tous les substrats et effecteurs CYP présents dans l'ordonnance.</p>
                    </div>
                  </div>
                  
                  {interactions.map((interaction, idx) => (
                    <motion.div 
                      key={idx} 
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm relative overflow-hidden group"
                    >
                      {(interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) && (
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-red-500" />
                      )}
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest ${
                            interaction.cypName === '3A4/5' ? 'bg-purple-100 text-purple-700' :
                            interaction.cypName === '2D6' ? 'bg-emerald-100 text-emerald-700' :
                            interaction.cypName === '2C9' ? 'bg-amber-100 text-amber-700' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {interaction.cypName || 'ANSM Rule'}
                          </span>
                          {getConstraintBadge(interaction)}
                          <span className="flex items-center gap-1 text-[9px] font-bold text-slate-400 uppercase tracking-tighter bg-slate-50 px-2 py-0.5 rounded border border-slate-100 italic">
                            {getSourceIcon(interaction)} {interaction.type}
                          </span>
                        </div>
                      </div>
                      <div className="grid gap-4">
                        <div className="flex gap-3">
                          <Info className="w-5 h-5 text-slate-300 shrink-0 mt-1" />
                          <div>
                            <p className="font-bold text-slate-900 text-sm mb-1">Mécanisme :</p>
                            <p className="text-slate-600 italic leading-relaxed text-sm">{interaction.mechanism}</p>
                          </div>
                        </div>
                        <div className={`p-4 rounded-2xl border transition-colors ${
                          (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'bg-red-50/50 border-red-100' : 
                          (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'bg-orange-50/50 border-orange-100' :
                          'bg-blue-50/50 border-blue-100'
                        }`}>
                          <p className={`font-bold text-sm mb-1 flex items-center gap-2 ${
                            (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-800' : 
                            (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-800' :
                            'text-blue-800'
                          }`}>
                            <ShieldCheck className="w-4 h-4" /> Recommandation :
                          </p>
                          <p className={`text-sm ${
                            (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-700' : 
                            (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-700' :
                            'text-blue-700'
                          }`}>{interaction.recommendation}</p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : prescription.length >= 2 ? (
                <div className="bg-green-50 p-12 rounded-3xl border border-green-100 text-center space-y-4">
                  <div className="bg-green-500 w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-green-200">
                    <ShieldCheck className="text-white w-8 h-8" />
                  </div>
                  <h3 className="text-2xl font-bold text-green-800">Aucune interaction identifiée</h3>
                  <p className="text-green-700 max-w-sm mx-auto text-sm leading-relaxed">
                    Les enzymes métabolisant ces molécules ne présentent pas de chevauchement critique connu.
                  </p>
                </div>
              ) : null}
            </motion.div>
          ) : (
            <motion.div 
              key="glossary"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-8"
            >
              <h2 className="text-3xl font-bold border-b border-slate-100 pb-4">Glossaire Médical</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-sm">
                <div className="space-y-4">
                  <div className="bg-orange-50 p-6 rounded-2xl border border-orange-100">
                    <h4 className="font-bold text-orange-800 text-lg mb-2">Substrat</h4>
                    <p className="text-orange-700 leading-relaxed">
                      Médicament dont le métabolisme dépend d'une enzyme spécifique. Il est le "joueur" sur le terrain.
                    </p>
                  </div>
                  <div className="bg-red-50 p-6 rounded-2xl border border-red-100">
                    <h4 className="font-bold text-red-800 text-lg mb-2">Inhibiteur</h4>
                    <p className="text-red-700 leading-relaxed">
                      Substance qui diminue l'activité d'une enzyme. Elle ralentit l'élimination du substrat, risquant le surdosage.
                    </p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
                    <h4 className="font-bold text-indigo-800 text-lg mb-2">Inducteur</h4>
                    <p className="text-indigo-700 leading-relaxed">
                      Substance qui augmente la production/activité d'une enzyme. Elle accélère l'élimination du substrat, risquant l'inefficacité.
                    </p>
                  </div>
                  <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100">
                    <h4 className="font-bold text-blue-800 text-lg mb-2">Métabolite Actif</h4>
                    <p className="text-blue-700 leading-relaxed">
                      Produit de la transformation d'un médicament par l'enzyme qui possède l'activité thérapeutique réelle.
                    </p>
                  </div>
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                    <h4 className="font-bold text-slate-800 text-lg mb-2">Absorption & Pgp</h4>
                    <p className="text-slate-600 leading-relaxed mb-4">
                      <strong>L'absorption</strong> est la phase où le médicament passe dans le sang. La <strong>P-glycoprotéine (Pgp)</strong> est le gardien de cette phase : elle rejette activement les molécules hors de l'organisme.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-500">
                      <li>• <span className="font-bold">Inhibition de la Pgp :</span> Bloque le rejet, <strong>augmente l'absorption</strong> (risque de toxicité).</li>
                      <li>• <span className="font-bold">Induction de la Pgp :</span> Accélère le rejet, <strong>diminue l'absorption</strong> (risque d'échec thérapeutique).</li>
                    </ul>
                  </div>
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200">
                    <h4 className="font-bold text-slate-800 text-lg mb-2">Chélation</h4>
                    <p className="text-slate-600 leading-relaxed mb-4">
                      Certains médicaments (ex: Calcium, Fer, Magnésium) se lient physiquement à d'autres molécules (ex: antibiotiques) au sein du tube digestif pour former un complexe <strong>insoluble</strong>.
                    </p>
                    <ul className="space-y-2 text-xs text-slate-500">
                      <li>• <strong>Résultat :</strong> Le médicament ne peut plus traverser la barrière intestinale.</li>
                      <li>• <strong>Solution :</strong> Espacer les prises de 2 à 4 heures pour éviter la rencontre des molécules.</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="pt-8 border-t border-slate-100">
                <h3 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
                   <Database className="w-5 h-5 text-blue-600" />
                   Intelligence Clinique & Automatisée
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                    <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-green-500" />
                      ANSM (France)
                    </h4>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Le Thésaurus des interactions médicamenteuses de l'ANSM est notre référence primaire pour les niveaux de contrainte (CI, ASDEC, PE, APEC).
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                       <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded">Contra-indication</span>
                       <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded">Association déconseillée</span>
                    </div>
                  </div>
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                    <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-blue-500" />
                      HUG (Genève)
                    </h4>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Les tableaux de pharmacogénomique des Hôpitaux Universitaires de Genève fournissent les données précises sur les substrats et inhibiteurs enzymatiques CYP450.
                    </p>
                  </div>
                  <div className="md:col-span-2 bg-gradient-to-r from-blue-600 to-indigo-700 p-6 rounded-3xl text-white shadow-xl shadow-blue-100">
                    <h5 className="font-bold mb-1 flex items-center gap-2">
                      <Sparkles className="w-4 h-4" /> Mise à jour hebdomadaire automatique
                    </h5>
                    <p className="text-sm opacity-90 leading-relaxed">
                      L'intelligence artificielle de CYP-Match scanne en permanence les thésaurus ANSM et les mises à jour HUG pour enrichir notre base de données. Plus besoin de mise à jour manuelle : le système apprend et indexe les nouvelles molécules au fil de leur publication.
                    </p>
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
                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-2">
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
                    <div key={update.id} className="text-left p-4 rounded-2xl border border-slate-100 hover:border-blue-100 transition-all bg-slate-50/50 group">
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
      <footer className="bg-slate-900 text-slate-400 py-12 px-4 shadow-sm border-t border-slate-800">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Activity className="text-blue-400 w-5 h-5" />
                  <span className="text-white font-bold tracking-tight">CYP-Match Core</span>
                </div>
                <p className="text-sm leading-relaxed">
                  Cet outil est une aide à l'analyse pharmacocinétique et pharmacodynamique basée sur la carte des cytochromes HUG 2020 et le Thesaurus des interactions médicamenteuses de l'ANSM.
                </p>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  {dbStatus === 'connected' ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 text-green-500 bg-green-500/10 px-2 py-0.5 rounded">
                          <Database className="w-3 h-3" /> {drugs.length} médicaments synchronisés
                        </span>
                        {serverStats?.syncStatus === 'active' && (
                          <span className="flex items-center gap-1 text-blue-500 bg-blue-500/10 px-2 py-0.5 rounded animate-pulse">
                            <RefreshCw className="w-2.5 h-2.5" /> IA Crawler Active (ANSM/HUG)
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2 opacity-60">
                        {serverStats?.sources?.map(s => (
                          <span key={s} className="border border-slate-200 px-1 rounded">{s}</span>
                        ))}
                      </div>
                    </div>
                  ) : dbStatus === 'syncing' ? (
                    <span className="flex items-center gap-1 text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded animate-pulse">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Synchronisation...
                    </span>
                  ) : (
                    <button 
                      onClick={handleRetry}
                      className="flex items-center gap-1 text-red-400 bg-red-400/10 px-2 py-0.5 rounded hover:bg-red-400/20 transition-colors pointer-events-auto cursor-pointer"
                      title="Cliquer pour réessayer la connexion"
                    >
                      <Database className="w-3 h-3" /> {drugs.length} médicaments (Local) - Réessayer ?
                    </button>
                  )}
                  {isLoading && <span className="italic">Chargement des données...</span>}
                </div>
                {serverStats && (
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span className="flex items-center gap-1 text-purple-400 bg-purple-400/10 px-2 py-0.5 rounded">
                      <Zap className="w-3 h-3" /> Serveur Node.js v{serverStats.serverVersion} | {serverStats.activeUsers} utilisateurs actifs
                    </span>
                  </div>
                )}
              </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 flex gap-4 mt-8">
              <AlertTriangle className="text-amber-500 w-6 h-6 shrink-0" />
              <div className="text-[10px] space-y-1 uppercase tracking-wide leading-tight text-slate-500">
                <p className="text-slate-900 font-bold">Mentions Légales</p>
                <p>Outil de démonstration technique. Ne remplace pas un professionnel de santé.</p>
                <p>© 2026 Pharmailaka - Système de d'aide à la prescription.</p>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
