import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { code } from '@/lib/ids';
import { bankAccountSchema } from '@/lib/validators';

export async function GET() {
  try {
    await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const banks = await prisma.bankAccount.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, include: { _count: { select: { transactions: true } } } });
    return NextResponse.json({ banks });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ error: message === 'UNAUTHENTICATED' ? 'يجب تسجيل الدخول' : 'غير مصرح' }, { status: message === 'UNAUTHENTICATED' ? 401 : 403 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const parsed = bankAccountSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'بيانات البنك غير صحيحة' }, { status: 400 });
    const bank = await prisma.bankAccount.create({ data: { ...parsed.data, accountNumber: parsed.data.accountNumber || null, iban: parsed.data.iban || null, notes: parsed.data.notes || null, currentBalance: parsed.data.openingBalance } });
    await prisma.auditLog.create({ data: { userId: user.id, action: 'CREATE', entity: 'BankAccount', entityId: bank.id, metadata: { name: bank.name, bankName: bank.bankName } } });
    return NextResponse.json({ ok: true, bank });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return NextResponse.json({ error: message === 'UNAUTHENTICATED' ? 'يجب تسجيل الدخول' : 'تعذر إضافة البنك' }, { status: message === 'UNAUTHENTICATED' ? 401 : 500 });
  }
}
