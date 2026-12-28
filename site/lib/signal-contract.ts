export type DeliveryResult = 'confirmed' | 'definitive-failure' | 'ambiguous';

export type SignalSnapshot =
  | { available: false }
  | { available: true; state: 'ready' }
  | { available: true; state: 'pending'; retryAfterMs: number }
  | { available: true; state: 'cooldown'; retryAfterMs: number }
  | {
      available: true;
      state: DeliveryResult;
      retryAfterMs: number;
    };

export type SignalObservation = {
  snapshot: SignalSnapshot;
  version: string | null;
};

export type InitialInteraction =
  | Extract<SignalSnapshot, { available: false }>
  | (Extract<SignalSnapshot, { available: true }> & Pick<SignalObservation, 'version'>);

export type InteractionResponse = Pick<
  Extract<SignalSnapshot, { retryAfterMs: number }>,
  'state' | 'retryAfterMs'
>;
