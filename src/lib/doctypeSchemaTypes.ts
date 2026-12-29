export type SelectOptionItem = string | { v: string; l: string };

export interface DocTypeFieldSchema {
  /** Frappe fieldname */
  n: string;
  /** Frappe fieldtype */
  t: string;
  /** Arabic label */
  l?: string;
  /** English label (when different from l) */
  le?: string;
  /** Options: Link target DocType, Table child DocType, or Select options array */
  o?: string | SelectOptionItem[];
  /** Mandatory (reqd = 1) */
  r?: 1;
  /** Read only */
  ro?: 1;
  /** Default value */
  d?: string;
  /** Frappe depends_on expression */
  dep?: string;
  /** Collapsible section */
  col?: 1;
  /** Shown in list view */
  lv?: 1;
  /** Custom NMU field */
  c?: 1;
}

export interface DocTypeChildColumnSchema {
  n: string;
  t: string;
  l?: string;
  o?: string | string[];
  r?: 1;
  ro?: 1;
  d?: string;
}

export interface DocTypeSchema {
  dt: string;
  ar: string;
  issingle?: number;
  is_submittable?: number;
  autoname?: string;
  title_field?: string;
  f: DocTypeFieldSchema[];
  tables: Record<string, DocTypeChildColumnSchema[]>;
}

export interface LinkOption {
  value: string;
  label: string;
  id?: string;
  meta?: Record<string, unknown>;
}

export interface DocTypeSchemaApiResponse {
  schema: DocTypeSchema | null;
  linkOptions: Record<string, LinkOption[]>;
}

export interface FieldAuditEntry {
  by: string;
  role?: string;
  at: string;
  oldVal?: string;
  newVal?: string;
  label?: string;
}
