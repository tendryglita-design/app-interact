import { Drug, InteractionResult } from "../types";
import { GoogleGenAI, Type } from "@google/genai";

let aiInstance: GoogleGenAI | null = null;
const MODEL_NAME = "gemini-3-flash-preview";

function getAI() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured. Please add it to your secrets.");
    }
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
}

/**
 * Fetches the metabolic profile (CYP450) of a drug using Gemini API directly.
 */
export async function discoverDrugProfile(drugName: string): Promise<Partial<Drug> | null> {
  if (!drugName) return null;

  try {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analysez le profil métabolique détaillé du médicament "${drugName}" selon les standards ANSM et HUG. 
      Retournez un objet JSON avec :
      - name: nom de la molécule
      - classes: liste des classes thérapeutiques
      - interactions: liste d'objets avec :
        - cypName: un des types (1A2, 2B6, 2C8, 2C9, 2C19, 2D6, 2E1, 3A4/5, Pgp)
        - role: substrate, inhibitor ou inducer
        - strength: major, minor, strong ou moderate
        - hasActiveMetabolite: boolean`,
      config: {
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
                  cypName: { type: Type.STRING },
                  role: { type: Type.STRING },
                  strength: { type: Type.STRING },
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

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    
    const data = JSON.parse(text);
    return {
      id: drugName.toLowerCase().replace(/\s+/g, '_'),
      ...data
    };
  } catch (error: any) {
    console.error("AI discovery error:", error);
    throw error;
  }
}

/**
 * Uses Gemini API to analyze interactions for a set of drugs.
 */
export async function analyzeInteractionsWithAI(drugs: Drug[]): Promise<InteractionResult[]> {
  if (drugs.length < 2) return [];

  try {
    const ai = getAI();
    const drugNames = drugs.map(d => d.name).join(", ");
    
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analysez les interactions médicamenteuses potentielles entre les molécules suivantes : ${drugNames}. 
      Retournez un tableau JSON d'objets avec severity, mechanism, recommendation et constraintLevel.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              severity: { type: Type.STRING },
              mechanism: { type: Type.STRING },
              recommendation: { type: Type.STRING },
              constraintLevel: { type: Type.STRING }
            },
            required: ["severity", "mechanism", "recommendation"]
          }
        }
      }
    });
    
    const text = response.text;
    return text ? JSON.parse(text) : [];
  } catch (error: any) {
    console.error("AI interaction analysis error:", error);
    return [];
  }
}

/**
 * Uses Gemini AI to scan / extract drug names from a photograph of a prescription or drug box.
 */
export async function extractDrugsFromImage(base64Image: string, availableDrugs: string[]): Promise<string[]> {
  try {
    const ai = getAI();
    const cleanBase64 = base64Image.split(',')[1] || base64Image;
    const part = {
      inlineData: {
        data: cleanBase64,
        mimeType: "image/jpeg"
      }
    };
    
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        part,
        `Vous êtes un pharmacien expert. Analysez l'image fournie (médicament, ordonnance, boîte, etc.).
        Extrayez TOUTES les molécules thérapeutiques actives (DCI) visibles.
        Faites correspondre les éléments trouvés avec la liste de référence suivante si possible, sinon listez-les proprement :
        ${availableDrugs.join(", ")}
        
        Retournez UNIQUEMENT un tableau JSON de chaînes de caractères (ex: ["Aspirine", "Apixaban"]). Ne mettez aucune explication autour.`
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });
    
    const text = response.text;
    return text ? JSON.parse(text) : [];
  } catch (error: any) {
    console.error("AI image OCR error:", error);
    return [];
  }
}

