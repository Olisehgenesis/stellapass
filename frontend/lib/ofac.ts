// Simple OFAC / sanctions watchlist screening hook.
// Replace the default sample blocklist with a real provider in production.

export interface WatchlistResult {
  status: 'clear' | 'flagged';
  match?: string;
  reason: string;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')
    .replace(/\s+/g, '');
}

export function screenAgainstWatchlist(input: {
  firstName?: string;
  lastName?: string;
  dob?: string;
  country?: string;
}): WatchlistResult {
  const configured = (process.env.OFAC_BLOCKLIST ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (!configured.length) {
    return {
      status: 'clear',
      reason: 'Watchlist screening is disabled by default. Set OFAC_BLOCKLIST to enable blocking.',
    };
  }

  const fullName = normalize(`${input.firstName ?? ''} ${input.lastName ?? ''}`);
  const firstName = normalize(input.firstName ?? '');
  const lastName = normalize(input.lastName ?? '');

  const hit = configured.find((entry) => {
    const normalizedEntry = normalize(entry);

    return (
      normalizedEntry === fullName ||
      normalizedEntry === firstName ||
      normalizedEntry === lastName
    );
  });

  if (hit) {
    return {
      status: 'flagged',
      match: hit,
      reason: 'Name matched the OFAC / sanctions watchlist.',
    };
  }

  return {
    status: 'clear',
    reason: 'No watchlist hit found for this applicant.',
  };
}
