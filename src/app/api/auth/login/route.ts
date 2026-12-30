import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  type UserRole,
} from "@/lib/auth";
import { checkLoginRateLimit, clearFailedLogin, recordFailedLogin } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "يرجى إدخال البريد الجامعي وكلمة المرور" },
        { status: 400 }
      );
    }

    const rateKey = `login:${email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `تم تجاوز الحد المسموح لمحاولات الدخول — حاول بعد ${rate.retryAfterSec} ثانية` },
        { status: 429 }
      );
    }

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Allow signing in by employee code (e.g. HR-EMP-00001) as well
      const rawCode = String(body.email || "").trim().toUpperCase();
      const empByCode = await prisma.employee.findFirst({
        where: { employeeCode: rawCode },
      });
      if (empByCode) {
        user = await prisma.user.findFirst({
          where: {
            OR: [
              { employeeId: empByCode.id },
              ...(empByCode.email ? [{ email: empByCode.email.toLowerCase() }] : []),
            ],
          },
        });
      }
    }
    if (!user || !user.isActive) {
      recordFailedLogin(rateKey);
      return NextResponse.json(
        { error: "بيانات الدخول غير صحيحة أو الحساب موقوف" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      recordFailedLogin(rateKey);
      return NextResponse.json(
        { error: "كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    clearFailedLogin(rateKey);

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role as UserRole,
    });

    await logAudit({
      docType: "User",
      docId: user.id,
      docCode: user.email,
      action: "LOGIN",
      session: {
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role as UserRole,
        exp: Date.now() + 3600_000,
      },
      details: `تسجيل دخول ناجح بحساب ${user.email}`,
    });

    const res = NextResponse.json({
      user: {
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        allowedDepartmentIds: user.allowedDepartmentIds,
        allowedWarehouseIds: user.allowedWarehouseIds,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" && process.env.FORCE_HTTPS === "true",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "حدث خطأ أثناء تسجيل الدخول" }, { status: 500 });
  }
}
