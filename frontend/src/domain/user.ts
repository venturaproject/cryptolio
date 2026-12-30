import type { Currency } from './currency';

export type UserIdentity = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
  mfaEnabled?: boolean;
  currency?: Currency;
};
