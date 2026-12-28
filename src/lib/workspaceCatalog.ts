// Exact Verbatim 26-Workspace Layout & Directory from Intlaq ERP (erp.nmu.edu.eg)
// Contains exact `blockOrder`, `charts`, `numberCards`, `quickLists`, `shortcuts` (with exact row splits),
// and `Reports & Masters` Card Groups & Links for ALL 26 public workspaces.

export type WorkspaceBlockType = "number_cards" | "chart" | "shortcuts" | "quick_lists" | "cards";

export interface WorkspaceShortcutItem {
  label: string;
  linkTo: string;
  type: string;
  docView?: string;
  url?: string;
}

export interface WorkspaceLinkItem {
  label: string;
  linkTo: string;
  linkType: string;
  isQueryReport?: boolean;
}

export interface WorkspaceCardGroup {
  label: string;
  links: WorkspaceLinkItem[];
}

export interface WorkspaceQuickListDef {
  label: string;
  docType: string;
}

export interface WorkspaceCatalogEntry {
  id: string;
  nameEn: string;
  labelAr: string;
  blockOrder: WorkspaceBlockType[];
  chartTitle?: string;
  chartTitleEn?: string;
  numberCardLabels?: string[];
  quickLists?: WorkspaceQuickListDef[];
  shortcutsHeader: string;
  /** Optional split index for a second shortcut row (e.g. Stock's 7 standard + 3 NMU custom shortcuts) */
  shortcutSplitIndex?: number;
  cardsHeader: string;
  shortcuts: WorkspaceShortcutItem[];
  cards: WorkspaceCardGroup[];
}

export const WORKSPACE_CATALOG: Record<string, WorkspaceCatalogEntry> = {
  accounting: {
    id: "accounting",
    nameEn: "Accounting",
    labelAr: "المحاسبة",
    blockOrder: ["chart", "number_cards", "shortcuts", "cards"],
    chartTitle: "الربح والخسارة",
    chartTitleEn: "Profit and Loss",
    numberCardLabels: [
      "إجمالي فواتير المبيعات (Outgoing Bills)",
      "إجمالي فواتير المشتريات (Incoming Bills)",
      "إجمالي المقبوضات (Incoming Payment)",
      "إجمالي المدفوعات (Outgoing Payment)",
    ],
    shortcutsHeader: "الاختصارات",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "الشجرة المحاسبية", linkTo: "Account", type: "DocType" },
      { label: "فاتورة مبيعات", linkTo: "Sales Invoice", type: "DocType" },
      { label: "فاتورة مشتريات", linkTo: "Purchase Invoice", type: "DocType" },
      { label: "القيود اليومية", linkTo: "Journal Entry", type: "DocType" },
      { label: "تدوينات المدفوعات", linkTo: "Payment Entry", type: "DocType" },
      { label: "الحسابات المدينة", linkTo: "Accounts Receivable", type: "Report" },
      { label: "دفتر الأستاذ العام", linkTo: "General Ledger", type: "Report" },
      { label: "ميزان المراجعة", linkTo: "Trial Balance", type: "Report" },
      { label: "لوحة المعلومات", linkTo: "Accounts", type: "Dashboard" },
      { label: "Salary Register Net Pay", linkTo: "Salary Register_Net Pay", type: "Report", docView: "List" },
    ],
    cards: [
      {
        label: "الماجستير المحاسبة",
        links: [
          { label: "شركة", linkTo: "Company", linkType: "DocType" },
          { label: "الشجرة المحاسبية", linkTo: "Account", linkType: "DocType" },
          { label: "إعدادات الحسابات", linkTo: "Accounts Settings", linkType: "DocType" },
          { label: "السنة المالية", linkTo: "Fiscal Year", linkType: "DocType" },
          { label: "البعد المحاسبي", linkTo: "Accounting Dimension", linkType: "DocType" },
          { label: "كتاب المالية", linkTo: "Finance Book", linkType: "DocType" },
          { label: "فترة المحاسبة", linkTo: "Accounting Period", linkType: "DocType" },
          { label: "مصطلح الدفع", linkTo: "Payment Term", linkType: "DocType" },
        ],
      },
      {
        label: "المدفوعات",
        links: [
          { label: "تدوينات المدفوعات", linkTo: "Payment Entry", linkType: "DocType" },
          { label: "القيود اليومية", linkTo: "Journal Entry", linkType: "DocType" },
          { label: "قالب إدخال دفتر اليومية", linkTo: "Journal Entry Template", linkType: "DocType" },
          { label: "الشروط والأحكام", linkTo: "Terms and Conditions", linkType: "DocType" },
          { label: "طريقة الدفع", linkTo: "Mode of Payment", linkType: "DocType" },
        ],
      },
      {
        label: "إعدادات الضرائب",
        links: [
          { label: "قالب الضرائب والرسوم على المبيعات", linkTo: "Sales Taxes and Charges Template", linkType: "DocType" },
          { label: "قالب الضرائب والرسوم على المشتريات", linkTo: "Purchase Taxes and Charges Template", linkType: "DocType" },
          { label: "قالب الضريبة البند", linkTo: "Item Tax Template", linkType: "DocType" },
          { label: "الفئة الضريبية", linkTo: "Tax Category", linkType: "DocType" },
          { label: "القاعدة الضريبية", linkTo: "Tax Rule", linkType: "DocType" },
          { label: "فئة حجب الضرائب", linkTo: "Tax Withholding Category", linkType: "DocType" },
        ],
      },
      {
        label: "مركز التكلفة والميزانية",
        links: [
          { label: "دليل مراكز التكلفة", linkTo: "Cost Center", linkType: "DocType" },
          { label: "ميزانية", linkTo: "Budget", linkType: "DocType" },
          { label: "البعد المحاسبي", linkTo: "Accounting Dimension", linkType: "DocType" },
          { label: "تخصيص مركز التكلفة", linkTo: "Cost Center Allocation", linkType: "DocType" },
          { label: "تقرير إنحرافات الموازنة", linkTo: "Budget Variance Report", linkType: "Report", isQueryReport: true },
          { label: "التوزيع الشهري", linkTo: "Monthly Distribution", linkType: "DocType" },
        ],
      },
      {
        label: "متعدد العملات",
        links: [
          { label: "العملة", linkTo: "Currency", linkType: "DocType" },
          { label: "تصريف العملات", linkTo: "Currency Exchange", linkType: "DocType" },
          { label: "إعادة تقييم سعر الصرف", linkTo: "Exchange Rate Revaluation", linkType: "DocType" },
        ],
      },
      {
        label: "الخدمات المصرفية",
        links: [
          { label: "حساب مصرفي", linkTo: "Bank Account", linkType: "DocType" },
          { label: "تخليص البنك", linkTo: "Bank Clearance", linkType: "DocType" },
          { label: "بيان تسوية حساب بنكية", linkTo: "Bank Reconciliation Statement", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "افتتاح واختتام",
        links: [
          { label: "مخطط حسابات المستورد", linkTo: "Chart of Accounts Importer", linkType: "DocType" },
          { label: "قيد إغلاق الفترة", linkTo: "Period Closing Voucher", linkType: "DocType" },
        ],
      },
      {
        label: "إدارة الاشتراك",
        links: [
          { label: "خطة الاشتراك", linkTo: "Subscription Plan", linkType: "DocType" },
          { label: "اشتراك", linkTo: "Subscription", linkType: "DocType" },
          { label: "إعدادات الاشتراك", linkTo: "Subscription Settings", linkType: "DocType" },
        ],
      },
      {
        label: "إدارة المشاركة",
        links: [
          { label: "المساهم", linkTo: "Shareholder", linkType: "DocType" },
          { label: "نقل المشاركة", linkTo: "Share Transfer", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير مخصصة",
        links: [
          { label: "دفتر استاذ عام -  مختصر", linkTo: "دفتر استاذ عام -  مختصر", linkType: "Report", isQueryReport: true },
          { label: "دفتر استاذ عام -  مختصر 2", linkTo: "دفتر استاذ عام -  مختصر 2", linkType: "Report", isQueryReport: true },
          { label: "طباعة نموذج 41", linkTo: "طباعة نموذج 41", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  payables: {
    id: "payables",
    nameEn: "Payables",
    labelAr: "الواجب دفعها (دائنة)",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "الاختصارات",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "فاتورة مشتريات", linkTo: "Purchase Invoice", type: "DocType" },
      { label: "تدوينات المدفوعات", linkTo: "Payment Entry", type: "DocType" },
      { label: "القيود اليومية", linkTo: "Journal Entry", type: "DocType" },
      { label: "الحسابات الدائنة", linkTo: "Accounts Payable", type: "Report" },
    ],
    cards: [
      {
        label: "الفواتير",
        links: [
          { label: "فاتورة مشتريات", linkTo: "Purchase Invoice", linkType: "DocType" },
          { label: "المورد", linkTo: "Supplier", linkType: "DocType" },
        ],
      },
      {
        label: "المدفوعات",
        links: [
          { label: "تدوينات المدفوعات", linkTo: "Payment Entry", linkType: "DocType" },
          { label: "القيود اليومية", linkTo: "Journal Entry", linkType: "DocType" },
          { label: "دفع المصالحة", linkTo: "Payment Reconciliation", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "الحسابات الدائنة", linkTo: "Accounts Payable", linkType: "Report", isQueryReport: true },
          { label: "ملخص الحسابات المستحقة للدفع", linkTo: "Accounts Payable Summary", linkType: "Report", isQueryReport: true },
          { label: "سجل شراء", linkTo: "Purchase Register", linkType: "Report", isQueryReport: true },
          { label: "سجل حركة المشتريات وفقاً للصنف", linkTo: "Item-wise Purchase Register", linkType: "Report", isQueryReport: true },
          { label: "تحليل أوامر الشراء", linkTo: "Purchase Order Analysis", linkType: "Report", isQueryReport: true },
          { label: "العناصر الواردة إلى أن توصف", linkTo: "Received Items To Be Billed", linkType: "Report", isQueryReport: true },
          { label: "ملخص دفتر الأستاذ", linkTo: "Supplier Ledger Summary", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير مخصصة",
        links: [
          { label: "دفتر استاذ عام -  مختصر", linkTo: "دفتر استاذ عام -  مختصر", linkType: "Report", isQueryReport: true },
          { label: "دفتر استاذ عام -  مختصر 2", linkTo: "دفتر استاذ عام -  مختصر 2", linkType: "Report", isQueryReport: true },
          { label: "طباعة نموذج 41", linkTo: "طباعة نموذج 41", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  receivables: {
    id: "receivables",
    nameEn: "Receivables",
    labelAr: "المستحقات للغير (مدينة)",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "الاختصارات",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "فاتورة مبيعات", linkTo: "Sales Invoice", type: "DocType" },
      { label: "فاتورة نقاط البيع", linkTo: "POS Invoice", type: "DocType", docView: "List" },
      { label: "تدوينات المدفوعات", linkTo: "Payment Entry", type: "DocType" },
      { label: "القيود اليومية", linkTo: "Journal Entry", type: "DocType" },
      { label: "الحسابات المدينة", linkTo: "Accounts Receivable", type: "Report" },
      { label: "مركز التكلفة", linkTo: "Cost Center", type: "DocType", docView: "List" },
    ],
    cards: [
      {
        label: "الفواتير",
        links: [
          { label: "فاتورة مبيعات", linkTo: "Sales Invoice", linkType: "DocType" },
          { label: "عميل", linkTo: "Customer", linkType: "DocType" },
        ],
      },
      {
        label: "المدفوعات",
        links: [
          { label: "تدوينات المدفوعات", linkTo: "Payment Entry", linkType: "DocType" },
          { label: "طلب الدفع من قبل المورد", linkTo: "Payment Request", linkType: "DocType" },
          { label: "دفع المصالحة", linkTo: "Payment Reconciliation", linkType: "DocType" },
          { label: "دفع حساب البوابة", linkTo: "Payment Gateway Account", linkType: "DocType" },
        ],
      },
      {
        label: "إنذار الدفع",
        links: [
          { label: "إنذار الدفع", linkTo: "Dunning", linkType: "DocType" },
          { label: "نوع الطلب", linkTo: "Dunning Type", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "الحسابات المدينة", linkTo: "Accounts Receivable", linkType: "Report", isQueryReport: true },
          { label: "ملخص الحسابات المدينة", linkTo: "Accounts Receivable Summary", linkType: "Report", isQueryReport: true },
          { label: "سجل مبيعات", linkTo: "Sales Register", linkType: "Report", isQueryReport: true },
          { label: "سجل حركة مبيعات وفقاً للصنف", linkTo: "Item-wise Sales Register", linkType: "Report", isQueryReport: true },
          { label: "تحليل أوامر المبيعات", linkTo: "Sales Order Analysis", linkType: "Report", isQueryReport: true },
          { label: "مواد سلمت و لم يتم اصدار فواتيرها", linkTo: "Delivered Items To Be Billed", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير مخصصة",
        links: [
          { label: "دفتر استاذ عام -  مختصر", linkTo: "دفتر استاذ عام -  مختصر", linkType: "Report", isQueryReport: true },
          { label: "دفتر استاذ عام -  مختصر 2", linkTo: "دفتر استاذ عام -  مختصر 2", linkType: "Report", isQueryReport: true },
          { label: "طباعة نموذج 41", linkTo: "طباعة نموذج 41", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  "financial-reports": {
    id: "financial-reports",
    nameEn: "Financial Reports",
    labelAr: "التقارير المحاسبية",
    blockOrder: ["cards"],
    shortcutsHeader: "الاختصارات",
    cardsHeader: "التقارير المحاسبية — Financial Reports",
    shortcuts: [],
    cards: [
      {
        label: "Ledgers",
        links: [
          { label: "دفتر الأستاذ العام", linkTo: "General Ledger", linkType: "Report", isQueryReport: true },
          { label: "ملخص دفتر الأستاذ للعملاء", linkTo: "Customer Ledger Summary", linkType: "Report", isQueryReport: true },
          { label: "ملخص دفتر الأستاذ للموردين", linkTo: "Supplier Ledger Summary", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "البيانات المالية",
        links: [
          { label: "ميزان المراجعة", linkTo: "Trial Balance", linkType: "Report", isQueryReport: true },
          { label: "الأرباح والخسائر", linkTo: "Profit and Loss Statement", linkType: "Report", isQueryReport: true },
          { label: "المركز المالي", linkTo: "Balance Sheet", linkType: "Report", isQueryReport: true },
          { label: "التدفق النقدي", linkTo: "Cash Flow", linkType: "Report", isQueryReport: true },
          { label: "القوائم المالية الموحدة", linkTo: "Consolidated Financial Statement", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "الربحية",
        links: [
          { label: "الربح الإجمالي", linkTo: "Gross Profit", linkType: "Report", isQueryReport: true },
          { label: "تحليل الربحية", linkTo: "Profitability Analysis", linkType: "Report", isQueryReport: true },
          { label: "اتجاهات فاتورة المبيعات", linkTo: "Sales Invoice Trends", linkType: "Report", isQueryReport: true },
          { label: "اتجهات فاتورة الشراء", linkTo: "Purchase Invoice Trends", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير أخرى",
        links: [
          { label: "ميزان المراجعة للأطراف", linkTo: "Trial Balance for Party", linkType: "Report", isQueryReport: true },
          { label: "طريقة الدفع بناء على تاريخ الفاتورة", linkTo: "Payment Period Based On Invoice Date", linkType: "Report", isQueryReport: true },
          { label: "عمولة المناديب", linkTo: "Sales Partners Commission", linkType: "Report", isQueryReport: true },
          { label: "رصيد العميل", linkTo: "Customer Credit Balance", linkType: "Report", isQueryReport: true },
          { label: "ملخص دفع المبيعات", linkTo: "Sales Payment Summary", linkType: "Report", isQueryReport: true },
          { label: "العنوان وجهات الاتصال", linkTo: "Address And Contacts", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير مخصصة",
        links: [
          { label: "دفتر استاذ عام -  مختصر", linkTo: "دفتر استاذ عام -  مختصر", linkType: "Report", isQueryReport: true },
          { label: "دفتر استاذ عام -  مختصر 2", linkTo: "دفتر استاذ عام -  مختصر 2", linkType: "Report", isQueryReport: true },
          { label: "طباعة نموذج 41", linkTo: "طباعة نموذج 41", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  "eg-compliance": {
    id: "eg-compliance",
    nameEn: "EG Compliance",
    labelAr: "EG Compliance",
    blockOrder: ["chart", "number_cards", "cards", "shortcuts"],
    chartTitle: "إحصائيات الربط مع الضرائب المصرية",
    chartTitleEn: "ETA Integration Insights",
    numberCardLabels: ["Submitted Invoices", "Valid Invoices", "Invalid Invoices", "Rejected Invoices", "ألغيت (Cancelled)"],
    shortcutsHeader: "روابط الدعم والتوثيق",
    cardsHeader: "EG Compliance — المعاملات والبيانات الرئيسية",
    shortcuts: [
      { label: "تذاكر الدعم الفني", linkTo: "Support Tickets", type: "URL", url: "https://support.axentor.app" },
      { label: "توثيق منظومة الضرائب (ETA)", linkTo: "Documentation", type: "URL", url: "https://axe-docs.frappe.cloud/EG%20Compliance" },
    ],
    cards: [
      {
        label: "المعاملات",
        links: [
          { label: "فاتورة مبيعات", linkTo: "Sales Invoice", linkType: "DocType" },
          { label: "فاتورة نقاط البيع", linkTo: "POS Invoice", linkType: "DocType" },
        ],
      },
      {
        label: "البيانات الرئيسية",
        links: [
          { label: "شركة", linkTo: "Company", linkType: "DocType" },
          { label: "قالب الضرائب والرسوم على المبيعات", linkTo: "Sales Taxes and Charges Template", linkType: "DocType" },
          { label: "عميل", linkTo: "Customer", linkType: "DocType" },
          { label: "وحدة القياس", linkTo: "UOM", linkType: "DocType" },
        ],
      },
      {
        label: "ETA Item Codes",
        links: [
          { label: "الأصناف", linkTo: "Item", linkType: "DocType" },
          { label: "مجموعة الصنف", linkTo: "Item Group", linkType: "DocType" },
          { label: "العلامة التجارية", linkTo: "Brand", linkType: "DocType" },
        ],
      },
      {
        label: "ETA Master Data",
        links: [{ label: "ETA UOM", linkTo: "ETA UOM", linkType: "DocType" }],
      },
      {
        label: "تقارير",
        links: [{ label: "ETA Sales Invoices Status", linkTo: "ETA Sales Invoices Status", linkType: "Report", isQueryReport: true }],
      },
    ],
  },

  buying: {
    id: "buying",
    nameEn: "Buying",
    labelAr: "المشتريات",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "اتجهات امر الشراء",
    chartTitleEn: "Purchase Order Trends",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "الأصناف", linkTo: "Item", type: "DocType" },
      { label: "طلب أصناف", linkTo: "Material Request", type: "DocType" },
      { label: "أمر الشراء", linkTo: "Purchase Order", type: "DocType" },
      { label: "تحليلات المشتريات", linkTo: "Purchase Analytics", type: "Report" },
      { label: "تحليل أوامر الشراء", linkTo: "Purchase Order Analysis", type: "Report" },
      { label: "لوحة المعلومات", linkTo: "Buying", type: "Dashboard" },
    ],
    cards: [
      {
        label: "المشتريات",
        links: [
          { label: "طلب أصناف", linkTo: "Material Request", linkType: "DocType" },
          { label: "أمر الشراء", linkTo: "Purchase Order", linkType: "DocType" },
          { label: "فاتورة مشتريات", linkTo: "Purchase Invoice", linkType: "DocType" },
          { label: "طلب الحصول عرض سعر", linkTo: "Request for Quotation", linkType: "DocType" },
          { label: "التسعيرة من المورد", linkTo: "Supplier Quotation", linkType: "DocType" },
        ],
      },
      {
        label: "الأصناف والاسعار",
        links: [
          { label: "الأصناف", linkTo: "Item", linkType: "DocType" },
          { label: "سعر الصنف", linkTo: "Item Price", linkType: "DocType" },
          { label: "قائمة الأسعار", linkTo: "Price List", linkType: "DocType" },
          { label: "حزم المنتجات", linkTo: "Product Bundle", linkType: "DocType" },
          { label: "مجموعة الصنف", linkTo: "Item Group", linkType: "DocType" },
          { label: "مخطط ترويجي", linkTo: "Promotional Scheme", linkType: "DocType" },
          { label: "قاعدة التسعير", linkTo: "Pricing Rule", linkType: "DocType" },
        ],
      },
      {
        label: "إعدادات",
        links: [
          { label: "إعدادات الشراء", linkTo: "Buying Settings", linkType: "DocType" },
          { label: "قالب الضرائب والرسوم على المشتريات", linkTo: "Purchase Taxes and Charges Template", linkType: "DocType" },
          { label: "قالب الشروط والأحكام", linkTo: "Terms and Conditions", linkType: "DocType" },
        ],
      },
      {
        label: "المورد",
        links: [
          { label: "المورد", linkTo: "Supplier", linkType: "DocType" },
          { label: "مجموعة الموردين", linkTo: "Supplier Group", linkType: "DocType" },
          { label: "اتصال", linkTo: "Contact", linkType: "DocType" },
          { label: "عنوان", linkTo: "Address", linkType: "DocType" },
        ],
      },
      {
        label: "التقارير الرئيسية",
        links: [
          { label: "تحليلات المشتريات", linkTo: "Purchase Analytics", linkType: "Report", isQueryReport: true },
          { label: "تحليل أوامر الشراء", linkTo: "Purchase Order Analysis", linkType: "Report", isQueryReport: true },
          { label: "المورد حكيم المبيعات تحليلات", linkTo: "Supplier-Wise Sales Analytics", linkType: "Report", isQueryReport: true },
          { label: "العناصر المطلوبة للطلب والاستلام", linkTo: "Requested Items to Order and Receive", linkType: "Report", isQueryReport: true },
          { label: "اتجهات امر الشراء", linkTo: "Purchase Order Trends", linkType: "Report", isQueryReport: true },
          { label: "المقتفي المشتريات (Procurement Tracker)", linkTo: "Procurement Tracker", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير أخرى",
        links: [
          { label: "اصناف يمكن طلبه", linkTo: "Items To Be Requested", linkType: "Report", isQueryReport: true },
          { label: "الحركة التاريخية للمشتريات وفقاً للصنف", linkTo: "Item-wise Purchase History", linkType: "Report", isQueryReport: true },
          { label: "شراء اتجاهات الإيصال", linkTo: "Purchase Receipt Trends", linkType: "Report", isQueryReport: true },
          { label: "اتجهات فاتورة الشراء", linkTo: "Purchase Invoice Trends", linkType: "Report", isQueryReport: true },
          { label: "المواد الخام المتعاقد عليها من الباطن", linkTo: "Subcontracted Raw Materials To Be Transferred", linkType: "Report", isQueryReport: true },
          { label: "البند المتعاقد عليه من الباطن", linkTo: "Subcontracted Item To Be Received", linkType: "Report", isQueryReport: true },
          { label: "مقارنة عروض أسعار الموردين", linkTo: "Supplier Quotation Comparison", linkType: "Report", isQueryReport: true },
          { label: "طلبات المواد التي لم ينشأ لها عروض أسعار من الموردين", linkTo: "Material Requests for which Supplier Quotations are not created", linkType: "Report", isQueryReport: true },
          { label: "عناوين الموردين وجهات الاتصال", linkTo: "Address And Contacts", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  stock: {
    id: "stock",
    nameEn: "Stock",
    labelAr: "المخازن",
    blockOrder: ["number_cards", "chart", "shortcuts", "cards"],
    numberCardLabels: ["Total Stock Value", "Total Warehouses", "Total Active Items"],
    chartTitle: "قيمة المخزون حسب المخزن",
    chartTitleEn: "Warehouse wise Stock Value",
    shortcutsHeader: "الوصول السريع",
    shortcutSplitIndex: 7,
    cardsHeader: "المعاملات & التقارير",
    shortcuts: [
      { label: "الأصناف", linkTo: "Item", type: "DocType" },
      { label: "طلب أصناف", linkTo: "Material Request", type: "DocType" },
      { label: "إيصال استلام مشتريات", linkTo: "Purchase Receipt", type: "DocType" },
      { label: "إذن التسليم", linkTo: "Delivery Note", type: "DocType" },
      { label: "سجل المخزن", linkTo: "Stock Ledger", type: "Report" },
      { label: "رصيد المخزون", linkTo: "Stock Balance", type: "Report" },
      { label: "بطاقة الصنف", linkTo: "Item Card", type: "Report", docView: "List" },
      // Row 2 — Exact NMU Custom Quick Actions (`إذن الصرف`, `إذن إضافة`, `نقل أصناف`)
      { label: "إذن الصرف", linkTo: "Stock Entry", type: "DocType", docView: "List" },
      { label: "إذن إضافة", linkTo: "Stock Entry", type: "DocType", docView: "List" },
      { label: "نقل أصناف", linkTo: "Stock Entry", type: "DocType", docView: "List" },
    ],
    cards: [
      {
        label: "كتالوج العناصر",
        links: [
          { label: "الأصناف", linkTo: "Item", linkType: "DocType" },
          { label: "مجموعة الصنف", linkTo: "Item Group", linkType: "DocType" },
          { label: "حزم المنتجات", linkTo: "Product Bundle", linkType: "DocType" },
          { label: "قواعد الشحن", linkTo: "Shipping Rule", linkType: "DocType" },
          { label: "الصنف البديل", linkTo: "Item Alternative", linkType: "DocType" },
          { label: "مادة المصنع", linkTo: "Item Manufacturer", linkType: "DocType" },
        ],
      },
      {
        label: "قيود المخزون",
        links: [
          { label: "طلب أصناف", linkTo: "Material Request", linkType: "DocType" },
          { label: "قيد المخزون", linkTo: "Stock Entry", linkType: "DocType" },
          { label: "إذن التسليم", linkTo: "Delivery Note", linkType: "DocType" },
          { label: "إيصال استلام مشتريات", linkTo: "Purchase Receipt", linkType: "DocType" },
          { label: "قائمة الانتقاء", linkTo: "Pick List", linkType: "DocType" },
          { label: "رحلة التسليم", linkTo: "Delivery Trip", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير الأسهم",
        links: [
          { label: "سجل المخزن", linkTo: "Stock Ledger", linkType: "Report", isQueryReport: true },
          { label: "رصيد المخزون", linkTo: "Stock Balance", linkType: "Report", isQueryReport: true },
          { label: "كمية المخزون المتوقعة", linkTo: "Stock Projected Qty", linkType: "Report", isQueryReport: true },
          { label: "ملخص أرصدة المخزون", linkTo: "stock-balance", linkType: "Page" },
          { label: "التبويب التاريخي للمخزن", linkTo: "Stock Ageing", linkType: "Report", isQueryReport: true },
          { label: "سعر صنف المخزون", linkTo: "Item Price Stock", linkType: "Report", isQueryReport: true },
          { label: "رصيد المخازن حسب المخزن", linkTo: "Warehouse Wise Stock Balance", linkType: "Report" },
        ],
      },
      {
        label: "إعدادات",
        links: [
          { label: "إعدادات المخزون", linkTo: "Stock Settings", linkType: "DocType" },
          { label: "المخازن", linkTo: "Warehouse", linkType: "DocType" },
          { label: "وحدات القياس", linkTo: "UOM", linkType: "DocType" },
          { label: "إعدادات متنوع السلعة", linkTo: "Item Variant Settings", linkType: "DocType" },
          { label: "العلامة التجارية", linkTo: "Brand", linkType: "DocType" },
          { label: "مواصفات الصنف", linkTo: "Item Attribute", linkType: "DocType" },
        ],
      },
      {
        label: "الرقم التسلسلي والدفعة",
        links: [
          { label: "رقم المسلسل", linkTo: "Serial No", linkType: "DocType" },
          { label: "الدفعات", linkTo: "Batch", linkType: "DocType" },
          { label: "انتهاء عقود خدمة الأرقام التسلسلية", linkTo: "Serial No Service Contract Expiry", linkType: "Report" },
          { label: "حالة رقم المسلسل", linkTo: "Serial No Status", linkType: "Report" },
          { label: "انتهاء ضمان الأرقام التسلسلية", linkTo: "Serial No Warranty Expiry", linkType: "Report" },
        ],
      },
      {
        label: "أدوات",
        links: [
          { label: "تسوية المخزون", linkTo: "Stock Reconciliation", linkType: "DocType" },
          { label: "قسيمة التكلفة المحمّلة", linkTo: "Landed Cost Voucher", linkType: "DocType" },
          { label: "قائمة بمحتويات الشحنة", linkTo: "Packing Slip", linkType: "DocType" },
          { label: "فحص الجودة", linkTo: "Quality Inspection", linkType: "DocType" },
          { label: "قالب فحص الجودة", linkTo: "Quality Inspection Template", linkType: "DocType" },
          { label: "رصيد سريع للمخزون", linkTo: "Quick Stock Balance", linkType: "DocType" },
        ],
      },
      {
        label: "التقارير الرئيسية",
        links: [
          { label: "تحليلات المخازن", linkTo: "Stock Analytics", linkType: "Report", isQueryReport: true },
          { label: "توجهات إشعارات التسليم", linkTo: "Delivery Note Trends", linkType: "Report", isQueryReport: true },
          { label: "اتجاهات إيصالات الشراء", linkTo: "Purchase Receipt Trends", linkType: "Report", isQueryReport: true },
          { label: "تحليل أوامر المبيعات", linkTo: "Sales Order Analysis", linkType: "Report", isQueryReport: true },
          { label: "تحليل أوامر الشراء", linkTo: "Purchase Order Analysis", linkType: "Report", isQueryReport: true },
          { label: "تقرير نقص الصنف", linkTo: "Item Shortage Report", linkType: "Report", isQueryReport: true },
          { label: "تاريخ الرصيد حسب الدفعة", linkTo: "Batch-Wise Balance History", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير أخرى",
        links: [
          { label: "العناصر المطلوبة للتحويل", linkTo: "Requested Items To Be Transferred", linkType: "Report", isQueryReport: true },
          { label: "حالة انتهاء صلاحية الدفعة", linkTo: "Batch Item Expiry Status", linkType: "Report", isQueryReport: true },
          { label: "أسعار الصنف", linkTo: "Item Prices", linkType: "Report", isQueryReport: true },
          { label: "مستوى إعادة الطلب الموصى به", linkTo: "Itemwise Recommended Reorder Level", linkType: "Report", isQueryReport: true },
          { label: "تفاصيل متغيرات الصنف", linkTo: "Item Variant Details", linkType: "Report", isQueryReport: true },
          { label: "المواد الخام المتعاقد عليها من الباطن", linkTo: "Subcontracted Raw Materials To Be Transferred", linkType: "Report", isQueryReport: true },
          { label: "البند المتعاقد عليه من الباطن", linkTo: "Subcontracted Item To Be Received", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير مخصصة",
        links: [
          { label: "بطاقة الصنف (Item Card)", linkTo: "Item Card", linkType: "Report", isQueryReport: true },
          { label: "رصيد عُهد الموظفين", linkTo: "Employee Custody Balance", linkType: "Report", isQueryReport: true },
          { label: "نقل العُهدة (Custody Transfer)", linkTo: "Custody Transfer", linkType: "DocType" },
        ],
      },
    ],
  },

  assets: {
    id: "assets",
    nameEn: "Assets",
    labelAr: "الأصول",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "تحليلات قيمة الأصول",
    chartTitleEn: "Asset Value Analytics",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "الأصول", linkTo: "Asset", type: "DocType" },
      { label: "فئة الأصول", linkTo: "Asset Category", type: "DocType" },
      { label: "سجل الأصول الثابتة", linkTo: "Fixed Asset Register", type: "Report" },
      { label: "لوحة المعلومات", linkTo: "Asset", type: "Dashboard" },
    ],
    cards: [
      {
        label: "الأصول",
        links: [
          { label: "الأصول", linkTo: "Asset", linkType: "DocType" },
          { label: "الموقع", linkTo: "Location", linkType: "DocType" },
          { label: "فئة الأصول", linkTo: "Asset Category", linkType: "DocType" },
          { label: "حركة الأصول", linkTo: "Asset Movement", linkType: "DocType" },
        ],
      },
      {
        label: "الصيانة",
        links: [
          { label: "صيانة الأصول", linkTo: "Asset Maintenance", linkType: "DocType" },
          { label: "تعديل قيمة الأصول", linkTo: "Asset Value Adjustment", linkType: "DocType" },
          { label: "إصلاح الأصول", linkTo: "Asset Repair", linkType: "DocType" },
          { label: "رسملة الأصول", linkTo: "Asset Capitalization", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "دفتر حسابات استهلاك الأصول", linkTo: "Asset Depreciation Ledger", linkType: "Report", isQueryReport: true },
          { label: "إستهلاك الأصول والأرصدة", linkTo: "Asset Depreciations and Balances", linkType: "Report", isQueryReport: true },
          { label: "حركة الأصول", linkTo: "Asset Activity", linkType: "Report" },
        ],
      },
    ],
  },

  hr: {
    id: "hr",
    nameEn: "HR",
    labelAr: "الموارد البشرية",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "التعيين مقابل ترك الخدمة",
    chartTitleEn: "Hiring vs Attrition Count",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "الموظف", linkTo: "Employee", type: "DocType" },
      { label: "طلب اجازة", linkTo: "Leave Application", type: "DocType", docView: "List" },
      { label: "HR Dashboard", linkTo: "Human Resource", type: "Dashboard" },
      { label: "Recruitment Dashboard", linkTo: "Recruitment", type: "Dashboard", docView: "List" },
      { label: "Employee Lifecycle Dashboard", linkTo: "Employee Lifecycle", type: "Dashboard", docView: "List" },
      { label: "Attendance Dashboard", linkTo: "Attendance", type: "Dashboard", docView: "List" },
      { label: "Expense Claims Dashboard", linkTo: "Expense Claims", type: "Dashboard", docView: "List" },
    ],
    cards: [
      {
        label: "الإعدادات",
        links: [
          { label: "شركة", linkTo: "Company", linkType: "DocType" },
          { label: "فرع", linkTo: "Branch", linkType: "DocType" },
          { label: "قسم", linkTo: "Department", linkType: "DocType" },
          { label: "المسمى الوظيفي", linkTo: "Designation", linkType: "DocType" },
        ],
      },
      {
        label: "الموظف",
        links: [
          { label: "الموظف", linkTo: "Employee", linkType: "DocType" },
          { label: "درجة الموظف", linkTo: "Employee Grade", linkType: "DocType" },
        ],
      },
      {
        label: "الاجازات",
        links: [
          { label: "طلب اجازة", linkTo: "Leave Application", linkType: "DocType" },
          { label: "طلب الإجازة التعويضية", linkTo: "Compensatory Leave Request", linkType: "DocType" },
        ],
      },
      {
        label: "إعدادات الموارد البشرية",
        links: [
          { label: "إعدادات الموارد البشرية", linkTo: "HR Settings", linkType: "DocType" },
          { label: "مجموعة ملخص العمل اليومي", linkTo: "Daily Work Summary Group", linkType: "DocType" },
          { label: "تحديثات الفريق", linkTo: "team-updates", linkType: "Page" },
        ],
      },
      {
        label: "الحضور",
        links: [
          { label: "الحضور", linkTo: "Attendance", linkType: "DocType" },
          { label: "طلب حضور", linkTo: "Attendance Request", linkType: "DocType" },
          { label: "فحص الموظف", linkTo: "Employee Checkin", linkType: "DocType" },
        ],
      },
      {
        label: "طلب النفقات",
        links: [{ label: "طلب النفقات", linkTo: "Expense Claim", linkType: "DocType" }],
      },
      {
        label: "التقارير الرئيسية",
        links: [
          { label: "ورقة الحضور الشهرية", linkTo: "Monthly Attendance Sheet", linkType: "Report", isQueryReport: true },
          { label: "تحليلات التوظيف", linkTo: "Recruitment Analytics", linkType: "Report", isQueryReport: true },
          { label: "تحليلات الموظف", linkTo: "Employee Analytics", linkType: "Report", isQueryReport: true },
          { label: "رصيد اجازات الموظف", linkTo: "Employee Leave Balance", linkType: "Report", isQueryReport: true },
          { label: "ملخص رصيد إجازات الموظف", linkTo: "Employee Leave Balance Summary", linkType: "Report", isQueryReport: true },
          { label: "ملخص السلف للموظف", linkTo: "Employee Advance Summary", linkType: "Report", isQueryReport: true },
          { label: "Employee Exits", linkTo: "Employee Exits", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير أخرى",
        links: [
          { label: "معلومات الموظف", linkTo: "Employee Information", linkType: "Report", isQueryReport: true },
          { label: "أعياد ميلاد الموظفين", linkTo: "Employee Birthday", linkType: "Report", isQueryReport: true },
          { label: "الموظفون يعملون في يوم العطلة", linkTo: "Employees working on a holiday", linkType: "Report", isQueryReport: true },
          { label: "ردود ملخص العمل اليومي", linkTo: "Daily Work Summary Replies", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  recruitment: {
    id: "recruitment",
    nameEn: "Recruitment",
    labelAr: "التوظيف",
    blockOrder: ["chart", "shortcuts", "quick_lists", "cards"],
    chartTitle: "الوظائف الشاغرة حسب القسم",
    chartTitleEn: "Department Wise Openings",
    quickLists: [{ label: "مقابلات هذا الأسبوع (Interviews This Week)", docType: "Interview" }],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "وظيفة شاغرة", linkTo: "Job Opening", type: "DocType", docView: "List" },
      { label: "طالب الوظيفة", linkTo: "Job Applicant", type: "DocType", docView: "List" },
      { label: "عرض عمل", linkTo: "Job Offer", type: "DocType", docView: "List" },
      { label: "لوحة المعلومات", linkTo: "Recruitment", type: "Dashboard", docView: "List" },
    ],
    cards: [
      {
        label: "وظائف",
        links: [
          { label: "خطة التوظيف", linkTo: "Staffing Plan", linkType: "DocType" },
          { label: "وظيفة شاغرة", linkTo: "Job Opening", linkType: "DocType" },
          { label: "طالب الوظيفة", linkTo: "Job Applicant", linkType: "DocType" },
          { label: "عرض عمل", linkTo: "Job Offer", linkType: "DocType" },
          { label: "إحالة موظف", linkTo: "Employee Referral", linkType: "DocType" },
        ],
      },
      {
        label: "Interviews",
        links: [
          { label: "نوع المقابلة", linkTo: "Interview Type", linkType: "DocType" },
          { label: "جولة المقابلة", linkTo: "Interview Round", linkType: "DocType" },
          { label: "مقابلة", linkTo: "Interview", linkType: "DocType" },
          { label: "ملاحظات المقابلة", linkTo: "Interview Feedback", linkType: "DocType" },
        ],
      },
      {
        label: "موعد وخطابات التعيين",
        links: [
          { label: "قالب رسالة التعيين", linkTo: "Appointment Letter Template", linkType: "DocType" },
          { label: "خطاب التعيين", linkTo: "Appointment Letter", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [{ label: "تحليلات التوظيف", linkTo: "Recruitment Analytics", linkType: "Report", isQueryReport: true }],
      },
    ],
  },

  "employee-lifecycle": {
    id: "employee-lifecycle",
    nameEn: "Employee Lifecycle",
    labelAr: "دورة حياة الموظف",
    blockOrder: ["shortcuts", "quick_lists", "cards"],
    quickLists: [
      { label: "المعينون الجدد هذا الشهر (New Hires)", docType: "Employee" },
      { label: "منتهية خدمتهم هذا الشهر (Exits)", docType: "Employee Exits" },
      { label: "التدريبات هذا الأسبوع (Trainings)", docType: "Training Event" },
    ],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "اعداد الموظف", linkTo: "Employee Onboarding", type: "DocType", docView: "List" },
      { label: "شكوى الموظف", linkTo: "Employee Grievance", type: "DocType", docView: "List" },
      { label: "لوحة المعلومات", linkTo: "Employee Lifecycle", type: "Dashboard", docView: "List" },
    ],
    cards: [
      {
        label: "تسكين",
        links: [{ label: "اعداد الموظف", linkTo: "Employee Onboarding", linkType: "DocType" }],
      },
      {
        label: "Employee Journey",
        links: [
          { label: "ترقية الموظف", linkTo: "Employee Promotion", linkType: "DocType" },
          { label: "نقل الموظفين", linkTo: "Employee Transfer", linkType: "DocType" },
        ],
      },
      {
        label: "Grievance",
        links: [
          { label: "نوع التظلم", linkTo: "Grievance Type", linkType: "DocType" },
          { label: "شكوى الموظف", linkTo: "Employee Grievance", linkType: "DocType" },
        ],
      },
      {
        label: "التدريب",
        links: [
          { label: "برنامج تدريب", linkTo: "Training Program", linkType: "DocType" },
          { label: "حدث تدريب", linkTo: "Training Event", linkType: "DocType" },
          { label: "ردود الفعل على التدريب", linkTo: "Training Feedback", linkType: "DocType" },
          { label: "نتيجة التدريب", linkTo: "Training Result", linkType: "DocType" },
        ],
      },
      {
        label: "إنهاء خدمة الموظف",
        links: [{ label: "البيان الكامل والنهائي", linkTo: "Full and Final Statement", linkType: "DocType" }],
      },
      {
        label: "ملخص العمل اليومي",
        links: [
          { label: "ملخص العمل اليومي", linkTo: "Daily Work Summary", linkType: "DocType" },
          { label: "مجموعة ملخص العمل اليومي", linkTo: "Daily Work Summary Group", linkType: "DocType" },
          { label: "ردود ملخص العمل اليومي", linkTo: "Daily Work Summary Replies", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "Employee Exits", linkTo: "Employee Exits", linkType: "Report", isQueryReport: true },
          { label: "أعياد ميلاد الموظفين", linkTo: "Employee Birthday", linkType: "Report", isQueryReport: true },
          { label: "معلومات الموظف", linkTo: "Employee Information", linkType: "Report", isQueryReport: true },
          { label: "تحليلات الموظف", linkTo: "Employee Analytics", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  performance: {
    id: "performance",
    nameEn: "Performance",
    labelAr: "أداء",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Transactions",
    shortcuts: [
      { label: "تقييم", linkTo: "Appraisal", type: "DocType", docView: "List" },
      { label: "Employee Performance Feedback", linkTo: "Employee Performance Feedback", type: "DocType", docView: "List" },
      { label: "الهدف", linkTo: "Goal", type: "DocType", docView: "List" },
    ],
    cards: [
      {
        label: "الاساسيات",
        links: [
          { label: "قالب التقييم", linkTo: "Appraisal Template", linkType: "DocType" },
          { label: "Employee Feedback Criteria", linkTo: "Employee Feedback Criteria", linkType: "DocType" },
        ],
      },
      {
        label: "تقييم",
        links: [
          { label: "تقييم", linkTo: "Appraisal", linkType: "DocType" },
          { label: "Appraisal Cycle", linkTo: "Appraisal Cycle", linkType: "DocType" },
          { label: "Employee Performance Feedback", linkTo: "Employee Performance Feedback", linkType: "DocType" },
          { label: "الهدف", linkTo: "Goal", linkType: "DocType" },
        ],
      },
      {
        label: "نقاط الطاقة",
        links: [{ label: "سجل نقاط الطاقة", linkTo: "Energy Point Log", linkType: "DocType" }],
      },
      {
        label: "Promotion",
        links: [{ label: "ترقية الموظف", linkTo: "Employee Promotion", linkType: "DocType" }],
      },
      {
        label: "تقارير",
        links: [{ label: "Appraisal Overview", linkTo: "Appraisal Overview", linkType: "Report", isQueryReport: true }],
      },
    ],
  },

  "shift-attendance": {
    id: "shift-attendance",
    nameEn: "Shift & Attendance",
    labelAr: "الحضور والانصراف",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "مخطط الحضور اليومي",
    chartTitleEn: "Attendance Count",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "فحص الموظف", linkTo: "Employee Checkin", type: "DocType", docView: "List" },
      { label: "الحضور", linkTo: "Attendance", type: "DocType", docView: "List" },
      { label: "طلب التغيير", linkTo: "Shift Request", type: "DocType", docView: "List" },
      { label: "لوحة المعلومات", linkTo: "Attendance", type: "Dashboard", docView: "List" },
      { label: "Roster", linkTo: "Roster", type: "URL", url: "/hr/roster" },
    ],
    cards: [
      {
        label: "Shifts",
        links: [
          { label: "نوع الفترة", linkTo: "Shift Type", linkType: "DocType" },
          { label: "تخصيص فترة", linkTo: "Shift Assignment", linkType: "DocType" },
          { label: "جدول الفترات", linkTo: "Shift Schedule", linkType: "DocType" },
          { label: "جدول تخصيص الفترة", linkTo: "Shift Schedule Assignment", linkType: "DocType" },
          { label: "طلب التغيير", linkTo: "Shift Request", linkType: "DocType" },
          { label: "تخصيص فتره للموظف", linkTo: "Shift Assignment Tool", linkType: "DocType" },
        ],
      },
      {
        label: "الحضور",
        links: [
          { label: "الحضور", linkTo: "Attendance", linkType: "DocType" },
          { label: "طلب حضور", linkTo: "Attendance Request", linkType: "DocType" },
          { label: "فحص الموظف", linkTo: "Employee Checkin", linkType: "DocType" },
          { label: "أداة الحضور للموظفين", linkTo: "Employee Attendance Tool", linkType: "DocType" },
          { label: "رفع الحضور", linkTo: "Upload Attendance", linkType: "DocType" },
        ],
      },
      {
        label: "زمن",
        links: [{ label: "ساعات العمل", linkTo: "Timesheet", linkType: "DocType" }],
      },
      {
        label: "تقارير",
        links: [
          { label: "ورقة الحضور الشهرية", linkTo: "Monthly Attendance Sheet", linkType: "Report", isQueryReport: true },
          { label: "Shift Attendance", linkTo: "Shift Attendance", linkType: "Report", isQueryReport: true },
          { label: "استخدام ساعات الموظف على أساس الجدول الزمني", linkTo: "Employee Hours Utilization Based On Timesheet", linkType: "Report", isQueryReport: true },
          { label: "ربحية المشروع", linkTo: "Project Profitability", linkType: "Report", isQueryReport: true },
          { label: "الموظفون يعملون في يوم العطلة", linkTo: "Employees working on a holiday", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  "expense-claims": {
    id: "expense-claims",
    nameEn: "Expense Claims",
    labelAr: "المستحقات المالية",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "المستحقات المالية",
    chartTitleEn: "Expense Claims",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "طلب النفقات", linkTo: "Expense Claim", type: "DocType", docView: "List" },
      { label: "لوحة المعلومات", linkTo: "Expense Claims", type: "Dashboard", docView: "List" },
    ],
    cards: [
      {
        label: "Claims",
        links: [
          { label: "طلب النفقات", linkTo: "Expense Claim", linkType: "DocType" },
          { label: "نوع المطالبة بالنفقات", linkTo: "Expense Claim Type", linkType: "DocType" },
        ],
      },
      {
        label: "الدفعات المقدمة",
        links: [
          { label: "تدوينات المدفوعات", linkTo: "Payment Entry", linkType: "DocType" },
          { label: "القيود اليومية", linkTo: "Journal Entry", linkType: "DocType" },
          { label: "راتب إضافي", linkTo: "Additional Salary", linkType: "DocType" },
        ],
      },
      {
        label: "إدارة المركبات",
        links: [{ label: "سائق", linkTo: "Driver", linkType: "DocType" }],
      },
      {
        label: "تقارير",
        links: [
          { label: "ملخص السلف للموظف", linkTo: "Employee Advance Summary", linkType: "Report", isQueryReport: true },
          { label: "مطالبات النفقات غير المسددة", linkTo: "Unpaid Expense Claim", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "التقارير المحاسبية",
        links: [
          { label: "الحسابات المدينة", linkTo: "Accounts Receivable", linkType: "Report", isQueryReport: true },
          { label: "الحسابات الدائنة", linkTo: "Accounts Payable", linkType: "Report", isQueryReport: true },
          { label: "دفتر الأستاذ العام", linkTo: "General Ledger", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  leaves: {
    id: "leaves",
    nameEn: "Leaves",
    labelAr: "الاجازات",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "طلب اجازة", linkTo: "Leave Application", type: "DocType", docView: "List" },
      { label: "تخصيص إجازة", linkTo: "Leave Allocation", type: "DocType", docView: "List" },
    ],
    cards: [
      {
        label: "الإعدادات",
        links: [
          { label: "قائمة العطلات", linkTo: "Holiday List", linkType: "DocType" },
          { label: "نوع الاجازة", linkTo: "Leave Type", linkType: "DocType" },
          { label: "فترة الأجازة", linkTo: "Leave Period", linkType: "DocType" },
          { label: "سياسة الإجازة", linkTo: "Leave Policy", linkType: "DocType" },
          { label: "قائمة الأيام المحظور الإجازة فيها", linkTo: "Leave Block List", linkType: "DocType" },
        ],
      },
      {
        label: "توزيع",
        links: [
          { label: "تخصيص إجازة", linkTo: "Leave Allocation", linkType: "DocType" },
          { label: "تعيين سياسة الإجازات", linkTo: "Leave Policy Assignment", linkType: "DocType" },
          { label: "لوحة تحكم الإجازات", linkTo: "Leave Control Panel", linkType: "DocType" },
          { label: "مقابل رصيد الإجازات", linkTo: "Leave Encashment", linkType: "DocType" },
        ],
      },
      {
        label: "طلب",
        links: [
          { label: "طلب اجازة", linkTo: "Leave Application", linkType: "DocType" },
          { label: "طلب الإجازة التعويضية", linkTo: "Compensatory Leave Request", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "رصيد اجازات الموظف", linkTo: "Employee Leave Balance", linkType: "Report", isQueryReport: true },
          { label: "ملخص رصيد إجازات الموظف", linkTo: "Employee Leave Balance Summary", linkType: "Report", isQueryReport: true },
          { label: "الموظفون يعملون في يوم العطلة", linkTo: "Employees working on a holiday", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  "employee-permission": {
    id: "employee-permission",
    nameEn: "اذونات الحضور والانصراف",
    labelAr: "اذونات الحضور والانصراف",
    blockOrder: ["shortcuts"],
    shortcutsHeader: "اذونات الحضور والانصراف",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "إعدادات الأذونات", linkTo: "Permission Settings", type: "DocType", docView: "List" },
      { label: "إذن الموظف", linkTo: "Employee Permission", type: "DocType", docView: "List" },
    ],
    cards: [],
  },

  "attendance-reports": {
    id: "attendance-reports",
    nameEn: "Attendance Reports",
    labelAr: "تقارير الحضور",
    blockOrder: ["shortcuts"],
    shortcutsHeader: "تقارير الحضور (Attendance Reports)",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "تقرير الحضور اليومي بالتاريخ", linkTo: "Daily Attendance Report", type: "Report", docView: "List" },
      { label: "تقرير الانصراف قبل الموعد", linkTo: "Early Departure Report", type: "Report", docView: "List" },
      { label: "تقرير الغياب", linkTo: "Absence Report", type: "Report", docView: "List" },
      { label: "تقرير مجمع يومي", linkTo: "Daily Summary Report", type: "Report", docView: "List" },
      { label: "تقرير عدم الانصراف", linkTo: "No Checkout Report", type: "Report", docView: "List" },
      { label: "تقرير التأخر", linkTo: "Late Arrival Report", type: "Report", docView: "List" },
    ],
    cards: [],
  },

  quality: {
    id: "quality",
    nameEn: "Quality",
    labelAr: "جودة",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "هدف الجودة", linkTo: "Quality Goal", type: "DocType" },
      { label: "إجراءات الجودة", linkTo: "Quality Procedure", type: "DocType", docView: "Tree" },
      { label: "فحص الجودة", linkTo: "Quality Inspection", type: "DocType" },
      { label: "مراجعة جودة", linkTo: "Quality Review", type: "DocType" },
      { label: "جودة العمل", linkTo: "Quality Action", type: "DocType" },
    ],
    cards: [
      {
        label: "الهدف والإجراءات",
        links: [
          { label: "هدف الجودة", linkTo: "Quality Goal", linkType: "DocType" },
          { label: "إجراءات الجودة", linkTo: "Quality Procedure", linkType: "DocType" },
          { label: "شجرة الإجراءات", linkTo: "Quality Procedure", linkType: "DocType" },
        ],
      },
      {
        label: "إستجابة",
        links: [{ label: "ردود فعل الجودة", linkTo: "Quality Feedback", linkType: "DocType" }],
      },
      {
        label: "إجتماع",
        links: [{ label: "اجتماع الجودة", linkTo: "Quality Meeting", linkType: "DocType" }],
      },
      {
        label: "مراجعة والعمل",
        links: [
          { label: "مراجعة جودة", linkTo: "Quality Review", linkType: "DocType" },
          { label: "جودة العمل", linkTo: "Quality Action", linkType: "DocType" },
        ],
      },
    ],
  },

  support: {
    id: "support",
    nameEn: "Support",
    labelAr: "الدعم",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "طلب صيانة", linkTo: "Issue", type: "DocType" },
      { label: "اتفاقية مستوى الخدمة", linkTo: "Service Level Agreement", type: "DocType" },
    ],
    cards: [
      {
        label: "طلبات الصيانة",
        links: [
          { label: "طلب صيانة", linkTo: "Issue", linkType: "DocType" },
          { label: "أنواع الصيانة", linkTo: "Issue Type", linkType: "DocType" },
        ],
      },
      {
        label: "اتفاقية مستوى الخدمة",
        links: [{ label: "اتفاقية مستوى الخدمة", linkTo: "Service Level Agreement", linkType: "DocType" }],
      },
      {
        label: "الضمانة",
        links: [{ label: "رقم المسلسل", linkTo: "Serial No", linkType: "DocType" }],
      },
      {
        label: "إعدادات",
        links: [{ label: "إعدادات الدعم", linkTo: "Support Settings", linkType: "DocType" }],
      },
      {
        label: "تقارير",
        links: [{ label: "وقت الاستجابة الأول للمشكلات", linkTo: "First Response Time for Issues", linkType: "Report", isQueryReport: true }],
      },
    ],
  },

  users: {
    id: "users",
    nameEn: "Users",
    labelAr: "المستخدمين",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "المستخدم", linkTo: "User", type: "DocType" },
      { label: "ملف المستخدم", linkTo: "user-profile", type: "Page" },
    ],
    cards: [
      {
        label: "المستخدمين",
        links: [{ label: "المستخدم", linkTo: "User", linkType: "DocType" }],
      },
    ],
  },

  payroll: {
    id: "payroll",
    nameEn: "Payroll",
    labelAr: "دفع الرواتب",
    blockOrder: ["chart", "shortcuts", "cards"],
    chartTitle: "صافي المرتبات المنصرفة",
    chartTitleEn: "Outgoing Salary",
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Quick Links",
    shortcuts: [
      { label: "لوحة المعلومات", linkTo: "Payroll", type: "Dashboard" },
      { label: "راتب التسجيل", linkTo: "Salary Register", type: "Report", docView: "List" },
    ],
    cards: [
      {
        label: "Quick Links",
        links: [
          { label: "دخول الرواتب (Payroll Entry)", linkTo: "Payroll Entry", linkType: "DocType" },
          { label: "كشف الراتب (Salary Slip)", linkTo: "Salary Slip", linkType: "DocType" },
        ],
      },
    ],
  },

  "penalty-partially-paid": {
    id: "penalty-partially-paid",
    nameEn: "Penalty and Partially Paid",
    labelAr: "Penalty and Partially Paid",
    blockOrder: ["shortcuts"],
    shortcutsHeader: "Penalty and Partially Paid",
    cardsHeader: "Reports & Masters",
    shortcuts: [
      { label: "Manual Attendance Entry", linkTo: "Manual Attendance Entry", type: "DocType", docView: "List" },
      { label: "Employee Data Report", linkTo: "Employee Data Report", type: "Report", docView: "List" },
      { label: "Penalty Settings", linkTo: "Penalty Settings", type: "DocType", docView: "List" },
      { label: "Penalty Type", linkTo: "Penalty Type", type: "DocType", docView: "List" },
      { label: "Employee Penalty", linkTo: "Employee Penalty", type: "DocType", docView: "List" },
    ],
    cards: [],
  },

  "salary-payout": {
    id: "salary-payout",
    nameEn: "Salary Payout",
    labelAr: "صرف المرتبات",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Transactions & Reports",
    shortcuts: [
      { label: "كشف الراتب", linkTo: "Salary Slip", type: "DocType", docView: "List" },
      { label: "دخول الرواتب", linkTo: "Payroll Entry", type: "DocType", docView: "List" },
      { label: "راتب التسجيل", linkTo: "Salary Register", type: "Report", docView: "List" },
      { label: "Salary Register Net Pay", linkTo: "Salary Register_Net Pay", type: "Report", docView: "List" },
    ],
    cards: [
      {
        label: "الاساسيات",
        links: [
          { label: "مكون الراتب", linkTo: "Salary Component", linkType: "DocType" },
          { label: "هيكل الراتب", linkTo: "Salary Structure", linkType: "DocType" },
          { label: "لوح ضريبة الدخل", linkTo: "Income Tax Slab", linkType: "DocType" },
          { label: "فترة المرتبات", linkTo: "Payroll Period", linkType: "DocType" },
        ],
      },
      {
        label: "دفع الرواتب",
        links: [
          { label: "تعيين هيكل الراتب", linkTo: "Salary Structure Assignment", linkType: "DocType" },
          { label: "تعيين هيكل الرواتب بشكل إجمالي", linkTo: "Bulk Salary Structure Assignment", linkType: "DocType" },
          { label: "كشف الراتب", linkTo: "Salary Slip", linkType: "DocType" },
          { label: "دخول الرواتب", linkTo: "Payroll Entry", linkType: "DocType" },
          { label: "حجب المرتبات", linkTo: "Salary Withholding", linkType: "DocType" },
        ],
      },
      {
        label: "الحوافز",
        links: [
          { label: "راتب إضافي", linkTo: "Additional Salary", linkType: "DocType" },
          { label: "حافز الموظف", linkTo: "Employee Incentive", linkType: "DocType" },
          { label: "مكافأة الاحتفاظ", linkTo: "Retention Bonus", linkType: "DocType" },
        ],
      },
      {
        label: "المحاسبة",
        links: [
          { label: "الشجرة المحاسبية", linkTo: "Account", linkType: "DocType" },
          { label: "دليل مراكز التكلفة", linkTo: "Cost Center", linkType: "DocType" },
          { label: "تدوينات المدفوعات", linkTo: "Payment Entry", linkType: "DocType" },
          { label: "القيود اليومية", linkTo: "Journal Entry", linkType: "DocType" },
          { label: "إعدادات الحسابات", linkTo: "Accounts Settings", linkType: "DocType" },
          { label: "البعد المحاسبي", linkTo: "Accounting Dimension", linkType: "DocType" },
          { label: "العملة", linkTo: "Currency", linkType: "DocType" },
        ],
      },
      {
        label: "التقارير المحاسبية",
        links: [
          { label: "دفتر الأستاذ العام", linkTo: "General Ledger", linkType: "Report", isQueryReport: true },
          { label: "الحسابات الدائنة", linkTo: "Accounts Payable", linkType: "Report", isQueryReport: true },
          { label: "الحسابات المدينة", linkTo: "Accounts Receivable", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير المرتبات",
        links: [
          { label: "راتب التسجيل", linkTo: "Salary Register", linkType: "Report", isQueryReport: true },
          { label: "التحويلات المصرفية", linkTo: "Bank Remittance", linkType: "Report", isQueryReport: true },
          { label: "دفع الرواتب على أساس طريقة الدفع", linkTo: "Salary Payments Based On Payment Mode", linkType: "Report", isQueryReport: true },
          { label: "دفع الرواتب عبر ECS", linkTo: "Salary Payments via ECS", linkType: "Report", isQueryReport: true },
          { label: "حساب ضريبة الدخل", linkTo: "Income Tax Computation", linkType: "Report", isQueryReport: true },
        ],
      },
      {
        label: "تقارير الاستقطاعات",
        links: [
          { label: "خصومات صندوق الادخار", linkTo: "Provident Fund Deductions", linkType: "Report", isQueryReport: true },
          { label: "الخصومات الضريبية المهنية", linkTo: "Professional Tax Deductions", linkType: "Report", isQueryReport: true },
          { label: "استقطاعات ضريبة الدخل", linkTo: "Income Tax Deductions", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  "tax-benefits": {
    id: "tax-benefits",
    nameEn: "Tax & Benefits",
    labelAr: "الضرائب & الفوائد",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Masters & Reports",
    shortcuts: [
      { label: "إعلان الإعفاء من ضريبة الموظف", linkTo: "Employee Tax Exemption Declaration", type: "DocType", docView: "List" },
      { label: "راتب إضافي", linkTo: "Additional Salary", type: "DocType", docView: "List" },
      { label: "حساب ضريبة الدخل", linkTo: "Income Tax Computation", type: "Report", docView: "List" },
    ],
    cards: [
      {
        label: "إعدادات الضرائب",
        links: [
          { label: "لوح ضريبة الدخل", linkTo: "Income Tax Slab", linkType: "DocType" },
          { label: "فئة الإعفاء من ضريبة الموظفين", linkTo: "Employee Tax Exemption Sub Category", linkType: "DocType" },
        ],
      },
      {
        label: "الاعفاء",
        links: [
          { label: "إعلان الإعفاء من ضريبة الموظف", linkTo: "Employee Tax Exemption Declaration", linkType: "DocType" },
          { label: "إقرار الإعفاء من ضريبة الموظف", linkTo: "Employee Tax Exemption Proof Submission", linkType: "DocType" },
        ],
      },
      {
        label: "الفوائد",
        links: [
          { label: "تطبيق مزايا الموظف", linkTo: "Employee Benefit Application", linkType: "DocType" },
          { label: "مطالبة مصلحة الموظف", linkTo: "Employee Benefit Claim", linkType: "DocType" },
        ],
      },
      {
        label: "تقارير",
        links: [
          { label: "حساب ضريبة الدخل", linkTo: "Income Tax Computation", linkType: "Report", isQueryReport: true },
          { label: "استقطاعات ضريبة الدخل", linkTo: "Income Tax Deductions", linkType: "Report", isQueryReport: true },
        ],
      },
    ],
  },

  tools: {
    id: "tools",
    nameEn: "Tools",
    labelAr: "أدوات",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "اختصاراتك",
    cardsHeader: "Documents",
    shortcuts: [
      { label: "قائمة المهام", linkTo: "ToDo", type: "DocType" },
      { label: "طلب صيانة", linkTo: "Issue", type: "DocType", docView: "List" },
    ],
    cards: [
      {
        label: "أدوات",
        links: [
          { label: "قائمة المهام", linkTo: "ToDo", linkType: "DocType" },
          { label: "تقويم", linkTo: "Event", linkType: "DocType" },
          { label: "ملاحظات", linkTo: "Note", linkType: "DocType" },
          { label: "الملفات", linkTo: "File", linkType: "DocType" },
        ],
      },
      {
        label: "البريد الإلكتروني",
        links: [{ label: "حساب البريد الإلكتروني", linkTo: "Email Account", linkType: "DocType" }],
      },
      {
        label: "التشغيل الآلي",
        links: [{ label: "تكرار تلقائي", linkTo: "Auto Repeat", linkType: "DocType" }],
      },
    ],
  },

  build: {
    id: "build",
    nameEn: "Build",
    labelAr: "بناء برمجيات",
    blockOrder: ["shortcuts", "cards"],
    shortcutsHeader: "Get started",
    cardsHeader: "Components to build your app",
    shortcuts: [{ label: "تقرير", linkTo: "Report", type: "DocType" }],
    cards: [
      {
        label: "الآراء",
        links: [
          { label: "تقرير", linkTo: "Report", linkType: "DocType" },
          { label: "مساحة العمل", linkTo: "Workspace", linkType: "DocType" },
          { label: "لوحة المعلومات", linkTo: "Dashboard", linkType: "DocType" },
          { label: "رسم بياني لوحة المعلومات", linkTo: "Dashboard Chart", linkType: "DocType" },
        ],
      },
      {
        label: "وحدات برمجية",
        links: [{ label: "وحدة برمجية (Module Def)", linkTo: "Module Def", linkType: "DocType" }],
      },
      {
        label: "سجلات النظام",
        links: [{ label: "سجلات الاتصالات", linkTo: "Communication", linkType: "DocType" }],
      },
    ],
  },
};
