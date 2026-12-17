export type ImageMimeType = "image/jpeg" | "image/png" | "image/webp";

export type StoredFile = {
  relativePath: string;
  mimeType: string;
  bytes: number;
};

export type JobStatus = "queued" | "processing" | "ready" | "failed";
export type FulfillmentStatus = "idle" | "generating" | "ordered" | "failed";

export type ShippingAddress = {
  name: string;
  email: string;
  phone?: string;
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zipcode: string;
  country: "US";
};

export type ArteloOrderRecord = {
  mode: "mock" | "api";
  id: string;
  status: string;
  isTestOrder: boolean;
  orderId: string;
};

export type PreviewJob = {
  id: string;
  createdAt: string;
  updatedAt: string;
  deleteAfter: string;
  sessionId: string;
  styleId: string;
  status: JobStatus;
  error?: string;
  uploads: StoredFile[];
  preview?: StoredFile;
  print?: StoredFile;
  provider?: "mock" | "gemini";
  model?: string;
  checkout?: {
    mode: "stripe" | "mock";
    sessionId: string;
    url: string;
  };
  paidAt?: string;
  shipping?: ShippingAddress;
  fulfillmentStatus: FulfillmentStatus;
  fulfillmentError?: string;
  artelo?: ArteloOrderRecord;
};

export type PublicPreview = {
  id: string;
  createdAt: string;
  deleteAfter: string;
  styleId: string;
  styleName: string;
  status: JobStatus;
  error?: string;
  hasPreview: boolean;
  paid: boolean;
  fulfillmentStatus: FulfillmentStatus;
  fulfillmentError?: string;
  artelo: {
    mode: "mock" | "api";
    id: string;
    status: string;
    isTestOrder: boolean;
  } | null;
  checkoutMode: "stripe" | "mock" | null;
  checkoutSessionId: string | null;
};

export type IntegrationStatus = {
  image: "mock" | "gemini";
  payments: "mock" | "test" | "live";
  printer: "mock" | "test" | "live";
};
