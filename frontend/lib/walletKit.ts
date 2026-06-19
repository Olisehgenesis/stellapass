// ─────────────────────────────────────────────────────────────────────────────
// walletKit.ts  –  Lazy-initialise the Stellar Wallets Kit (browser only)
// ─────────────────────────────────────────────────────────────────────────────

// Compute the passphrase from the env var directly — avoids importing stellar.ts
// (which pulls in stellar-sdk / circomlibjs / sodium-native at module level).
const network = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? 'testnet';
const PASSPHRASE = network === 'mainnet'
  ? 'Public Global Stellar Network ; September 2015'
  : 'Test SDF Network ; September 2015';

let initialised = false;
let initPromise: Promise<void> | null = null;

function logWalletKit(step: string, details?: Record<string, unknown>) {
  console.info(`[wallet-kit] ${step}`, details ?? {});
}

export async function getKit(): Promise<void> {
  if (typeof window === 'undefined') throw new Error('WalletKit is browser-only');
  if (initialised) {
    logWalletKit('init:already-ready');
    return;
  }
  if (!initPromise) {
    logWalletKit('init:start', { network });
    initPromise = (async () => {
      const { StellarWalletsKit } = await import('@jsr/creit-tech__stellar-wallets-kit/sdk');
      const { FreighterModule }   = await import('@jsr/creit-tech__stellar-wallets-kit/modules/freighter');
      const { xBullModule }       = await import('@jsr/creit-tech__stellar-wallets-kit/modules/xbull');
      const { AlbedoModule }      = await import('@jsr/creit-tech__stellar-wallets-kit/modules/albedo');
      const { LobstrModule }      = await import('@jsr/creit-tech__stellar-wallets-kit/modules/lobstr');

      logWalletKit('init:loading-modules');
      StellarWalletsKit.init({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        network:          PASSPHRASE as any,
        selectedWalletId: 'freighter',
        modules: [
          new FreighterModule(),
          new xBullModule(),
          new AlbedoModule(),
          new LobstrModule(),
        ],
      });
      initialised = true;
      logWalletKit('init:complete', { selectedWalletId: 'freighter', network });
    })();
  }
  return initPromise;
}
