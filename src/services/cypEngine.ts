
import { Drug, Role, Strength, Severity, InteractionResult, CytoType, ConstraintLevel } from '../types';
import { ANSM_RULES } from '../data/ansmRules';

export function analyzeInteractions(drugList: Drug[], dynamicRules: any[] = []): InteractionResult[] {
  const results: InteractionResult[] = [];

  if (drugList.length < 2) return [];

  const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();

  // Pre-normalize drugs for faster matching
  const normalizedDrugs = drugList.map(d => ({
    original: d,
    upperName: normalize(d.name),
    upperClasses: d.classes.map(c => normalize(c))
  }));

  // Pre-normalize rules (since we don't know if they are already normalized)
  const rulesToUse = dynamicRules.map(rule => ({
    ...rule,
    tA: normalize(rule.targetA),
    tB: normalize(rule.targetB)
  }));

  // 1. Specific Interaction Rules (Pharmacodynamic & Specific PK)
  const regexCache = new Map<string, RegExp>();
  const getRegex = (pattern: string) => {
    if (!regexCache.has(pattern)) {
      regexCache.set(pattern, new RegExp(`\\b${pattern.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i'));
    }
    return regexCache.get(pattern)!;
  };

  const isMatch = (upperName: string, upperClasses: string[], target: string) => {
    if (upperName === target) return true;
    if (upperClasses.includes(target)) return true;

    return upperClasses.some(c => {
      if (c === target) return true;
      
      // Strict inclusion: the longer string must contain the shorter one as a whole word
      if (target.length <= 3) {
        return new RegExp(`\\b${target}\\b`, 'i').test(c);
      }
      
      const targetWords = target.split(/\s+/).filter(w => w.length > 2);
      const currentWords = c.split(/\s+/).filter(w => w.length > 2);
      
      if (targetWords.length === 0) return false;

      // Every word in 'target' must be found as a whole word or a prefix/suffix match in 'current'
      return targetWords.every(tw => 
        currentWords.some(cw => {
          if (cw === tw) return true;
          if (cw.length > 5 && tw.length > 5) {
            // Check for prefix/suffix match for longer words to handle plurals or minor variations
            return cw.startsWith(tw) || tw.startsWith(cw) || cw.endsWith(tw) || tw.endsWith(cw);
          }
          return false;
        })
      );
    });
  };

  for (let i = 0; i < normalizedDrugs.length; i++) {
    for (let j = i + 1; j < normalizedDrugs.length; j++) {
      const d1 = normalizedDrugs[i];
      const d2 = normalizedDrugs[j];

      rulesToUse.forEach(rule => {
        const match1 = isMatch(d1.upperName, d1.upperClasses, rule.tA) && isMatch(d2.upperName, d2.upperClasses, rule.tB);
        const match2 = isMatch(d2.upperName, d2.upperClasses, rule.tA) && isMatch(d1.upperName, d1.upperClasses, rule.tB);

        if (match1 || match2) {
          const alreadyExists = results.some(r => 
            r.mechanism === rule.mechanism && 
            r.involvedDrugs?.includes(d1.original.name) && 
            r.involvedDrugs?.includes(d2.original.name)
          );
          
          if (!alreadyExists) {
            results.push({
              constraintLevel: rule.level,
              mechanism: rule.mechanism,
              recommendation: rule.recommendation,
              type: rule.type,
              targetA: rule.targetA,
              targetB: rule.targetB,
              involvedDrugs: [d1.original.name, d2.original.name]
            });
          }
        }
      });
    }
  }

  // 2. Systematic CYP/Pgp Logic (Pharmacokinetic)
  const cytoValues = Object.values(CytoType);
  for (let i = 0; i < drugList.length; i++) {
    for (let j = 0; j < drugList.length; j++) {
      if (i === j) continue;

      const currentDrug = drugList[i];
      const otherDrug = drugList[j];

      cytoValues.forEach(cyp => {
        const substrates = currentDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.SUBSTRATE);
        if (substrates.length === 0) return;

        const inhibitors = otherDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.INHIBITOR);
        const inducers = otherDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.INDUCER);

        if (inhibitors.length === 0 && inducers.length === 0) return;

        substrates.forEach(sub => {
          // Inhibition
          inhibitors.forEach(inh => {
            let severity = Severity.MODERATE;
            if (sub.strength === Strength.MAJOR && inh.strength === Strength.STRONG) {
              severity = Severity.HIGH;
            }

            const isPgp = cyp === CytoType.PGP;
            let mechanism = isPgp 
              ? `${otherDrug.name} inhibe la Pgp, augmentant l'absorption ou diminuant l'élimination de ${currentDrug.name}.`
              : `${otherDrug.name} inhibe le ${cyp}, ralentissant le métabolisme de ${currentDrug.name}.`;
            
            let recommendation = isPgp
              ? "Surveiller les signes de toxicité (augmentation de l'exposition)."
              : "Surveiller les concentrations plasmatiques ou ajuster la dose.";

            if (sub.hasActiveMetabolite && !isPgp) {
              mechanism = `${otherDrug.name} inhibe le ${cyp}, empêchant la formation du métabolite ACTIF de ${currentDrug.name}.`;
              recommendation = "Risque d'inefficacité thérapeutique. Éviter l'association si possible.";
            }

            // check if a specific rule already covers this pair
            const pairMatch = results.some(r => 
              r.involvedDrugs && 
              r.involvedDrugs.includes(currentDrug.name) && 
              r.involvedDrugs.includes(otherDrug.name) &&
              r.type === 'pharmacocinétique'
            );

            if (!pairMatch && !results.some(r => r.mechanism === mechanism)) {
              results.push({
                cypName: cyp,
                severity,
                mechanism,
                recommendation,
                type: 'pharmacocinétique',
                involvedDrugs: [currentDrug.name, otherDrug.name]
              });
            }
          });

          // Induction
          inducers.forEach(ind => {
            let severity = Severity.MODERATE;
            if (sub.strength === Strength.MAJOR && ind.strength === Strength.STRONG) {
              severity = Severity.HIGH;
            }

            const isPgp = cyp === CytoType.PGP;
            let mechanism = isPgp
              ? `${otherDrug.name} induit la Pgp, diminuant l'absorption ou augmentant l'élimination de ${currentDrug.name}.`
              : `${otherDrug.name} induit le ${cyp}, accélérant le métabolisme de ${currentDrug.name}.`;

            let recommendation = isPgp
              ? "Risque de sous-dosage par augmentation de l'efflux."
              : "Risque de sous-dosage. Augmentation possible de la dose nécessaire.";

            if (sub.hasActiveMetabolite && !isPgp) {
              mechanism = `${otherDrug.name} induit le ${cyp}, accélérant la formation du métabolite ACTIF de ${currentDrug.name}.`;
              recommendation = "Risque de toxicité par surproduction du métabolite actif.";
            }

            const pairMatch = results.some(r => 
              r.involvedDrugs && 
              r.involvedDrugs.includes(currentDrug.name) && 
              r.involvedDrugs.includes(otherDrug.name) &&
              r.type === 'pharmacocinétique'
            );

            if (!pairMatch && !results.some(r => r.mechanism === mechanism)) {
              results.push({
                cypName: cyp,
                severity,
                mechanism,
                recommendation,
                type: 'pharmacocinétique',
                involvedDrugs: [currentDrug.name, otherDrug.name]
              });
            }
          });
        });
      });
    }
  }

  // 3. Redundancy Detection (Duplicate classes)
  const classMap = new Map<string, Drug[]>();
  drugList.forEach(drug => {
    drug.classes.forEach(cls => {
      if (!classMap.has(cls)) classMap.set(cls, []);
      classMap.get(cls)!.push(drug);
    });
  });

  for (const [className, drugs] of classMap.entries()) {
    if (drugs.length > 1) {
      results.push({
        severity: Severity.MODERATE,
        mechanism: `Redondance thérapeutique : plusieurs médicaments appartiennent à la classe [${className}] (${drugs.map(d => d.name).join(', ')}).`,
        recommendation: "Vérifier la pertinence de l'association pour éviter une accumulation d'effets indésirables de même nature.",
        type: 'pharmacodynamique',
        involvedDrugs: drugs.map(d => d.name)
      });
    }
  }

  // Final Clean-up and Deduplication
  const finalResults: InteractionResult[] = [];
  
  // Group results by drug pair to deduplicate within each pair
  const pairGroups = new Map<string, InteractionResult[]>();

  results.forEach(res => {
    const pairKey = res.involvedDrugs?.sort().join('|') || 'generic';
    if (!pairGroups.has(pairKey)) pairGroups.set(pairKey, []);
    pairGroups.get(pairKey)!.push(res);
  });

  pairGroups.forEach((pairResults, pairKey) => {
    const pairSeenRisks = new Map<string, InteractionResult>(); // Keyword -> Best Result

    // Keywords that define "Risk Categories" for deduplication
    const riskKeywords = [
      'HÉMORRAGIQUE', 'HEMOR', 'KALIÉMIE', 'KALIÉ', 'KALI', 
      'HYPOTENSION', 'HYPERTENSION', 'TENSIO', 
      'LITHÉMIE', 'LITHI', 'QT', 'SÉROTONINERGIQUE', 'SEROTO',
      'REIN', 'NÉPHRO', 'BRADYCARDI', 'CONVULSION', 'CONVUL',
      'ULCÉR', 'DIGESTI'
    ];

    pairResults.forEach(res => {
      const upperMech = res.mechanism.toUpperCase();
      let matchedKeyword = '';

      for (const kw of riskKeywords) {
        if (upperMech.includes(kw)) {
          matchedKeyword = kw;
          break;
        }
      }

      const dedupeKey = matchedKeyword || res.mechanism;

      if (!pairSeenRisks.has(dedupeKey)) {
        pairSeenRisks.set(dedupeKey, res);
      } else {
        const existing = pairSeenRisks.get(dedupeKey)!;
        
        // Preference:
        // 1. Specific drug name matches (if available from source rule)
        // 2. Higher constraint level (CI > ASDEC > PE)
        
        const existingScore = (existing.constraintLevel === ConstraintLevel.CI ? 10 : existing.constraintLevel === ConstraintLevel.ASDEC ? 5 : 1);
        const currentScore = (res.constraintLevel === ConstraintLevel.CI ? 10 : res.constraintLevel === ConstraintLevel.ASDEC ? 5 : 1);

        if (currentScore > existingScore) {
          pairSeenRisks.set(dedupeKey, res);
        } else if (currentScore === existingScore) {
          // If equal severity, keep the one that mentions the drug names in the mechanism or is shorter/clearer
          if (res.mechanism.length < existing.mechanism.length) {
             // Sometimes shorter is better, but maybe just keep the first one
          }
        }
      }
    });

    pairSeenRisks.forEach(res => finalResults.push(res));
  });

  return finalResults.filter(res => {
    if (res.mechanism.startsWith('Redondance thérapeutique')) {
      const pair = res.involvedDrugs?.sort().join('|') || '';
      // Only keep class redundancy if no specific interaction was already found for this EXACT pair
      const hasSpecific = finalResults.some(r => 
        !r.mechanism.startsWith('Redondance') && 
        r.involvedDrugs?.sort().join('|') === pair
      );
      return !hasSpecific;
    }
    return true;
  });
}
