'use client';

import { useEffect, useRef, useState } from 'react';
import { useIdentityHydration } from '@/components/useIdentityHydration';
import { NearExperience } from '@/components/NearExperience';
import { MonkeyAssetWarmup } from '@/components/MonkeyAssetWarmup';
import { PublicAuthShell } from '@/components/PublicAuthShell';
import type { NearState, StatePresentation } from '@/lib/near-states';
import { confirmedDisplayDurationMs } from '@/lib/presentation-timing';
import { signalCooldownMs } from '@/lib/signal-timing';

export interface AuthorizedIdentityPresentationProps {
  brandImageSrc: string;
  labels: {
    signOut: string;
    primaryAction: string;
    revealResult: string;
  };
  artworkSources: Readonly<Record<NearState, string>>;
  presentations: Readonly<Record<NearState, StatePresentation>>;
  initialInteraction:
    | { available: false }
    | {
        available: true;
        state: 'ready';
        version: string | null;
      }
    | {
        available: true;
        state: 'pending' | 'cooldown' | 'confirmed' | 'definitive-failure' | 'ambiguous';
        retryAfterMs: number;
        version: string | null;
      };
}

const csrfCookieName = '__Host-bm-csrf';
const signalVersionHeaderName = 'x-bm-signal-version';

function readCsrfCookie(): string | null {
  const matches = document.cookie
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith(`${csrfCookieName}=`));
  if (matches.length !== 1) return null;
  const value = matches[0].slice(csrfCookieName.length + 1);
  return /^[A-Za-z0-9_-]{43}$/u.test(value) ? value : null;
}

type TerminalState = 'confirmed' | 'definitiveFailure' | 'ambiguous';

const toTerminalState = (
  state: 'confirmed' | 'definitive-failure' | 'ambiguous',
): TerminalState => state === 'definitive-failure' ? 'definitiveFailure' : state;

const createAttempt = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
};

type InteractionResponse = {
  state: 'pending' | 'cooldown' | 'confirmed' | 'definitive-failure' | 'ambiguous';
  retryAfterMs: number;
};

const parseInteractionResponse = (value: unknown): InteractionResponse | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const allowed = keys.length === 2 && keys[0] === 'retryAfterMs' && keys[1] === 'state';
  if (!allowed) return null;
  if (!['pending', 'cooldown', 'confirmed', 'definitive-failure', 'ambiguous']
    .includes(String(record.state))) return null;
  if (
    typeof record.retryAfterMs !== 'number'
    || !Number.isInteger(record.retryAfterMs)
    || record.retryAfterMs < 0
    || record.retryAfterMs > signalCooldownMs
  ) return null;
  return record as InteractionResponse;
};

export function AuthorizedIdentityPresentation({
  brandImageSrc,
  artworkSources,
  initialInteraction,
  labels,
  presentations,
}: AuthorizedIdentityPresentationProps) {
  const [leaving, setLeaving] = useState(false);
  const hydrated = useIdentityHydration();
  const initialTerminal = initialInteraction.available
    && (initialInteraction.state === 'confirmed'
      || initialInteraction.state === 'definitive-failure'
      || initialInteraction.state === 'ambiguous')
    ? toTerminalState(initialInteraction.state)
    : null;
  const [interactionState, setInteractionState] = useState<NearState>(
    !initialInteraction.available || initialInteraction.state === 'ready'
      ? 'ready'
      : initialInteraction.state === 'cooldown' ? 'cooldown' : 'pending',
  );
  const [pendingResult, setPendingResult] = useState<TerminalState | null>(initialTerminal);
  const initialRetryAfterMs = initialInteraction.available
    && 'retryAfterMs' in initialInteraction
    ? initialInteraction.retryAfterMs
    : 0;
  const [retryAfterMs, setRetryAfterMs] = useState(
    initialTerminal ? initialRetryAfterMs : 0,
  );
  // A cooldown starts on receipt. The confirmed display hold starts on reveal.
  const [readyDeadlineMs, setReadyDeadlineMs] = useState(
    () => initialInteraction.available && initialInteraction.state === 'cooldown'
      ? Date.now() + initialRetryAfterMs
      : null,
  );
  const [ambiguousRetryReady, setAmbiguousRetryReady] = useState(
    initialTerminal === 'ambiguous' && initialRetryAfterMs === 0,
  );
  const [signalVersion, setSignalVersion] = useState(
    initialInteraction.available ? initialInteraction.version : null,
  );
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (pendingResult !== 'ambiguous' || retryAfterMs <= 0) return;
    const timer = window.setTimeout(() => setAmbiguousRetryReady(true), retryAfterMs);
    return () => window.clearTimeout(timer);
  }, [pendingResult, retryAfterMs]);

  useEffect(() => {
    if (!initialInteraction.available || initialInteraction.state !== 'pending') return;
    const timer = window.setTimeout(
      () => window.location.replace('/'),
      initialInteraction.retryAfterMs,
    );
    return () => window.clearTimeout(timer);
  }, [initialInteraction]);

  useEffect(() => {
    if (readyDeadlineMs === null) return;
    const timer = window.setTimeout(() => {
      setPendingResult(null);
      setRetryAfterMs(0);
      setReadyDeadlineMs(null);
      setInteractionState('ready');
    }, Math.max(0, readyDeadlineMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [readyDeadlineMs]);

  const signOut = async () => {
    if (leaving) return;
    setLeaving(true);
    const csrf = readCsrfCookie();
    try {
      if (csrf) {
        await fetch('/api/identity/signout', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: {
            'content-type': 'application/json',
            'x-bm-csrf': csrf,
          },
          body: '{}',
        });
      }
    } finally {
      // Only a fresh server render decides whether authorization remains.
      window.location.replace('/');
    }
  };

  const submitAttempt = async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setInteractionState('pending');
    setPendingResult(null);
    setRetryAfterMs(0);
    const attempt = createAttempt();
    const expectedVersion = signalVersion;
    const csrf = readCsrfCookie();
    if (!csrf) {
      window.location.replace('/');
      return;
    }
    const requestAttempt = async () => {
      for (let tryIndex = 0; tryIndex < 2; tryIndex += 1) {
        try {
          const response = await fetch('/api/interaction', {
            method: 'POST',
            cache: 'no-store',
            credentials: 'same-origin',
            headers: {
              'content-type': 'application/json',
              'x-bm-csrf': csrf,
              [signalVersionHeaderName]: expectedVersion ?? 'none',
            },
            body: JSON.stringify({ attempt }),
          });
          if (!response.ok) return null;
          const returnedVersion = response.headers.get(signalVersionHeaderName);
          const parsed = parseInteractionResponse(await response.json());
          if (!parsed || !returnedVersion || !/^[0-9a-f]{64}$/u.test(returnedVersion)) {
            return null;
          }
          return { result: parsed, version: returnedVersion };
        } catch {
          // The exact same opaque attempt is retried once to recover response loss.
        }
      }
      return null;
    };
    try {
      // Reconcile the original attempt and version until the server resolves it.
      for (;;) {
        const response = await requestAttempt();
        if (!response) {
          window.location.replace('/');
          return;
        }
        const { result, version } = response;
        if (result.state === 'pending') {
          await new Promise((resolve) => window.setTimeout(resolve, result.retryAfterMs));
          continue;
        }
        setSignalVersion(version);
        if (result.state === 'cooldown') {
          setReadyDeadlineMs(Date.now() + result.retryAfterMs);
          setInteractionState('cooldown');
          return;
        }
        setPendingResult(toTerminalState(result.state));
        setRetryAfterMs(result.retryAfterMs);
        setAmbiguousRetryReady(result.state === 'ambiguous' && result.retryAfterMs === 0);
        return;
      }
    } finally {
      requestInFlight.current = false;
    }
  };

  const revealResult = () => {
    if (!pendingResult) return;
    if (pendingResult === 'confirmed') {
      setReadyDeadlineMs(Date.now() + confirmedDisplayDurationMs);
    }
    setInteractionState(pendingResult);
  };

  if (leaving) return <PublicAuthShell state="working" />;

  return (
    <>
      <MonkeyAssetWarmup artworkSources={artworkSources} />
      <NearExperience
        artworkSources={artworkSources}
        brandImageSrc={brandImageSrc}
        labels={labels}
        onRevealResult={hydrated && pendingResult ? revealResult : undefined}
        onRetry={hydrated && interactionState === 'definitiveFailure' ? submitAttempt : undefined}
        onRetryAmbiguous={
          hydrated && interactionState === 'ambiguous' && ambiguousRetryReady
            ? submitAttempt
            : undefined
        }
        onSignal={
          hydrated && initialInteraction.available && interactionState === 'ready'
            ? submitAttempt
            : undefined
        }
        onSignOut={hydrated ? signOut : undefined}
        presentation={presentations[interactionState]}
        state={interactionState}
      />
    </>
  );
}
