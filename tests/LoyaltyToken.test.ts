import { describe, it, expect, beforeEach } from "vitest";
import { asciiToBytes, stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_AMOUNT = 101;
const ERR_INSUFFICIENT_BALANCE = 102;
const ERR_INVALID_RECIPIENT = 103;
const ERR_INVALID_SENDER = 104;
const ERR_PAUSED = 105;
const ERR_NOT_PAUSED = 106;
const ERR_MINTER_NOT_SET = 107;
const ERR_INVALID_MINTER = 108;
const ERR_INVALID_ADMIN = 109;
const ERR_TRANSFER_FAILED = 110;
const ERR_MINT_FAILED = 111;
const ERR_BURN_FAILED = 112;
const ERR_INVALID_URI = 113;
const ERR_URI_ALREADY_SET = 114;
const ERR_INVALID_DECIMALS = 115;
const ERR_INVALID_NAME = 116;
const ERR_INVALID_SYMBOL = 117;
const ERR_ALREADY_INITIALIZED = 118;
const ERR_NOT_INITIALIZED = 119;
const ERR_INVALID_MEMO = 120;
const ERR_BLACKLISTED = 121;
const ERR_INVALID_BLACKLIST = 122;
const ERR_MAX_SUPPLY_EXCEEDED = 123;
const ERR_INVALID_MAX_SUPPLY = 124;

interface Result<T> {
  ok: boolean;
  value: T;
}

class LoyaltyTokenMock {
  state: {
    contractAdmin: string;
    minterPrincipal: string | null;
    tokenName: string;
    tokenSymbol: string;
    tokenDecimals: number;
    totalSupply: bigint;
    tokenUri: string | null;
    paused: boolean;
    maxSupply: bigint;
    initialized: boolean;
    balances: Map<string, bigint>;
    allowances: Map<string, bigint>;
    blacklist: Map<string, boolean>;
  } = {
    contractAdmin: "ST1ADMIN",
    minterPrincipal: null,
    tokenName: "RIDE",
    tokenSymbol: "RIDE",
    tokenDecimals: 6,
    totalSupply: 0n,
    tokenUri: null,
    paused: false,
    maxSupply: 100000000000000n,
    initialized: false,
    balances: new Map(),
    allowances: new Map(),
    blacklist: new Map(),
  };
  caller: string = "ST1ADMIN";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      contractAdmin: "ST1ADMIN",
      minterPrincipal: null,
      tokenName: "RIDE",
      tokenSymbol: "RIDE",
      tokenDecimals: 6,
      totalSupply: 0n,
      tokenUri: null,
      paused: false,
      maxSupply: 100000000000000n,
      initialized: false,
      balances: new Map(),
      allowances: new Map(),
      blacklist: new Map(),
    };
    this.caller = "ST1ADMIN";
  }

  initialize(name: string, symbol: string, decimals: number, uri: string | null, maxSup: bigint): Result<boolean> {
    if (this.state.initialized) return { ok: false, value: ERR_ALREADY_INITIALIZED };
    if (maxSup <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (uri && uri.length > 256) return { ok: false, value: ERR_INVALID_URI };
    this.state.tokenName = name;
    this.state.tokenSymbol = symbol;
    this.state.tokenDecimals = decimals;
    this.state.tokenUri = uri;
    this.state.maxSupply = maxSup;
    this.state.initialized = true;
    return { ok: true, value: true };
  }

  setMinter(newMinter: string): Result<boolean> {
    if (this.caller !== this.state.contractAdmin) return { ok: false, value: ERR_INVALID_ADMIN };
    if (newMinter === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    this.state.minterPrincipal = newMinter;
    return { ok: true, value: true };
  }

  pause(): Result<boolean> {
    if (this.caller !== this.state.contractAdmin) return { ok: false, value: ERR_INVALID_ADMIN };
    if (this.state.paused) return { ok: false, value: ERR_NOT_PAUSED };
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpause(): Result<boolean> {
    if (this.caller !== this.state.contractAdmin) return { ok: false, value: ERR_INVALID_ADMIN };
    if (!this.state.paused) return { ok: false, value: ERR_PAUSED };
    this.state.paused = false;
    return { ok: true, value: true };
  }

  blacklistAccount(account: string, status: boolean): Result<boolean> {
    if (this.caller !== this.state.contractAdmin) return { ok: false, value: ERR_INVALID_ADMIN };
    if (account === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    this.state.blacklist.set(account, status);
    return { ok: true, value: true };
  }

  setTokenUri(newUri: string | null): Result<boolean> {
    if (this.caller !== this.state.contractAdmin) return { ok: false, value: ERR_INVALID_ADMIN };
    if (newUri && newUri.length > 256) return { ok: false, value: ERR_INVALID_URI };
    this.state.tokenUri = newUri;
    return { ok: true, value: true };
  }

  transfer(recipient: string, amount: bigint, memo: Uint8Array | null): Result<boolean> {
    if (!this.state.initialized) return { ok: false, value: ERR_NOT_INITIALIZED };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    if (amount <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (recipient === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (memo && memo.length > 34) return { ok: false, value: ERR_INVALID_MEMO };
    if (this.state.blacklist.get(this.caller) ?? false) return { ok: false, value: ERR_BLACKLISTED };
    if (this.state.blacklist.get(recipient) ?? false) return { ok: false, value: ERR_BLACKLISTED };
    const senderBal = this.state.balances.get(this.caller) ?? 0n;
    if (senderBal < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    this.state.balances.set(this.caller, senderBal - amount);
    const recipBal = this.state.balances.get(recipient) ?? 0n;
    this.state.balances.set(recipient, recipBal + amount);
    return { ok: true, value: true };
  }

  mint(recipient: string, amount: bigint): Result<boolean> {
    if (!this.state.initialized) return { ok: false, value: ERR_NOT_INITIALIZED };
    if (this.state.minterPrincipal === null) return { ok: false, value: ERR_MINTER_NOT_SET };
    if (this.caller !== this.state.minterPrincipal) return { ok: false, value: ERR_INVALID_MINTER };
    if (amount <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (recipient === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (this.state.blacklist.get(recipient) ?? false) return { ok: false, value: ERR_BLACKLISTED };
    if (this.state.totalSupply + amount > this.state.maxSupply) return { ok: false, value: ERR_MAX_SUPPLY_EXCEEDED };
    const recipBal = this.state.balances.get(recipient) ?? 0n;
    this.state.balances.set(recipient, recipBal + amount);
    this.state.totalSupply += amount;
    return { ok: true, value: true };
  }

  burn(amount: bigint): Result<boolean> {
    if (!this.state.initialized) return { ok: false, value: ERR_NOT_INITIALIZED };
    if (amount <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    const senderBal = this.state.balances.get(this.caller) ?? 0n;
    if (senderBal < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    this.state.balances.set(this.caller, senderBal - amount);
    this.state.totalSupply -= amount;
    return { ok: true, value: true };
  }

  approve(spender: string, amount: bigint): Result<boolean> {
    if (!this.state.initialized) return { ok: false, value: ERR_NOT_INITIALIZED };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    if (spender === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (amount <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    const key = `${this.caller}-${spender}`;
    this.state.allowances.set(key, amount);
    return { ok: true, value: true };
  }

  transferFrom(owner: string, recipient: string, amount: bigint): Result<boolean> {
    if (!this.state.initialized) return { ok: false, value: ERR_NOT_INITIALIZED };
    if (this.state.paused) return { ok: false, value: ERR_PAUSED };
    if (amount <= 0n) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (owner === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (recipient === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (this.state.blacklist.get(owner) ?? false) return { ok: false, value: ERR_BLACKLISTED };
    if (this.state.blacklist.get(recipient) ?? false) return { ok: false, value: ERR_BLACKLISTED };
    const key = `${owner}-${this.caller}`;
    const allow = this.state.allowances.get(key) ?? 0n;
    if (allow < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    this.state.allowances.set(key, allow - amount);
    const ownerBal = this.state.balances.get(owner) ?? 0n;
    if (ownerBal < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    this.state.balances.set(owner, ownerBal - amount);
    const recipBal = this.state.balances.get(recipient) ?? 0n;
    this.state.balances.set(recipient, recipBal + amount);
    return { ok: true, value: true };
  }

  getName(): Result<string> {
    return { ok: true, value: this.state.tokenName };
  }

  getSymbol(): Result<string> {
    return { ok: true, value: this.state.tokenSymbol };
  }

  getDecimals(): Result<number> {
    return { ok: true, value: this.state.tokenDecimals };
  }

  getBalance(account: string): Result<bigint> {
    return { ok: true, value: this.state.balances.get(account) ?? 0n };
  }

  getTotalSupply(): Result<bigint> {
    return { ok: true, value: this.state.totalSupply };
  }

  getTokenUri(): Result<string | null> {
    return { ok: true, value: this.state.tokenUri };
  }

  getAllowance(owner: string, spender: string): Result<bigint> {
    const key = `${owner}-${spender}`;
    return { ok: true, value: this.state.allowances.get(key) ?? 0n };
  }

  isPaused(): Result<boolean> {
    return { ok: true, value: this.state.paused };
  }

  isBlacklisted(account: string): Result<boolean> {
    return { ok: true, value: this.state.blacklist.get(account) ?? false };
  }
}

describe("LoyaltyToken", () => {
  let contract: LoyaltyTokenMock;

  beforeEach(() => {
    contract = new LoyaltyTokenMock();
    contract.reset();
  });

  it("initializes successfully", () => {
    const result = contract.initialize("RideToken", "RDT", 6, "https://example.com", 1000000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.tokenName).toBe("RideToken");
    expect(contract.state.tokenSymbol).toBe("RDT");
    expect(contract.state.tokenDecimals).toBe(6);
    expect(contract.state.tokenUri).toBe("https://example.com");
    expect(contract.state.maxSupply).toBe(1000000n);
    expect(contract.state.initialized).toBe(true);
  });

  it("rejects reinitialization", () => {
    contract.initialize("RideToken", "RDT", 6, null, 1000000n);
    const result = contract.initialize("NewToken", "NTK", 8, null, 2000000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_INITIALIZED);
  });

  it("sets minter successfully", () => {
    const result = contract.setMinter("ST2MINTER");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.minterPrincipal).toBe("ST2MINTER");
  });

  it("rejects set minter by non-admin", () => {
    contract.caller = "ST3USER";
    const result = contract.setMinter("ST2MINTER");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ADMIN);
  });

  it("pauses successfully", () => {
    const result = contract.pause();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.paused).toBe(true);
  });

  it("rejects pause when already paused", () => {
    contract.pause();
    const result = contract.pause();
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_PAUSED);
  });

  it("unpauses successfully", () => {
    contract.pause();
    const result = contract.unpause();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.paused).toBe(false);
  });

  it("rejects unpause when not paused", () => {
    const result = contract.unpause();
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PAUSED);
  });

  it("blacklists account successfully", () => {
    const result = contract.blacklistAccount("ST4BAD", true);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const isBlack = contract.isBlacklisted("ST4BAD");
    expect(isBlack.value).toBe(true);
  });

  it("sets token uri successfully", () => {
    const result = contract.setTokenUri("https://newuri.com");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.tokenUri).toBe("https://newuri.com");
  });

  it("transfers successfully", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    const result = contract.transfer("ST5RECIP", 500n, null);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST1ADMIN").value).toBe(500n);
    expect(contract.getBalance("ST5RECIP").value).toBe(500n);
  });

  it("rejects transfer when paused", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.pause();
    const result = contract.transfer("ST5RECIP", 500n, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PAUSED);
  });

  it("rejects transfer with insufficient balance", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    const result = contract.transfer("ST5RECIP", 500n, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("mints successfully", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    const result = contract.mint("ST6RECIP", 1000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST6RECIP").value).toBe(1000n);
    expect(contract.getTotalSupply().value).toBe(1000n);
  });

  it("rejects mint by non-minter", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST2MINTER");
    contract.caller = "ST3USER";
    const result = contract.mint("ST6RECIP", 1000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MINTER);
  });

  it("rejects mint exceeding max supply", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000n);
    contract.setMinter("ST1ADMIN");
    const result = contract.mint("ST6RECIP", 2000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SUPPLY_EXCEEDED);
  });

  it("burns successfully", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    const result = contract.burn(500n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST1ADMIN").value).toBe(500n);
    expect(contract.getTotalSupply().value).toBe(500n);
  });

  it("rejects burn with insufficient balance", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    const result = contract.burn(500n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("approves successfully", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    const result = contract.approve("ST7SPENDER", 1000n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const allow = contract.getAllowance("ST1ADMIN", "ST7SPENDER");
    expect(allow.value).toBe(1000n);
  });

  it("transfers from successfully", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    contract.approve("ST8SPENDER", 500n);
    contract.caller = "ST8SPENDER";
    const result = contract.transferFrom("ST1ADMIN", "ST9RECIP", 500n);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST1ADMIN").value).toBe(500n);
    expect(contract.getBalance("ST9RECIP").value).toBe(500n);
    const allow = contract.getAllowance("ST1ADMIN", "ST8SPENDER");
    expect(allow.value).toBe(0n);
  });

  it("rejects transfer from with insufficient allowance", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    contract.approve("ST8SPENDER", 400n);
    contract.caller = "ST8SPENDER";
    const result = contract.transferFrom("ST1ADMIN", "ST9RECIP", 500n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("gets name correctly", () => {
    const result = contract.getName();
    expect(result.ok).toBe(true);
    expect(result.value).toBe("RIDE");
  });

  it("gets symbol correctly", () => {
    const result = contract.getSymbol();
    expect(result.ok).toBe(true);
    expect(result.value).toBe("RIDE");
  });

  it("gets decimals correctly", () => {
    const result = contract.getDecimals();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(6);
  });

  it("gets balance correctly", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST10USER", 1000n);
    const result = contract.getBalance("ST10USER");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1000n);
  });

  it("gets total supply correctly", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST10USER", 1000n);
    const result = contract.getTotalSupply();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1000n);
  });

  it("gets token uri correctly", () => {
    contract.setTokenUri("https://uri.com");
    const result = contract.getTokenUri();
    expect(result.ok).toBe(true);
    expect(result.value).toBe("https://uri.com");
  });

  it("checks paused correctly", () => {
    contract.pause();
    const result = contract.isPaused();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("checks blacklisted correctly", () => {
    contract.blacklistAccount("ST11BAD", true);
    const result = contract.isBlacklisted("ST11BAD");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("parses amount with Clarity", () => {
    const cv = uintCV(1000);
    expect(cv.value).toEqual(BigInt(1000));
  });

  it("rejects transfer to blacklisted", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    contract.blacklistAccount("ST12RECIP", true);
    const result = contract.transfer("ST12RECIP", 500n, null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_BLACKLISTED);
  });

  it("rejects mint to blacklisted", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.blacklistAccount("ST13RECIP", true);
    const result = contract.mint("ST13RECIP", 1000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_BLACKLISTED);
  });

  it("rejects transfer with invalid memo", () => {
    contract.initialize("RIDE", "RIDE", 6, null, 1000000n);
    contract.setMinter("ST1ADMIN");
    contract.mint("ST1ADMIN", 1000n);
    const longMemo = new Uint8Array(35).fill(0);
    const result = contract.transfer("ST14RECIP", 500n, longMemo);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MEMO);
  });

  it("rejects initialize with invalid uri", () => {
    const longUri = "a".repeat(257);
    const result = contract.initialize("RIDE", "RIDE", 6, longUri, 1000000n);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_URI);
  });

  it("rejects set uri with invalid uri", () => {
    const longUri = "a".repeat(257);
    const result = contract.setTokenUri(longUri);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_URI);
  });
});