import { SheetRepository } from './repository';

const repos = new Map<string, SheetRepository>();
/** One repository per Sheet (and template version), shared by the whole app. */
export const getRepo = (id: string, version?: string | null): SheetRepository => {
  const k = `${id}@${version ?? ''}`;
  let r = repos.get(k);
  if (!r) {
    r = new SheetRepository(id, version ?? undefined);
    repos.set(k, r);
  }
  return r;
};
