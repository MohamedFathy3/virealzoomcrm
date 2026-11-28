import { redirect } from 'next/navigation';
import { Landmark } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { AccountForm, AccountingTables, BankAccountForm, BankTransactionForm } from '@/components/accounting-ui';
import { KpiCard, SectionTitle, Icons, currency } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth';
import { canAccessFinance } from '@/lib/permissions';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function AccountingPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessFinance(user.role)) redirect('/');
  const [banksRaw, accounts, transactions] = await Promise.all([
    prisma.bankAccount.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.account.findMany({ where: { isActive: true }, orderBy: { code: 'asc' }, include: { parent: { select: { name: true } }, _count: { select: { children: true, financeTransactions: true } } } }),
    prisma.bankTransaction.findMany({ take: 25, orderBy: { date: 'desc' }, include: { bankAccount: { select: { name: true, bankName: true } } } })
  ]);
  const banks = banksRaw.map(bank => ({ ...bank, openingBalance: Number(bank.openingBalance), currentBalance: Number(bank.currentBalance) }));
  const accountRows = accounts.map(account => ({ ...account }));
  const bankTransactions = transactions.map(row => ({ ...row, amount: Number(row.amount), date: row.date.toISOString() }));
  const totalBalance = banks.reduce((sum, bank) => sum + bank.currentBalance, 0);
  const assets = accounts.filter(account => account.type === 'ASSET').length;
  const liabilities = accounts.filter(account => account.type === 'LIABILITY').length;
  return <AppShell user={user}><div className="content"><div className="mb-8"><div className="eyebrow">ACCOUNTING / BANKING</div><h1 className="mt-2 text-[30px] font-black text-[#241744]">البنوك والحسابات</h1><p className="muted mt-2">سجل أرصدة البنوك، الحركات، شجرة الحسابات، الأصول والخصوم من مكان واحد.</p></div><div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><KpiCard label="إجمالي أرصدة البنوك" value={currency(totalBalance)} hint={`${banks.length} حساب بنكي نشط`} icon={<Landmark size={19} />} tone="blue" /><KpiCard label="حسابات الأصول" value={assets} hint="أصول الشركة والبنوك" icon={Icons.wallet} tone="purple" /><KpiCard label="حسابات الخصوم" value={liabilities} hint="التزامات الشركة" icon={Icons.alert} tone="orange" /><KpiCard label="حركات البنوك" value={transactions.length} hint="آخر الحركات المسجلة" icon={Icons.revenue} tone="green" /></div><div className="mb-5 grid gap-5 xl:grid-cols-3"><div className="card card-pad"><SectionTitle eyebrow="NEW BANK" title="إضافة بنك" description="أنشئ حسابًا بنكيًا برصيد افتتاحي." /><BankAccountForm /></div><div className="card card-pad"><SectionTitle eyebrow="BANK ENTRY" title="تسجيل حركة بنك" description="إيداع أو سحب أو تسوية." /><BankTransactionForm banks={banks} /></div><div className="card card-pad"><SectionTitle eyebrow="ACCOUNT TREE" title="إضافة حساب" description="الأصول والخصوم والإيرادات والمصروفات." /><AccountForm accounts={accountRows} /></div></div><div className="space-y-5"><AccountingTables banks={banks} accounts={accountRows} bankTransactions={bankTransactions} /></div></div></AppShell>;
}
