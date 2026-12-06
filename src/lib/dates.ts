// Google Sheets/Excel store dates as serial numbers: days since 1899-12-30.
const EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

export const isoToSerial = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY);
};
export const serialToIso = (serial: number): string =>
  new Date(EPOCH + Math.round(serial) * DAY).toISOString().slice(0, 10);

/** Today in the device's LOCAL calendar (Dhaka evening must not roll into tomorrow's UTC date). */
export const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const parseIso = (iso: string): Date => new Date(iso + 'T00:00:00Z');
export const toIso = (d: Date): string => d.toISOString().slice(0, 10);
export const monthKey = (iso: string): string => iso.slice(0, 7); // yyyy-mm

/** Excel EDATE: add months, clamping to the last day of the target month. */
export const addMonths = (iso: string, n: number): string => {
  const d = parseIso(iso);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return toIso(target);
};
/** Excel DATEDIF(a,b,"m"): complete months between a and b (b >= a). */
export const monthsBetween = (a: string, b: string): number => {
  const da = parseIso(a),
    db = parseIso(b);
  let m = (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth());
  if (db.getUTCDate() < da.getUTCDate()) m -= 1;
  return Math.max(0, m);
};
export const daysBetween = (a: string, b: string): number =>
  Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY);
