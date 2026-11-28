import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { financeSchema } from '@/lib/validators';
import { code } from '@/lib/ids';

export async function POST(request: Request) {
  try {
    const user = await requireUser(['SUPER_ADMIN', 'ADMIN']);
    const parsed = financeSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: 'بيانات المعاملة غير مكتملة' }, { status: 400 });
    const transaction = await prisma.$transaction(async tx => {
      const date = new Date(parsed.data.date);
      if (Number.isNaN(date.getTime())) throw new Error('INVALID_DATE');
      const isRevenue = ['SERVICE_REVENUE', 'ADDITIONAL_REVENUE', 'CURRENT_REVENUE'].includes(parsed.data.type);
      const row = await tx.financeTransaction.create({ data: { ...parsed.data, transactionNo: code('FIN'), amount: parsed.data.amount, date, clientId: parsed.data.clientId || undefined, bankAccountId: parsed.data.bankAccountId || undefined, accountId: parsed.data.accountId || undefined, createdById: user.id } });
      if (parsed.data.bankAccountId) {
        const bank = await tx.bankAccount.findUnique({ where: { id: parsed.data.bankAccountId } });
        if (!bank || !bank.isActive) throw new Error('BANK_NOT_FOUND');
        const delta = isRevenue ? parsed.data.amount : -parsed.data.amount;
        if (delta < 0 && Number(bank.currentBalance) < parsed.data.amount) throw new Error('INSUFFICIENT_BALANCE');
        await tx.bankTransaction.create({ data: { transactionNo: code('BNK'), bankAccountId: bank.id, type: isRevenue ? 'DEPOSIT' : 'WITHDRAWAL', amount: parsed.data.amount, date, description: parsed.data.description || null, referenceNo: row.transactionNo, financeTransactionId: row.id, createdById: user.id } });
        await tx.bankAccount.update({ where: { id: bank.id }, data: { currentBalance: { increment: delta } } });
      }
      await tx.auditLog.create({ data: { userId: user.id, action: 'CREATE', entity: 'FinanceTransaction', entityId: row.id, metadata: { transactionNo: row.transactionNo, amount: parsed.data.amount } } });
      return row;
    });
    return NextResponse.json({ ok: true, transaction });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'UNAUTHENTICATED') return NextResponse.json({ error: 'يجب تسجيل الدخول' }, { status: 401 });
    if (message === 'FORBIDDEN') return NextResponse.json({ error: 'غير مصرح' }, { status: 403 });
    if (message === 'INVALID_DATE') return NextResponse.json({ error: 'تاريخ المعاملة غير صحيح' }, { status: 400 });
    if (message === 'BANK_NOT_FOUND') return NextResponse.json({ error: 'البنك غير موجود أو غير نشط' }, { status: 404 });
    if (message === 'INSUFFICIENT_BALANCE') return NextResponse.json({ error: 'رصيد البنك لا يكفي للمصروف' }, { status: 409 });
    return NextResponse.json({ error: 'تعذر تسجيل المعاملة' }, { status: 500 });
  }
}
