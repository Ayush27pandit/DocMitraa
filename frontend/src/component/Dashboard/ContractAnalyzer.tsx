//
import React, { useState } from "react";
import axios from "axios";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

interface ContractSummary {
  summary: string;
  partiesInvolved: string[];
  contractDuration: string;
  paymentTerms: string;
  terminationClause: string;
  riskFactors: string[];
  importantDeadlines: string[];
}

const ContractSummarizer: React.FC = () => {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [data, setData] = useState<ContractSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // PDF → Plain Text Extraction
  const extractTextFromPDF = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    let finalText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      finalText += content.items.map((item: any) => item.str).join(" ") + "\n";
    }
    return finalText;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type === "application/pdf") {
      setPdfFile(file);
      setError("");
    } else {
      setError("Upload a valid PDF file only");
    }
  };

  const handleSummarize = async () => {
    if (!pdfFile) return setError("Upload a contract first");

    setError("");
    setLoading(true);
    setData(null);

    try {
      const text = await extractTextFromPDF(pdfFile);

      const response = await axios.post(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          model: "openai/gpt-oss-20b:free",
          messages: [
            {
              role: "system",
              content: `You are a legal contract AI analysis engine.
Return output STRICTLY in JSON ONLY with this schema: 
{
  "summary": string,
  "partiesInvolved": string[],
  "contractDuration": string,
  "paymentTerms": string,
  "terminationClause": string,
  "riskFactors": string[],
  "importantDeadlines": string[]
}`,
            },
            {
              role: "user",
              content: `Analyze the following contract and extract structured information:\n${text}`,
            },
          ],
        },
        {
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
          },
        }
      );

      const raw = response.data?.choices?.[0]?.message?.content ?? "";
      let json: ContractSummary;

      try {
        json = JSON.parse(raw); // Try parsing output
      } catch {
        throw new Error(
          "AI did not return valid JSON. Try a stricter model or stronger prompt."
        );
      }

      setData(json);
      console.log("Structured JSON:", json);
    } catch (err) {
      console.error(err);
      setError("Failed to analyze contract. Check console.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">AI Contract Summarizer</h1>

      <input
        type="file"
        accept="application/pdf"
        onChange={handleFileChange}
        className="mb-3"
      />

      <button
        onClick={handleSummarize}
        disabled={loading}
        className="px-4 py-2 bg-blue-600 text-white rounded"
      >
        {loading ? "Analyzing..." : "Summarize Contract"}
      </button>

      {error && <p className="text-red-600 mt-4">{error}</p>}

      {data && (
        <div className="mt-6 space-y-4 bg-gray-100 p-4 rounded">
          <h2 className="font-bold text-lg">Contract Summary</h2>

          <p>
            <strong>Summary:</strong> {data.summary}
          </p>

          <div>
            <strong>Parties Involved:</strong>
            <ul className="list-disc ml-6">
              {data.partiesInvolved.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>

          <p>
            <strong>Duration:</strong> {data.contractDuration}
          </p>
          <p>
            <strong>Payment Terms:</strong> {data.paymentTerms}
          </p>
          <p>
            <strong>Termination Clause:</strong> {data.terminationClause}
          </p>

          <div>
            <strong>Risk Factors:</strong>
            <ul className="list-disc ml-6">
              {data.riskFactors.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          <div>
            <strong>Important Deadlines:</strong>
            <ul className="list-disc ml-6">
              {data.importantDeadlines.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default ContractSummarizer;
