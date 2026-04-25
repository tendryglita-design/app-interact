import { Drug, InteractionResult } from "../types";

/**
 * Fetches the metabolic profile (CYP450) of a drug using the server-side AI proxy.
 */
export async function discoverDrugProfile(drugName: string): Promise<Partial<Drug> | null> {
  try {
    const response = await fetch("/api/ai/discover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drugName })
    });
    
    if (!response.ok) throw new Error("AI Discovery failed");
    return await response.json();
  } catch (error) {
    console.error("AI discovery error:", error);
    return null;
  }
}

/**
 * Uses the server-side AI proxy to analyze interactions for a set of drugs.
 */
export async function analyzeInteractionsWithAI(drugs: Drug[]): Promise<InteractionResult[]> {
  if (drugs.length < 2) return [];

  try {
    const drugNames = drugs.map(d => d.name).join(", ");
    const response = await fetch("/api/ai/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drugNames })
    });
    
    if (!response.ok) throw new Error("AI Analysis failed");
    return await response.json();
  } catch (error) {
    console.error("AI interaction analysis error:", error);
    return [];
  }
}
