// Per-subType enhancement templates. These are the plain-English
// explanations, business-impact framing, and improved recommendations
// that get stitched onto raw findings at request time.
//
// Deliberately verbose and written for mixed audiences — a security
// engineer and an exec should both get value from the same string.

export type SubTypeTemplate = {
  explanation: string;
  businessImpact: string;
  recommendation: string;
};

export const TEMPLATES: Record<string, SubTypeTemplate> = {
  // --- Quantum-vulnerable public-key crypto ---

  RSA: {
    explanation:
      "RSA is a widely-used public-key algorithm. A sufficiently powerful quantum computer can break RSA via Shor's algorithm, exposing encrypted data and forged authentication.",
    businessImpact:
      "If RSA underpins authentication, key exchange, or signing, a future quantum-capable adversary could forge sessions, decrypt stored traffic, or impersonate your services. Encrypted data with a long sensitivity lifetime is therefore at risk today, not just in the future.",
    recommendation:
      "Inventory every RSA call site and map it to a business function. Prioritize migration of externally-reachable key exchange (TLS, JWT signing) to NIST-approved post-quantum mechanisms such as ML-KEM (Kyber) as hybrid deployments become available.",
  },
  ECDSA: {
    explanation:
      "ECDSA is an elliptic-curve digital signature scheme. Elliptic-curve cryptography is broken by Shor's algorithm on a sufficiently powerful quantum computer.",
    businessImpact:
      "Signatures you issue today — tokens, software releases, certificates — could be forged once quantum capability arrives. Even retired keys remain a liability if they guarded long-lived artifacts.",
    recommendation:
      "Plan a phased migration to NIST-standardized post-quantum signatures (ML-DSA or SLH-DSA). Start with anything that signs long-lived artifacts such as software updates or code-signing certificates.",
  },
  ECDH: {
    explanation:
      "ECDH is an elliptic-curve key-exchange algorithm. It is vulnerable to the same quantum attack that breaks ECDSA and RSA.",
    businessImpact:
      "Session keys negotiated with ECDH today can be derived retroactively by an adversary who has captured the handshake. Any data encrypted under those session keys is at risk of post-hoc decryption.",
    recommendation:
      "Deploy hybrid post-quantum key exchange (e.g. X25519+ML-KEM) as it becomes broadly supported in your TLS stack. Prioritize externally-exposed TLS terminators.",
  },
  DSA: {
    explanation:
      "DSA is a legacy digital signature algorithm, broken by quantum attack and also deprecated in most modern ecosystems for classical reasons.",
    businessImpact:
      "Continued use of DSA often signals outdated crypto libraries which cluster with other weaknesses. Modernizing this surface typically yields broad security improvements beyond quantum readiness.",
    recommendation:
      "Replace with Ed25519 for near-term classical security, and plan migration to ML-DSA for longer-term post-quantum signing.",
  },
  "Diffie-Hellman": {
    explanation:
      "Classical finite-field Diffie-Hellman key exchange is broken by Shor's algorithm on a quantum computer.",
    businessImpact:
      "Same long-term decryption risk as RSA and ECDH — encrypted session traffic captured today becomes readable once quantum capability arrives.",
    recommendation:
      "Adopt hybrid ML-KEM-based key exchange where supported. Disable classical DH fallbacks on externally-exposed handshakes.",
  },
  prime256v1: {
    explanation:
      "prime256v1 (a.k.a. P-256) is a commonly-used elliptic curve. All elliptic-curve primitives are quantum-vulnerable.",
    businessImpact:
      "Exposure depends on what the curve is protecting. Used in signing, it risks future signature forgery; used in key exchange, it risks retroactive decryption of captured traffic.",
    recommendation:
      "Confirm what this curve is protecting and plan migration to post-quantum alternatives. Externally-exposed signing or key exchange should move first.",
  },
  secp256k1: {
    explanation:
      "secp256k1 is an elliptic curve widely used in blockchain ecosystems (notably Bitcoin). All elliptic-curve primitives are quantum-vulnerable.",
    businessImpact:
      "If used for transaction signing or wallet key derivation, a quantum-capable adversary could forge transactions or derive private keys from exposed public keys.",
    recommendation:
      "Track the post-quantum roadmap of the specific protocol. For custody and signing workloads, plan migration to post-quantum signatures once ecosystem support is available.",
  },
  "P-256": {
    explanation:
      "P-256 is a NIST-standard elliptic curve. All elliptic-curve cryptography is quantum-vulnerable.",
    businessImpact:
      "Same as other elliptic curves — quantum-capable adversaries can eventually break signatures and derive session keys.",
    recommendation:
      "Plan migration to post-quantum primitives (ML-KEM for exchange, ML-DSA for signatures) for any long-lived or externally-exposed usage.",
  },
  EllipticCurve: {
    explanation:
      "The code references elliptic-curve cryptography generally. All elliptic-curve primitives are quantum-vulnerable.",
    businessImpact:
      "Review needed to determine which specific curve and which operation (signing, exchange, key agreement) — this drives the migration priority.",
    recommendation:
      "Confirm the specific curve and operation, then prioritize migration based on external exposure and artifact lifetime.",
  },

  // --- Weak classical crypto ---

  MD5: {
    explanation:
      "MD5 is a cryptographic hash function with practical collision attacks dating to 2004. It is considered broken for any security-relevant use.",
    businessImpact:
      "Anywhere MD5 is used for integrity or authentication, attackers can construct colliding inputs — forging signatures, bypassing integrity checks, or poisoning caches.",
    recommendation:
      "Replace with SHA-256 or SHA-3 for any security use. MD5 remains acceptable only for non-security checksums such as cache busting.",
  },
  SHA1: {
    explanation:
      "SHA-1 is a cryptographic hash function broken by practical collision attacks (SHAttered, 2017). It is deprecated across browsers, certificate authorities, and major standards.",
    businessImpact:
      "Continued use signals out-of-date cryptographic libraries and can block compliance with modern baselines (NIST SP 800-131A, PCI DSS 4.0).",
    recommendation:
      "Replace with SHA-256 or stronger in HMAC, digest, and signing paths. For HMAC specifically, the attack surface is narrower but migration is still advised.",
  },
  "3DES": {
    explanation:
      "3DES (Triple DES) is a legacy block cipher with insufficient effective key strength by modern standards.",
    businessImpact:
      "NIST retired 3DES in 2023. Continued use prevents compliance with modern baselines and often correlates with other outdated crypto choices.",
    recommendation:
      "Replace with AES-GCM (or ChaCha20-Poly1305 for software-only targets). Audit protocol configurations and library defaults.",
  },
  DES: {
    explanation:
      "DES is a cryptographically broken block cipher. Its 56-bit key has been trivially brute-forceable since the late 1990s.",
    businessImpact:
      "Any data currently protected by DES is effectively unprotected. An adversary with modest resources can recover the key within hours.",
    recommendation:
      "Replace with AES-GCM immediately. Treat previously-encrypted data as potentially disclosed if it ever transited untrusted networks or storage.",
  },
  RC4: {
    explanation:
      "RC4 is a legacy stream cipher with practical attacks against its keystream biases (NOMORE, 2015). It is banned by TLS 1.3 and removed from modern crypto libraries.",
    businessImpact:
      "Authenticated uses of RC4 can leak plaintext. Its presence usually indicates an outdated dependency or configuration drift.",
    recommendation:
      "Replace with AES-GCM or ChaCha20-Poly1305. Verify no TLS endpoints permit RC4 cipher suites.",
  },

  // --- Secrets ---

  PrivateKeyBlock: {
    explanation:
      "A PEM-encoded private key is embedded directly in source code. These files commonly propagate into git history, build artifacts, and package registries.",
    businessImpact:
      "Whatever the key protects — signing, TLS, API auth — should be assumed compromised. The longer the exposure, the more dependent systems are affected.",
    recommendation:
      "Rotate the key immediately. Purge from source history (e.g. BFG Repo-Cleaner) and from every mirror, CI cache, and package registry the repo reached. Move key material to a secret-management platform (AWS KMS, HashiCorp Vault, GCP KMS).",
  },
  AWSAccessKey: {
    explanation:
      "A string matching the AWS access key ID format is committed to source. AWS credentials in code are among the most common causes of cloud breaches.",
    businessImpact:
      "An attacker with this key typically inherits whatever permissions were granted to it — often broader than intended. Typical outcomes include runaway billing, data exfiltration, and lateral movement into customer systems.",
    recommendation:
      "Deactivate the key in IAM immediately. Audit CloudTrail for unauthorized use across the full exposure window. Rotate the secret access key. Move to IAM roles or a secrets manager (AWS Secrets Manager, Parameter Store).",
  },
  GitHubToken: {
    explanation:
      "A GitHub personal access token is embedded in source. GitHub tokens grant repo access proportional to their scopes.",
    businessImpact:
      "Depending on scope, an attacker can read private repos, push code, open pull requests, or publish packages — a direct supply-chain risk.",
    recommendation:
      "Revoke the token in GitHub settings immediately. Audit recent activity on any repos it touched. Rotate any integrations that depended on it.",
  },
  SlackToken: {
    explanation:
      "A Slack token is embedded in source. Slack tokens can read message history, post messages, or access files depending on scope.",
    businessImpact:
      "Message-history access is the primary concern — internal conversations frequently contain further credentials or sensitive business context.",
    recommendation:
      "Revoke the token in Slack admin immediately. Audit recent API activity. Notify the affected workspace owners if message history may have been accessed.",
  },
  APIKeyAssignment: {
    explanation:
      "A variable named like an API credential has a long string literal assigned to it. This is a heuristic match and may be a real secret or a test placeholder.",
    businessImpact:
      "If the value is real, the credential is leaked and must be rotated. If it's a placeholder, the pattern invites future real credentials to be committed in the same spot.",
    recommendation:
      "Confirm whether the value is real. If yes, rotate and treat the credential as compromised. Move any real credentials to environment variables or a secrets manager.",
  },

  // --- Inferred (library-mediated) findings ---
  // Tone is intentionally cautious — these are starting points for review,
  // not confirmed vulnerabilities.

  FirebaseAdminSDK: {
    explanation:
      "Firebase Admin uses RSA-SHA256 to sign service-account JWTs. This file imports the SDK, so cryptographic activity is likely present even though no algorithm name appears in source.",
    businessImpact:
      "Whatever Firebase Admin signs from here (service-to-service auth, custom tokens) inherits its cryptographic posture. The risk is real but bounded — Firebase will eventually publish a post-quantum migration path.",
    recommendation:
      "Verify what this file does with Firebase Admin. If it issues custom tokens consumed by your own services, track Firebase's PQ roadmap. If it only forwards to Firebase services, the migration is Google's responsibility.",
  },
  JsonWebToken: {
    explanation:
      "The jsonwebtoken library can sign with symmetric (HS*) or asymmetric (RS* / ES* / PS*) algorithms. Asymmetric ones are quantum-vulnerable; symmetric ones are not.",
    businessImpact:
      "If this code issues asymmetric JWTs that authenticate to long-lived services or third parties, you have a quantum-migration item. If it's HS256 with a shared secret, this is not a quantum issue (though key management still matters).",
    recommendation:
      "Inspect every `jwt.sign(...)` call in this file and read the algorithm argument. RS / ES / PS prefixes → plan post-quantum migration. HS prefix → safe from this perspective.",
  },
  PyJWT: {
    explanation:
      "PyJWT supports both symmetric (HS*) and asymmetric (RS* / ES* / PS*) signing. Only the asymmetric algorithms are quantum-vulnerable.",
    businessImpact:
      "Same framing as jsonwebtoken — depends entirely on which algorithm is used and what the tokens authenticate.",
    recommendation:
      "Read the algorithm argument passed to `jwt.encode()`. HS-prefixed = no quantum concern; RS / ES / PS = plan migration.",
  },
  NodeCryptoModule: {
    explanation:
      "Node's `crypto` module spans symmetric ciphers, asymmetric primitives, hashes, key derivation, and TLS context. This finding only signals that crypto is happening here — the specific quantum exposure depends on which calls are used.",
    businessImpact:
      "Too broad to assess on its own. Drives a code-review next step rather than a remediation.",
    recommendation:
      "Search this file for `createSign`, `createVerify`, `publicEncrypt`, `generateKeyPair` (these are quantum-vulnerable when used with RSA / EC). Symmetric `createCipheriv` (with AES-GCM) and modern hashes are not quantum issues.",
  },
  "TLSv1.0": {
    explanation:
      "TLS 1.0 is deprecated by RFC 8996. Modern browsers, load balancers, and standards bodies have removed it. Continued use is a compliance and interoperability issue, not strictly a quantum issue.",
    businessImpact:
      "Endpoints that accept TLS 1.0 fail modern compliance baselines (PCI DSS 4.0, FedRAMP, NIST SP 800-52 Rev 2) and may already be unreachable from many clients.",
    recommendation:
      "Set the minimum TLS version to 1.2 (1.3 preferred). Audit reverse-proxy configs, language-runtime defaults, and database driver TLS options.",
  },
  "TLSv1.1": {
    explanation:
      "TLS 1.1 is deprecated by RFC 8996. Same status as TLS 1.0 — should not be enabled.",
    businessImpact:
      "Compliance + interoperability issue, not a quantum one. Often correlates with other outdated configuration.",
    recommendation:
      "Set the minimum TLS version to 1.2 (1.3 preferred).",
  },
};

// Language-direct rule subTypes resolve to their canonical primitive
// template. Lets us keep the rule names descriptive ("GoCryptoRSA")
// while reusing the polished primitive-level explanation (RSA).
export const SUBTYPE_ALIASES: Record<string, string> = {
  // Go crypto/* package — direct imports
  GoCryptoRSA: "RSA",
  GoCryptoECDSA: "ECDSA",
  GoCryptoECDH: "ECDH",
  GoCryptoDSA: "DSA",
  // Java JWT libraries — JWT signing concern
  JavaAuth0Jwt: "JsonWebToken",
  JavaJjwt: "JsonWebToken",
  JavaNimbusJose: "JsonWebToken",
  // Node JWT alt library
  NodeJose: "JsonWebToken",
  // PHP openssl_* primitive variants
  PHPOpenSSLRSA: "RSA",
  PHPOpenSSLEC: "EllipticCurve",
  PHPOpenSSLMD5: "MD5",
  PHPOpenSSLSHA1: "SHA1",
  // Ruby OpenSSL primitive variants
  RubyOpenSSLRSA: "RSA",
  RubyOpenSSLDSA: "DSA",
  RubyOpenSSLEC: "EllipticCurve",
};

// Resolve a subType to its template, following an alias if present.
// Returns null if neither the subType nor its alias is mapped.
export function templateFor(subType: string): SubTypeTemplate | null {
  const direct = TEMPLATES[subType];
  if (direct) return direct;
  const aliased = SUBTYPE_ALIASES[subType];
  if (aliased) return TEMPLATES[aliased] ?? null;
  return null;
}

// Fallback when the subType isn't in the map above. Category-aware
// so the tone still fits, but avoids speaking AS IF the subType is the
// canonical name of a primitive.
export function fallbackTemplate(
  category: string,
  _subType: string
): SubTypeTemplate {
  if (category === "quantum_vulnerable_crypto") {
    return {
      explanation:
        "Quantum-vulnerable cryptographic activity detected. A sufficiently powerful quantum computer would be able to break the underlying primitive (RSA / EC family).",
      businessImpact:
        "Exposure depends on what the primitive protects. Session keys risk retroactive decryption; signatures risk forgery once quantum capability arrives.",
      recommendation:
        "Inventory the usage, prioritize externally-exposed paths, and plan migration to NIST-approved post-quantum alternatives.",
    };
  }
  if (category === "hardcoded_secret") {
    return {
      explanation:
        "A credential appears to be embedded directly in source code.",
      businessImpact:
        "If real, the credential must be assumed leaked. Exposure scope depends on what the credential authenticates.",
      recommendation:
        "Confirm whether the value is real. If so, rotate immediately and move to a secrets manager.",
    };
  }
  return {
    explanation:
      "A weak or deprecated cryptographic primitive was referenced.",
    businessImpact:
      "Continued use often correlates with out-of-date crypto libraries and blocks compliance with modern security baselines.",
    recommendation:
      "Replace with a modern alternative (AES-GCM, SHA-256+, Ed25519) at the next reasonable opportunity.",
  };
}
