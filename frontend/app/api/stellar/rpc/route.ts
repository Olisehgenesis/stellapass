import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 15;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const network = req.headers.get('x-stellar-network') ?? 'testnet';
    const rpcUrl = network === 'mainnet'
      ? 'https://mainnet.stellar.validationcloud.io/v1/soroban/rpc'
      : 'https://soroban-testnet.stellar.org';

    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: {
        'Content-Type': res.headers.get('content-type') ?? 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[stellar/rpc] proxy failed', error);
    return NextResponse.json({ error: 'Soroban RPC proxy failed' }, { status: 502 });
  }
}
