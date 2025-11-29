import { Request, Response } from "express";
import multer from "multer";
import axios from "axios";

import pdfParse from "pdf-parse";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Only PDF files are allowed"));
  },
}).single("pdf");

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const FREE_MODEL = "minimax/minimax-m2"; // alternate: "google/
interface StructuredContract {
  contractType: string;
  parties: {
    party1: {
      name: string;
      role: string;
      contactInfo?: string;
    };
    party2: {
      name: string;
      role: string;
      contactInfo?: string;
    };
  };
  keyTerms: {
    effectiveDate?: string;
    expirationDate?: string;
    duration?: string;
    paymentTerms?: string;
    amount?: string;
    currency?: string;
  };
  obligations: {
    party1Obligations: string[];
    party2Obligations: string[];
  };
  termination: {
    conditions: string[];
    noticePeriod?: string;
  };
  legalClauses: string[];
  summary: string;
}

// ========================
// 🧠 Controller
// ========================
export const contractSummarizeController = async (
  req: Request,
  res: Response
): Promise<void> => {
  // Utility to promisify multer upload
  const runUpload = (): Promise<void> =>
    new Promise((resolve, reject) => {
      upload(req, res, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });

  try {
    // Handle file upload
    await runUpload();

    if (!req.file) {
      res.status(400).json({ message: "No PDF file provided" });
      return;
    }

    // Extract text from PDF
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = (pdfParseModule as any).default || (pdfParseModule as any);

    // Extract text from the uploaded PDF buffer
    const pdfData = await pdfParse(req.file.buffer);
    const contractText = pdfData.text?.trim();

    if (!contractText) {
      res.status(400).json({
        message:
          "Could not extract text from PDF. The PDF might be scanned or empty.",
      });
      return;
    }

    if (!process.env.OPENROUTER_API_KEY) {
      res.status(500).json({
        message:
          "OpenRouter API key not configured. Please set OPENROUTER_API_KEY in environment variables.",
      });
      return;
    }

    // ========================
    // 🧾 Build LLM Prompt
    // ========================
    const prompt = `Analyze the following contract and extract structured information. 
Return ONLY valid JSON matching this structure (no markdown or explanations):

{
  "contractType": "Type of contract (e.g., Employment, Freelance, Rental, etc.)",
  "parties": {
    "party1": {
      "name": "Name of first party",
      "role": "Role (Employer, Landlord, Client, etc.)",
      "contactInfo": "Contact if available"
    },
    "party2": {
      "name": "Name of second party",
      "role": "Role (Employee, Tenant, Contractor, etc.)",
      "contactInfo": "Contact if available"
    }
  },
  "keyTerms": {
    "effectiveDate": "Start date",
    "expirationDate": "End date if applicable",
    "duration": "Contract duration",
    "paymentTerms": "Payment terms/schedule",
    "amount": "Payment amount",
    "currency": "Currency"
  },
  "obligations": {
    "party1Obligations": ["List of obligations for party 1"],
    "party2Obligations": ["List of obligations for party 2"]
  },
  "termination": {
    "conditions": ["Conditions for termination"],
    "noticePeriod": "Notice period required"
  },
  "legalClauses": ["Important legal clauses"],
  "summary": "Brief summary (2-3 sentences)"
}

Contract text:
${contractText.substring(0, 12000)}
`;

    // ========================
    // 🤖 Call OpenRouter API
    // ========================
    let completion;
    try {
      completion = await axios.post(
        OPENROUTER_API_URL,
        {
          model: FREE_MODEL,
          messages: [
            {
              role: "system",
              content:
                "You are a contract analysis expert. Extract structured information and return valid JSON only.",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
          response_format: { type: "json_object" },
          temperature: 0.3,
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            "X-Title": "DocMitra Contract Summarizer",
          },
        }
      );
    } catch (error) {
      // fallback if model doesn't support JSON mode
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        completion = await axios.post(
          OPENROUTER_API_URL,
          {
            model: FREE_MODEL,
            messages: [
              {
                role: "system",
                content:
                  "You are a contract analysis expert. Return only a valid JSON object, no markdown or commentary.",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            temperature: 0.3,
          },
          {
            headers: {
              Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
              "Content-Type": "application/json",
              "X-Title": "DocMitra Contract Summarizer",
            },
          }
        );
      } else {
        console.error("Axios Error:", error);
        throw error;
      }
    }

    // ========================
    // 📦 Parse LLM Response
    // ========================
    const responseContent = completion?.data?.choices?.[0]?.message?.content;
    if (!responseContent) {
      res.status(500).json({ message: "Failed to get response from LLM" });
      return;
    }

    let structuredData: StructuredContract;
    try {
      structuredData = JSON.parse(responseContent);
    } catch {
      const match = responseContent.match(/\{[\s\S]*\}/);
      if (match) structuredData = JSON.parse(match[0]);
      else throw new Error("LLM returned invalid JSON format");
    }

    // ========================
    // ✅ Success Response
    // ========================
    res.status(200).json({
      message: "Contract analyzed successfully",
      data: structuredData,
      extractedText: contractText.substring(0, 500),
    });
  } catch (error) {
    console.error("Contract Summarizer Error:", error);
    res.status(500).json({
      message: "Error processing contract",
      error: (error as Error).message,
    });
  }
};
