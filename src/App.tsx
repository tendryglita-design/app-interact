import { useState, useMemo, useEffect } from 'react';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { Search, Info, AlertTriangle, AlertOctagon, ShieldCheck, Zap, Activity, ChevronRight, X, FlaskConical, Plus, Trash2, BookOpen, Database, RefreshCw, Sparkles, User as UserIcon, LogOut, Check, Download, Share2, Copy, Bell, History, ArrowUpRight, Microscope, Smartphone, Star, Camera, FileText, Pill, LayoutGrid, FileDown, Printer, Settings, ArrowDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import Fuse from 'fuse.js';
import { MOCK_DRUGS } from './data/mockDrugs';
import { ANSM_RULES } from './data/ansmRules';
import { Drug, InteractionResult, Severity, Role, ConstraintLevel, CytoType, Strength } from './types';
import { analyzeInteractions, deduplicateRules } from './services/cypEngine';
import { fetchDrugs, fetchRules, seedDatabase, saveDrug, saveRule } from './services/dbService';
import { testFirestoreConnection, auth } from './lib/firebase';
import { analyzeInteractionsWithAI, extractDrugsFromImage, discoverDrugProfile, askAiPharmacist, checkAiAvailability } from './services/geminiService';

export default function App() {
  const [activeTab, setActiveTab] = useState<'search' | 'glossary' | 'interactions' | 'tools'>('search');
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

  // Admin Database Workspace States
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [adminDrugName, setAdminDrugName] = useState('');
  const [adminDrugClasses, setAdminDrugClasses] = useState('');
  const [adminDrugInteractions, setAdminDrugInteractions] = useState<{ cypName: CytoType; role: Role; strength: Strength }[]>([]);
  const [currentCypName, setCurrentCypName] = useState<CytoType>(CytoType.CYP3A4_5);
  const [currentRole, setCurrentRole] = useState<Role>(Role.SUBSTRATE);
  const [currentStrength, setCurrentStrength] = useState<Strength>(Strength.MAJOR);
  const [adminDrugMessage, setAdminDrugMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const [adminRuleTargetA, setAdminRuleTargetA] = useState('');
  const [adminRuleTargetB, setAdminRuleTargetB] = useState('');
  const [adminRuleLevel, setAdminRuleLevel] = useState<ConstraintLevel>(ConstraintLevel.CI);
  const [adminRuleType, setAdminRuleType] = useState<'pharmacocinétique' | 'pharmacodynamique'>('pharmacocinétique');
  const [adminRuleMech, setAdminRuleMech] = useState('');
  const [adminRuleRec, setAdminRuleRec] = useState('');
  const [adminRuleMessage, setAdminRuleMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // AI Analysis States
  const [aiInteractions, setAiInteractions] = useState<InteractionResult[]>([]);
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [showUpdates, setShowUpdates] = useState(false);
  const [expandedRule, setExpandedRule] = useState<number | null>(null);
  const [favorites, setFavorites] = useState<string[]>(JSON.parse(localStorage.getItem('app_favorites') || '[]'));
  const [isScanning, setIsScanning] = useState(false);
  const [searchFilter, setSearchFilter] = useState<'all' | 'drug' | 'category'>('all');
  const [displayLimit, setDisplayLimit] = useState(50);
  
  // Renal Clearance & OCR States
  const [cgAge, setCgAge] = useState<string>('65');
  const [cgWeight, setCgWeight] = useState<string>('70');
  const [cgCreatinine, setCgCreatinine] = useState<string>('95'); // in umol/L by default
  const [cgGender, setCgGender] = useState<'male' | 'female'>('male');
  const [extractedMolecules, setExtractedMolecules] = useState<string[]>([]);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  
  // Feedback Toast & Highlight states for adding molecules
  const [addedToast, setAddedToast] = useState<{ name: string; id: string; action: 'added' | 'already' } | null>(null);
  const [highlightPrescription, setHighlightPrescription] = useState(false);
  
  const cgClearance = useMemo(() => {
    const age = parseFloat(cgAge);
    const weight = parseFloat(cgWeight);
    const creatinine = parseFloat(cgCreatinine);
    if (isNaN(age) || isNaN(weight) || isNaN(creatinine) || creatinine <= 0) return null;
    const multiplier = cgGender === 'male' ? 1.23 : 1.04;
    return Math.round(((140 - age) * weight * multiplier / creatinine) * 10) / 10;
  }, [cgAge, cgWeight, cgCreatinine, cgGender]);
  
  useEffect(() => {
    setIsNative(Capacitor.isNativePlatform());
  }, []);

  // Back button event listener for mobile devices to prevent exiting immediately unless on search view
  useEffect(() => {
    if (!isNative) return;

    let backButtonListener: any = null;

    const registerBackButton = async () => {
      backButtonListener = await CapApp.addListener('backButton', () => {
        if (isAdminPanelOpen) {
          setIsAdminPanelOpen(false);
        } else if (selectedDrug) {
          setSelectedDrug(null);
        } else if (showUpdates) {
          setShowUpdates(false);
        } else if (showInstallGuide) {
          setShowInstallGuide(false);
        } else if (isScanning) {
          setIsScanning(false);
        } else if (activeTab !== 'search') {
          setActiveTab('search');
        } else {
          CapApp.exitApp();
        }
      });
    };

    registerBackButton();

    return () => {
      if (backButtonListener) {
        backButtonListener.remove();
      }
    };
  }, [isNative, isAdminPanelOpen, selectedDrug, showUpdates, showInstallGuide, isScanning, activeTab]);

  useEffect(() => {
    localStorage.setItem('app_favorites', JSON.stringify(favorites));
  }, [favorites]);

  const toggleFavorite = (drugName: string) => {
    setFavorites(prev => 
      prev.includes(drugName) 
        ? prev.filter(name => name !== drugName) 
        : [...prev, drugName]
    );
  };
  const [hasNewUpdates, setHasNewUpdates] = useState(false);
  const [updates] = useState([
    { id: 1, date: '18 Mai 2026', title: 'Database v55.0 LEGACY PRO', desc: 'RÉFÉRENTIEL OPTIMISÉ : 1220 molécules et 1220 règles validées. Réorganisation majeure des Diurétiques, Bêta-bloquants et Cardiologies spécialisées.', type: 'clinical' },
    { id: 2, date: '18 Mai 2026', title: 'Database v50.0 LEGACY', desc: 'MILESTONE HISTORIQUE : 1200 molécules et 1200 règles validées. Référentiel complet incluant Neurologie experte (Migraine, SEP, Epilepsie) et nouvelles Dermatologies.', type: 'clinical' },
    { id: 3, date: '18 Mai 2026', title: 'Database v45.0 WORLD CLASS', desc: 'RÉFÉRENTIEL EXPERT : 1150 molécules et 1170 règles de sécurité. Focus majeur sur l\'Oncologie ciblée (TIKI, CDK4/6), l\'Ophtalmologie et les maladies métaboliques rares.', type: 'clinical' }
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
      title: 'Expert Interactions',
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
        setRules(deduplicateRules(ANSM_RULES));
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
      
      // Sanitization: Remove "inexistant" or faulty entries immediately
      const cleanDrugs = cloudDrugs.filter(d => d.name && !d.name.toLowerCase().includes('inexistant'));
      const cleanRules = (cloudRules as any[]).filter(r => 
        r.targetA && r.targetB && 
        !r.targetA.toLowerCase().includes('inexistant') && 
        !r.targetB.toLowerCase().includes('inexistant')
      ).map(r => ({
        ...r,
        tA: r.targetA.toUpperCase().trim(),
        tB: r.targetB.toUpperCase().trim()
      }));

      setDrugs(cleanDrugs);
      setRules(deduplicateRules(cleanRules));
      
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

  // AI Assistant Chat & Discovery States
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [isAiQuestionLoading, setIsAiQuestionLoading] = useState(false);
  const [isAiDiscovering, setIsAiDiscovering] = useState(false);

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

  const handleAskAi = async (q?: string) => {
    const questionToAsk = q || aiQuestion;
    if (!questionToAsk.trim() || isAiQuestionLoading) return;
    if (q) setAiQuestion(q);
    setIsAiQuestionLoading(true);
    setAiAnswer('');
    try {
      const ans = await askAiPharmacist(questionToAsk, prescription);
      setAiAnswer(ans);
    } catch (err: any) {
      setAiAnswer(`Désolé, une erreur s'est produite lors de la consultation de l'IA : ${err.message || "Problème réseau"}`);
    } finally {
      setIsAiQuestionLoading(false);
    }
  };

  const handleDiscoverDrugWithAi = async (drugName: string) => {
    if (!drugName || isAiDiscovering) return;
    setIsAiDiscovering(true);
    try {
      const discovered = await discoverDrugProfile(drugName);
      if (discovered && discovered.name) {
        const fullDrug: Drug = {
          id: discovered.id || drugName.toLowerCase().replace(/\s+/g, '_'),
          name: discovered.name,
          classes: discovered.classes || ["Classe IA"],
          interactions: (discovered.interactions || []).map((i: any) => ({
            cypName: i.cypName as CytoType,
            role: i.role as Role,
            strength: i.strength as Strength,
            hasActiveMetabolite: i.hasActiveMetabolite
          }))
        };
        setSelectedDrug(fullDrug);
        setDrugs(prev => {
          if (prev.some(d => d.name.toLowerCase() === fullDrug.name.toLowerCase())) return prev;
          return [...prev, fullDrug];
        });
      }
    } catch (err: any) {
      alert(`Erreur d'analyse IA pour "${drugName}" : ${err.message || 'Impossible de charger la molécule'}`);
    } finally {
      setIsAiDiscovering(false);
    }
  };

  // Comprehensive drug list including unique substances from rules
  // Optimisation de la performance : On calcule la liste globale une seule fois ou quand les data changent
  const allSearchableEntities = useMemo(() => {
    const namesMap = new Map<string, { formatted: string, type: 'drug' | 'category' }>();
    const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    
    // 1. Add real drugs first (molecules)
    drugs.forEach(d => {
      if (d.name && !d.name.toLowerCase().includes('inexistant')) {
        const key = normalize(d.name);
        namesMap.set(key, { formatted: d.name, type: 'drug' });
      }
    });

    // 2. Add targets from rules (categories or substances not in primary list)
    rules.forEach(r => {
      [r.targetA, r.targetB].forEach(name => {
        if (!name || name.toLowerCase().includes('inexistant')) return;
        const key = normalize(name);
        
        // Priority to 'drug' if already there (even if name variant)
        if (namesMap.has(key)) return;

        namesMap.set(key, { 
          formatted: name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(), 
          type: 'category' 
        });
      });
    });

    const drugsMap = new Map<string, Drug>();
    drugs.forEach(d => drugsMap.set(normalize(d.name), d));
    
    return Array.from(namesMap.entries())
      .map(([key, info]) => {
        const existing = drugsMap.get(key);
        const normalized = info.formatted.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

        if (existing) {
          const normalizedClasses = existing.classes.map(c => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
          return {
            id: existing.id,
            name: existing.name,
            classes: existing.classes,
            interactions: existing.interactions,
            normalizedName: normalized,
            normalizedClasses: normalizedClasses,
            entityType: 'drug' as const
          };
        }
        
        return {
          id: `gen-${key.replace(/\s+/g, '-')}`,
          name: info.formatted,
          normalizedName: normalized,
          classes: [],
          interactions: [],
          entityType: 'category' as const
        };
      });
  }, [drugs, rules]);

  // Debounce search query for expensive Fuse operations
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(searchQuery);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fuse = useMemo(() => new Fuse(allSearchableEntities, {
    keys: [
      { name: 'name', weight: 1.0 },
      { name: 'normalizedName', weight: 0.8 },
      { name: 'classes', weight: 0.7 },
      { name: 'normalizedClasses', weight: 0.6 }
    ],
    threshold: 0.35, 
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
    // 2. Real drugs (molecules) slightly preferred if scores are identical
    return results.sort((a, b) => {
      const scoreA = a.score || 0;
      const scoreB = b.score || 0;
      if (Math.abs(scoreA - scoreB) < 0.05) {
        const typeA = (a.item as any).entityType;
        const typeB = (b.item as any).entityType;
        if (typeA === 'drug' && typeB !== 'drug') return -1;
        if (typeB === 'drug' && typeA !== 'drug') return 1;
      }
      return scoreA - scoreB;
    }).map(r => r.item).slice(0, 25);
  }, [debouncedSearchQuery, fuse]);

  /* AI Discovery and Analysis - Disabled as requested */
  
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
    const baseInteractions = analyzeInteractions(prescription, rules);
    
    if (cgClearance !== null) {
      const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
      
      prescription.forEach(drug => {
        const dName = normalize(drug.name);
        const dClasses = drug.classes.map(c => normalize(c));
        
        if (dName.includes("METFORMINE")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Clairance rénale sévère (${cgClearance} mL/min). Risque majeur d'acidose lactique grave par accumulation de metformine.`,
              recommendation: "L'administration de metformine est contre-indiquée en dessous de 30 mL/min de clairance. Arrêter et substituer immédiatement.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 45) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale modérée à sévère (ClCr ${cgClearance} mL/min). Risque accru d'acidose lactique par accumulation de metformine.`,
              recommendation: "Réduire la posologie de metformine de 50%. Ne pas dépasser une dose totale de 1000 mg/jour. Surveiller étroitement la fonction rénale.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 60) {
            baseInteractions.push({
              severity: Severity.MODERATE,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale légère à modérée (ClCr ${cgClearance} mL/min). Début de baisse de l'épuration rénale de la metformine.`,
              recommendation: "Adapter la posologie selon le RCP (dose maximale recommandée de 1500 mg/jour). Contrôler la créatininémie au moins une fois par an.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }
        
        if (dName.includes("DABIGATRAN")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Le dabigatran étant éliminé à 80% par voie rénale, sa clairance effondrée entraîne un surdosage majeur et un risque hémorragique vital.`,
              recommendation: "Contre-indication absolue du dabigatran. Substituer immédiatement par une autre alternative thérapeutique (HBPM à dose adaptée ou AVK sous contrôle de l'INR).",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 50) {
            baseInteractions.push({
              severity: Severity.MODERATE,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale modérée (ClCr ${cgClearance} mL/min). Accumulation significative et diminution de l'épuration du dabigatran.`,
              recommendation: "Réduire impérativement la dose à 110 mg deux fois par jour (au lieu de 150 mg deux fois par jour).",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dName.includes("APIXABAN") || dName.includes("RIVAROXABAN")) {
          if (cgClearance < 15) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale terminale (ClCr ${cgClearance} mL/min). Bioaccumulation extrêmement élevée d'anticoagulant oral direct (AOD) exposant à des hémorragies sévères.`,
              recommendation: "Contre-indication formelle des AOD à ce stade. Utiliser une autre méthode anticoagulante et contrôler cliniquement.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Augmentation notable des concentrations plasmatiques de l'anticoagulant oral.`,
              recommendation: "Réduire obligatoirement la posologie. Pour l'Apixaban: passer à 2.5 mg deux fois par jour (si un autre critère tel que l'âge >= 80 ans ou poids <= 60 kg est présent). Pour le Rivaroxaban: réduire à 15 mg une fois par jour (au lieu de 20 mg).",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dName.includes("COLCHICINE")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Risque de toxicité systémique cumulative mortelle (neuromyopathie, aplasie médullaire) par surdosage en colchicine.`,
              recommendation: "Contre-indication relative ou absolue. Si l'administration est indispensable, diminuer drastiquement les posologies (ex: 0.5 mg par jour ou tous les 2 jours) et proscrire absolument toute autre molécule inhibitrice du CYP3A4 ou de la Pgp.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 60) {
            baseInteractions.push({
              severity: Severity.MODERATE,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale modérée (ClCr ${cgClearance} mL/min). L'élimination rénale de la colchicine est diminuée, augmentant sa demi-vie d'élimination.`,
              recommendation: "Réduire les doses maximales autorisées (ex: ne pas dépasser 0.5 mg à 1 mg par jour) et espacer les prises. Surveiller l'apparition de diarrhées, signes avant-coureurs de surdosage.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dName.includes("SPIRONOLACTONE")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Accumulation d'un diurétique épargneur de potassium, entraînant de graves troubles du rythme cardiaque par hyperkaliémie sévère et soudaine.`,
              recommendation: "Contre-indication formelle. Arrêt complet et dosage d'urgence du potassium sérique (kaliémie).",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dName.includes("LITHIUM")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Le lithium est exclusivement filtré par les glomérules, menant à une intoxication rapide par surdosage aigu (troubles neurologiques graves, coma).`,
              recommendation: "Contre-indiqué ou réduction drastique de dosage sous contrôle rigoureux de la lithémie quotidiennement. Substitution recommandée.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 60) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale modérée (ClCr ${cgClearance} mL/min). Diminution de l'épuration glomérulaire du lithium augmentant le risque d'intoxication chronique.`,
              recommendation: "Mesurer la lithémie fréquemment. Ajuster précisément la dose pour maintenir un taux plasmatique efficace mais sûr. Assurer un apport hydrosodé régulier.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dName.includes("ENOXAPARINE")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). Risque élevé d'accumulation de cette héparine de bas poids moléculaire (HBPM) à dose curative, menant à des accidents hémorragiques majeurs.`,
              recommendation: "Dans le cadre d'un traitement curatif, réduire la dose de 25% ou préférer le relais par une héparine non fractionnée (HNF) monitorée par TCA/héparinémie. Contrôler régulièrement l'activité anti-Xa.",
              type: 'pharmacocinétique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }

        if (dClasses.includes("AINS") || dName.includes("ASPIRINE") || dName.includes("IBUPROFENE")) {
          if (cgClearance < 30) {
            baseInteractions.push({
              severity: Severity.HIGH,
              constraintLevel: ConstraintLevel.CI,
              mechanism: `Insuffisance rénale sévère (ClCr ${cgClearance} mL/min). L'inhibition des prostaglandines rénales vasodilatatrices par un anti-inflammatoire non stéroïdien (AINS) provoque une vasoconstriction de l'artériole afférente glomérulaire, précipitant une insuffisance rénale aiguë et une rétention hydrosodée.`,
              recommendation: "Contre-indication formelle. Remplacer impérativement par des antalgiques non néphrotoxiques comme le paracétamol.",
              type: 'pharmacodynamique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          } else if (cgClearance < 60) {
            baseInteractions.push({
              severity: Severity.MODERATE,
              constraintLevel: ConstraintLevel.ASDEC,
              mechanism: `Insuffisance rénale modérée (ClCr ${cgClearance} mL/min). Risque élevé de néphrotoxicité aiguë et de majoration d'une hypertension ou d'insuffisance cardiaque.`,
              recommendation: "Éviter l'utilisation prolongée d'AINS. Si indispensable, restreindre la durée au strict minimum et surveiller étroitement la créatininémie et la kaliémie.",
              type: 'pharmacodynamique',
              involvedDrugs: [drug.name],
              cypName: 'Clairance Rénale'
            } as any);
          }
        }
      });
    }

    return baseInteractions;
  }, [prescription, rules, cgClearance]);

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

  const [severityFilter, setSeverityFilter] = useState<'all' | 'severe' | 'moderate' | 'apec'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pharmacocinétique' | 'pharmacodynamique'>('all');
  const [showEnzymes, setShowEnzymes] = useState(true);
  const [copiedReport, setCopiedReport] = useState(false);

  const enzymeOccupancy = useMemo(() => {
    const map: Record<string, { substrates: string[], inhibitors: string[], inducers: string[] }> = {
      '1A2': { substrates: [], inhibitors: [], inducers: [] },
      '2B6': { substrates: [], inhibitors: [], inducers: [] },
      '2C8': { substrates: [], inhibitors: [], inducers: [] },
      '2C9': { substrates: [], inhibitors: [], inducers: [] },
      '2C19': { substrates: [], inhibitors: [], inducers: [] },
      '2D6': { substrates: [], inhibitors: [], inducers: [] },
      '2E1': { substrates: [], inhibitors: [], inducers: [] },
      '3A4/5': { substrates: [], inhibitors: [], inducers: [] },
      'Pgp': { substrates: [], inhibitors: [], inducers: [] },
    };

    prescription.forEach(drug => {
      drug.interactions?.forEach(inter => {
        const cylStr = String(inter.cypName);
        if (map[cylStr]) {
          if (inter.role === 'substrate') {
            map[cylStr].substrates.push(drug.name);
          } else if (inter.role === 'inhibitor') {
            map[cylStr].inhibitors.push(drug.name);
          } else if (inter.role === 'inducer') {
            map[cylStr].inducers.push(drug.name);
          }
        }
      });
    });

    return map;
  }, [prescription]);

  const hasAnyEnzymeUsage = useMemo(() => {
    return Object.values(enzymeOccupancy).some((usage: any) => usage.substrates.length > 0 || usage.inhibitors.length > 0 || usage.inducers.length > 0);
  }, [enzymeOccupancy]);

  const filteredInteractions = useMemo(() => {
    return interactions.filter(inter => {
      // Severity Filter
      if (severityFilter === 'severe') {
        const isSevere = inter.severity === Severity.HIGH || inter.constraintLevel === ConstraintLevel.CI || inter.constraintLevel === ConstraintLevel.ASDEC;
        if (!isSevere) return false;
      } else if (severityFilter === 'moderate') {
        const isMod = inter.severity === Severity.MODERATE || inter.constraintLevel === ConstraintLevel.PE;
        if (!isMod) return false;
      } else if (severityFilter === 'apec') {
        const isApec = inter.constraintLevel === ConstraintLevel.APEC;
        if (!isApec) return false;
      }

      // Type Filter
      if (typeFilter !== 'all' && inter.type !== typeFilter) {
        return false;
      }

      return true;
    });
  }, [interactions, severityFilter, typeFilter]);

  const handleCopyReport = () => {
    if (prescription.length === 0) return;
    
    let reportText = `==================================================\n`;
    reportText += `   COMPTE-RENDU COMPATIBILITÉ ORDONNANCE (ANSM)   \n`;
    reportText += `   Généré le : ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}   \n`;
    reportText += `==================================================\n\n`;
    
    reportText += `MOLÉCULES PRESCRITES (${prescription.length}) :\n`;
    prescription.forEach(d => {
      reportText += `- ${d.name} [Classe(s) : ${d.classes.join(', ')}]\n`;
    });
    reportText += `\n`;
    
    if (activeRedundancies.length > 0) {
      reportText += `DOUBLONS THÉRAPEUTIQUES DÉTECTÉS :\n`;
      activeRedundancies.forEach(([cls, list]) => {
        reportText += `⚠️ Classe [${cls}] : ${list.join(' + ')}\n`;
      });
      reportText += `\n`;
    }
    
    reportText += `ALERTES INTERACTIONS DETECTÉES (${interactions.length}) :\n`;
    if (interactions.length === 0) {
      reportText += `✅ Aucune interaction majeure signalée dans le référentiel.\n`;
    } else {
      interactions.forEach((inter, idx) => {
        reportText += `[Alerte #${idx + 1}] : ${inter.involvedDrugs?.join(' + ')} [Niveau : ${inter.constraintLevel || inter.severity}]\n`;
        reportText += `  - Type d'effet : ${inter.type || 'Inconnu'}\n`;
        if (inter.cypName) reportText += `  - Voie impliquée : ${inter.cypName}\n`;
        reportText += `  - Mécanisme : ${inter.mechanism}\n`;
        reportText += `  - Conseil patient : ${inter.recommendation}\n\n`;
      });
    }
    
    reportText += `--------------------------------------------------\n`;
    reportText += `L'absence d'alerte ne dispense pas d'une validation clinique par un pharmacien ou médecin référent.\n`;
    reportText += `==================================================\n`;
    
    navigator.clipboard.writeText(reportText).then(() => {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    }).catch(err => {
      console.error('Clipboard copy failed:', err);
    });
  };

  const handleDownloadReport = () => {
    if (prescription.length === 0) return;
    
    let reportText = `==================================================\n`;
    reportText += `   COMPTE-RENDU COMPATIBILITÉ ORDONNANCE (ANSM)   \n`;
    reportText += `   Généré le : ${new Date().toLocaleDateString('fr-FR')}   \n`;
    reportText += `==================================================\n\n`;
    
    reportText += `MOLÉCULES PRESCRITES (${prescription.length}) :\n`;
    prescription.forEach(d => {
      reportText += `- ${d.name} [Classe(s) : ${d.classes.join(', ')}]\n`;
    });
    reportText += `\n`;
    
    if (activeRedundancies.length > 0) {
      reportText += `DOUBLONS THÉRAPEUTIQUES DÉTECTÉS :\n`;
      activeRedundancies.forEach(([cls, list]) => {
        reportText += `⚠️ Classe [${cls}] : ${list.join(' + ')}\n`;
      });
      reportText += `\n`;
    }
    
    reportText += `ALERTES INTERACTIONS DETECTÉES (${interactions.length}) :\n`;
    if (interactions.length === 0) {
      reportText += `✅ Aucune interaction majeure signalée dans le référentiel.\n`;
    } else {
      interactions.forEach((inter, idx) => {
        reportText += `[Alerte #${idx + 1}] : ${inter.involvedDrugs?.join(' + ')} [Niveau : ${inter.constraintLevel || inter.severity}]\n`;
        reportText += `  - Type d'effet : ${inter.type || 'Inconnu'}\n`;
        if (inter.cypName) reportText += `  - Voie impliquée : ${inter.cypName}\n`;
        reportText += `  - Mécanisme : ${inter.mechanism}\n`;
        reportText += `  - Conseil patient : ${inter.recommendation}\n\n`;
      });
    }
    
    reportText += `--------------------------------------------------\n`;
    reportText += `L'absence d'alerte ne dispense pas d'une validation clinique par un pharmacien ou médecin référent.\n`;
    reportText += `==================================================\n`;

    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `compte_rendu_ordonnance_${new Date().toISOString().substring(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const maxSeverity = useMemo(() => {
    if (interactions.length === 0) return null;
    if (interactions.some(i => i.severity === Severity.HIGH || i.constraintLevel === ConstraintLevel.CI || i.constraintLevel === ConstraintLevel.ASDEC)) return Severity.HIGH;
    return Severity.MODERATE;
  }, [interactions]);

  const handlePrint = () => {
    window.print();
  };

  const handleImageUpload = (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsOcrLoading(true);
    setOcrError(null);
    setExtractedMolecules([]);
    
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = reader.result as string;
        const availableDrugNames = drugs.map(d => d.name);
        const extracted = await extractDrugsFromImage(base64, availableDrugNames);
        setExtractedMolecules(extracted || []);
      } catch (err: any) {
        setOcrError("Impossible d'extraire les molécules. Assurez-vous que l'image contient du texte lisible.");
        console.error("OCR error in upload:", err);
      } finally {
        setIsOcrLoading(false);
      }
    };
    reader.readAsDataURL(file);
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
        [ConstraintLevel.CI]: 'bg-red-600 text-white shadow-lg shadow-red-500/40 animate-pulse',
        [ConstraintLevel.ASDEC]: 'bg-orange-600 text-white shadow-lg shadow-orange-500/20',
        [ConstraintLevel.PE]: 'bg-amber-400 text-slate-900',
        [ConstraintLevel.APEC]: 'bg-blue-100 text-blue-800 font-bold'
      };
      return <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded shadow-sm flex items-center gap-1.5 ${colors[level]}`}>
        {(level === ConstraintLevel.CI || level === ConstraintLevel.ASDEC) && <AlertOctagon className="w-3 h-3" />}
        {level}
      </span>;
    }
    
    return (
      <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded border shadow-sm flex items-center gap-1.5 ${
        interaction.severity === Severity.HIGH ? 'border-red-200 bg-red-50 text-red-600' : 'border-orange-200 bg-orange-50 text-orange-600'
      }`}>
        {interaction.severity === Severity.HIGH && <AlertTriangle className="w-3 h-3" />}
        NIVEAU: {interaction.severity}
      </span>
    );
  };

  const scrollToPrescription = (closeSearchAndDrug = false) => {
    if (closeSearchAndDrug) {
      setSelectedDrug(null);
      setSearchQuery('');
    }
    setTimeout(() => {
      const el = document.getElementById('ordonnance-active');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);
  };

  const addToPrescription = (drug: Drug) => {
    const isAlreadyIn = prescription.some(d => d.id === drug.id || d.name.toLowerCase().trim() === drug.name.toLowerCase().trim());
    if (!isAlreadyIn) {
      setPrescription(prev => [...prev, drug]);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate([30, 40, 30]); } catch (e) {}
      }
      setAddedToast({ name: drug.name, id: drug.id, action: 'added' });
      setHighlightPrescription(true);
      setTimeout(() => setHighlightPrescription(false), 1500);
      setTimeout(() => setAddedToast(null), 3500);
    } else {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate(20); } catch (e) {}
      }
      setAddedToast({ name: drug.name, id: drug.id, action: 'already' });
      setTimeout(() => setAddedToast(null), 2500);
    }
  };

  const removeFromPrescription = (drugId: string) => {
    setPrescription(prescription.filter(d => d.id !== drugId));
  };

  return (
    <div className="h-full flex flex-col bg-transparent font-sans text-slate-800 transition-colors duration-300 relative overflow-hidden">
      {/* Toast Notification for Adding Molecule */}
      <AnimatePresence>
        {addedToast && (
          <motion.div 
            initial={{ opacity: 0, y: -30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] max-w-sm w-[90%] bg-slate-900/95 text-white backdrop-blur-xl px-4 py-3 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center justify-between gap-3 pointer-events-auto"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                addedToast.action === 'added' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
              }`}>
                {addedToast.action === 'added' ? <Check className="w-4 h-4 stroke-[3]" /> : <Info className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="font-black text-white text-xs truncate flex items-center gap-1.5">
                  <span>{addedToast.name}</span>
                  <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider ${
                    addedToast.action === 'added' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {addedToast.action === 'added' ? 'Ajoutée' : 'Déjà présente'}
                  </span>
                </p>
                <p className="text-[10px] text-slate-300 font-medium truncate">
                  {addedToast.action === 'added' ? 'Ajoutée à votre ordonnance active' : 'Molécule déjà dans votre ordonnance'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => {
                  setAddedToast(null);
                  scrollToPrescription(false);
                }}
                className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black px-2.5 py-1.5 rounded-xl transition-all shadow-sm shrink-0 flex items-center gap-1 active:scale-95"
                title="Accéder à l'ordonnance active"
              >
                <span>Voir</span>
                <ArrowDown className="w-3 h-3" />
              </button>
              <button 
                onClick={() => setAddedToast(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <motion.div 
          animate={{ 
            x: [0, 100, 0], 
            y: [0, -50, 0],
            scale: [1, 1.2, 1],
            rotate: [0, 90, 0] 
          }}
          transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
          className="absolute -top-24 -left-24 w-96 h-96 bg-blue-400/5 rounded-full blur-3xl"
        />
        <motion.div 
          animate={{ 
            x: [0, -80, 0], 
            y: [0, 120, 0],
            scale: [1, 1.3, 1],
            rotate: [0, -45, 0] 
          }}
          transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
          className="absolute top-1/2 -right-24 w-[30rem] h-[30rem] bg-indigo-400/5 rounded-full blur-3xl"
        />
        <motion.div 
          animate={{ 
            x: [0, 40, 0], 
            y: [0, -80, 0],
            scale: [1, 1.1, 1]
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
          className="absolute bottom-1/4 left-1/4 w-64 h-64 bg-emerald-400/5 rounded-full blur-3xl"
        />
      </div>

      {/* Background Watermark */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.02] flex items-center justify-center z-0">
        <motion.div 
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 2 }}
          transition={{ duration: 2, ease: "easeOut" }}
          className="rotate-12"
        >
          <ShieldCheck className="w-96 h-96 text-blue-900" />
        </motion.div>
      </div>
      
      {/* Offline Notice - Native App Feel */}
      {!isOnline && (
        <div className="bg-blue-600 px-4 py-1.5 flex items-center justify-center gap-2 text-white text-[9px] font-bold uppercase tracking-widest sticky top-0 z-50">
          <Database className="w-3 h-3 animate-pulse" /> 
          <span>HORS LIGNE — CONSULTATION DU CACHE LOCAL</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 scroll-container">
        <main className="max-w-5xl mx-auto p-4 sm:p-6 pb-40 sm:pb-44">
        <AnimatePresence mode="wait">
          {activeTab === 'search' ? (
            <motion.div 
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* TOP SECTION: Search & Molecule Lookup */}
              <section className="bg-slate-50/70 backdrop-blur-md rounded-3xl sm:rounded-[2.5rem] p-4 sm:p-8 text-center relative overflow-hidden border border-slate-200/60 shadow-sm transition-all">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(59,130,246,0.08),transparent_70%)] pointer-events-none" />
                <div className="relative z-10 max-w-xl mx-auto">
                  <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 tracking-tight text-slate-900 leading-tight">Expertise <span className="text-blue-600">Pharmaceutique</span></h2>
                  <p className="text-slate-500 text-[11px] sm:text-sm mb-4 sm:mb-6 font-medium">Référentiel certifié ANSM & HUG</p>
                  
                  <div className="relative group mx-auto">
                    <div className="absolute -inset-2 bg-gradient-to-r from-blue-600/10 to-indigo-600/10 rounded-[2rem] blur-xl opacity-0 group-focus-within:opacity-100 transition duration-500"></div>
                    <div className="relative">
                      <Search className="absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5 transition-colors group-focus-within:text-blue-600 pointer-events-none" />
                      <input 
                        type="text"
                        placeholder="Rechercher une molécule ou classe..."
                        className="w-full bg-[#f8fafc] border border-slate-200 text-slate-900 rounded-2xl sm:rounded-[1.5rem] py-3.5 sm:py-4 pl-11 sm:pl-14 pr-11 sm:pr-12 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all text-base font-bold shadow-sm placeholder:text-slate-400 placeholder:font-normal"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (selectedDrug) setSelectedDrug(null);
                        }}
                      />
                      {searchQuery && (
                        <button 
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition-all active:scale-90 touch-manipulation"
                          title="Effacer la recherche"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Suggestions Rapid Access */}
                  {!searchQuery && !selectedDrug && (
                    <div className="mt-3 sm:mt-4 flex flex-wrap justify-center gap-1.5 sm:gap-2">
                       <span className="w-full text-[9px] font-black uppercase tracking-widest text-slate-400 mb-0.5">Accès Rapide</span>
                       {drugSuggestions.map(drug => (
                         <button 
                          key={drug.id}
                          onClick={() => setSelectedDrug(drug)}
                          className="bg-[#f1f5f9] hover:bg-blue-50 text-slate-700 px-3 py-1.5 rounded-xl text-[10px] sm:text-[11px] font-black uppercase tracking-tight border border-slate-200/80 transition-all active:scale-95 touch-manipulation"
                         >
                           {drug.name}
                         </button>
                       ))}
                    </div>
                  )}
                </div>
              </section>

              {/* SEARCH RESULTS (Directly below Search Input) */}
              {searchQuery && !selectedDrug && (
                <div className="grid gap-6" id="search-results">
                  <div className="space-y-4">
                    {/* Search Header */}
                    <motion.div 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 mb-2"
                    >
                      <div className="flex items-center gap-2">
                         <Database className="w-4 h-4 text-blue-600" />
                         <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-600">Résultats de recherche</h4>
                      </div>
                      <div className="flex items-center gap-2">
                        {prescription.length > 0 && (
                          <button 
                            onClick={() => scrollToPrescription(false)}
                            className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95 shadow-sm"
                          >
                            <Activity className="w-3.5 h-3.5 text-blue-600" />
                            Voir l'ordonnance ({prescription.length})
                          </button>
                        )}
                        <button 
                          onClick={() => setSearchQuery('')}
                          className="bg-slate-100 hover:bg-slate-200/80 text-slate-600 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95"
                        >
                          <X className="w-3.5 h-3.5" /> Fermer la recherche
                        </button>
                      </div>
                    </motion.div>

                    {filteredDrugs.length > 0 ? (
                      <motion.div 
                        initial="hidden"
                        animate="visible"
                        variants={{
                          visible: { transition: { staggerChildren: 0.05 } }
                        }}
                        className="space-y-6"
                      >
                        {(() => {
                          const groups: Map<string, any[]> = new Map();
                          const categoriesMatched = new Set<string>();

                          const queryNormalized = searchQuery.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

                          filteredDrugs.forEach(item => {
                            if (item.entityType === 'category') {
                              categoriesMatched.add(item.name);
                              if (!groups.has(item.name)) groups.set(item.name, []);
                            } else {
                              let groupLabel = item.classes.find(c => 
                                c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().includes(queryNormalized)
                              ) || item.classes[0] || 'Autres Molécules';
                              
                              if (!groups.has(groupLabel)) groups.set(groupLabel, []);
                              groups.get(groupLabel)!.push(item);
                            }
                          });

                          return Array.from(groups.entries()).map(([className, molecules]) => (
                            <div key={className} className="space-y-2">
                              <div className="flex items-center gap-3 px-2 mb-3">
                                <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-slate-200 to-transparent" />
                                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-blue-500 whitespace-nowrap bg-blue-50/50 px-3 py-1 rounded-full border border-blue-100/50">
                                  {className}
                                </span>
                                <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-slate-200 to-transparent" />
                              </div>
                              
                              <div className="grid gap-2">
                                {molecules.length > 0 ? (
                                  molecules.map(drug => (
                                    <motion.div 
                                      key={drug.id}
                                      variants={{
                                        hidden: { opacity: 0, y: 10 },
                                        visible: { opacity: 1, y: 0 }
                                      }}
                                      whileHover={{ scale: 1.01, boxShadow: '0 10px 25px -5px rgba(59, 130, 246, 0.1)' }}
                                      className="bg-white border border-slate-100 p-1.5 rounded-2xl flex items-center justify-between hover:border-blue-400 transition-all group shadow-sm shadow-blue-900/[0.03]"
                                    >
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
                                            <div className="flex items-center gap-2 mb-0.5">
                                              <span className="font-bold text-sm text-slate-800">{drug.name}</span>
                                              <span className={`text-[7px] font-black uppercase px-2 py-0.5 rounded-md ${drug.entityType === 'drug' ? 'bg-blue-50 text-blue-500 border border-blue-100/50' : 'bg-slate-100 text-slate-400 border border-slate-200/50'}`}>
                                                {drug.entityType === 'drug' ? 'Molécule' : 'Classe'}
                                              </span>
                                            </div>
                                            {drug.classes.length > 0 && drug.entityType === 'drug' && (
                                              <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest truncate max-w-[200px]">
                                                {drug.classes.join(' • ')}
                                              </p>
                                            )}
                                          </div>
                                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 transition-colors" />
                                        </button>
                                      </div>
                                      {(() => {
                                        const isInPrescription = prescription.some(p => p.id === drug.id || p.name.toLowerCase().trim() === drug.name.toLowerCase().trim());
                                        return (
                                          <button 
                                            onClick={() => addToPrescription(drug as Drug)}
                                            className={`p-2.5 rounded-xl transition-all mr-1 active:scale-90 flex items-center justify-center ${
                                              isInPrescription 
                                                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' 
                                                : 'bg-[#f1f5f9] hover:bg-blue-600 hover:text-white text-slate-600'
                                            }`}
                                            title={isInPrescription ? "Déjà dans l'ordonnance" : "Ajouter à l'ordonnance"}
                                          >
                                            {isInPrescription ? <Check className="w-5 h-5 stroke-[2.5]" /> : <Plus className="w-5 h-5" />}
                                          </button>
                                        );
                                      })()}
                                    </motion.div>
                                  ))
                                ) : (
                                  <button 
                                    onClick={() => setSelectedDrug({ id: `temp-${className}`, name: className, classes: [className], interactions: [], entityType: 'category' } as any)}
                                    className="w-full py-4 bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl group hover:border-blue-300 transition-all"
                                  >
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest group-hover:text-blue-500 transition-colors">
                                      Voir les molécules de la classe {className}
                                    </p>
                                  </button>
                                )}
                              </div>
                            </div>
                          ));
                        })()}
                      </motion.div>
                    ) : (
                      <div className="text-center py-16 text-slate-500 bg-white rounded-[2.5rem] border border-dashed border-slate-200 shadow-inner">
                        <div className="w-14 h-14 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                          <Search className="w-6 h-6 text-slate-300" />
                        </div>
                        <p className="font-black text-base text-slate-900">Aucun résultat trouvé.</p>
                        <p className="text-xs mt-1 text-slate-400 max-w-[220px] mx-auto uppercase tracking-widest font-bold">Vérifiez l'orthographe ou essayez un autre nom.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SELECTED DRUG CARD (Directly below Search Input) */}
              {selectedDrug && (
                <motion.div 
                   initial={{ opacity: 0, y: 10 }}
                   animate={{ opacity: 1, y: 0 }}
                   className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden"
                >
                  <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 uppercase tracking-tight">{selectedDrug.name}</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{selectedDrug.classes.join(' • ')}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                      <button
                        onClick={() => handleDiscoverDrugWithAi(selectedDrug.name)}
                        disabled={isAiDiscovering}
                        className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                        title="Réanalyser le profil métabolique avec l'IA Gemini"
                      >
                        <Sparkles className={`w-3.5 h-3.5 text-indigo-600 ${isAiDiscovering ? 'animate-spin' : ''}`} />
                        <span>{isAiDiscovering ? 'Analyse...' : 'Découvrir IA'}</span>
                      </button>
                      {prescription.length > 0 && (
                        <button 
                          onClick={() => scrollToPrescription(false)}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95"
                          title="Accéder à l'ordonnance active"
                        >
                          <Activity className="w-3.5 h-3.5 text-blue-600" />
                          <span>Voir ordonnance ({prescription.length})</span>
                        </button>
                      )}
                      {(() => {
                        const isSelInPrescription = prescription.some(p => p.id === selectedDrug.id || p.name.toLowerCase().trim() === selectedDrug.name.toLowerCase().trim());
                        return (
                          <button 
                            onClick={() => addToPrescription(selectedDrug)}
                            className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 transition-all active:scale-95 ${
                              isSelInPrescription 
                                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' 
                                : 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm'
                            }`}
                          >
                            {isSelInPrescription ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5" />}
                            {isSelInPrescription ? "Ajouté" : "Ajouter"}
                          </button>
                        );
                      })()}
                      <button 
                        onClick={() => setSelectedDrug(null)} 
                        className="px-3 py-2 text-slate-500 hover:text-slate-800 bg-white hover:bg-slate-100 rounded-xl border border-slate-200 shadow-sm text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95"
                        title="Fermer cette fiche"
                      >
                        <X className="w-4 h-4" />
                        <span className="hidden sm:inline">Fermer la fiche</span>
                      </button>
                    </div>
                  </div>
                  <div className="p-6 space-y-8">
                    {/* Category Details View */}
                    {(selectedDrug as any).entityType === 'category' && (
                       <div className="bg-blue-50/30 p-5 rounded-3xl border border-blue-100">
                          <h4 className="text-[10px] font-black uppercase tracking-widest text-blue-600 mb-4 flex items-center gap-2">
                             <Database className="w-4 h-4" /> Molécules rattachées au référentiel
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                             {(() => {
                                const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
                                const target = normalize(selectedDrug.name);
                                
                                const matchedMolecules = drugs.filter(d => 
                                   d.classes.some(c => {
                                      const current = normalize(c);
                                      if (current === target) return true;
                                      
                                      const targetWords = target.split(/\s+/).filter(w => w.length >= 2);
                                      const currentWords = current.split(/\s+/).filter(w => w.length >= 2);
                                      
                                      if (targetWords.length === 0) {
                                         return current.includes(target) || target.includes(current);
                                      }

                                      return targetWords.every(tw => 
                                         currentWords.some(cw => {
                                            if (cw === tw) return true;
                                            if (cw.length >= 3 && tw.length >= 3) {
                                               return cw.startsWith(tw) || tw.startsWith(cw) || cw.endsWith(tw) || tw.endsWith(cw);
                                            }
                                            return false;
                                         })
                                      );
                                   })
                                );

                                if (matchedMolecules.length > 0) {
                                   return matchedMolecules.map(mole => (
                                      <div key={mole.id} className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-100 group/item hover:border-blue-300 transition-colors">
                                         <span className="text-xs font-bold text-slate-700">{mole.name}</span>
                                         <div className="flex gap-1">
                                            <button 
                                               onClick={() => setSelectedDrug(mole)} 
                                               className="text-slate-400 hover:text-blue-600 p-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                                               title="Voir le profil"
                                            >
                                               <ChevronRight className="w-4 h-4" />
                                            </button>
                                            {(() => {
                                              const isMoleInPrescription = prescription.some(p => p.id === mole.id || p.name.toLowerCase().trim() === mole.name.toLowerCase().trim());
                                              return (
                                                <button 
                                                   onClick={() => addToPrescription(mole)} 
                                                   className={`p-1.5 rounded-lg transition-all active:scale-90 ${
                                                     isMoleInPrescription 
                                                       ? 'bg-emerald-500 text-white' 
                                                       : 'text-blue-600 hover:bg-blue-600 hover:text-white'
                                                   }`}
                                                   title={isMoleInPrescription ? "Déjà dans l'ordonnance" : "Ajouter"}
                                                >
                                                   {isMoleInPrescription ? <Check className="w-4 h-4 stroke-[2.5]" /> : <Plus className="w-4 h-4" />}
                                                </button>
                                              );
                                            })()}
                                         </div>
                                      </div>
                                   ));
                                } else {
                                   return <p className="text-[10px] text-slate-400 italic col-span-full py-4 text-center">Aucune molécule directe trouvée pour cette classe.</p>;
                                }
                             })()}
                          </div>
                       </div>
                    )}

                    <div className="grid grid-cols-1 gap-8">
                       <div className="grid grid-cols-1 gap-6">
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300">Métabolisme</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.SUBSTRATE).map((i, idx) => (
                              <span key={idx} className="bg-slate-50 text-slate-700 text-[11px] font-bold px-2 py-1 rounded-lg border border-slate-100">
                                {i.cypName}
                              </span>
                            ))}
                            {selectedDrug.interactions.filter(i => i.role === Role.SUBSTRATE).length === 0 && <span className="text-[10px] text-slate-300 italic">Aucun substrat majeur</span>}
                          </div>
                        </div>
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300">Inhibition</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).map((i, idx) => (
                              <span key={idx} className="bg-red-50/50 text-red-600 text-[11px] font-bold px-2 py-1 rounded-lg border border-red-100/50">
                                {i.cypName}
                              </span>
                            ))}
                            {selectedDrug.interactions.filter(i => i.role === Role.INHIBITOR).length === 0 && <span className="text-[10px] text-slate-300 italic">Aucun inhibiteur majeur</span>}
                          </div>
                        </div>
                        <div className="space-y-3">
                          <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-300">Induction</h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDrug.interactions.filter(i => i.role === Role.INDUCER).map((i, idx) => (
                              <span key={idx} className="bg-blue-50/50 text-blue-600 text-[11px] font-bold px-2 py-1 rounded-lg border border-blue-100/50">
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

              {/* SECOND SECTION: Active Prescription & Live Analysis */}
              <section id="ordonnance-active" className={`p-6 sm:p-8 rounded-[2.5rem] border transition-all duration-300 ${
                highlightPrescription 
                  ? 'ring-4 ring-emerald-500/40 border-emerald-400 bg-emerald-50/40 shadow-xl shadow-emerald-500/10 scale-[1.01]' 
                  : 'bg-white/90 backdrop-blur-xl border-slate-200/80 shadow-sm'
              }`}>
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-colors shadow-sm ${
                      highlightPrescription ? 'bg-emerald-500 text-white' : 'bg-blue-50 border border-blue-100 text-blue-600'
                    }`}>
                      <Activity className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                        Ordonnance Active
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full transition-colors ${
                          highlightPrescription ? 'bg-emerald-500 text-white animate-bounce' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {prescription.length} {prescription.length > 1 ? 'molécules' : 'molécule'}
                        </span>
                      </h3>
                      <p className="text-slate-400 text-[10px] font-medium uppercase tracking-wider">
                        Analyse d'interactions & doublons en temps réel
                      </p>
                    </div>
                  </div>
                  
                  {prescription.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={handleCopyReport}
                        className="hidden sm:flex items-center gap-1 text-[10px] font-black text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-3 py-1.5 rounded-xl transition-all"
                        title="Copier le compte-rendu"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copier
                      </button>
                      <button 
                        onClick={() => setPrescription([])}
                        className="text-[10px] font-black text-red-500 uppercase tracking-wider hover:bg-red-50 px-2.5 py-1.5 rounded-xl transition-colors"
                      >
                        Vider
                      </button>
                    </div>
                  )}
                </div>

                {prescription.length === 0 ? (
                  <div className="text-center py-6 px-4 bg-slate-50/60 border border-dashed border-slate-200 rounded-2xl">
                    <p className="text-slate-600 text-xs font-bold mb-2">Votre ordonnance est actuellement vide (0 molécule).</p>
                    <p className="text-slate-400 text-[11px] font-medium mb-4">
                      Recherchez des molécules ci-dessus ou ci-dessous et cliquez sur <span className="inline-flex items-center justify-center w-5 h-5 bg-blue-50 text-blue-600 rounded-md font-black text-[11px]">+</span> pour composer votre ordonnance.
                    </p>
                    <button 
                      onClick={() => {
                        const aspirine = drugs.find(d => d.id === 'aspirine' || d.name.toLowerCase().includes('aspirine'));
                        const apixaban = drugs.find(d => d.id === 'apixaban' || d.name.toLowerCase().includes('apixaban'));
                        if (aspirine && apixaban) setPrescription([aspirine, apixaban]);
                      }}
                      className="text-blue-600 font-black text-[11px] uppercase tracking-wider bg-white px-4 py-2 rounded-xl border border-blue-200 shadow-sm hover:bg-blue-50 transition-all active:scale-95"
                    >
                      ⚡ Charger un exemple (Aspirine + Apixaban)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Prescription molecules list */}
                    <div className="flex flex-wrap gap-2.5">
                      {prescription.map(drug => (
                        <motion.div 
                          key={drug.id} 
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-white pl-3.5 pr-1.5 py-2 rounded-2xl flex items-center gap-2.5 border border-slate-200/80 shadow-sm relative group"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-xs text-slate-800 block truncate">{drug.name}</span>
                            {drug.classes.length > 0 && (
                              <span className="text-[7.5px] font-black uppercase text-blue-500 tracking-wider block">
                                {drug.classes[0]}
                              </span>
                            )}
                          </div>
                          <button 
                            onClick={() => removeFromPrescription(drug.id)}
                            className="text-slate-300 hover:text-red-500 p-1.5 rounded-xl hover:bg-red-50 transition-all"
                            title="Retirer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </motion.div>
                      ))}
                    </div>

                    {/* Quick action triggers */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button 
                        onClick={handleAIAnalysis}
                        disabled={isAnalyzingAI || prescription.length < 2}
                        className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white px-4 py-2.5 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-40 shadow-sm shadow-blue-600/20 active:scale-95"
                      >
                        {isAnalyzingAI ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        Analyse IA Approfondie
                      </button>

                      <div className="flex items-center gap-2">
                        <button 
                          onClick={handleCopyReport}
                          className="flex sm:hidden items-center gap-1 text-[10px] font-black text-slate-600 bg-slate-100 px-3 py-2 rounded-xl"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copier
                        </button>
                        <button 
                          onClick={handleDownloadReport}
                          className="flex items-center gap-1 text-[10px] font-black text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl transition-all"
                        >
                          <Download className="w-3.5 h-3.5" /> Rapport
                        </button>
                      </div>
                    </div>

                    {/* Redundancy Alerts */}
                    {activeRedundancies.length > 0 && (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-900">Doublon Thérapeutique Détecté</h4>
                          {activeRedundancies.map(([cls, drugs], idx) => (
                            <p key={idx} className="text-xs font-bold text-amber-800">
                              Classe <span className="underline">{cls}</span> : {drugs.join(' + ')}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Real-time Interaction Alerts list */}
                    {interactions.length > 0 ? (
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            Interactions Détectées ({interactions.length})
                          </span>
                        </div>

                        {interactions.map((interaction, idx) => (
                          <div 
                            key={idx}
                            className={`p-4 rounded-2xl border ${
                              (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI)
                                ? 'bg-red-50/80 border-red-200 text-red-950'
                                : (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC)
                                ? 'bg-orange-50/80 border-orange-200 text-orange-950'
                                : 'bg-blue-50/80 border-blue-200 text-blue-950'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2">
                                {getConstraintBadge(interaction)}
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                  {interaction.cypName || 'ANSM'}
                                </span>
                              </div>
                              <span className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-white/60">
                                {interaction.type}
                              </span>
                            </div>
                            
                            <h5 className="font-extrabold text-xs sm:text-sm mb-1">
                              {interaction.involvedDrugs?.join(' + ')}
                            </h5>
                            <p className="text-xs opacity-90 mb-2 leading-relaxed">
                              {interaction.mechanism}
                            </p>
                            
                            <div className="bg-white/80 p-2.5 rounded-xl border border-black/5 text-[11px] font-bold">
                              <span className="text-[9px] uppercase font-black text-slate-500 block mb-0.5">Recommandation :</span>
                              {interaction.recommendation}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : prescription.length >= 2 ? (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-emerald-800 text-xs font-bold">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Aucune interaction majeure détectée entre ces molécules.</span>
                      </div>
                    ) : null}

                    {/* AI Extra Interactions if generated */}
                    {aiInteractions.length > 0 && (
                      <div className="space-y-3 pt-2">
                        <h5 className="text-[10px] font-black uppercase tracking-widest text-blue-600 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> Complément IA
                        </h5>
                        {aiInteractions.map((inter, idx) => (
                          <div key={idx} className="p-4 bg-blue-50/80 border border-blue-200 rounded-2xl text-xs space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-blue-900 uppercase text-[9px]">{inter.type}</span>
                              <span className="font-black text-red-600 uppercase text-[9px]">{inter.severity}</span>
                            </div>
                            <p className="font-bold text-slate-800">{inter.mechanism}</p>
                            <p className="text-slate-600 bg-white p-2 rounded-lg">{inter.recommendation}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* EXPLORER BY CATEGORY (When not searching and no drug selected) */}
              {!searchQuery && !selectedDrug && (
                <div className="space-y-6">
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center gap-2 px-2"
                  >
                    <Database className="w-4 h-4 text-slate-400" />
                    <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Explorer par classe thérapeutique</h4>
                  </motion.div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {['DIURÉTIQUES', 'IEC', 'SARTANS', 'STATINES', 'ANTICOAGULANTS', 'BÊTA-BLOQUANTS', 'ANTIDÉPRESSEURS', 'IMAO', 'AINS'].map((cls, idx) => (
                      <motion.button 
                        key={cls}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        onClick={() => setSelectedDrug({ id: `exp-${cls}`, name: cls, classes: [cls], interactions: [], entityType: 'category' } as any)}
                        className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm hover:border-blue-400 hover:shadow-md transition-all text-left group relative overflow-hidden"
                      >
                         <div className="absolute top-0 right-0 w-12 h-12 bg-blue-50 -mr-6 -mt-6 rounded-full group-hover:scale-150 transition-transform opacity-50" />
                         <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-400 group-hover:text-blue-500 mb-1 relative z-10">Classe</h5>
                         <p className="text-xs font-bold text-slate-700 relative z-10">{cls}</p>
                      </motion.button>
                    ))}
                  </div>
                </div>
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
              <div className="space-y-6">
                  <div className="bg-white/70 backdrop-blur-md p-8 rounded-[2.5rem] border border-white/50 shadow-sm transition-colors">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-lg font-bold flex items-center gap-2">
                        <Activity className="w-5 h-5 text-blue-600" />
                        Ordonnance active
                      </h3>
                      <div className="flex items-center gap-2">
                        <div className="px-2.5 py-1 bg-blue-100/50 rounded-lg border border-blue-200/50">
                          <p className="text-[10px] sm:text-xs text-blue-700 font-black uppercase tracking-tight">{prescription.length} mol.</p>
                        </div>
                        {prescription.length > 0 && (
                          <button 
                            onClick={() => setPrescription([])}
                            className="text-[9px] font-black text-red-500 uppercase tracking-widest hover:bg-red-50 px-2 py-1.5 rounded-lg transition-colors"
                          >
                            Réinitialiser
                          </button>
                        )}
                      </div>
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
                    <motion.div 
                      initial="hidden"
                      animate="visible"
                      variants={{
                        visible: { transition: { staggerChildren: 0.05 } }
                      }}
                      className="flex flex-wrap gap-3"
                    >
                      {prescription.map(drug => (
                          <motion.div 
                            key={drug.id} 
                            variants={{
                              hidden: { opacity: 0, scale: 0.9, y: 5 },
                              visible: { opacity: 1, scale: 1, y: 0 }
                            }}
                            whileHover={{ y: -2, boxShadow: '0 8px 15px -3px rgba(0,0,0,0.05)' }}
                            className="bg-white/80 pl-4 pr-2 py-3 rounded-2xl flex items-center gap-3 transition-all border border-slate-200/50 shadow-sm relative overflow-hidden group"
                          >
                            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 opacity-20 group-hover:opacity-100 transition-opacity" />
                            <div className="flex-1 min-w-0">
                               <span className="font-bold text-[13px] text-slate-800 leading-none truncate block">{drug.name}</span>
                               {drug.classes.length > 0 && (
                                 <span className="text-[7.5px] font-black uppercase text-blue-500/70 tracking-widest truncate block mt-1">
                                   {drug.classes.join(' • ')}
                                 </span>
                               )}
                            </div>
                            <button 
                              onClick={() => removeFromPrescription(drug.id)}
                              className="text-slate-300 hover:text-red-500 p-2 rounded-xl hover:bg-red-50 transition-all shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </motion.div>
                      ))}
                    </motion.div>
                    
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
                      <div className="p-5 bg-amber-50 border border-amber-100 rounded-2xl flex items-start gap-4 animate-in fade-in slide-in-from-top-4 duration-500">
                        <div className="p-2 bg-white rounded-xl border border-amber-200 shrink-0 shadow-sm">
                          <AlertTriangle className="w-5 h-5 text-amber-500" />
                        </div>
                        <div className="space-y-2">
                           <h4 className="text-[11px] font-black uppercase tracking-widest text-amber-800">Doublon thérapeutique détecté</h4>
                           <div className="space-y-3">
                              {activeRedundancies.map(([cls, drugs], idx) => (
                                <div key={idx} className="bg-white/60 p-3 rounded-xl border border-amber-100">
                                   <p className="text-[10px] font-bold text-amber-900/70 mb-1">Classe : {cls}</p>
                                   <p className="text-xs font-bold text-amber-900">{drugs.join(' + ')}</p>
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

              {/* Analysis Status */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-white/60 p-4 rounded-2xl border border-slate-200/40 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Base de Données</h4>
                    <p className="text-xs font-bold text-slate-900">ANSM / HUG 2026</p>
                  </div>
                </div>
                <div className="bg-white/60 p-4 rounded-2xl border border-slate-200/40 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600 shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Vérification</h4>
                    <p className="text-xs font-bold text-slate-900">Temps Réel</p>
                  </div>
                </div>
                <div className="bg-white/60 p-4 rounded-2xl border border-slate-200/40 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600 shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Technologie</h4>
                    <p className="text-xs font-bold text-slate-900">Moteur CYP Engine</p>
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
                    <div key={`ai-${idx}`} className="bg-white p-6 rounded-3xl border border-blue-100 shadow-sm relative overflow-hidden group">
                      <div className="bg-blue-600 text-white text-[8px] font-black uppercase px-2 py-0.5 rounded-bl-xl absolute top-0 right-0 tracking-widest">Alerte IA</div>
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-800">{interaction.type}</span>
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${interaction.severity === 'high' ? 'bg-red-500 text-white' : 'bg-orange-500 text-white'}`}>{interaction.severity}</span>
                      </div>
                      <p className="font-bold text-sm text-slate-800 mb-1 leading-tight">{interaction.mechanism}</p>
                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">{interaction.recommendation}</p>
                    </div>
                  ))}
                </div>
              )}

              {interactions.length > 0 ? (
                <motion.div 
                  initial="hidden"
                  animate="visible"
                  variants={{
                    visible: { transition: { staggerChildren: 0.05 } }
                  }}
                  className="space-y-4" 
                  id="interaction-alerts"
                >
                  <motion.div 
                    variants={{
                      hidden: { opacity: 0, y: -10 },
                      visible: { opacity: 1, y: 0 }
                    }}
                    className={`p-6 rounded-[2rem] border flex items-center gap-5 shadow-sm backdrop-blur-md relative overflow-hidden ${maxSeverity === Severity.HIGH ? 'bg-red-50/60 border-red-200/50' : 'bg-orange-50/60 border-orange-200/50'}`}
                  >
                    <div className="absolute top-0 right-0 p-8 opacity-5">
                       <AlertTriangle className={`w-32 h-32 ${maxSeverity === Severity.HIGH ? 'text-red-900' : 'text-orange-900'}`} />
                    </div>
                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-lg ${maxSeverity === Severity.HIGH ? 'bg-red-600 text-white shadow-red-500/20' : 'bg-orange-500 text-white shadow-orange-500/20'}`}>
                      <AlertTriangle className="w-7 h-7" />
                    </div>
                    <div className="relative z-10">
                      <h3 className={`text-xl font-black mb-1 tracking-tight ${maxSeverity === Severity.HIGH ? 'text-red-900' : 'text-orange-900'}`}>
                        {interactions.length} Risques Identifiés
                      </h3>
                      <p className={`text-sm font-bold uppercase tracking-wider opacity-60 ${maxSeverity === Severity.HIGH ? 'text-red-800' : 'text-orange-800'}`}>Algorithme Expert ANSM / HUG</p>
                    </div>
                  </motion.div>
                  
                  {interactions.map((interaction, idx) => (
                    <motion.div 
                      key={idx} 
                      variants={{
                        hidden: { opacity: 0, x: -10 },
                        visible: { opacity: 1, x: 0 }
                      }}
                      whileHover={{ x: 5, boxShadow: '0 10px 25px -5px rgba(59, 130, 246, 0.05)' }}
                      className="bg-slate-50/60 backdrop-blur-md p-5 sm:p-6 rounded-3xl border border-slate-200/50 shadow-sm relative overflow-hidden group hover:border-blue-200 transition-all"
                    >
                      {(interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) && (
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-red-600" />
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          <div className={`p-2.5 rounded-xl border shrink-0 ${
                            (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'bg-red-50/50 border-red-200/30 text-red-600' : 
                            (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'bg-orange-50/50 border-orange-200/30 text-orange-600' :
                            'bg-blue-50/50 border-blue-200/30 text-blue-600'
                          }`}>
                            <AlertTriangle className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                                interaction.cypName === '3A4/5' ? 'bg-purple-100/60 text-purple-700' :
                                interaction.cypName === '2D6' ? 'bg-emerald-100/60 text-emerald-700' :
                                interaction.cypName === '2C9' ? 'bg-amber-100/60 text-amber-700' :
                                'bg-blue-100/60 text-blue-700'
                              }`}>
                                {interaction.cypName || 'ANSM Rule'}
                              </span>
                              {getConstraintBadge(interaction)}
                            </div>
                            <h4 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight leading-tight break-words">
                               {interaction.involvedDrugs?.join(' + ')}
                            </h4>
                            {interaction.targetA && interaction.targetB && (
                              <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest opacity-80 flex items-center gap-2">
                                <span className="w-1 h-1 bg-slate-300 rounded-full" />
                                RÈGLE: {interaction.targetA} / {interaction.targetB}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 flex justify-end">
                           <span className="flex items-center gap-1.5 text-[8px] font-black text-slate-400 uppercase tracking-widest bg-white/50 px-3 py-1.5 rounded-full border border-slate-200/30 shadow-sm">
                             {getSourceIcon(interaction)} {interaction.type}
                           </span>
                        </div>
                      </div>

                      <div className="grid gap-6">
                        <div className="space-y-2">
                          <p className="font-black text-slate-900 text-[10px] uppercase tracking-widest opacity-60">Description & Risque :</p>
                          <p className="text-slate-600 italic leading-relaxed text-sm font-medium bg-slate-100/30 p-4 rounded-2xl border border-slate-200/10">
                            {interaction.mechanism}
                          </p>
                        </div>

                        <div className={`p-5 rounded-2xl border backdrop-blur-sm transition-colors ${
                          (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'bg-red-500/5 border-red-500/10 shadow-[0_4px_20px_-5px_rgba(239,68,68,0.1)]' : 
                          (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'bg-orange-500/5 border-orange-500/10 shadow-[0_4px_20px_-5px_rgba(249,115,22,0.1)]' :
                          'bg-blue-500/5 border-blue-500/10 shadow-[0_4px_20px_-5px_rgba(59,130,246,0.1)]'
                        }`}>
                          <div className="flex items-start gap-4">
                            <div className={`mt-0.5 p-2 rounded-xl ${
                              (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'bg-red-100 text-red-600' : 
                              (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'bg-orange-100 text-orange-600' :
                              'bg-blue-100 text-blue-600'
                            }`}>
                              <ShieldCheck className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`font-black text-[10px] uppercase tracking-widest mb-2 ${
                                (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-600' : 
                                (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-600' :
                                'text-blue-600'
                              }`}>
                                Recommandation clinique :
                              </p>
                              <p className={`text-[13px] font-bold leading-relaxed break-words ${
                                (interaction.severity === Severity.HIGH || interaction.constraintLevel === ConstraintLevel.CI) ? 'text-red-900 font-extrabold' : 
                                (interaction.severity === Severity.MODERATE || interaction.constraintLevel === ConstraintLevel.ASDEC) ? 'text-orange-900 font-extrabold' :
                                'text-blue-900'
                              }`}>{interaction.recommendation}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                  
                  <motion.div 
                    variants={{
                      hidden: { opacity: 0, y: 10 },
                      visible: { opacity: 1, y: 0 }
                    }}
                    className="bg-blue-50/20 p-4 rounded-2xl border border-blue-100/30 flex items-center gap-3"
                  >
                    <Info className="w-5 h-5 text-slate-400 shrink-0" />
                    <p className="text-[10px] text-slate-500 font-bold leading-relaxed italic uppercase tracking-wider">
                      L'absence d'interaction signalée ici ne signifie pas systématiquement qu'il n'existe aucun risque. 
                      Veuillez impérativement consulter le <span className="font-black text-slate-800 border-b border-slate-400">RCP officiel</span> avant toute décision clinique.
                    </p>
                  </motion.div>
                </motion.div>
              ) : prescription.length >= 2 ? (
                <div className="bg-slate-50/60 backdrop-blur-md p-16 rounded-[3rem] border border-slate-200/50 text-center space-y-6 shadow-sm relative overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(34,197,94,0.03),transparent)] pointer-events-none" />
                  <div className="bg-green-500 w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-xl shadow-green-500/20 relative z-10">
                    <ShieldCheck className="text-white w-8 h-8" />
                  </div>
                  <div className="relative z-10">
                    <h3 className="text-2xl font-bold text-slate-900">Sécurité Validée</h3>
                    <p className="text-slate-500 max-w-sm mx-auto text-[15px] mt-2 leading-relaxed font-medium">
                      Aucun chevauchement enzymatique critique n'a été détecté pour cette association.
                    </p>
                  </div>
                </div>
              ) : null}
              </div>
            </motion.div>
          ) : activeTab === 'interactions' ? (
            <motion.div 
              key="interactions"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <motion.div 
                initial="hidden"
                animate="visible"
                variants={{
                  visible: { transition: { staggerChildren: 0.1 } }
                }}
                className="bg-slate-50/60 backdrop-blur-md p-8 rounded-[2rem] border border-slate-200/50 relative overflow-hidden"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 relative z-10">
                  <motion.div 
                    variants={{
                      hidden: { opacity: 0, x: -20 },
                      visible: { opacity: 1, x: 0 }
                    }}
                    className="flex items-center gap-4"
                  >
                    <div className="w-12 h-12 bg-red-600 rounded-2xl flex items-center justify-center shrink-0 shadow-lg shadow-red-500/10">
                      <AlertTriangle className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-tight">Risques Cliniques</h2>
                      <div className="flex items-center gap-4 mt-1">
                        <p className="text-slate-500 text-xs font-medium">Référentiel expert des interactions.</p>
                        <div className="flex items-center gap-2 bg-slate-100 px-2 py-0.5 rounded-full">
                          <Database className="w-3 h-3 text-blue-500" />
                          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-tighter">
                            {drugs.length} Molécules • {rules.length} Règles
                            {rules.length < 700 && (
                              <span className="ml-1 text-amber-500 font-black animate-pulse" title="Mise à jour disponible">[*]</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                  
                  <motion.div 
                    variants={{
                      hidden: { opacity: 0, x: 20 },
                      visible: { opacity: 1, x: 0 }
                    }}
                    className="flex flex-col sm:flex-row items-center gap-3 w-full md:max-w-md"
                  >
                    <div className="relative flex-1 group">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 w-3.5 h-3.5 group-focus-within:text-blue-500 transition-colors" />
                      <input 
                        type="text"
                        placeholder="Filtrer par molécule ou classe..."
                        className="w-full bg-white border border-slate-100 rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-blue-500/10 transition-all text-xs font-bold shadow-sm"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                    {isAdmin && (
                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <button
                          onClick={() => setIsAdminPanelOpen(!isAdminPanelOpen)}
                          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg transition-all active:scale-95 whitespace-nowrap ${isAdminPanelOpen ? 'bg-indigo-600 text-white shadow-indigo-600/20' : 'bg-slate-200 hover:bg-slate-300 text-slate-700 shadow-slate-200/10'}`}
                        >
                          <Settings className="w-3.5 h-3.5" /> {isAdminPanelOpen ? 'Fermer Éditeur' : 'Gérer Référentiel'}
                        </button>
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
                      </div>
                    )}
                  </motion.div>
                </div>

                {/* Espace d'Administration du Référentiel */}
                <AnimatePresence>
                  {isAdmin && isAdminPanelOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                      animate={{ opacity: 1, height: 'auto', marginBottom: 32 }}
                      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                      className="bg-slate-900 text-slate-100 p-6 sm:p-8 rounded-[2rem] border border-slate-850 relative overflow-hidden shadow-2xl shadow-slate-900/40 relative z-20"
                    >
                      <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
                      <div className="absolute bottom-0 left-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
                      
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-800 pb-4 relative z-10 w-full">
                        <div>
                          <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                            <Settings className="w-4.5 h-4.5 text-indigo-400" />
                            Console Référentiel Expert
                          </h3>
                          <p className="text-slate-400 text-[10px] font-semibold mt-0.5">Enrichissez la base avec de nouvelles molécules et règles de sécurité en temps réel.</p>
                        </div>
                        <span className="bg-indigo-500/10 text-indigo-400 text-[9px] font-bold px-3 py-1 rounded-full uppercase tracking-widest border border-indigo-500/10 shrink-0">
                          Mode Administrateur Libre
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 relative z-10">
                        
                        {/* Formulation Molécules */}
                        <div className="bg-slate-950/45 p-5 rounded-2xl border border-slate-800 space-y-4">
                          <div className="border-b border-slate-800 pb-2">
                            <h4 className="font-bold text-white uppercase tracking-wider text-[11px] flex items-center gap-2">
                              <Pill className="w-4 h-4 text-indigo-400" /> Ajouter une Molécule
                            </h4>
                            <p className="text-[9px] text-slate-500 font-semibold">Créez une molécule thérapeutique dotée d'interactions Cytochrome/Pgp.</p>
                          </div>

                          {adminDrugMessage && (
                            <div className={`p-4 rounded-xl border text-[11px] font-bold ${adminDrugMessage.isError ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'}`}>
                              {adminDrugMessage.text}
                            </div>
                          )}

                          <div className="space-y-3">
                            <div>
                              <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Nom chimique / Molécule (*)</label>
                              <input 
                                type="text"
                                placeholder="ex: Régorafénib, Lévothyroxine, Bictégravir..."
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                                value={adminDrugName}
                                onChange={(e) => setAdminDrugName(e.target.value)}
                              />
                            </div>

                            <div>
                              <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Classes Thérapeutiques (*)</label>
                              <input 
                                type="text"
                                placeholder="ex: ANTIVIRAUX, INHIBITEURS DE L'INTÉGRASE (séparées par virgules)"
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-white"
                                value={adminDrugClasses}
                                onChange={(e) => setAdminDrugClasses(e.target.value)}
                              />
                            </div>

                            {/* interactions blocks */}
                            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 space-y-3">
                              <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1 border-b border-slate-800 pb-1">Interactions Cytochromes & Pgp</label>
                              
                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[8px] uppercase tracking-wider text-slate-500 mb-0.5">Enzyme / Glyco</label>
                                  <select 
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-white focus:outline-none"
                                    value={currentCypName}
                                    onChange={(e: any) => setCurrentCypName(e.target.value)}
                                  >
                                    {Object.values(CytoType).map(v => (
                                      <option key={v} value={v}>{v}</option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[8px] uppercase tracking-wider text-slate-500 mb-0.5">Rôle CYP</label>
                                  <select 
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-white focus:outline-none"
                                    value={currentRole}
                                    onChange={(e: any) => setCurrentRole(e.target.value)}
                                  >
                                    {Object.values(Role).map(v => (
                                      <option key={v} value={v}>{v}</option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[8px] uppercase tracking-wider text-slate-500 mb-0.5">Force</label>
                                  <select 
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-white focus:outline-none"
                                    value={currentStrength}
                                    onChange={(e: any) => setCurrentStrength(e.target.value)}
                                  >
                                    {Object.values(Strength).map(v => (
                                      <option key={v} value={v}>{v}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setAdminDrugInteractions(prev => [
                                    ...prev, 
                                    { cypName: currentCypName, role: currentRole, strength: currentStrength }
                                  ]);
                                }}
                                className="w-full py-1.5 bg-slate-800 hover:bg-slate-750 text-indigo-400 rounded-lg text-[9px] font-bold uppercase tracking-widest border border-slate-700 transition"
                              >
                                + Enregistrer Interaction
                              </button>

                              {adminDrugInteractions.length > 0 && (
                                <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                                  {adminDrugInteractions.map((act, iIdx) => (
                                    <div key={iIdx} className="flex justify-between items-center bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 text-[9px] font-bold">
                                      <div className="flex gap-2 items-center">
                                        <span className="text-white font-mono">{act.cypName}</span>
                                        <span className="text-indigo-400 leading-none">{act.role}</span>
                                        <span className="text-slate-500 text-[8px] leading-none">({act.strength})</span>
                                      </div>
                                      <button 
                                        type="button"
                                        onClick={() => setAdminDrugInteractions(prev => prev.filter((_, idx) => idx !== iIdx))}
                                        className="text-red-500 hover:text-red-400"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={async () => {
                                if (!adminDrugName.trim()) {
                                  setAdminDrugMessage({ text: "Le nom de la molécule est requis.", isError: true });
                                  return;
                                }
                                const id = adminDrugName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "-").trim();
                                const newDrug: Drug = {
                                  id,
                                  name: adminDrugName.trim(),
                                  classes: adminDrugClasses.split(',').map(c => c.trim().toUpperCase()).filter(Boolean),
                                  interactions: adminDrugInteractions
                                };
                                setAdminDrugMessage(null);
                                const success = await saveDrug(newDrug);
                                if (success) {
                                  setDrugs(prev => [...prev.filter(d => d.id !== newDrug.id), newDrug]);
                                  setAdminDrugName('');
                                  setAdminDrugClasses('');
                                  setAdminDrugInteractions([]);
                                  setAdminDrugMessage({ text: `Molécule '${newDrug.name}' sauvegardée avec succès !`, isError: false });
                                } else {
                                  setAdminDrugMessage({ text: "Erreur de communication avec Firestore.", isError: true });
                                }
                              }}
                              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest shadow-lg shadow-indigo-600/20 transition duration-150"
                            >
                              Sauvegarder Molécule
                            </button>
                          </div>
                        </div>

                        {/* Formulation Règles ANSM */}
                        <div className="bg-slate-950/45 p-5 rounded-2xl border border-slate-800 space-y-4">
                          <div className="border-b border-slate-800 pb-2">
                            <h4 className="font-bold text-white uppercase tracking-wider text-[11px] flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-500" /> Ajouter une Directive ANSM
                            </h4>
                            <p className="text-[9px] text-slate-500 font-semibold">Spécifiez une directive de contre-indication, précaution ou alerte clinique.</p>
                          </div>

                          {adminRuleMessage && (
                            <div className={`p-4 rounded-xl border text-[11px] font-bold ${adminRuleMessage.isError ? 'bg-red-500/10 border-red-500/20 text-red-400' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'}`}>
                              {adminRuleMessage.text}
                            </div>
                          )}

                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Cible Alpha (*)</label>
                                <input 
                                  type="text"
                                  placeholder="Molécule ou Classe"
                                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 text-white uppercase"
                                  value={adminRuleTargetA}
                                  onChange={(e) => setAdminRuleTargetA(e.target.value)}
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Cible Bêta (*)</label>
                                  <input 
                                  type="text"
                                  placeholder="Molécule ou Classe"
                                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 text-white uppercase"
                                  value={adminRuleTargetB}
                                  onChange={(e) => setAdminRuleTargetB(e.target.value)}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Niveau d'Alerte</label>
                                <select 
                                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  value={adminRuleLevel}
                                  onChange={(e: any) => setAdminRuleLevel(e.target.value)}
                                >
                                  {Object.values(ConstraintLevel).map(v => (
                                    <option key={v} value={v}>{v}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Type d'effet</label>
                                <select 
                                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                  value={adminRuleType}
                                  onChange={(e: any) => setAdminRuleType(e.target.value)}
                                >
                                  <option value="pharmacocinétique">Pharmacocinétique</option>
                                  <option value="pharmacodynamique">Pharmacodynamique</option>
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Mécanisme Physiopathologique (*)</label>
                              <textarea 
                                placeholder="ex: Augmentation des concentrations plasmatiques de la cible et risque majoré de rhabdomyolyse..."
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 text-white h-16 resize-none"
                                value={adminRuleMech}
                                onChange={(e) => setAdminRuleMech(e.target.value)}
                              />
                            </div>

                            <div>
                              <label className="block text-[9px] uppercase font-bold tracking-widest text-slate-400 mb-1">Recommandation Clinique / Action (*)</label>
                              <textarea 
                                placeholder="ex: Contre-indication absolue. Envisager l'interruption temporaire du traitement..."
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-indigo-500 text-white h-16 resize-none"
                                value={adminRuleRec}
                                onChange={(e) => setAdminRuleRec(e.target.value)}
                              />
                            </div>

                            <button
                              type="button"
                              onClick={async () => {
                                if (!adminRuleTargetA.trim() || !adminRuleTargetB.trim() || !adminRuleMech.trim() || !adminRuleRec.trim()) {
                                  setAdminRuleMessage({ text: "Toutes les informations (*) sont obligatoires.", isError: true });
                                  return;
                                }
                                const targetA = adminRuleTargetA.toUpperCase().trim();
                                const targetB = adminRuleTargetB.toUpperCase().trim();
                                const newRule = {
                                  targetA,
                                  targetB,
                                  level: adminRuleLevel,
                                  type: adminRuleType,
                                  mechanism: adminRuleMech,
                                  recommendation: adminRuleRec,
                                  tA: targetA,
                                  tB: targetB
                                };
                                setAdminRuleMessage(null);
                                const success = await saveRule(newRule);
                                if (success) {
                                  setRules(prev => deduplicateRules([...prev, newRule]));
                                  setAdminRuleTargetA('');
                                  setAdminRuleTargetB('');
                                  setAdminRuleMech('');
                                  setAdminRuleRec('');
                                  setAdminRuleMessage({ text: `Directives '${targetA} ⇿ ${targetB}' enregistrées !`, isError: false });
                                } else {
                                  setAdminRuleMessage({ text: "Erreur de persistence Firestore.", isError: true });
                                }
                              }}
                              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-[10px] uppercase tracking-widest shadow-lg shadow-amber-500/25 transition duration-150"
                            >
                              Sauvegarder la Directive
                            </button>
                          </div>
                        </div>

                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div 
                  initial="hidden"
                  animate="visible"
                  variants={{
                    visible: { transition: { staggerChildren: 0.05 } }
                  }}
                  className="grid grid-cols-1 gap-3 relative z-10"
                >
                  {rules.length > 0 ? (
                    <>
                      {filteredRules.slice(0, displayLimit).map((rule, idx) => (
                        <motion.div 
                          key={idx} 
                          variants={{
                            hidden: { opacity: 0, y: 10 },
                            visible: { opacity: 1, y: 0 }
                          }}
                          className={`bg-slate-50/70 backdrop-blur-md border transition-all overflow-hidden rounded-2xl ${expandedRule === idx ? 'border-blue-200/60 shadow-lg shadow-blue-500/5' : 'border-slate-200/40 hover:bg-slate-100/40'}`}
                        >
                          <button 
                            onClick={() => setExpandedRule(expandedRule === idx ? null : idx)}
                            className="w-full px-5 py-4 text-left flex items-center justify-between gap-4"
                          >
                            <div className="flex-1 min-w-0">
                              <h4 className="font-bold text-slate-800 text-sm tracking-tight mb-1">
                                {rule.targetA} / {rule.targetB}
                              </h4>
                              <div className="flex items-center gap-3">
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                  rule.constraintLevel === 'CI' ? 'bg-red-500 text-white' : 
                                  rule.constraintLevel === 'ASDEC' ? 'bg-orange-500 text-white' : 
                                  'bg-slate-100 text-slate-400'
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
                                className="border-t border-slate-50 bg-slate-50/30 p-5"
                              >
                                <div className="space-y-4">
                                  <p className="text-xs text-slate-600 leading-relaxed font-medium">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Mécanisme</span>
                                    {rule.mechanism}
                                  </p>
                                  
                                  <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{rule.targetA}</span>
                                      <div className="flex flex-wrap gap-1">
                                        {drugs.filter(d => {
                                          const normalizeAlt = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
                                          const nt = normalizeAlt(rule.targetA);
                                          if (normalizeAlt(d.name) === nt) return true;
                                          return d.classes.some(c => {
                                            const nc = normalizeAlt(c);
                                            if (nc === nt) return true;
                                            const tWords = nt.split(/\s+/).filter(w => w.length >= 2);
                                            const cWords = nc.split(/\s+/).filter(w => w.length >= 2);
                                            if (tWords.length === 0) return nc.includes(nt);
                                            return tWords.every(tw => cWords.some(cw => cw.startsWith(tw) || tw.startsWith(cw)));
                                          });
                                        })
                                          .slice(0, 5).map(d => (
                                            <span key={d.id} className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">{d.name}</span>
                                        ))}
                                      </div>
                                    </div>
                                    <div className="space-y-1">
                                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{rule.targetB}</span>
                                      <div className="flex flex-wrap gap-1">
                                        {drugs.filter(d => {
                                          const normalizeAlt = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
                                          const nt = normalizeAlt(rule.targetB);
                                          if (normalizeAlt(d.name) === nt) return true;
                                          return d.classes.some(c => {
                                            const nc = normalizeAlt(c);
                                            if (nc === nt) return true;
                                            const tWords = nt.split(/\s+/).filter(w => w.length >= 2);
                                            const cWords = nc.split(/\s+/).filter(w => w.length >= 2);
                                            if (tWords.length === 0) return nc.includes(nt);
                                            return tWords.every(tw => cWords.some(cw => cw.startsWith(tw) || tw.startsWith(cw)));
                                          });
                                        })
                                          .slice(0, 5).map(d => (
                                            <span key={d.id} className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">{d.name}</span>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
  
                                  <div className="p-3 bg-white/60 rounded-xl border border-slate-200/30">
                                    <p className="text-xs font-bold text-slate-900">{rule.recommendation}</p>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      ))}
                      {filteredRules.length > displayLimit && (
                        <button 
                          onClick={() => setDisplayLimit(prev => prev + 50)}
                          className="w-full py-4 bg-slate-100/50 hover:bg-slate-200/50 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-400 transition-colors mt-4"
                        >
                          Afficher plus ({filteredRules.length - displayLimit} restants)
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="col-span-full py-20 text-center">
                      <RefreshCw className="w-10 h-10 text-slate-200 animate-spin mx-auto mb-4" />
                      <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Chargement du catalogue expert...</p>
                    </div>
                  )}
                </motion.div>
              </motion.div>

                  <div className="bg-slate-900 p-12 rounded-[2.5rem] text-white border border-slate-800 shadow-2xl">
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
          ) : activeTab === 'glossary' ? (
            <motion.div 
              key="glossary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-slate-50/60 backdrop-blur-md rounded-[2rem] border border-slate-200/50 p-8 shadow-sm space-y-8 transition-all"
            >
              <div className="flex items-center gap-3 border-b border-slate-50 pb-6">
                <Activity className="w-5 h-5 text-blue-600" />
                <h2 className="text-xl font-bold tracking-tight">Glossaire Médical</h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl border border-slate-200/40 bg-white/40">
                    <h4 className="font-bold text-slate-900 mb-2">Substrat</h4>
                    <p className="text-slate-600 text-xs font-medium leading-relaxed">Molécule métabolisée par une enzyme spécifique.</p>
                  </div>
                  <div className="bg-red-50/30 p-5 rounded-2xl border border-red-100/50">
                    <h4 className="font-bold text-red-900 mb-2">Inhibiteur</h4>
                    <p className="text-red-800/70 text-xs font-medium leading-relaxed">Agent réduisant l'activité enzymatique (risque de surdosage).</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="bg-blue-50/30 p-5 rounded-2xl border border-blue-100/50">
                    <h4 className="font-bold text-blue-900 mb-2">Inducteur</h4>
                    <p className="text-blue-800/70 text-xs font-medium leading-relaxed">Agent stimulant l'expression enzymatique (risque de sous-dosage).</p>
                  </div>
                  <div className="p-5 rounded-2xl border border-slate-200/40 bg-white/40">
                    <h4 className="font-bold text-slate-900 mb-2">P-glycoprotéine (Pgp)</h4>
                    <p className="text-slate-600 text-xs font-medium leading-relaxed">Régule l'efflux intestinal des xénobiotiques.</p>
                  </div>
                </div>
              </div>

              <div className="pt-8 border-t border-slate-100">
                <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                   <Database className="w-5 h-5 text-blue-600" />
                   Référentiels Experts
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white/50 p-6 rounded-2xl border border-slate-200/40">
                    <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-2 text-sm">
                      <ShieldCheck className="w-4 h-4 text-green-500" /> ANSM
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed font-medium">Référence nationale pour les niveaux de contrainte (CI, ASDEC, PE, APEC).</p>
                  </div>
                  <div className="bg-white/50 p-6 rounded-2xl border border-slate-200/40">
                    <h4 className="font-bold text-slate-800 mb-2 flex items-center gap-2 text-sm">
                      <Activity className="w-4 h-4 text-blue-500" /> HUG
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed font-medium">Référentiel suisse de pharmacogénomique sur les enzymes CYP450.</p>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="tools"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-8 animate-in fade-in duration-300"
            >
              {/* Header Title */}
              <div className="bg-slate-50/60 backdrop-blur-md rounded-[2.5rem] p-6 sm:p-8 text-center relative overflow-hidden border border-slate-200/50 shadow-sm">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(99,102,241,0.08),transparent_70%)] pointer-events-none" />
                <div className="relative z-10 max-w-xl mx-auto">
                  <span className="bg-indigo-50 text-indigo-600 text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-indigo-100">Outils d'Aide à la Décision</span>
                  <h2 className="text-3xl font-bold mt-3 text-slate-900 leading-tight">Clairance <span className="text-indigo-600">Rénale</span></h2>
                  <p className="text-slate-500 text-xs mt-2 font-medium">Calculateur Cockcroft-Gault pour évaluer la fonction rénale et adapter les posologies</p>
                </div>
              </div>

              <div className="max-w-2xl mx-auto pb-12">
                {/* Renal Clearance Card */}
                <div className="bg-white/70 backdrop-blur-md p-6 sm:p-8 rounded-[2rem] border border-slate-200/40 shadow-sm space-y-6">
                  <div className="flex items-center gap-3 border-b border-slate-50 pb-4">
                    <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                      <Activity className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">Calculateur Cockcroft-Gault</h3>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Évaluation de la Fonction Rénale</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[9px] uppercase font-black tracking-widest text-slate-400 mb-1.5">Âge (années)</label>
                      <input 
                        type="number"
                        className="w-full bg-[#f8fafc] border border-slate-200 text-slate-900 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all"
                        value={cgAge}
                        onChange={(e) => setCgAge(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase font-black tracking-widest text-slate-400 mb-1.5">Poids (kg)</label>
                      <input 
                        type="number"
                        className="w-full bg-[#f8fafc] border border-slate-200 text-slate-900 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all"
                        value={cgWeight}
                        onChange={(e) => setCgWeight(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[9px] uppercase font-black tracking-widest text-slate-400 mb-1.5">Créatinine (µmol/L)</label>
                      <input 
                        type="number"
                        className="w-full bg-[#f8fafc] border border-slate-200 text-slate-900 rounded-xl px-4 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white transition-all"
                        value={cgCreatinine}
                        onChange={(e) => setCgCreatinine(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase font-black tracking-widest text-slate-400 mb-1.5">Genre</label>
                      <div className="flex bg-slate-100 rounded-xl p-0.5">
                        <button 
                          onClick={() => setCgGender('male')}
                          className={`flex-1 py-2 text-[10px] font-black uppercase rounded-lg transition-colors ${cgGender === 'male' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                        >
                          Homme
                        </button>
                        <button 
                          onClick={() => setCgGender('female')}
                          className={`flex-1 py-2 text-[10px] font-black uppercase rounded-lg transition-colors ${cgGender === 'female' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                        >
                          Femme
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Result Panel */}
                  {cgClearance !== null && (
                    <div className="p-5 rounded-2xl bg-indigo-50/50 border border-indigo-100/50 text-center space-y-2">
                      <p className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">Clairance Estimée (ClCr)</p>
                      <div className="text-3xl font-black text-indigo-900">
                        {cgClearance} <span className="text-sm font-bold text-indigo-500">mL/min</span>
                      </div>
                      
                      {(() => {
                        let stage = "Normal";
                        let color = "bg-green-100 text-green-800 border-green-200";
                        let warning = "Fonction rénale excellente.";
                        
                        if (cgClearance < 15) {
                          stage = "Insuffisance Rénale Terminale (Stade 5)";
                          color = "bg-red-200 text-red-900 border-red-300";
                          warning = "Contre-indications cliniques maximales d'élimination rénale.";
                        } else if (cgClearance < 30) {
                          stage = "Insuffisance Rénale Sévère (Stade 4)";
                          color = "bg-red-100 text-red-800 border-red-250 animate-pulse";
                          warning = "Surveillance médicale stricte. Réduire les doses de la quasi-totalité des molécules épurées par le rein.";
                        } else if (cgClearance < 60) {
                          stage = "Insuffisance Rénale Modérée (Stade 3)";
                          color = "bg-orange-100 text-orange-850 border-orange-200";
                          warning = "Ajustement ou précaution d'emploi pour de nombreuses molécules.";
                        } else if (cgClearance < 90) {
                          stage = "Insuffisance Rénale Légère (Stade 2)";
                          color = "bg-blue-100 text-blue-800 border-blue-150";
                          warning = "Fonction rénale modérément préservée.";
                        }
                        
                        return (
                          <div className="space-y-2">
                            <span className={`inline-block px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${color}`}>
                              {stage}
                            </span>
                            <p className="text-[11px] text-slate-500 font-medium leading-relaxed max-w-xs mx-auto">
                              {warning}
                            </p>
                          </div>
                        );
                      })()}

                      {/* Prescribed Drug Renal Risks Warnings */}
                      {(() => {
                        const renalRiskDrugs = ['apixaban', 'dabigatran', 'colchicine', 'metformine', 'allopurinol', 'spironolactone', 'enoxaparine'];
                        const activePrescriptionRenalRisks = prescription.filter(d => 
                          renalRiskDrugs.some(r => d.name.toLowerCase().includes(r))
                        );
                        
                        if (activePrescriptionRenalRisks.length > 0 && cgClearance < 60) {
                          return (
                            <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-xl border border-red-100 text-left flex items-start gap-2.5">
                              <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                              <div>
                                <p className="text-[10px] font-black uppercase tracking-wider text-red-800">Alerte Clinique Rénale</p>
                                <p className="text-[11px] text-red-955 bg-red-100/30 p-1.5 rounded-lg font-bold mt-1 leading-normal">
                                  Risque rénal avec molécule(s) de l'ordonnance : {activePrescriptionRenalRisks.map(d => d.name).join(', ')}.
                                </p>
                                <p className="text-[9.5px] text-red-700/80 font-medium mt-1 leading-snug">
                                  La clairance calculée étant &lt; 60 mL/min, ces molécules nécessitent une adaptation posologique immédiate selon le RCP.
                                </p>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}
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
                    <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-2 shadow-lg shadow-blue-600/20">
                  <ShieldCheck className="w-10 h-10 text-blue-600" />
                </div>
                <h3 className="text-xl font-black text-slate-900">Installer le module</h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Pour une expérience optimale et un accès hors ligne, installez ce module sur votre écran d'accueil.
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
                    <div key={update.id} className="text-left p-4 rounded-2xl border border-slate-100 hover:border-blue-100 transition-all bg-white group shadow-sm">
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

      <footer className="bg-white border-t border-slate-100 py-10 px-4 mb-24">
        <div className="max-w-5xl mx-auto flex flex-col items-center text-center space-y-4">
          <p className="text-[10px] text-slate-400 max-w-lg leading-relaxed uppercase tracking-wider font-semibold">
            Aide à la prescription basée sur ANSM & HUG. L'expertise clinique humaine prévaut sur toute donnée automatisée.
          </p>
          <div className="text-[8px] font-black text-slate-300 tracking-[0.3em] uppercase">
            © 2026 Pharmacopée Numérique
          </div>
        </div>
      </footer>
      </div>

      {/* Floating Quick Navigation Pill when searching or viewing a drug card */}
      <AnimatePresence>
        {activeTab === 'search' && (searchQuery || selectedDrug) && (
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="fixed bottom-20 sm:bottom-24 left-3 right-3 max-w-md mx-auto z-[55] bg-slate-900/95 text-white backdrop-blur-xl px-3.5 py-2.5 rounded-2xl shadow-2xl border border-slate-700/80 flex items-center justify-between gap-2 pointer-events-auto touch-manipulation"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-slate-200 truncate">
                Ordonnance : <span className="font-black text-emerald-400">{prescription.length}</span> {prescription.length > 1 ? 'molécules' : 'molécule'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button 
                onClick={() => scrollToPrescription(false)}
                className="bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white text-[10px] font-black uppercase tracking-wider px-3 py-2 rounded-xl transition-all flex items-center gap-1 active:scale-95 shadow-sm min-h-[38px] touch-manipulation"
                title="Voir l'ordonnance active"
              >
                <span>Voir l'ordonnance</span>
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => {
                  setSelectedDrug(null);
                  setSearchQuery('');
                }}
                className="bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-300 hover:text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-2 rounded-xl transition-all border border-slate-700 flex items-center gap-1 active:scale-95 min-h-[38px] touch-manipulation"
                title="Fermer la recherche et la fiche"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Masquer</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating AI Clinical Assistant Button */}
      <button
        onClick={() => setIsAiChatOpen(true)}
        className="fixed bottom-24 sm:bottom-28 right-4 z-[70] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white p-3.5 rounded-2xl shadow-xl border border-indigo-400/30 flex items-center gap-2 transition-all active:scale-95 group touch-manipulation"
        title="Ouvrir l'Assistant IA Pharmaceutique"
      >
        <Sparkles className="w-5 h-5 text-indigo-200 group-hover:rotate-12 transition-transform" />
        <span className="text-xs font-black uppercase tracking-wider hidden sm:inline">Assistant IA</span>
      </button>

      {/* AI CLINICAL ASSISTANT MODAL */}
      <AnimatePresence>
        {isAiChatOpen && (
          <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, y: 100 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 100 }}
              className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh]"
            >
              {/* Header */}
              <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-400">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base flex items-center gap-2">
                      <span>Assistant IA Pharmaceutique</span>
                      <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md bg-indigo-500/30 text-indigo-200 border border-indigo-400/20">
                        Gemini 3.6 Flash
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-300 font-medium">
                      {prescription.length > 0 
                        ? `Contexte actif : ${prescription.length} molécule(s) dans l'ordonnance`
                        : "Conseil & décision clinique basée sur ANSM / HUG"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsAiChatOpen(false)}
                  className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
                {/* Active Context Badges */}
                {prescription.length > 0 && (
                  <div className="bg-indigo-50/60 p-3 rounded-2xl border border-indigo-100/80">
                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700 mb-1.5 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5" />
                      Ordonnance prise en compte
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {prescription.map(p => (
                        <span key={p.id} className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-900 shadow-2xs">
                          {p.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pre-made Prompt Pills */}
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Questions fréquentes :</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      "Analyse des risques de l'ordonnance en cours",
                      "Existe-t-il un risque d'allongement du QT ?",
                      "Adaptation posologique en cas d'insuffisance rénale ?",
                      "Substrats et inhibiteurs majeurs du CYP3A4 ?"
                    ].map((promptText, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleAskAi(promptText)}
                        disabled={isAiQuestionLoading}
                        className="text-left text-xs font-semibold p-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 transition-colors flex items-center justify-between group active:scale-[0.99] disabled:opacity-50"
                      >
                        <span className="truncate">{promptText}</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Answer Box */}
                {isAiQuestionLoading ? (
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 text-center space-y-3">
                    <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-xs font-bold text-slate-600">Consultation de Gemini 3.6 Flash en cours...</p>
                    <p className="text-[10px] text-slate-400">Analyse pharmacologique selon les référentiels ANSM & HUG</p>
                  </div>
                ) : aiAnswer ? (
                  <div className="bg-slate-900 text-slate-100 p-5 rounded-2xl border border-slate-800 space-y-3 shadow-inner">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Réponse Clinique IA
                      </span>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(aiAnswer);
                          alert("Réponse copiée dans le presse-papier");
                        }}
                        className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 font-bold"
                      >
                        <Copy className="w-3 h-3" /> Copier
                      </button>
                    </div>
                    <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans text-slate-200">
                      {aiAnswer}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Input Footer */}
              <form onSubmit={(e) => { e.preventDefault(); handleAskAi(); }} className="p-4 bg-slate-50 border-t border-slate-200 flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="Posez votre question pharmaceutique ou posologique..."
                  className="flex-1 bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-slate-900 placeholder-slate-400"
                  disabled={isAiQuestionLoading}
                />
                <button
                  type="submit"
                  disabled={!aiQuestion.trim() || isAiQuestionLoading}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all disabled:opacity-50 active:scale-95 shrink-0"
                >
                  <span>Consulter</span>
                  <Zap className="w-3.5 h-3.5" />
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Navigation - Floating & Elevated Bottom Bar */}
      <div className="fixed bottom-2 sm:bottom-5 left-2.5 right-2.5 max-w-lg mx-auto z-[60] touch-manipulation">
        <div className="bg-white/95 backdrop-blur-2xl border border-slate-200/90 rounded-3xl p-1.5 shadow-[0_12px_40px_-5px_rgba(15,23,42,0.18)] pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
          <nav className="flex items-center justify-between gap-1">
            <button 
              onClick={() => setActiveTab('search')}
              className={`flex flex-col items-center justify-center flex-1 py-2.5 px-1 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 touch-manipulation select-none ${activeTab === 'search' ? 'bg-blue-50 text-blue-600 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <Pill className={`w-5 h-5 mb-0.5 ${activeTab === 'search' ? 'fill-blue-600/10 stroke-[2.5]' : ''}`} />
              <span className="text-[9px] font-black uppercase tracking-tight">Expertise</span>
            </button>
            <button 
              onClick={() => setActiveTab('interactions')}
              className={`flex flex-col items-center justify-center flex-1 py-2.5 px-1 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 touch-manipulation select-none ${activeTab === 'interactions' ? 'bg-blue-50 text-blue-600 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <AlertTriangle className={`w-5 h-5 mb-0.5 ${activeTab === 'interactions' ? 'fill-blue-600/10 stroke-[2.5]' : ''}`} />
              <span className="text-[9px] font-black uppercase tracking-tight">Risques</span>
            </button>
            <button 
              onClick={() => setActiveTab('tools')}
              className={`flex flex-col items-center justify-center flex-1 py-2.5 px-1 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 touch-manipulation select-none ${activeTab === 'tools' ? 'bg-indigo-50 text-indigo-600 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <Settings className={`w-5 h-5 mb-0.5 ${activeTab === 'tools' ? 'text-indigo-600 stroke-[2.5]' : ''}`} />
              <span className="text-[9px] font-black uppercase tracking-tight">Outils</span>
            </button>
            <button 
              onClick={() => setActiveTab('glossary')}
              className={`flex flex-col items-center justify-center flex-1 py-2.5 px-1 min-h-[48px] rounded-2xl transition-all duration-200 active:scale-95 touch-manipulation select-none ${activeTab === 'glossary' ? 'bg-blue-50 text-blue-600 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <BookOpen className={`w-5 h-5 mb-0.5 ${activeTab === 'glossary' ? 'fill-blue-600/10 stroke-[2.5]' : ''}`} />
              <span className="text-[9px] font-black uppercase tracking-tight">Aide</span>
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}
