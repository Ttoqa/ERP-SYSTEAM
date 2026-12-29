import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { generateDocCode } from "@/lib/format";
import { logAudit } from "@/lib/audit";

/**
 * Custom `Custody Transfer` (`CUS-TRF-.YYYY.-.#####`) from NMU `stock_item_card` app
 */
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (session?.role === "READ_ONLY") {
      return NextResponse.json({ error: "حساب الاستعراض فقط لا يملك صلاحية نقل العهدة" }, { status: 403 });
    }
    const body = await req.json();
    const { fromEmployeeId, toEmployeeId, itemId, warehouseId, qty, serialNo, condition, postingDate, remarks } = body;

    if (!fromEmployeeId || !toEmployeeId || !itemId || fromEmployeeId === toEmployeeId) {
      return NextResponse.json(
        { error: "يرجى اختيار الموظف المُسلِّم والمستلم (مختلفين) والصنف" },
        { status: 400 }
      );
    }

    const transfer = await prisma.custodyTransfer.create({
      data: {
        code: generateDocCode("CUS-TRF"),
        postingDate: postingDate || new Date().toISOString().slice(0, 10),
        fromEmployeeId,
        toEmployeeId,
        status: "SUBMITTED",
        remarks: remarks || null,
        items: {
          create: [
            {
              itemId,
              warehouseId: warehouseId || null,
              qty: Math.max(1, Number(qty || 1)),
              serialNo: serialNo || null,
              condition: condition || "جيدة",
            },
          ],
        },
      },
      include: {
        fromEmployee: true,
        toEmployee: true,
        items: { include: { item: true } },
      },
    });

    await logAudit({
      docType: "Custody Transfer",
      docId: transfer.id,
      docCode: transfer.code,
      action: "SUBMITTED",
      session,
      details: `نقل عهدة من «${transfer.fromEmployee.fullName}» إلى «${transfer.toEmployee.fullName}» — الصنف: ${transfer.items[0]?.item?.name || itemId} (الكمية: ${Math.max(1, Number(qty || 1))})`,
    });

    return NextResponse.json({ transfer }, { status: 201 });
  } catch (err) {
    console.error("Custody transfer error:", err);
    return NextResponse.json({ error: "تعذر تنفيذ نقل العهدة" }, { status: 400 });
  }
}
