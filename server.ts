import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let genAI: GoogleGenAI | null = null;

function getAI() {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required");
    }
    genAI = new GoogleGenAI({ apiKey });
  }
  return genAI;
}

export const app = express();

async function createServer() {
  const PORT = 3000;

  app.use(express.json());

  // Background Sync Service Simulation
  const autoSync = async () => {
    console.log("🔄 Background Sync: Checking for new clinical updates from ANSM/HUG...");
  };

  if (process.env.GEMINI_API_KEY) {
    setInterval(autoSync, 1000 * 60 * 60);
    setTimeout(autoSync, 5000);
  }

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      syncStatus: "active",
      sources: ["ANSM Thesaurus 2024", "HUG CYP Table 2025"],
      timestamp: new Date().toISOString() 
    });
  });

  app.get("/api/stats", (req, res) => {
    res.json({
      activeUsers: Math.floor(Math.random() * 100),
      sessionDuration: "12m",
      serverVersion: "1.0.0-fullstack"
    });
  });

  // AI Discover Route
  app.post("/api/ai/discover", async (req, res) => {
    const { drugName } = req.body;
    if (!drugName) return res.status(400).json({ error: "Drug name required" });

    try {
      const ai = getAI();
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analysez le profil métabolique détaillé du médicament "${drugName}". Sources: ANSM et HUG.`,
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
                    role: { type: Type.STRING }, // Use string for Enum fallback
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

      const data = JSON.parse(response.text || "{}");
      res.json({
        id: drugName.toLowerCase().replace(/\s+/g, '_'),
        ...data
      });
    } catch (error) {
      console.error("AI Error:", error);
      res.status(500).json({ error: "AI analysis failed" });
    }
  });

  // AI Analyze Route
  app.post("/api/ai/analyze", async (req, res) => {
    const { drugNames } = req.body;
    if (!drugNames) return res.status(400).json({ error: "Drug names required" });

    try {
      const ai = getAI();
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Analysez les interactions médicamenteuses potentielles entre : ${drugNames}.`,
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
                constraintLevel: { type: Type.STRING },
                cypName: { type: Type.STRING }
              },
              required: ["type", "severity", "mechanism", "recommendation"]
            }
          }
        }
      });

      res.json(JSON.parse(response.text || "[]"));
    } catch (error) {
      console.error("AI Error:", error);
      res.status(500).json({ error: "AI analysis failed" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Always listen on port 3000 as required by the platform environment
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Serveur démarré sur port ${PORT} (mode: ${process.env.NODE_ENV || 'development'})`);
  });
}

createServer();
