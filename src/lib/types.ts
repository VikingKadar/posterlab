import type { OrderSelection } from "@/lib/product";

export type ImageMimeType = "image/jpeg" | "image/png" | "image/webp";

export type StoredFile = {
  relativePath: string;
  mimeType: string;
  bytes: number;
};

export type JobStatus = "queued" | "processing" | "ready" | "failed";
export type FulfillmentStatus = "idle" | "generating" | "ordered" | "failed" | "cancelled";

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

export type PrintMeta = {
  width: number;
  height: number;
  dpi: number;
  upscaleProvider: "topaz" | "local";
  model: string;
  processId?: string;
};

export type CheckoutTrackingContext = {
  ip?: string;
  userAgent?: string;
  fbp?: string;
  fbc?: string;
};

export type OrderAmounts = {
  subtotalCents: number;
  physicalCents: number;
  taxCents: number;
  shippingCents: number;
};

export type CheckoutRecord = {
  mode: "stripe" | "mock";
  sessionId: string;
  url: string;
  eventId: string;
  selection: OrderSelection;
  /** Amount due before payment, then actual gross received. */
  amountCents: number;
  amounts?: OrderAmounts;
  /** Reference to a revocable grant. Never from browser JSON or Stripe metadata. */
  privacyRef?: string;
  /** Legacy records only, never used to measure orders. */
  tracking?: CheckoutTrackingContext;
};

export type PaidSession = {
  sessionId: string;
  paymentIntentId?: string | null;
  selection: OrderSelection;
  amountCents: number;
  amounts?: OrderAmounts;
  paidAt: string;
  /** True when a second, different session was paid for an already-paid preview. */
  needsReview?: boolean;
};

export type PreviewJob = {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Deletion deadline for an unpurchased preview (24–72h). Paid jobs use deliveredAt + 30d. */
  deleteAfter: string;
  sessionId: string;
  visitorId?: string;
  clientIp?: string;
  styleId: string;
  status: JobStatus;
  error?: string;
  errorCode?: string;
  uploads: StoredFile[];
  /** Original, unwatermarked 2K generation. Private; used by Topaz after purchase. */
  originalPreview?: StoredFile;
  /** Watermarked JPEG shown before payment (<= 800px). */
  preview?: StoredFile;
  previewNum?: number;
  previewCompletedAt?: string;
  loadTimeMs?: number;
  provider?: "mock" | "gemini";
  model?: string;
  print?: StoredFile;
  printMeta?: PrintMeta;
  checkout?: CheckoutRecord;
  /** Server quotes only. Do not retain older links, addresses or consent. */
  previousQuotes?: Pick<CheckoutRecord, "sessionId" | "selection" | "amountCents" | "amounts">[];
  /** A verified charge for this preview needs reconciliation before further work. */
  paymentHold?: boolean;
  paidAt?: string;
  deliveredAt?: string;
  shipping?: ShippingAddress;
  fulfillmentStatus: FulfillmentStatus;
  fulfillmentError?: string;
  giftReveal?: StoredFile;
  artelo?: ArteloOrderRecord;
  /** Every distinct paid Stripe session (older-tab and second-charge safety). */
  paidSessions?: PaidSession[];
  /** True when more than one session was paid for the same preview and a human must reconcile. */
  needsReview?: boolean;
  /** Set when the customer cancels within the 1-hour window, before Artelo submission. */
  cancelledAt?: string;
  /** Persisted before contacting Stripe. A timeout is not proof the refund failed. */
  refundRequestedAt?: string;
  /** Stripe refund id (or local mock id), set once when the cancellation refund succeeds. */
  refundId?: string;
  /** Stripe payment intent id used for cancellation refunds. */
  paymentIntentId?: string | null;
  expectedDelivery?: string;
  orderTracking?: {
    purchaseEventId?: string;
    meta?: { status: "sent" | "failed" | "skipped"; sentAt?: string };
    posthog?: { status: "sent" | "failed" | "skipped"; sentAt?: string };
  };
  orderEmail?: {
    status: "sent" | "stored" | "skipped" | "failed";
    provider: "resend" | "local" | "none";
    path?: string;
    sentAt?: string;
  };
  attribution?: {
    firstTouch?: Record<string, string | number | undefined>;
    lastTouch?: Record<string, string | number | undefined>;
  };
};

export type PublicPreview = {
  id: string;
  createdAt: string;
  deleteAfter: string | null;
  styleId: string;
  styleName: string;
  status: JobStatus;
  error?: string;
  errorCode?: string;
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
  previewNum: number | null;
  previewsLeft: number;
  loadTimeMs: number | null;
  giftRevealReady: boolean;
  digitalFileReady: boolean;
  orderSelection: OrderSelection | null;
  needsReview: boolean;
  purchaseEventId: string | null;
  expectedDelivery: string | null;
};

export type IntegrationStatus = {
  image: "mock" | "gemini";
  payments: "mock" | "test" | "live";
  printer: "mock" | "test" | "live";
};
