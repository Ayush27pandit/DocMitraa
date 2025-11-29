import { Request, Response } from "express";
import multer from "multer";
import axios from "axios";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed"));
    }
  },
}).single("pdf");

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const FREE_MODEL = "google/gemini-flash-1.5-8b"; // Free tier model

interface ContractAnalysis {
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
  duration: {
    effectiveDate?: string;
    expirationDate?: string;
    duration?: string;
  };
  paymentTerms: {
    amount?: string;
    currency?: string;
    schedule?: string;
    method?: string;
  };
  terminationClause: {
    conditions: string[];
    noticePeriod?: string;
    penalties?: string[];
  };
  confidentiality: {
    clauses: string[];
    restrictions: string[];
  };
  riskAndObligations: {
    party1Obligations: string[];
    party2Obligations: string[];
    risks: string[];
    warranties: string[];
  };
  aiSummary: string;
}

// Promisify multer upload
const runUpload = (req: Request, res: Response): Promise<void> =>
  new Promise((resolve, reject) => {
    upload(req, res, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });

export const contractAnalyzerController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // Handle file upload
    await runUpload(req, res);

    if (!req.file) {
      res.status(400).json({ message: "No PDF file provided" });
      return;
    }

    // Extract text from PDF
    const pdfParseModule = await import("pdf-parse");
    const pdfParse = (pdfParseModule as any).default || (pdfParseModule as any);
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

    // Build LLM Prompt
    const prompt = `Analyze the following contract and extract structured information. 
Return ONLY valid JSON matching this structure (no markdown or explanations):

{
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
  "duration": {
    "effectiveDate": "Start date",
    "expirationDate": "End date if applicable",
    "duration": "Contract duration"
  },
  "paymentTerms": {
    "amount": "Payment amount",
    "currency": "Currency",
    "schedule": "Payment schedule",
    "method": "Payment method"
  },
  "terminationClause": {
    "conditions": ["Conditions for termination"],
    "noticePeriod": "Notice period required",
    "penalties": ["Penalties or consequences"]
  },
  "confidentiality": {
    "clauses": ["Confidentiality clauses"],
    "restrictions": ["Restrictions on information sharing"]
  },
  "riskAndObligations": {
    "party1Obligations": ["List of obligations for party 1"],
    "party2Obligations": ["List of obligations for party 2"],
    "risks": ["Identified risks"],
    "warranties": ["Warranties provided"]
  },
  "aiSummary": "Comprehensive summary (3-4 sentences) highlighting key points, risks, and important clauses"
}

Contract text:
${contractText.substring(0, 12000)}
`;

    // Call OpenRouter API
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
            "X-Title": "DocMitra Contract Analyzer",
          },
        }
      );
    } catch (error) {
      // Fallback if model doesn't support JSON mode
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        try {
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
                "X-Title": "DocMitra Contract Analyzer",
              },
            }
          );
        } catch (fallbackError) {
          console.error("OpenRouter API Error:", fallbackError);
          res.status(500).json({
            message: "Failed to analyze contract with AI service",
            error: axios.isAxiosError(fallbackError)
              ? fallbackError.response?.data?.error?.message ||
                fallbackError.message
              : "Unknown error",
          });
          return;
        }
      } else {
        console.error("OpenRouter API Error:", error);
        res.status(500).json({
          message: "Failed to analyze contract with AI service",
          error: axios.isAxiosError(error)
            ? error.response?.data?.error?.message || error.message
            : "Unknown error",
        });
        return;
      }
    }

    // Parse LLM Response
    const responseContent = completion?.data?.choices?.[0]?.message?.content;
    if (!responseContent) {
      res.status(500).json({ message: "Failed to get response from LLM" });
      return;
    }

    let structuredData: ContractAnalysis;
    try {
      structuredData = JSON.parse(responseContent);
    } catch {
      // Try to extract JSON from markdown code blocks
      const jsonMatch = responseContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        structuredData = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("LLM returned invalid JSON format");
      }
    }

    // Success Response
    res.status(200).json({
      message: "Contract analyzed successfully",
      data: structuredData,
    });
  } catch (error) {
    console.error("Contract Analyzer Error:", error);
    res.status(500).json({
      message: "Error processing contract",
      error: (error as Error).message,
    });
  }
};
