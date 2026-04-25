import { GoogleGenAI, Type } from "@google/genai";
import { Drug, InteractionResult, Severity, Role, ConstraintLevel } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Fetches the metabolic profile (CYP450) of a drug using AI.
 */
export async function discoverDrugProfile(drugName: string): Promise<Partial<Drug> | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Analysez le profil métabolique détaillé du médicament "${drugName}".
      Sources prioritaires : 
      1. Thésaurus des interactions médicamenteuses de l'ANSM (France).
      2. Tableaux des interactions cytochrome P450 des HUG (Genève).
      
      Si vous ne trouvez pas d'interaction spécifique CYP pour cette molécule, recherchez les impacts sur la P-gp ou les interactions pharmacodynamiques (ex: allongement QT, risque hémorragique).`,
      config: {
        systemInstruction: "Vous êtes un pharmacologue clinique expert. Vous devez fournir des données structurées basées sur les référentiels ANSM et HUG.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            classes: { type: Type.ARRAY, items: { type: Type.STRING } },
            interactions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  cypName: { type: Type.STRING, description: "Ex: 3A4, 2D6, 2C9" },
                  role: { type: Type.STRING, enum: ["substrate", "inhibitor", "inducer"] },
                  strength: { type: Type.STRING, enum: ["major", "minor", "strong", "moderate", "weak"] },
                  hasActiveMetabolite: { type: Type.BOOLEAN }
                },
                required: ["cypName", "role", "strength"]
              }
            }
          },
          required: ["name", "classes", "interactions"]
        }
      }
    });

    const data = JSON.parse(response.text);
    return {
      id: drugName.toLowerCase().replace(/\s+/g, '_'),
      ...data
    };
  } catch (error) {
    console.error("AI discovery error:", error);
    return null;
  }
}

/**
 * Uses AI to analyze interactions for a set of drugs when database rules are insufficient.
 */
export async function analyzeInteractionsWithAI(drugs: Drug[]): Promise<InteractionResult[]> {
  if (drugs.length < 2) return [];

  try {
    const drugNames = drugs.map(d => d.name).join(", ");
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Analysez les interactions médicamenteuses potentielles entre les molécules suivantes : ${drugNames}.
      Concentrez-vous sur les aspects pharmacocinétiques (CYP450, Pgp) et pharmacodynamiques. 
      Indiquez le niveau de contrainte ANSM estimé (CI, ASDEC, PE, APEC) si applicable.`,
      config: {
        systemInstruction: "Vous êtes un assistant médical de pharmacovigilance. Fournissez des alertes précises et sourcées.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: "Ex: Pharmacocinétique, Pharmacodynamique" },
              severity: { type: Type.STRING, enum: ["low", "moderate", "high"] },
              mechanism: { type: Type.STRING },
              recommendation: { type: Type.STRING },
              constraintLevel: { type: Type.STRING, enum: ["CI", "ASDEC", "PE", "APEC"] },
              cypName: { type: Type.STRING }
            },
            required: ["type", "severity", "mechanism", "recommendation"]
          }
        }
      }
    });

    return JSON.parse(response.text);
  } catch (error) {
    console.error("AI interaction analysis error:", error);
    return [];
  }
}
