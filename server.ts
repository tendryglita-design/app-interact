import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import { GoogleGenAI, Type } from "@google/genai";

// Compatibility for ESM and CJS
const getFilename = () => {
  try {
    return fileURLToPath(import.meta.url);
  } catch (e) {
    return __filename;
  }
};
const getDirname = () => {
  try {
    return path.dirname(fileURLToPath(import.meta.url));
  } catch (e) {
    return __dirname;
  }
};

const _filename = getFilename();
const _dirname = getDirname();

let genAI: GoogleGenAI | null = null;
const MODEL_NAME = "gemini-1.5-flash"; 

function getAI() {
  if (!genAI) {
    let apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === "" || apiKey === "undefined") {
      console.error("Critical: GEMINI_API_KEY is missing on server.");
      throw new Error("Configuration de l'IA manquante (GEMINI_API_KEY).");
    }
    const sanitizedKey = apiKey.trim().replace(/^["']|["']$/g, '').trim();
    genAI = new GoogleGenAI({ apiKey: sanitizedKey });
  }
  return genAI;
}

export const app = express();
app.use(cors()); // Enable CORS for mobile apps

async function createServer() {
  const PORT = 3000;

  app.use(express.json());

  // Health Check
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      syncStatus: "active",
      sources: ["ANSM Thesaurus 2024", "HUG CYP Table 2025"],
      timestamp: new Date().toISOString() 
    });
  });

  // AI Health Check for Front-end (Checking environment variable only)
  app.get("/api/ai/health", (req, res) => {
    const key = process.env.GEMINI_API_KEY;
    res.json({ 
      hasKey: !!key && key !== "undefined" && key !== "",
      mode: "direct"
    });
  });

  app.get("/api/stats", (req, res) => {
    res.json({
      activeUsers: Math.floor(Math.random() * 100),
      sessionDuration: "12m",
      serverVersion: "1.2.0"
    });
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
