import { ConstraintLevel, SpecificRule } from '../types';

export const ANSM_RULES: SpecificRule[] = [
  {
    targetA: 'ABATACEPT',
    targetB: 'ANTI-TNF ALPHA',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Majoration de l\'immunodépression.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ABIRATERONE',
    targetB: 'METOPROLOL',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'augmentation des effets indésirables du métoprolol par diminution de son métabolisme hépatique par l\'abiratérone.',
    recommendation: 'Surveillance clinique. Adaptation possible de la posologie du métoprolol.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACETAZOLAMIDE',
    targetB: 'ACIDE ACETYLSALICYLIQUE',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Majoration des effets indésirables (acidose métabolique) par diminution de l\'élimination de l\'aspirine.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'ANTICOAGULANTS ORAUX',
    level: ConstraintLevel.CI,
    mechanism: 'Majoration du risque hémorragique (effet additif sur l\'hémostase).',
    recommendation: 'Contre-indication aux doses anti-inflammatoires (>= 1g/prise).',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'LITHIUM',
    targetB: 'DIURETIQUES',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Augmentation de la lithémie pouvant atteindre des valeurs toxiques (diminution de l\'excrétion rénale).',
    recommendation: 'Surveillance stricte de la lithémie si l\'association est indispensable.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ABROCITINIB',
    targetB: 'FLUCONAZOLE',
    level: ConstraintLevel.PE,
    mechanism: 'Risque de majoration des effets indésirables de l’abrocitinib par diminution de son métabolisme.',
    recommendation: 'Réduire la posologie de l’abrocitinib de moitié.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACETAZOLAMIDE',
    targetB: 'CARBAMAZEPINE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation des concentrations plasmatiques de carbamazépine avec signes de surdosage.',
    recommendation: 'Surveillance clinique et réduction éventuelle de la posologie de carbamazépine.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'DIURETIQUES',
    level: ConstraintLevel.PE,
    mechanism: 'Insuffisance rénale aiguë chez le patient à risque (âgé, déshydraté) par diminution de la filtration glomérulaire.',
    recommendation: 'Hydrater le malade et surveiller la fonction rénale.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'SARTANS',
    level: ConstraintLevel.PE,
    mechanism: 'Insuffisance rénale aiguë chez le patient à risque (déshydraté, âgé) par diminution de la filtration glomérulaire.',
    recommendation: 'Surveillance de la fonction rénale et hydratation.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'LITHIUM',
    targetB: 'AINS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Augmentation de la lithémie pouvant atteindre des valeurs toxiques par diminution de l\'excrétion rénale du lithium.',
    recommendation: 'Surveiller la lithémie et ajuster la posologie pendant et après l\'arrêt de l\'AINS.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'SARTANS',
    targetB: 'LITHIUM',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de la lithémie (diminution de l\'excrétion rénale).',
    recommendation: 'Surveillance étroite de la lithémie.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ANTISÉCRÉTOIRES INHIBITEURS DE LA POMPE À PROTONS',
    targetB: 'ATAZANAVIR',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'échec thérapeutique par diminution majeure de l\'absorption de l\'antiviral.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'TRAMADOL',
    targetB: 'ANTIDÉPRESSEURS SÉROTONINERGIQUES',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'apparition d\'un syndrome sérotoninergique.',
    recommendation: 'Surveillance clinique. Limiter les doses.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'AMIODARONE',
    targetB: 'ANTICOAGULANTS ORAUX',
    level: ConstraintLevel.PE,
    mechanism: 'Majoration de l\'effet anticoagulant et du risque hémorragique.',
    recommendation: 'Contrôle plus fréquent de l\'INR / Surveillance des signes hémorragiques.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CLARITHROMYCINE',
    targetB: 'STATINES',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Risque majoré d\'effets indésirables (rhabdomyolyses) par diminution du métabolisme de la statine.',
    recommendation: 'Préférer une statine non concernée ou suspendre le traitement.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'AGOMELATINE',
    targetB: 'FLUVOXAMINE',
    level: ConstraintLevel.CI,
    mechanism: 'Augmentation massive des concentrations plasmatiques d\'agomélatine par inhibition de son métabolisme.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CICLOSPORINE',
    targetB: 'MILLEPERTUIS',
    level: ConstraintLevel.CI,
    mechanism: 'Diminution des concentrations plasmatiques de l\'immunosuppresseur par effet inducteur du millepertuis.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'COLCHICINE',
    targetB: 'MACROLIDES',
    level: ConstraintLevel.CI,
    mechanism: 'Augmentation des effets indésirables de la colchicine (toxicité potentiellement mortelle).',
    recommendation: 'Contre-indication (sauf spiramycine).',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CLOPIDOGREL',
    targetB: 'OMEPRAZOLE',
    level: ConstraintLevel.PE,
    mechanism: 'Diminution de l\'activité antiagrégante du clopidogrel par inhibition de son activation métabolique.',
    recommendation: 'Utiliser de préférence le pantoprazole ou le rabéprazole si un IPP est nécessaire.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'AMIODARONE',
    targetB: 'LITHIUM',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'hypothyroïdie ou d\'hyperthyroïdie.',
    recommendation: 'Surveillance de la fonction thyroïdienne.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'SILDÉNAFIL',
    targetB: 'DÉRIVÉS NITRÉS',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'hypotension sévère par synergie des effets vasodilatateurs.',
    recommendation: 'Contre-indication absolue.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ACETAZOLAMIDE',
    targetB: 'LITHIUM',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Risque de diminution de la lithémie par augmentation de l\'excrétion rénale du lithium.',
    recommendation: 'Surveillance de la lithémie.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ALLOPURINOL',
    targetB: 'ANTICOAGULANTS ORAUX',
    level: ConstraintLevel.PE,
    mechanism: 'Majoration de l\'effet de l\'anticoagulant oral et du risque hémorragique (diminution de son métabolisme hépatique).',
    recommendation: 'Contrôle plus fréquent de l\'INR.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'AMIODARONE',
    targetB: 'FLECAÏNIDE',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Augmentation des concentrations plasmatiques de la flécaïnide par inhibition de son métabolisme (CYP2D6).',
    recommendation: 'Surveillance clinique et ECG. Si besoin, adapter la posologie de la flécaïnide.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ANTIBIOTIQUES AMINOSIDES',
    targetB: 'DIURETIQUES',
    level: ConstraintLevel.PE,
    mechanism: 'Majoration du risque d\'ototoxicité et de néphrotoxicité des aminosides.',
    recommendation: 'Surveillance de la fonction rénale et de l\'audition.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'CODEINE',
    targetB: 'ISRS',
    level: ConstraintLevel.PE,
    mechanism: 'Risque de diminution de l\'efficacité de la codéine (inhibition de sa transformation en morphine par le CYP2D6).',
    recommendation: 'Prendre en compte cette diminution d\'effet.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ABIRATERONE',
    targetB: 'PROPAFENONE',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'augmentation des effets indésirables de la propafénone, par diminution de son métabolisme hépatique par l\'abiratérone.',
    recommendation: 'Surveillance clinique. Si besoin, adaptation de la posologie de la propafénone.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACETAZOLAMIDE',
    targetB: 'VALPROÏQUE (ACIDE)',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de l\'hyperammoniémie, avec risque accou d\'encéphalopathie.',
    recommendation: 'Surveillance clinique et biologique régulière.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'CLOPIDOGREL',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Majoration du risque hémorragique par addition des activités antiagrégantes plaquettaires.',
    recommendation: 'Association déconseillée en dehors des indications validées (ex: syndromes coronariens aigus).',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'METHOTREXATE',
    level: ConstraintLevel.CI,
    mechanism: 'Majoration de la toxicité du méthotrexate par diminution de sa clairance rénale par l\'aspirine.',
    recommendation: 'Contre-indication avec l\'aspirine à doses anti-inflammatoires si le méthotrexate est utilisé à doses > 20 mg/semaine.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'NICORANDIL',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Majoration du risque ulcérogène et hémorragique digestif.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ACIDE ACETYLSALICYLIQUE',
    targetB: 'PROBENECIDE',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Diminution de l\'effet uricosurique par compétition de l\'élimination de l\'acide urique.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE ASCORBIQUE',
    targetB: 'CICLOSPORINE',
    level: ConstraintLevel.APEC,
    mechanism: 'Risque de diminution des concentrations sanguines de la ciclosporine.',
    recommendation: 'À prendre en compte.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ACIDE CHOLIQUE',
    targetB: 'PHÉNOBARBITAL',
    level: ConstraintLevel.CI,
    mechanism: 'Effet antagoniste du barbiturique.',
    recommendation: 'Contre-indication.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ALISKIREN',
    targetB: 'IEC',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'insuffisance rénale, d\'hyperkaliémie et d\'hypotension.',
    recommendation: 'Contre-indication chez les patients diabétiques ou insuffisants rénaux.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ALISKIREN',
    targetB: 'SARTANS',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'insuffisance rénale, d\'hyperkaliémie et d\'hypotension.',
    recommendation: 'Contre-indication chez les patients diabétiques ou insuffisants rénaux.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'AMIODARONE',
    targetB: 'DRONÉDARONE',
    level: ConstraintLevel.CI,
    mechanism: 'Risque de majoration des effets indésirables cardiaques (allongement de l\'espace QT).',
    recommendation: 'Contre-indication.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'AMPHÉTAMINES',
    targetB: 'IMAO',
    level: ConstraintLevel.CI,
    mechanism: 'Risque de crise hypertensive sévère.',
    recommendation: 'Contre-indication. Respecter un délai de 15 jours après l\'arrêt de l\'IMAO.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'DABIGATRAN',
    targetB: 'KETOCONAZOLE',
    level: ConstraintLevel.CI,
    mechanism: 'Augmentation massive des concentrations plasmatiques de dabigatran par inhibition de la Pgp.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'APOMORPHINE',
    targetB: 'ONDANSETRON',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'hypotension sévère et de perte de connaissance.',
    recommendation: 'Contre-indication.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'BÊTA-BLOQUANTS',
    targetB: 'DILTIAZEM',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Troubles de l\'automatisme (bradycardie excessive, arrêt sinusal), troubles de la conduction sino-auriculaire et auriculo-ventriculaire.',
    recommendation: 'Association déconseillée. Si elle est nécessaire, surveillance clinique et ECG étroite.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'BÊTA-BLOQUANTS',
    targetB: 'VÉRAPAMIL',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Troubles de l\'automatisme, troubles de la conduction et insuffisance cardiaque.',
    recommendation: 'Association déconseillée. Si elle est nécessaire, surveillance clinique et ECG étroite.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'BORTÉZOMIB',
    targetB: 'INDUCTEURS ENZYMATIQUES PUISSANTS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Diminution des concentrations plasmatiques du bortézomib par augmentation de son métabolisme hépatique.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CABOZANTINIB',
    targetB: 'INHIBITEURS PUISSANTS DU CYP3A4',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation des concentrations plasmatiques de cabozantinib par diminution de son métabolisme.',
    recommendation: 'Éviter l\'association ou réduire la dose de cabozantinib.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CANNABIDIOL',
    targetB: 'CLOBAZAM',
    level: ConstraintLevel.PE,
    mechanism: 'Majoration mutuelle des effets sédatifs. Augmentation du métabolite actif du clobazam.',
    recommendation: 'Surveillance clinique. En cas de sédation importante, réduire les doses des deux produits.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'CANNABIDIOL',
    targetB: 'VALPROÏQUE (ACIDE)',
    level: ConstraintLevel.PE,
    mechanism: 'Risque de majoration de la toxicité hépatique (augmentation des transaminases).',
    recommendation: 'Surveillance régulière du bilan hépatique.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'COCAINE',
    targetB: 'BÊTA-BLOQUANTS',
    level: ConstraintLevel.PE,
    mechanism: 'Risque de poussée hypertensive sévère et de spasme coronaire (effet alpha-adrénergique non compensé).',
    recommendation: 'Éviter l\'utilisation de bêta-bloquants en cas d\'intoxication à la cocaïne.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'DACLATASVIR',
    targetB: 'INDUCTEURS ENZYMATIQUES PUISSANTS',
    level: ConstraintLevel.CI,
    mechanism: 'Diminution très importante des concentrations plasmatiques de daclatasvir par augmentation de son métabolisme hépatique.',
    recommendation: 'Contre-indication (ex: rifampicine, phénytoïne, phénobarbital, millepertuis).',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'DASATINIB',
    targetB: 'INDUCTEURS ENZYMATIQUES PUISSANTS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Diminution des concentrations plasmatiques de dasatinib.',
    recommendation: 'Association déconseillée.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'DOMPERIDONE',
    targetB: 'INHIBITEURS PUISSANTS DU CYP3A4',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'augmentation des concentrations plasmatiques de dompéridone et majoration du risque d\'allongement de l\'espace QT.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'TRAMADOL',
    targetB: 'ISRS',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'apparition d\'un syndrome sérotoninergique. Diminution de l\'effet antalgique du tramadol par inhibition du CYP2D6.',
    recommendation: 'Surveillance clinique étroite des signes de syndrome sérotoninergique.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'WARFARINE',
    targetB: 'AMIODARONE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de l\'effet de l\'anticoagulant oral et du risque hémorragique par inhibition de son métabolisme hépatique.',
    recommendation: 'Contrôle plus fréquent de l\'INR. Adaptation de la posologie de l\'AVK.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'IEC',
    targetB: 'DIURETIQUES ÉPARGNEURS DE POTASSIUM',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'hyperkaliémie potentiellement mortelle, notamment chez l\'insuffisant rénal.',
    recommendation: 'Surveillance de la kaliémie et de la créatininémie.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'AINS',
    targetB: 'ANTICOAGULANTS ORAUX',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Majoration du risque hémorragique (agression de la muqueuse digestive et inhibition de l\'agrégation plaquettaire par l\'AINS).',
    recommendation: 'Association déconseillée.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'SARTANS',
    targetB: 'DIURETIQUES ÉPARGNEURS DE POTASSIUM',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'hyperkaliémie potentiellement mortelle.',
    recommendation: 'Surveillance de la kaliémie.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'DIGOXINE',
    targetB: 'VÉRAPAMIL',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de la digoxinémie par inhibition de la P-glycoprotéine.',
    recommendation: 'Surveillance clinique et adapter la posologie de la digoxine.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'VENLAFAXINE',
    targetB: 'IMAO',
    level: ConstraintLevel.CI,
    mechanism: 'Risque de syndrome sérotoninergique et de poussées hypertensives.',
    recommendation: 'Contre-indication. Respecter un délai entre les deux traitements.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'LOPERAMIDE',
    targetB: 'QUINIDINE',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Augmentation du passage de la barrière hémato-encéphalique du lopéramide par inhibition de la P-glycoprotéine.',
    recommendation: 'Association déconseillée. Risque de dépression respiratoire.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'EDOXABAN',
    targetB: 'INHIBITEURS PUISSANTS DE LA PGP',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation des concentrations plasmatiques d\'edoxaban par inhibition de son transporteur de reflux.',
    recommendation: 'Réduire la dose d\'edoxaban ou surveiller étroitement le risque hémorragique.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'THEOPHYLLINE',
    targetB: 'FLUVOXAMINE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de la théophyllinémie avec risque de surdosage par inhibition du CYP1A2.',
    recommendation: 'Surveillance clinique et de la théophyllinémie.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'TABAC',
    targetB: 'CLOZAPINE',
    level: ConstraintLevel.PE,
    mechanism: 'Diminution des concentrations de clozapine chez les fumeurs par induction du CYP1A2.',
    recommendation: 'Adapter la posologie lors de l\'arrêt du tabac.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'DIGOXINE',
    targetB: 'QUINIDINE',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Augmentation de la digoxinémie (réduction de la clairance rénale et de la sécrétion tubulaire de la digoxine par inhibition de la P-glycoprotéine).',
    recommendation: 'Association déconseillée. Si elle est nécessaire, surveillance clinique, ECG et de la digoxinémie plasmatique ; adapter la posologie de la digoxine.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ALPHA-BLOQUANTS',
    targetB: 'INHIBITEURS PUISSANTS DU CYP3A4',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'augmentation des concentrations plasmatiques de l\'alpha-bloquant et majoration du risque d\'hypotension orthostatique.',
    recommendation: 'Contre-indication (ex: alfuzosine, silodosine, tamsulosine).',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'EPLÉRÉNONE',
    targetB: 'INHIBITEURS PUISSANTS DU CYP3A4',
    level: ConstraintLevel.CI,
    mechanism: 'Risque d\'augmentation des concentrations plasmatiques de l\'éplérénone et majoration du risque d\'hyperkaliémie sévère.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'COLCHICINE',
    targetB: 'CICLOSPORINE',
    level: ConstraintLevel.CI,
    mechanism: 'Risque de majoration des effets indésirables de la colchicine par inhibition de son métabolisme et de son transporteur (PGP).',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'COLCHICINE',
    targetB: 'VÉRAPAMIL',
    level: ConstraintLevel.CI,
    mechanism: 'Risque de majoration de la toxicité de la colchicine.',
    recommendation: 'Contre-indication.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'SILDÉNAFIL',
    targetB: 'ALPHA-BLOQUANTS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Risque d\'hypotension orthostatique symptomatique par addition d\'effets vasodilatateurs.',
    recommendation: 'L\'instauration du traitement par sildénafil doit se faire à la dose la plus faible chez les patients stabilisés sous alpha-bloquants.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'CONTRACEPTIFS HORMONAUX',
    targetB: 'INDUCTEURS ENZYMATIQUES PUISSANTS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Diminution de l\'efficacité contraceptive par augmentation du métabolisme hépatique du contraceptif hormonal.',
    recommendation: 'Utiliser une méthode contraceptive additionnelle de type barrière pendant la durée de l\'association et un cycle suivant l\'arrêt de l\'inducteur.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'LUMÉFANTRINE',
    targetB: 'SUBSTRATS DU CYP2D6',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'augmentation des concentrations plasmatiques du substrat par inhibition de son métabolisme par la luméfantrine.',
    recommendation: 'Surveillance clinique et adapter si besoin la posologie du substrat du CYP2D6.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'MÉTRONIDAZOLE',
    targetB: 'ALCOOL',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Effet antabuse (chaleur, rougeur, vomissements, tachycardie).',
    recommendation: 'Éviter la prise de boissons alcoolisées et de médicaments contenant de l\'alcool pendant le traitement et 24h après.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ANTIBIOTIQUES AMINOSIDES',
    targetB: 'FUROSEMIDE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation du risque d\'ototoxicité et de néphrotoxicité des aminosides par le furosémide.',
    recommendation: 'Surveillance de la fonction rénale et de l\'audition.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'METFORMINE',
    targetB: 'ALCOOL',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Risque majoré d\'acidose lactique en cas d\'intoxication alcoolique aiguë, particulièrement en cas de jeûne, de dénutrition ou d\'insuffisance hépatocellulaire.',
    recommendation: 'Éviter la consommation de boissons alcoolisées et de médicaments contenant de l\'alcool.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'SULFONYLURÉES',
    targetB: 'ALCOOL',
    level: ConstraintLevel.PE,
    mechanism: 'Effet antabuse (chaleur, rougeur, vomissements, tachycardie). Augmentation possible de la réaction hypoglycémique.',
    recommendation: 'Prévenir le patient et éviter la consommation de boissons alcoolisées.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'MÉTHOTREXATE',
    targetB: 'TRIMÉTHOPRIME',
    level: ConstraintLevel.CI,
    mechanism: 'Toxicité hématologique accrue (inhibition de la dihydrofolate réductase).',
    recommendation: 'Contre-indication.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'DIGOXINE',
    targetB: 'AMIODARONE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de la digoxinémie par inhibition de son métabolisme et de sa sécrétion tubulaire.',
    recommendation: 'Point de vigilance : réduire la dose de digoxine de moitié et surveiller la digoxinémie.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'IEC',
    targetB: 'SARTANS',
    level: ConstraintLevel.ASDEC,
    mechanism: 'Risque accru d\'insuffisance rénale, d\'hyperkaliémie et d\'hypotension (double blocage du système rénine-angiotensine).',
    recommendation: 'Association déconseillée.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'ANTIBIOTIQUES AMINOSIDES',
    targetB: 'CICLOSPORINE',
    level: ConstraintLevel.PE,
    mechanism: 'Augmentation de la néphrotoxicité de la ciclosporine.',
    recommendation: 'Surveillance étroite de la fonction rénale.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'PARACÉTAMOL',
    targetB: 'ANTICOAGULANTS ORAUX',
    level: ConstraintLevel.PE,
    mechanism: 'Risque d\'augmentation de l\'effet de l\'anticoagulant oral et du risque hémorragique en cas de prise de paracétamol aux doses maximales (4 g/j) pendant au moins 4 jours.',
    recommendation: 'Contrôle plus fréquent de l\'INR. Surveillance clinique accrue.',
    type: 'pharmacodynamique'
  },
  {
    targetA: 'QUINOLONES',
    targetB: 'CATIONS POLYVALENTS',
    level: ConstraintLevel.PE,
    mechanism: 'Chélation : formation d\'un complexe insoluble diminuant l\'absorption digestive.',
    recommendation: 'Respecter un intervalle de temps (au moins 2 heures) entre les prises.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'TÉTRACYCLINES',
    targetB: 'CATIONS POLYVALENTS',
    level: ConstraintLevel.PE,
    mechanism: 'Chélation : formation d\'un complexe insoluble diminuant l\'absorption digestive.',
    recommendation: 'Respecter un intervalle de temps (au moins 2 heures) entre les prises.',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'HORMONES THYROÏDIENNES',
    targetB: 'CATIONS POLYVALENTS',
    level: ConstraintLevel.PE,
    mechanism: 'Diminution de l\'absorption digestive des hormones thyroïdiennes.',
    recommendation: 'Prendre à distance des sels de fer ou de calcium (plus de 2 heures).',
    type: 'pharmacocinétique'
  },
  {
    targetA: 'ciprofloxacine',
    targetB: 'TOPICAUX GASTRO-INTESTINAUX',
    level: ConstraintLevel.PE,
    mechanism: 'Chélation et diminution de l\'absorption.',
    recommendation: 'Désynchroniser les prises de 2 heures.',
    type: 'pharmacocinétique'
  },
];
