import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { accountSchema } from '@/lib/validators';

export async function GET() {
  try {
    await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const accounts = await prisma.account.findMany({ where: { isActive: true }, orderBy: { code: 'asc' }, include: { parent: { select: { name: true } }, _count: { select: { children: true, financeTransactions: true } } } });
    return NextResponse.json({ accounts });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ error: message === 'UNAUTHENTICATED' ? 'يجب تسجيل الدخول' : 'غير مصرح' }, { status: message === 'UNAUTHENTICATED' ? 401 : 403 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const parsed = accountSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'بيانات الحساب غير صحيحة' }, { status: 400 });
    const account = await prisma.account.create({ data: { ...parsed.data, parentId: parsed.data.parentId || null, description: parsed.data.description || null, createdById: user.id } });
    await prisma.auditLog.create({ data: { userId: user.id, action: 'CREATE', entity: 'Account', entityId: account.id, metadata: { code: account.code, name: account.name, type: account.type } } });
    return NextResponse.json({ ok: true, account });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ error: message === 'UNAUTHENTICATED' ? 'يجب تسجيل الدخول' : 'تعذر إضافة الحساب؛ قد يكون الكود مستخدمًا' }, { status: message === 'UNAUTHENTICATED' ? 401 : 400 });
  }
}
