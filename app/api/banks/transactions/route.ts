import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { code } from '@/lib/ids';
import { bankTransactionSchema } from '@/lib/validators';

export async function POST(request: Request) {
  try {
    const user = await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const parsed = bankTransactionSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'بيانات الحركة غير صحيحة' }, { status: 400 });
    const date = new Date(parsed.data.date);
    if (Number.isNaN(date.getTime())) return NextResponse.json({ error: 'التاريخ غير صحيح' }, { status: 400 });
    await prisma.$transaction(async tx => {
      const bank = await tx.bankAccount.findUnique({ where: { id: parsed.data.bankAccountId } });
      if (!bank || !bank.isActive) throw new Error('BANK_NOT_FOUND');
      const amount = parsed.data.amount;
      if (parsed.data.type === 'WITHDRAWAL' && Number(bank.currentBalance) < amount) throw new Error('INSUFFICIENT_BALANCE');
      const delta = parsed.data.type === 'DEPOSIT' ? amount : parsed.data.type === 'WITHDRAWAL' ? -amount : amount;
      const movement = await tx.bankTransaction.create({ data: { transactionNo: code('BNK'), bankAccountId: bank.id, type: parsed.data.type, amount, date, description: parsed.data.description || null, referenceNo: parsed.data.referenceNo || null, createdById: user.id } });
      await tx.bankAccount.update({ where: { id: bank.id }, data: { currentBalance: { increment: delta } } });
      await tx.auditLog.create({ data: { userId: user.id, action: 'CREATE', entity: 'BankTransaction', entityId: movement.id, metadata: { transactionNo: movement.transactionNo, bankAccountId: bank.id, type: movement.type, amount } } });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const errors: Record<string, [string, number]> = { UNAUTHENTICATED: ['يجب تسجيل الدخول', 401], FORBIDDEN: ['غير مصرح', 403], BANK_NOT_FOUND: ['البنك غير موجود أو غير نشط', 404], INSUFFICIENT_BALANCE: ['رصيد البنك لا يكفي للسحب', 409] };
    const [errorMessage, status] = errors[message] ?? ['تعذر تسجيل حركة البنك', 500];
    return NextResponse.json({ error: errorMessage }, { status });
  }
}
