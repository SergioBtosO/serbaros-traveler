import type { UploadBundle, UploadItem } from './upload-bundle';
import { applyChoices, checkUpload, MAX_UPLOAD_BYTES, utf8Length } from './upload-check';

const item = (change: Partial<UploadItem> = {}): UploadItem => ({
  id: 'i',
  title: 'Hotel',
  cost: { amountMinor: 1000, currency: 'EUR' },
  payer: { kind: 'member', memberId: 'ana' },
  participants: { mode: 'manual', memberIds: ['ana', 'bruno'] },
  split: { kind: 'equal' },
  startDate: null,
  endDate: null,
  appliedRate: null,
  location: '',
  code: 'ABC',
  receiptFileId: null,
  receiptName: '',
  notes: '',
  ...change,
});
const member = (id: string, change = {}) => ({
  id,
  name: id,
  status: 'confirmed',
  itinerary: { returnTo: '' },
  ...change,
});
const bundle = (change: Partial<UploadBundle> = {}): UploadBundle => ({
  trip: {
    id: 't',
    coverFileId: null,
    definition: { title: 'Lisboa', startDate: null, endDate: null },
    members: [member('ana'), member('bruno')],
    origins: [],
    groups: [],
  },
  personalData: [{ memberId: 'ana', data: { phone: '1' } }],
  plan: { routes: [], paintedCountries: [] },
  bookingGate: { checklist: [] },
  bookingItems: [item()],
  agendaEntries: [],
  experiences: [],
  payments: [],
  files: [],
  commonFund: null,
  ...change,
});
const texts = (b: UploadBundle, bytes = 0) => checkUpload(b, bytes).problems.map((p) => p.text);

describe('checkUpload (TV2-023)', () => {
  it('un viaje coherente sube tal cual', () => {
    const original = bundle();
    const checked = checkUpload(original, 0);
    expect(checked).toEqual({ bundle: original, corrections: [], problems: [] });
    expect(checked.bundle.bookingItems[0]).toBe(original.bookingItems[0]);
  });

  it('quita lo que ya se ignoraba, lo dice y no toca el original', () => {
    const broken = item({
      payer: { kind: 'member', memberId: 'nadie' },
      participants: { mode: 'manual', memberIds: ['ana', 'nadie', 'ana'] },
      appliedRate: { from: 'USD', to: 'EUR' },
    });
    const original = bundle({ bookingItems: [broken] });
    const { bundle: fixed, corrections, problems } = checkUpload(original, 0);
    expect(fixed.bookingItems[0]).toMatchObject({
      payer: { kind: 'none' },
      participants: { memberIds: ['ana'] },
      appliedRate: null,
    });
    expect(corrections).toHaveLength(2);
    expect(problems).toEqual([]);
    expect(original.bookingItems[0]).toBe(broken);
  });

  it('lo que movería dinero lo decide la persona', () => {
    const problems = checkUpload(
      bundle({
        bookingItems: [
          item({
            split: { kind: 'shares' },
            participants: { mode: 'manual', memberIds: ['nadie'] },
          }),
          item({ startDate: '2026-02-02', endDate: '2026-02-01' }),
        ],
        payments: [
          {
            id: 'p',
            from: 'ana',
            to: 'nadie',
            date: '2026-01-01',
            notes: '',
            receiptFileId: null,
            receiptName: '',
          },
        ],
        commonFund: { contributions: [{ memberId: 'nadie', method: '', notes: '' }] },
      }),
      0,
    ).problems;
    expect(problems.map((p) => p.section)).toEqual(['reservas', 'reservas', 'balance', 'balance']);
  });

  it('avisa de lo que no cabe, sin recortarlo, y cuenta caracteres y no unidades', () => {
    const long = (n: number) => item({ notes: '🧳'.repeat(n) });
    expect(texts(bundle({ bookingItems: [long(2000)] }))).toEqual([]);
    expect(texts(bundle({ bookingItems: [long(2001)] }))).toEqual([
      'Las notas de «Hotel»: 2.001 caracteres. El máximo es 2.000.',
    ]);
    expect(texts(bundle(), MAX_UPLOAD_BYTES)).toEqual([]);
    expect(texts(bundle(), MAX_UPLOAD_BYTES + 1)).toHaveLength(1);
  });

  it('mide cada texto con el tope que tiene en la API', () => {
    const x = (n: number) => 'x'.repeat(n);
    const contribution = (method: string, notes: string) => ({
      commonFund: { contributions: [{ memberId: 'ana', method, notes }] },
    });
    const route = (name: string) => ({
      plan: { routes: [{ id: 'r', name, stops: [] }], paintedCountries: [] },
    });
    const task = (text: string) => ({ bookingGate: { checklist: [{ id: 'c', text }] } });
    const fits = [
      { bookingItems: [item({ title: x(120) })] },
      contribution(x(40), x(200)),
      route(x(40)),
      task(x(120)),
    ];
    const over = [
      { bookingItems: [item({ title: x(121) })] },
      contribution(x(41), ''),
      contribution('', x(201)),
      route(x(41)),
      task(x(121)),
    ];
    for (const change of fits) expect(texts(bundle(change))).toEqual([]);
    for (const change of over) expect(texts(bundle(change))).toHaveLength(1);
  });

  it('cuenta los bytes de UTF-8', () => {
    for (const text of ['', 'abc', 'ñandú', '€', '🧳']) {
      expect(utf8Length(text)).toBe(new TextEncoder().encode(text).length);
    }
  });

  it('las bajas no cuentan para el máximo de 99', () => {
    const trip = (active: number, inactive: number) => ({
      ...bundle().trip,
      members: [
        ...Array.from({ length: active }, (_, i) => member(`a${i}`)),
        ...Array.from({ length: inactive }, (_, i) => member(`b${i}`, { status: 'inactive' })),
      ],
    });
    const clean = { bookingItems: [], personalData: [] };
    expect(texts(bundle({ ...clean, trip: trip(99, 5) }))).toEqual([]);
    expect(texts(bundle({ ...clean, trip: trip(100, 0) }))).toHaveLength(1);
    expect(texts(bundle({ ...clean, trip: trip(99, 402) }))).toHaveLength(1);
  });

  it('solo sube los datos delicados que se marcan (D-143)', () => {
    const none = applyChoices(bundle(), {
      personalData: false,
      codes: false,
      attachments: false,
    });
    expect([none.personalData, none.bookingItems[0].code]).toEqual([[], '']);
    expect(applyChoices(bundle(), { personalData: true, codes: true, attachments: true })).toEqual(
      bundle(),
    );
  });
});
