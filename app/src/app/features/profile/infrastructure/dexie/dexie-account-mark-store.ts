import type { AccountMarksTables } from '@/shared/infrastructure/db/profile-tables';
import { AccountMarkStore, NO_MARKS, type AccountMarks } from '../../application/account-ports';

const KEY = 'current' as const;

export class DexieAccountMarkStore extends AccountMarkStore {
  constructor(private readonly tables: AccountMarksTables) {
    super();
  }

  async read(): Promise<AccountMarks> {
    const record = await this.tables.marks.get(KEY);
    if (!record) return NO_MARKS;
    const { entering, account, leaving } = record;
    return { entering, account, leaving };
  }

  async write(marks: AccountMarks): Promise<void> {
    await this.tables.marks.put({ key: KEY, ...marks });
  }
}
