
import { Drug, Role, Strength, Severity, InteractionResult, CytoType, ConstraintLevel } from '../types';
import { ANSM_RULES } from '../data/ansmRules';

export function analyzeInteractions(drugList: Drug[], dynamicRules: any[] = []): InteractionResult[] {
  const results: InteractionResult[] = [];

  if (drugList.length < 2) return [];

  // 1. Specific Interaction Rules (Pharmacodynamic & Specific PK)
  const allRules = dynamicRules.length > 0 ? dynamicRules : []; // Fallback to provided rules or empty

  for (let i = 0; i < drugList.length; i++) {
    for (let j = i + 1; j < drugList.length; j++) {
      const d1 = drugList[i];
      const d2 = drugList[j];

      allRules.forEach(rule => {
        const match1 = (d1.name.toUpperCase() === rule.targetA || d1.classes.includes(rule.targetA)) &&
                       (d2.name.toUpperCase() === rule.targetB || d2.classes.includes(rule.targetB));
        
        const match2 = (d2.name.toUpperCase() === rule.targetA || d2.classes.includes(rule.targetA)) &&
                       (d1.name.toUpperCase() === rule.targetB || d1.classes.includes(rule.targetB));

        if (match1 || match2) {
          results.push({
            constraintLevel: rule.level,
            mechanism: rule.mechanism,
            recommendation: rule.recommendation,
            type: rule.type
          });
        }
      });
    }
  }

  // 2. Systematic CYP/Pgp Logic (Pharmacokinetic)
  for (let i = 0; i < drugList.length; i++) {
    for (let j = 0; j < drugList.length; j++) {
      if (i === j) continue;

      const currentDrug = drugList[i];
      const otherDrug = drugList[j];

      Object.values(CytoType).forEach(cyp => {
        const substrates = currentDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.SUBSTRATE);
        const inhibitors = otherDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.INHIBITOR);
        const inducers = otherDrug.interactions.filter(inter => inter.cypName === cyp && inter.role === Role.INDUCER);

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

            if (!results.find(r => r.mechanism === mechanism)) {
              results.push({
                cypName: cyp,
                severity,
                mechanism,
                recommendation,
                type: 'pharmacocinétique'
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

            if (!results.find(r => r.mechanism === mechanism)) {
              results.push({
                cypName: cyp,
                severity,
                mechanism,
                recommendation,
                type: 'pharmacocinétique'
              });
            }
          });
        });
      });
    }
  }

  // 3. Redundancy Detection (Duplicate classes)
  const classMap: { [key: string]: Drug[] } = {};
  drugList.forEach(drug => {
    drug.classes.forEach(cls => {
      if (!classMap[cls]) classMap[cls] = [];
      classMap[cls].push(drug);
    });
  });

  Object.entries(classMap).forEach(([className, drugs]) => {
    if (drugs.length > 1) {
      results.push({
        severity: Severity.MODERATE,
        mechanism: `Redondance thérapeutique : plusieurs médicaments appartiennent à la classe [${className}] (${drugs.map(d => d.name).join(', ')}).`,
        recommendation: "Vérifier la pertinence de l'association pour éviter une accumulation d'effets indésirables de même nature.",
        type: 'pharmacodynamique'
      });
    }
  });

  return results;
}
