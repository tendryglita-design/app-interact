import { collection, getDocs, doc, setDoc, query, limit, getDocsFromCache, getDocsFromServer } from 'firebase/firestore';
import { db, isBrowserOnline } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrorHandler';
import { MOCK_DRUGS } from '../data/mockDrugs';
import { ANSM_RULES } from '../data/ansmRules';
import { Drug } from '../types';

export const fetchDrugs = async () => {
  try {
    // If offline, specifically use cache to avoid long timeouts
    if (!isBrowserOnline()) {
      const cacheSnapshot = await getDocsFromCache(collection(db, 'drugs'));
      if (!cacheSnapshot.empty) {
        return cacheSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Drug[];
      }
    }
    
    // Attempt normal fetch (will use cache anyway if server unreachable, but can take time to timeout)
    const querySnapshot = await getDocs(collection(db, 'drugs'));
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Drug[];
  } catch (error) {
    // If it fails (e.g. cache empty and offline), try one last fallback to mock data
    console.warn('Fetch drugs failed, returning empty list.', error);
    return [];
  }
};

export const fetchRules = async () => {
  try {
    if (!isBrowserOnline()) {
      const cacheSnapshot = await getDocsFromCache(collection(db, 'rules'));
      if (!cacheSnapshot.empty) {
        return cacheSnapshot.docs.map(doc => doc.data());
      }
    }
    
    const querySnapshot = await getDocs(collection(db, 'rules'));
    return querySnapshot.docs.map(doc => doc.data());
  } catch (error) {
    return [];
  }
};

/**
 * Seeds the database with mock data.
 * @param force If true, it will seed regardless of existing data count.
 */
export const seedDatabase = async (force = false) => {
  try {
    const drugsRef = collection(db, 'drugs');
    
    if (!force) {
      console.log('Checking if database seeding is needed (force=false)...');
      const existingDrugs = await getDocs(query(drugsRef, limit(1)));
      if (!existingDrugs.empty) {
        console.log('Database already contains drug data. Skipping seed.');
        return;
      }
    }
    
    console.log(`Starting seeding process (force=${force})...`);
    
    // Seed drugs in parallel for speed
    const drugPromises = MOCK_DRUGS.map(drug => 
      setDoc(doc(db, 'drugs', drug.id), drug)
    );
    
    // Seed rules in parallel
    const rulePromises = ANSM_RULES.map((rule, i) => 
      setDoc(doc(db, 'rules', `rule_${i}`), rule)
    );
    
    await Promise.all([...drugPromises, ...rulePromises]);
    console.log('✅ Database seeded successfully with parallel writes.');
    return true;
  } catch (error) {
    console.error('❌ Error during database seeding:', error);
    if (error instanceof Error && error.message.includes('permission-denied')) {
      console.warn('Seeding failed: Check Firestore security rules.');
    }
    return false;
  }
};

export const saveDrug = async (drug: Drug) => {
  try {
    await setDoc(doc(db, 'drugs', drug.id), drug);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `drugs/${drug.id}`);
    return false;
  }
};
