export interface ResumeJSON {
  basics: {
    name: string;
    headline?: string;
    email?: string;
    phone?: string;
    location?: string;
    links?: string[];
  };
  summary?: string;
  skills?: string[];
  work: WorkExperience[];
  education?: Education[];
  certifications?: string[];
}

export interface WorkExperience {
  company: string;
  position: string;
  start?: string; // YYYY-MM format
  end?: string | null; // YYYY-MM format or null for present
  location?: string;
  bullets?: string[]; // max 7 items, max 220 chars each
}

export interface Education {
  institution: string;
  degree: string;
  start?: string; // YYYY-MM format
  end?: string; // YYYY-MM format
}

// JSON Schema for validation
export const RESUME_JSON_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "ResumeJSON",
  type: "object",
  required: ["basics", "work"],
  properties: {
    basics: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string" },
        headline: { type: "string" },
        email: { type: "string" },
        phone: { type: "string" },
        location: { type: "string" },
        links: { type: "array", items: { type: "string" } }
      }
    },
    summary: { type: "string" },
    skills: { type: "array", items: { type: "string" } },
    work: {
      type: "array",
      items: {
        type: "object",
        required: ["company", "position"],
        properties: {
          company: { type: "string" },
          position: { type: "string" },
          start: { type: "string", description: "YYYY-MM" },
          end: { 
            type: ["string", "null"], 
            description: "YYYY-MM or null for present" 
          },
          location: { type: "string" },
          bullets: { 
            type: "array", 
            items: { 
              type: "string", 
              maxLength: 220 
            }, 
            maxItems: 7 
          }
        }
      }
    },
    education: {
      type: "array",
      items: {
        type: "object",
        properties: {
          institution: { type: "string" },
          degree: { type: "string" },
          start: { type: "string" },
          end: { type: "string" }
        }
      }
    },
    certifications: { 
      type: "array", 
      items: { type: "string" } 
    }
  }
};

export interface SessionData {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
  currency: string;
  country: string;
  discountEligible: boolean;
  shareToken?: string;
}

export interface UploadData {
  id: string;
  sessionId: string;
  type: 'PDF' | 'DOCX' | 'LINKEDIN';
  sourceUrl?: string;
  storageKey: string;
  status: 'RECEIVED' | 'PARSED' | 'FAILED';
  error?: string;
  createdAt: Date;
}

export interface ResumeData {
  id: string;
  sessionId: string;
  uploadId: string;
  json: string; // JSON string of ResumeJSON
  editPatch?: string; // JSON patch for edits
  templateId: string;
  previewKey?: string;
  finalPdfKey?: string;
  finalTxtKey?: string;
  ready: boolean;
  createdAt: Date;
  updatedAt: Date;
}