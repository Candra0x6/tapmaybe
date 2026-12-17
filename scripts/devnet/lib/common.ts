import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AnchorProvider, Program, Wallet, type Idl } from "@coral-xyz/anchor";
import {
  getAuthToken,
  verifyTeeIntegrity,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  Connection,
  Keypair,
  PublicKey,
  SendTransactionError,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type ConfirmOptions,
  type Signer,
} from "@solana/web3.js";
import {
  DEFAULT_MAGICBLOCK_ER_FALLBACK_URL,
  DEFAULT_MAGICBLOCK_PAYMENTS_API_URL,
  DEFAULT_MAGICBLOCK_TEE_RPC_URL,
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  DEMO_CARD_POOL_SIZE,
  TAPMAYBE_PROGRAM_ID,
} from "@tapmaybe/shared";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const KEYS_DIR = path.join(REPO_ROOT, ".tapmaybe-keys");
export const WALLETS_FILE = path.join(KEYS_DIR, "wallets.json");
export const DEMO_CARDS_FILE = path.join(KEYS_DIR, "demo-cards.json");
export const DEPLOYMENT_FILE = path.join(
  REPO_ROOT,
  "scripts/devnet/deployment.json",
);
export const IDL_FILE = path.join(
  REPO_ROOT,
  "packages/shared/src/idl/tapmaybe.json",
);
export const ROOT_ENV_LOCAL = path.join(REPO_ROOT, ".env.local");
export const WEB_ENV_LOCAL = path.join(REPO_ROOT, "apps/web/.env.local");

export const L1_RPC_URL =
  process.env.SOLANA_DEVNET_RPC_URL || DEFAULT_SOLANA_DEVNET_RPC_URL;
export const TEE_RPC_URL =
  process.env.MAGICBLOCK_TEE_RPC_URL || DEFAULT_MAGICBLOCK_TEE_RPC_URL;
export const ASIA_ER_RPC_URL =
  process.env.MAGICBLOCK_ER_FALLBACK_URL || DEFAULT_MAGICBLOCK_ER_FALLBACK_URL;
export const PAYMENTS_API_URL =
  process.env.MAGICBLOCK_PAYMENTS_API_URL ||
  DEFAULT_MAGICBLOCK_PAYMENTS_API_URL;

export const METAPLEX_METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
);

export interface StoredSystemWallets {
  merchantWallet: number[];
  platformFeeAccount: number[];
  poolOwner: number[];
  escrowOwner: number[];
  erAsiaPoolOwner: number[];
  erAsiaEscrowOwner: number[];
  erAsiaFaucetOwner: number[];
  l1PoolOwner: number[];
  l1EscrowOwner: number[];
  l1FaucetOwner: number[];
  sessionSecret: string;
  mints?: {
    usdc: string;
    nvdax: string;
    netx: string;
  };
  deployTxSignature?: string;
  activeErRail?: "tee_per" | "er_asia";
}

export interface StoredDemoCard {
  index: number;
  publicKey: string;
  secretKey: number[];
}

export function ensureKeysDir(): void {
  if (!fs.existsSync(KEYS_DIR)) {
    fs.mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 });
  }
}

export function loadAuthorityKeypair(): Keypair {
  if (process.env.TAPMAYBE_RELAYER_KEYPAIR_JSON) {
    const raw = JSON.parse(process.env.TAPMAYBE_RELAYER_KEYPAIR_JSON) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(raw));
  }
  const walletPath =
    process.env.SOLANA_WALLET_PATH ||
    path.join(os.homedir(), ".config/solana/id.json");
  const raw = JSON.parse(fs.readFileSync(walletPath, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

export function loadOrCreateSystemWallets(): StoredSystemWallets {
  ensureKeysDir();
  if (fs.existsSync(WALLETS_FILE)) {
    return JSON.parse(
      fs.readFileSync(WALLETS_FILE, "utf8"),
    ) as StoredSystemWallets;
  }
  const data: StoredSystemWallets = {
    merchantWallet: Array.from(Keypair.generate().secretKey),
    platformFeeAccount: Array.from(Keypair.generate().secretKey),
    poolOwner: Array.from(Keypair.generate().secretKey),
    escrowOwner: Array.from(Keypair.generate().secretKey),
    erAsiaPoolOwner: Array.from(Keypair.generate().secretKey),
    erAsiaEscrowOwner: Array.from(Keypair.generate().secretKey),
    erAsiaFaucetOwner: Array.from(Keypair.generate().secretKey),
    l1PoolOwner: Array.from(Keypair.generate().secretKey),
    l1EscrowOwner: Array.from(Keypair.generate().secretKey),
    l1FaucetOwner: Array.from(Keypair.generate().secretKey),
    sessionSecret: crypto.randomBytes(32).toString("hex"),
  };
  saveSystemWallets(data);
  return data;
}

export function saveSystemWallets(data: StoredSystemWallets): void {
  ensureKeysDir();
  fs.writeFileSync(WALLETS_FILE, JSON.stringify(data, null, 2), {
    mode: 0o600,
  });
}

export function loadOrCreateDemoCards(
  count: number = DEMO_CARD_POOL_SIZE,
): StoredDemoCard[] {
  ensureKeysDir();
  if (fs.existsSync(DEMO_CARDS_FILE)) {
    const parsed = JSON.parse(
      fs.readFileSync(DEMO_CARDS_FILE, "utf8"),
    ) as StoredDemoCard[];
    if (parsed.length >= count) {
      return parsed.slice(0, count);
    }
  }
  const cards: StoredDemoCard[] = [];
  for (let i = 0; i < count; i++) {
    const kp = Keypair.generate();
    cards.push({
      index: i,
      publicKey: kp.publicKey.toBase58(),
      secretKey: Array.from(kp.secretKey),
    });
  }
  fs.writeFileSync(DEMO_CARDS_FILE, JSON.stringify(cards, null, 2), {
    mode: 0o600,
  });
  return cards;
}

export function keypairFromArray(arr: number[]): Keypair {
  return Keypair.fromSecretKey(Uint8Array.from(arr));
}

export function loadTapMaybeIdl(): Idl {
  const raw = JSON.parse(fs.readFileSync(IDL_FILE, "utf8")) as Idl;
  return raw;
}

export function createProgram(
  connection: Connection,
  signer: Keypair,
  opts: ConfirmOptions = { commitment: "confirmed", skipPreflight: true },
): Program {
  const wallet = new Wallet(signer);
  const provider = new AnchorProvider(connection, wallet, opts);
  const idl = loadTapMaybeIdl();
  return new Program(idl, provider);
}

/**
 * Pure Node.js Ed25519 message signer (zero extra native deps) compatible with
 * MagicBlock's `getAuthToken(rpcUrl, pubkey, signMessage)`.
 */
export function signMessageWithKeypair(
  keypair: Keypair,
  message: Uint8Array,
): Uint8Array {
  const seed32 = keypair.secretKey.slice(0, 32);
  // PKCS#8 DER wrapper for Ed25519 private key (RFC 8410)
  const pkcs8Prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  const pkcs8Der = Buffer.concat([pkcs8Prefix, Buffer.from(seed32)]);
  const privateKey = crypto.createPrivateKey({
    key: pkcs8Der,
    format: "der",
    type: "pkcs8",
  });
  const sig = crypto.sign(null, Buffer.from(message), privateKey);
  return new Uint8Array(sig);
}

export async function createAuthenticatedTeeConnection(
  signer: Keypair,
  teeRpcUrl: string = TEE_RPC_URL,
): Promise<{ connection: Connection; expiresAt: number }> {
  const { token, expiresAt } = await getAuthToken(
    teeRpcUrl,
    signer.publicKey,
    async (msg: Uint8Array) => signMessageWithKeypair(signer, msg),
  );
  const sep = teeRpcUrl.includes("?") ? "&" : "?";
  const authedHttp = `${teeRpcUrl}${sep}token=${token}`;
  const authedWs = authedHttp.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
  const connection = new Connection(authedHttp, {
    commitment: "confirmed",
    wsEndpoint: authedWs,
  });
  return { connection, expiresAt };
}

export async function probeTeeAttestation(
  teeRpcUrl: string = TEE_RPC_URL,
): Promise<boolean> {
  try {
    await verifyTeeIntegrity(teeRpcUrl);
    return true;
  } catch {
    return false;
  }
}

export async function resolveValidatorIdentity(
  rpcUrl: string,
): Promise<PublicKey> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getIdentity" }),
  });
  if (!res.ok) {
    throw new Error(`getIdentity HTTP ${res.status} on ${rpcUrl}`);
  }
  const body = (await res.json()) as {
    result?: { identity?: string };
    error?: { message?: string };
  };
  if (!body.result?.identity) {
    throw new Error(
      `getIdentity missing identity on ${rpcUrl}: ${JSON.stringify(body.error)}`,
    );
  }
  return new PublicKey(body.result.identity);
}

export async function sendAndConfirmIxs(
  connection: Connection,
  instructions: TransactionInstruction[],
  feePayer: Keypair,
  extraSigners: Signer[] = [],
  opts: { skipPreflight?: boolean; maxRetries?: number; label?: string } = {},
): Promise<string> {
  const maxRetries = opts.maxRetries ?? 3;
  const skipPreflight = opts.skipPreflight ?? false;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const { blockhash, lastValidBlockHeight } =
        await connection.getLatestBlockhash("confirmed");
      const tx = new Transaction({
        feePayer: feePayer.publicKey,
        recentBlockhash: blockhash,
      });
      tx.add(...instructions);

      const uniqueSigners = new Map<string, Signer>();
      uniqueSigners.set(feePayer.publicKey.toBase58(), feePayer);
      for (const s of extraSigners) {
        uniqueSigners.set(s.publicKey.toBase58(), s);
      }

      tx.sign(...uniqueSigners.values());
      const sig = await connection.sendRawTransaction(tx.serialize(), {
        skipPreflight,
        preflightCommitment: "confirmed",
        maxRetries: 3,
      });

      const conf = await connection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        "confirmed",
      );
      if (conf.value.err) {
        throw new Error(
          `TX confirmed with error (${opts.label ?? "tx"}): ${JSON.stringify(conf.value.err)}`,
        );
      }
      return sig;
    } catch (err) {
      const isLast = attempt === maxRetries;
      if (err instanceof SendTransactionError && isLast) {
        try {
          const logs = await err.getLogs(connection);
          throw new Error(
            `${opts.label ?? "tx"} failed: ${err.message}\nLogs:\n${logs.join("\n")}`,
          );
        } catch {
          throw err;
        }
      }
      if (isLast) throw err;
      await sleep(750 * attempt);
    }
  }
  throw new Error(`Unreachable retry failure for ${opts.label ?? "tx"}`);
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildCreateMetadataV3Ix(params: {
  mint: PublicKey;
  mintAuthority: PublicKey;
  payer: PublicKey;
  updateAuthority: PublicKey;
  name: string;
  symbol: string;
  uri: string;
}): TransactionInstruction {
  const [metadataPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      METAPLEX_METADATA_PROGRAM_ID.toBuffer(),
      params.mint.toBuffer(),
    ],
    METAPLEX_METADATA_PROGRAM_ID,
  );

  const encodeStr = (s: string): Buffer => {
    const bytes = Buffer.from(s, "utf8");
    const len = Buffer.alloc(4);
    len.writeUInt32LE(bytes.length, 0);
    return Buffer.concat([len, bytes]);
  };

  // Metaplex CreateMetadataAccountV3 discriminator = 33
  const data = Buffer.concat([
    Buffer.from([33]),
    encodeStr(params.name),
    encodeStr(params.symbol),
    encodeStr(params.uri),
    Buffer.from([0, 0]), // sellerFeeBasisPoints = 0 (u16 LE)
    Buffer.from([0]), // creators = None
    Buffer.from([0]), // collection = None
    Buffer.from([0]), // uses = None
    Buffer.from([1]), // isMutable = true
    Buffer.from([0]), // collectionDetails = None
  ]);

  return new TransactionInstruction({
    programId: METAPLEX_METADATA_PROGRAM_ID,
    keys: [
      { pubkey: metadataPda, isSigner: false, isWritable: true },
      { pubkey: params.mint, isSigner: false, isWritable: false },
      { pubkey: params.mintAuthority, isSigner: true, isWritable: false },
      { pubkey: params.payer, isSigner: true, isWritable: true },
      { pubkey: params.updateAuthority, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
}

export function getProgramId(): PublicKey {
  return new PublicKey(TAPMAYBE_PROGRAM_ID);
}

export function readSplTokenBalanceFromAccountData(data: Buffer): bigint {
  if (data.length < 72) return 0n;
  return data.readBigUInt64LE(64);
}
