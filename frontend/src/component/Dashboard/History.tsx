import * as React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Upload,
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import axios from "axios";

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

const ContractSummarize = () => {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contractData, setContractData] = useState<StructuredContract | null>(
    null
  );
  const [extractedText, setExtractedText] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type !== "application/pdf") {
        setError("Please upload a PDF file");
        return;
      }
      setFile(selectedFile);
      setError(null);
      setContractData(null);
      setExtractedText(null);
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Please select a PDF file");
      return;
    }

    setLoading(true);
    setError(null);
    setContractData(null);
    setExtractedText(null);

    try {
      const formData = new FormData();
      formData.append("pdf", file);

      const response = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/contract-summarize`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      if (response.data.data) {
        setContractData(response.data.data);
        setExtractedText(response.data.extractedText || null);
      }
    } catch (err) {
      const error = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setError(
        error.response?.data?.message ||
          error.message ||
          "Failed to process contract"
      );
      console.error("Error uploading contract:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          Contract Summarizer
        </h2>
        <p className="text-muted-foreground">
          Upload a PDF contract to extract structured information using AI
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload Contract PDF</CardTitle>
          <CardDescription>
            Select a PDF file containing your contract to analyze
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pdf-upload">PDF File</Label>
            <Input
              id="pdf-upload"
              type="file"
              accept="application/pdf"
              onChange={handleFileChange}
              disabled={loading}
            />
          </div>

          {file && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="h-4 w-4" />
              <span>{file.name}</span>
              <span className="text-xs">
                ({(file.size / 1024 / 1024).toFixed(2)} MB)
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 p-3 rounded-md">
              <AlertCircle className="h-4 w-4" />
              <span>{error}</span>
            </div>
          )}

          <Button
            onClick={handleUpload}
            disabled={!file || loading}
            className="w-full"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                Analyze Contract
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {contractData && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>Contract analyzed successfully</span>
          </div>

          {/* Contract Type */}
          <Card>
            <CardHeader>
              <CardTitle>Contract Type</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-semibold">
                {contractData.contractType}
              </p>
            </CardContent>
          </Card>

          {/* Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {contractData.summary}
              </p>
            </CardContent>
          </Card>

          {/* Parties */}
          <Card>
            <CardHeader>
              <CardTitle>Parties</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="font-semibold mb-2">
                  {contractData.parties.party1.name}
                </h4>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium">Role:</span>{" "}
                  {contractData.parties.party1.role}
                </p>
                {contractData.parties.party1.contactInfo && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium">Contact:</span>{" "}
                    {contractData.parties.party1.contactInfo}
                  </p>
                )}
              </div>
              <div>
                <h4 className="font-semibold mb-2">
                  {contractData.parties.party2.name}
                </h4>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium">Role:</span>{" "}
                  {contractData.parties.party2.role}
                </p>
                {contractData.parties.party2.contactInfo && (
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium">Contact:</span>{" "}
                    {contractData.parties.party2.contactInfo}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Key Terms */}
          <Card>
            <CardHeader>
              <CardTitle>Key Terms</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {contractData.keyTerms.effectiveDate && (
                <div>
                  <span className="font-medium">Effective Date:</span>{" "}
                  {contractData.keyTerms.effectiveDate}
                </div>
              )}
              {contractData.keyTerms.expirationDate && (
                <div>
                  <span className="font-medium">Expiration Date:</span>{" "}
                  {contractData.keyTerms.expirationDate}
                </div>
              )}
              {contractData.keyTerms.duration && (
                <div>
                  <span className="font-medium">Duration:</span>{" "}
                  {contractData.keyTerms.duration}
                </div>
              )}
              {contractData.keyTerms.paymentTerms && (
                <div>
                  <span className="font-medium">Payment Terms:</span>{" "}
                  {contractData.keyTerms.paymentTerms}
                </div>
              )}
              {contractData.keyTerms.amount && (
                <div>
                  <span className="font-medium">Amount:</span>{" "}
                  {contractData.keyTerms.currency &&
                    `${contractData.keyTerms.currency} `}
                  {contractData.keyTerms.amount}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Obligations */}
          <Card>
            <CardHeader>
              <CardTitle>Obligations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {contractData.obligations.party1Obligations.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">
                    {contractData.parties.party1.name} Obligations
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    {contractData.obligations.party1Obligations.map(
                      (obligation, index) => (
                        <li key={index}>{obligation}</li>
                      )
                    )}
                  </ul>
                </div>
              )}
              {contractData.obligations.party2Obligations.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">
                    {contractData.parties.party2.name} Obligations
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    {contractData.obligations.party2Obligations.map(
                      (obligation, index) => (
                        <li key={index}>{obligation}</li>
                      )
                    )}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Termination */}
          {contractData.termination.conditions.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Termination</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {contractData.termination.noticePeriod && (
                  <div>
                    <span className="font-medium">Notice Period:</span>{" "}
                    {contractData.termination.noticePeriod}
                  </div>
                )}
                <div>
                  <span className="font-medium">Termination Conditions:</span>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground mt-2">
                    {contractData.termination.conditions.map(
                      (condition, index) => (
                        <li key={index}>{condition}</li>
                      )
                    )}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Legal Clauses */}
          {contractData.legalClauses.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Important Legal Clauses</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                  {contractData.legalClauses.map((clause, index) => (
                    <li key={index}>{clause}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Extracted Text Preview */}
          {extractedText && (
            <Card>
              <CardHeader>
                <CardTitle>Extracted Text Preview</CardTitle>
                <CardDescription>
                  First 500 characters of extracted text
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {extractedText}...
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};

export default ContractSummarize;
