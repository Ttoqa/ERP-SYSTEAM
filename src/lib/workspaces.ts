export interface WorkspaceChild {
  id: string;
  label: string;
  labelEn: string;
  href: string;
  custom?: boolean;
}

export interface WorkspaceGroup {
  id: string;
  label: string;
  labelEn: string;
  href: string;
  accent: string;
  iconName:
    | "Landmark"
    | "FileCheck2"
    | "ShoppingCart"
    | "Package"
    | "Building2"
    | "Users"
    | "Award"
    | "Headphones"
    | "UserCog"
    | "Wallet"
    | "Wrench"
    | "Layers";
  children?: WorkspaceChild[];
}

/**
 * Exact 26-Workspace Public Navigation Hierarchy from Intlaq ERP (erp.nmu.edu.eg)
 * 12 Top-Level Workspaces + 14 Nested Sub-Workspaces = 26 Total
 */
export const NMU_WORKSPACES: WorkspaceGroup[] = [
  {
    id: "accounting",
    label: "المحاسبة",
    labelEn: "Accounting",
    href: "/accounting?ws=accounting",
    accent: "#0F2239",
    iconName: "Landmark",
    children: [
      { id: "payables", label: "الواجب دفعها (دائنة)", labelEn: "Payables", href: "/accounting?ws=payables" },
      { id: "receivables", label: "المستحقات للغير (مدينة)", labelEn: "Receivables", href: "/accounting?ws=receivables" },
      { id: "financial-reports", label: "التقارير المحاسبية", labelEn: "Financial Reports", href: "/accounting?ws=financial-reports" },
    ],
  },
  {
    id: "eg-compliance",
    label: "EG Compliance",
    labelEn: "ERPNext ETA",
    href: "/accounting?ws=eg-compliance",
    accent: "#008B9B",
    iconName: "FileCheck2",
  },
  {
    id: "buying",
    label: "المشتريات",
    labelEn: "Buying",
    href: "/stock?ws=buying",
    accent: "#B45309",
    iconName: "ShoppingCart",
  },
  {
    id: "stock",
    label: "المخازن",
    labelEn: "Stock",
    href: "/stock?ws=stock",
    accent: "#1F7A4D",
    iconName: "Package",
  },
  {
    id: "assets",
    label: "الأصول",
    labelEn: "Assets",
    href: "/stock?ws=assets",
    accent: "#0F2239",
    iconName: "Building2",
  },
  {
    id: "hr",
    label: "الموارد البشرية",
    labelEn: "HR",
    href: "/hr?ws=hr",
    accent: "#931A23",
    iconName: "Users",
    children: [
      { id: "recruitment", label: "التوظيف", labelEn: "Recruitment", href: "/hr?ws=recruitment" },
      { id: "employee-lifecycle", label: "دورة حياة الموظف", labelEn: "Employee Lifecycle", href: "/hr?ws=employee-lifecycle" },
      { id: "performance", label: "أداء", labelEn: "Performance", href: "/hr?ws=performance" },
      { id: "shift-attendance", label: "الحضور والانصراف", labelEn: "Shift & Attendance", href: "/hr?ws=shift-attendance" },
      { id: "expense-claims", label: "المستحقات المالية", labelEn: "Expense Claims", href: "/hr?ws=expense-claims" },
      { id: "leaves", label: "الاجازات", labelEn: "Leaves", href: "/hr?ws=leaves" },
      { id: "employee-permission", label: "اذونات الحضور والانصراف", labelEn: "Employee Permission", href: "/hr?ws=employee-permission", custom: true },
      { id: "attendance-reports", label: "تقارير الحضور", labelEn: "Attendance Reports", href: "/hr?ws=attendance-reports", custom: true },
    ],
  },
  {
    id: "quality",
    label: "جودة",
    labelEn: "Quality",
    href: "/workspace/quality",
    accent: "#1F7A4D",
    iconName: "Award",
  },
  {
    id: "support",
    label: "الدعم",
    labelEn: "Support",
    href: "/workspace/support",
    accent: "#008B9B",
    iconName: "Headphones",
  },
  {
    id: "users",
    label: "المستخدمين",
    labelEn: "Users",
    href: "/workspace/users",
    accent: "#0F2239",
    iconName: "UserCog",
  },
  {
    id: "payroll",
    label: "دفع الرواتب",
    labelEn: "Payroll",
    href: "/hr?ws=payroll",
    accent: "#931A23",
    iconName: "Wallet",
    children: [
      { id: "penalty-partially-paid", label: "Penalty and Partially Paid", labelEn: "Custom Payroll Attendance", href: "/hr?ws=penalty-partially-paid", custom: true },
      { id: "salary-payout", label: "صرف المرتبات", labelEn: "Salary Payout", href: "/hr?ws=salary-payout" },
      { id: "tax-benefits", label: "الضرائب & الفوائد", labelEn: "Tax & Benefits", href: "/hr?ws=tax-benefits" },
    ],
  },
  {
    id: "tools",
    label: "أدوات",
    labelEn: "Tools",
    href: "/workspace/tools",
    accent: "#3E4A59",
    iconName: "Wrench",
  },
  {
    id: "build",
    label: "بناء برمجيات",
    labelEn: "Build",
    href: "/workspace/build",
    accent: "#0F2239",
    iconName: "Layers",
  },
];
