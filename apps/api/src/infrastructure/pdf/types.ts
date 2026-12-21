export interface BeritaAcaraPdfData {
  document: {
    id: string;
    docNumber: string;
    docDate: string;
    createdAt?: string | null;
    status: string;
    isLegacy?: boolean;
    typeKey: string;
    typeLabel: string;
    typePrefix: string;
  };
  unit: {
    name: string;
    code: string;
  };
  creator: {
    fullName: string;
    username: string;
    department?: string | null;
  };
  recipient?: {
    fullName?: string | null;
    department?: string | null;
  } | null;
  event?: {
    id?: string | null;
    eventType: string;
    occurredAt: string;
    ticketNo?: string | null;
    note?: string | null;
    beforeState?: Record<string, unknown> | null;
    afterState?: Record<string, unknown> | null;
  } | null;
  asset?: {
    assetNumber: string;
    description?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    category?: string | null;
    location?: string | null;
    condition?: string | null;
    accessories?: string | null;
    picName?: string | null;
    picDepartment?: string | null;
    spec?: Record<string, string> | null;
  } | null;
}

export interface PmReportPdfData {
  /** Numbered PM report, when document_rules made one. Without it the PDF prints no number. */
  document?: { docNumber?: string | null; docDate?: string | null } | null;
  unit: { name: string; code: string };
  campaignName: string;
  asset: {
    assetNumber: string;
    description?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    hostname?: string | null;
    biosSerial?: string | null;
    location?: string | null;
    picName?: string | null;
    picDepartment?: string | null;
  };
  schedule: {
    plannedAt?: string | null;
    agreedWith?: string | null;
    agreedVia?: string | null;
    revisionCount: number;
    maxRevisions: number;
    /** Latest counted revision, e.g. { requestedBy: "user", reason: "closing" }. */
    lastRevision?: { requestedBy: string; reason?: string | null } | null;
    startedAt?: string | null;
    finishedAt?: string | null;
    overallCondition?: string | null;
    technicianName?: string | null;
    signedByName?: string | null;
    signedAt?: string | null;
    nextDueDate?: string | null;
  };
  /** When the PM Toolkit report.json was received. */
  reportReceivedAt?: string | null;
  items: Array<{
    id: string;
    group: string;
    label: string;
    checkType: "auto" | "manual";
    result?: string | null; // ok | ng | na | check
    source?: string | null; // auto | manual
    value?: string | null;
    note?: string | null;
  }>;
  findings: Array<{
    itemId?: string | null;
    description: string;
    actionTaken?: string | null;
    partReplaced?: string | null;
    followUp?: string | null;
  }>;
  photos: Array<{
    stage: "before" | "after";
    takenAt: string;
    /** null when the file could not be read from storage; the PDF prints a placeholder. */
    bytes: Uint8Array | null;
    mimeType: string;
  }>;
}
