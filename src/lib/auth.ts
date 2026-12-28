import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { ROLE_LABELS, type UserRole } from "@/lib/format";

export { ROLE_LABELS, type UserRole };

export const SESSION_COOKIE_NAME = "nmu_erp_session";

export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  exp: number;
}

const getSecret = () =>
  process.env.SESSION_SECRET || "nmu-erp-session-secret-key-2026-new-mansoura-university";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const data = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expectedSig = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function canWrite(role: UserRole | undefined, moduleName: "HR" | "STOCK" | "ACCOUNTING" | "ADMIN"): boolean {
  if (!role || role === "READ_ONLY") return false;
  if (role === "SUPER_ADMIN") return true;
  if (moduleName === "HR" && (role === "HR_MANAGER" || role === "EMPLOYEE")) return true;
  if (moduleName === "STOCK" && role === "STOCK_MANAGER") return true;
  if (moduleName === "ACCOUNTING" && role === "ACCOUNTANT") return true;
  return false;
}
