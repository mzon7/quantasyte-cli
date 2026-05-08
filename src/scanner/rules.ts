// All detection rules for v1. The engine treats this list as opaque —
// add or remove entries to change behavior. Confidence should reflect how
// often a pattern matches real crypto vs. unrelated identifiers.

import {
  buildSecretToEnv,
  buildStringLiteralSwap,
  buildTokenSwap,
} from "./fixBuilders.js";
import type { Rule } from "./types.js";

// --- Quantum-vulnerable public-key crypto ----------------------------------
// All primitives below are broken by Shor's algorithm on a cryptographically
// relevant quantum computer, so they're all HIGH severity per spec.

const QUANTUM_VULNERABLE: Rule[] = [
  {
    id: "qvc-rsa",
    category: "quantum_vulnerable_crypto",
    subType: "RSA",
    pattern: /\bRSA\b/i,
    title: "RSA usage detected",
    description:
      "RSA is a public-key primitive broken by Shor's algorithm on a cryptographically relevant quantum computer.",
    recommendation:
      "Inventory and plan migration to post-quantum key-encapsulation mechanisms (e.g. ML-KEM).",
    severity: "high",
    confidence: "medium",
  },
  {
    id: "qvc-ecdsa",
    category: "quantum_vulnerable_crypto",
    subType: "ECDSA",
    pattern: /\bECDSA\b/i,
    title: "ECDSA usage detected",
    description:
      "Elliptic-curve signatures are broken by Shor's algorithm on a quantum computer.",
    recommendation:
      "Inventory and plan migration to post-quantum signature schemes (e.g. ML-DSA, SLH-DSA).",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-ecdh",
    category: "quantum_vulnerable_crypto",
    subType: "ECDH",
    pattern: /\bECDH\b/i,
    title: "ECDH usage detected",
    description:
      "Elliptic-curve Diffie-Hellman key exchange is vulnerable to quantum attack.",
    recommendation:
      "Inventory and plan migration to post-quantum key-encapsulation mechanisms (e.g. ML-KEM).",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-dsa",
    category: "quantum_vulnerable_crypto",
    subType: "DSA",
    // Case-sensitive + word-boundary to avoid matching random identifiers.
    pattern: /\bDSA\b/,
    title: "DSA usage detected",
    description:
      "DSA signatures are quantum-vulnerable and deprecated in most modern ecosystems.",
    recommendation:
      "Replace with post-quantum signature schemes (e.g. ML-DSA).",
    severity: "high",
    confidence: "medium",
  },
  {
    id: "qvc-diffie-hellman",
    category: "quantum_vulnerable_crypto",
    subType: "Diffie-Hellman",
    pattern: /Diffie[-\s]?Hellman/i,
    title: "Diffie-Hellman usage detected",
    description:
      "Classical Diffie-Hellman key exchange is broken by Shor's algorithm.",
    recommendation:
      "Inventory and plan migration to post-quantum key-encapsulation mechanisms (e.g. ML-KEM).",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-prime256v1",
    category: "quantum_vulnerable_crypto",
    subType: "prime256v1",
    pattern: /\bprime256v1\b/i,
    title: "prime256v1 curve detected",
    description: "prime256v1 (P-256) is an elliptic curve vulnerable to quantum attack.",
    recommendation:
      "Inventory curve usage and plan migration to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-secp256k1",
    category: "quantum_vulnerable_crypto",
    subType: "secp256k1",
    pattern: /\bsecp256k1\b/i,
    title: "secp256k1 curve detected",
    description: "secp256k1 is an elliptic curve vulnerable to quantum attack.",
    recommendation:
      "Inventory curve usage and plan migration to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-p256",
    category: "quantum_vulnerable_crypto",
    subType: "P-256",
    pattern: /\bP-256\b/,
    title: "P-256 curve detected",
    description: "P-256 is an elliptic curve vulnerable to quantum attack.",
    recommendation:
      "Inventory curve usage and plan migration to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "qvc-elliptic-curve",
    category: "quantum_vulnerable_crypto",
    subType: "EllipticCurve",
    pattern: /elliptic[-\s]+curve/i,
    title: "Elliptic curve reference",
    description:
      "Generic reference to elliptic-curve cryptography — review for quantum exposure.",
    recommendation:
      "Confirm which curve is in use and plan migration if used in key exchange or signing.",
    severity: "high",
    confidence: "low",
  },
];

// --- Weak classical crypto -------------------------------------------------

const WEAK_CRYPTO: Rule[] = [
  {
    id: "weak-md5",
    category: "weak_crypto",
    subType: "MD5",
    pattern: /\bMD5\b/i,
    title: "MD5 usage detected",
    description:
      "MD5 is cryptographically broken and must not be used for integrity or authentication.",
    recommendation: "Replace with SHA-256 or stronger.",
    severity: "medium",
    confidence: "high",
    buildFix: buildStringLiteralSwap(
      ["md5"],
      "sha256",
      "Replace 'md5' with 'sha256'"
    ),
  },
  {
    id: "weak-sha1",
    category: "weak_crypto",
    subType: "SHA1",
    pattern: /\b(?:sha1|sha-1)\b/i,
    title: "SHA-1 usage detected",
    description:
      "SHA-1 is considered insecure due to practical collision attacks.",
    recommendation: "Replace with SHA-256 or stronger.",
    severity: "medium",
    confidence: "high",
    buildFix: buildStringLiteralSwap(
      ["sha1", "sha-1"],
      "sha256",
      "Replace 'sha1' with 'sha256'"
    ),
  },
  {
    id: "weak-3des",
    category: "weak_crypto",
    subType: "3DES",
    // Match 3DES / DES3 / TripleDES — more specific than plain DES so this
    // rule runs first (see engine) to take precedence where possible.
    pattern: /\b(?:3DES|DES3|TripleDES)\b/i,
    title: "3DES usage detected",
    description:
      "3DES (Triple DES) is deprecated by NIST and offers insufficient security.",
    recommendation: "Replace with AES-GCM or ChaCha20-Poly1305.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "weak-des",
    category: "weak_crypto",
    subType: "DES",
    // Case-sensitive to reduce false positives (e.g. French/Spanish "des").
    // Word-boundary prevents matching 3DES or DES3.
    pattern: /\bDES\b/,
    title: "DES usage detected",
    description: "DES is cryptographically broken.",
    recommendation: "Replace with AES-GCM or ChaCha20-Poly1305.",
    severity: "high",
    confidence: "medium",
  },
  {
    id: "weak-rc4",
    category: "weak_crypto",
    subType: "RC4",
    pattern: /\bRC4\b/i,
    title: "RC4 usage detected",
    description:
      "RC4 is a broken stream cipher with practical attacks on keystream biases.",
    recommendation: "Replace with AES-GCM or ChaCha20-Poly1305.",
    severity: "high",
    confidence: "high",
  },
];

// --- Hardcoded secrets -----------------------------------------------------
// Secret patterns intentionally conservative — false positives here are more
// disruptive than a missed detection.

const SECRETS: Rule[] = [
  {
    id: "secret-private-key",
    category: "hardcoded_secret",
    subType: "PrivateKeyBlock",
    pattern:
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP |)PRIVATE KEY-----/,
    title: "Hardcoded private key",
    description:
      "A PEM-encoded private key appears to be embedded directly in source.",
    recommendation:
      "Remove from the codebase and rotate. Store in a secure key-management service (AWS KMS, HashiCorp Vault, GCP KMS).",
    severity: "critical",
    confidence: "high",
  },
  {
    id: "secret-aws-access-key",
    category: "hardcoded_secret",
    subType: "AWSAccessKey",
    pattern: /\bAKIA[0-9A-Z]{16}\b/,
    title: "Hardcoded AWS access key",
    description:
      "A string matching the AWS access key ID format is embedded in source.",
    recommendation:
      "Rotate the key immediately and move credentials to a secret manager.",
    severity: "critical",
    confidence: "high",
    buildFix: buildSecretToEnv(
      "AWS_ACCESS_KEY_ID",
      "Replace hardcoded AWS access key with environment variable"
    ),
  },
  {
    id: "secret-github-token",
    category: "hardcoded_secret",
    subType: "GitHubToken",
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/,
    title: "Hardcoded GitHub token",
    description: "A GitHub token is embedded in source.",
    recommendation:
      "Revoke the token and move credentials to a secret manager.",
    severity: "critical",
    confidence: "high",
    buildFix: buildSecretToEnv(
      "GITHUB_TOKEN",
      "Replace hardcoded GitHub token with environment variable"
    ),
  },
  {
    id: "secret-slack-token",
    category: "hardcoded_secret",
    subType: "SlackToken",
    pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    title: "Hardcoded Slack token",
    description: "A Slack token is embedded in source.",
    recommendation:
      "Revoke the token and move credentials to a secret manager.",
    severity: "critical",
    confidence: "high",
    buildFix: buildSecretToEnv(
      "SLACK_TOKEN",
      "Replace hardcoded Slack token with environment variable"
    ),
  },
  {
    id: "secret-api-key-assignment",
    category: "hardcoded_secret",
    subType: "APIKeyAssignment",
    // Heuristic: a variable/field named like a secret assigned to a long
    // literal string. Medium confidence because this also matches test
    // fixtures and placeholder values.
    pattern:
      /(?:api[_-]?key|secret|access[_-]?token|auth[_-]?token)\s*[:=]\s*["'][A-Za-z0-9_\-]{20,}["']/i,
    title: "Possible hardcoded API key or secret",
    description:
      "A variable named like a credential is assigned a long string literal.",
    recommendation:
      "Move to environment variables or a secret manager. Confirm the value is not a placeholder before treating as leaked.",
    severity: "high",
    confidence: "medium",
    buildFix: buildSecretToEnv(
      "API_KEY",
      "Replace hardcoded credential with environment variable"
    ),
  },
];

// --- Language-direct imports / language-specific primitive references ---
// HIGH confidence — a literal import of a crypto package or use of a
// language-specific crypto constant. These overrule the generic literal
// rules (`\bRSA\b`, etc.) because they're more precise.

const LANGUAGE_DIRECT: Rule[] = [
  // ---- Go (stdlib) ------------------------------------------------------
  {
    id: "go-crypto-rsa",
    category: "quantum_vulnerable_crypto",
    subType: "GoCryptoRSA",
    pattern: /['"]crypto\/rsa['"]/,
    title: "Go crypto/rsa import",
    description:
      "This file imports Go's standard-library RSA package. Confirmed direct RSA usage — not an inference.",
    recommendation:
      "Inventory every call site (rsa.GenerateKey, rsa.SignPKCS1v15, rsa.EncryptOAEP) and prioritize externally-exposed paths for post-quantum migration.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "go-crypto-ecdsa",
    category: "quantum_vulnerable_crypto",
    subType: "GoCryptoECDSA",
    pattern: /['"]crypto\/ecdsa['"]/,
    title: "Go crypto/ecdsa import",
    description:
      "This file imports Go's standard-library ECDSA package. Confirmed direct ECDSA signature usage.",
    recommendation:
      "Plan migration to post-quantum signatures (ML-DSA / SLH-DSA). Anything that signs long-lived artifacts (releases, certificates) goes first.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "go-crypto-ecdh",
    category: "quantum_vulnerable_crypto",
    subType: "GoCryptoECDH",
    pattern: /['"]crypto\/ecdh['"]/,
    title: "Go crypto/ecdh import",
    description:
      "This file imports Go's standard-library ECDH package. Confirmed elliptic-curve key exchange.",
    recommendation:
      "Plan migration to hybrid post-quantum key exchange (X25519 + ML-KEM) where the TLS / messaging stack supports it.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "go-crypto-dsa",
    category: "quantum_vulnerable_crypto",
    subType: "GoCryptoDSA",
    pattern: /['"]crypto\/dsa['"]/,
    title: "Go crypto/dsa import",
    description:
      "This file imports Go's standard-library DSA package. DSA is quantum-vulnerable AND deprecated.",
    recommendation:
      "Replace with Ed25519 (near-term classical) and plan migration to ML-DSA (post-quantum).",
    severity: "high",
    confidence: "high",
  },

  // ---- Java (JWT libraries) --------------------------------------------
  {
    id: "java-jjwt",
    category: "quantum_vulnerable_crypto",
    subType: "JavaJjwt",
    pattern: /\bimport\s+io\.jsonwebtoken\./,
    title: "Java jjwt library imported",
    description:
      "This file imports jjwt. When configured with RS256 / ES256 / PS256 (typical defaults for service-to-service auth), signatures are quantum-vulnerable. HS-prefixed algorithms are not.",
    recommendation:
      "Inspect the SignatureAlgorithm passed to Jwts.builder().signWith(...). RS / ES / PS-prefixed = plan migration; HS-prefixed = unaffected.",
    severity: "medium",
    confidence: "low",
  },
  {
    id: "java-auth0-jwt",
    category: "quantum_vulnerable_crypto",
    subType: "JavaAuth0Jwt",
    pattern: /\bimport\s+com\.auth0\.jwt\./,
    title: "Java auth0/java-jwt library imported",
    description:
      "This file imports the auth0 java-jwt library. RSA / ECDSA Algorithm choices are quantum-vulnerable; HMAC variants are not.",
    recommendation:
      "Inspect the Algorithm passed to JWT.create().sign(...). Algorithm.RSA* / ECDSA* = plan migration; HMAC* = unaffected.",
    severity: "medium",
    confidence: "low",
  },
  {
    id: "java-nimbus-jose",
    category: "quantum_vulnerable_crypto",
    subType: "JavaNimbusJose",
    pattern: /\bimport\s+com\.nimbusds\.jose\./,
    title: "Java Nimbus JOSE library imported",
    description:
      "This file imports the Nimbus JOSE+JWT library. JWS algorithms RS* / ES* / PS* are quantum-vulnerable; HS is not.",
    recommendation:
      "Inspect the JWSAlgorithm used. RS / ES / PS-prefixed = plan migration.",
    severity: "medium",
    confidence: "low",
  },

  // ---- Ruby (OpenSSL bindings) -----------------------------------------
  {
    id: "ruby-openssl-rsa",
    category: "quantum_vulnerable_crypto",
    subType: "RubyOpenSSLRSA",
    pattern: /OpenSSL::PKey::RSA\b/,
    title: "Ruby OpenSSL::PKey::RSA",
    description:
      "Confirmed direct RSA key usage via Ruby's OpenSSL binding.",
    recommendation:
      "Plan migration of every keypair generation / signing / encryption call to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "ruby-openssl-ec",
    category: "quantum_vulnerable_crypto",
    subType: "RubyOpenSSLEC",
    pattern: /OpenSSL::PKey::EC\b/,
    title: "Ruby OpenSSL::PKey::EC",
    description:
      "Confirmed direct elliptic-curve key usage via Ruby's OpenSSL binding.",
    recommendation:
      "Plan migration to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "ruby-openssl-dsa",
    category: "quantum_vulnerable_crypto",
    subType: "RubyOpenSSLDSA",
    pattern: /OpenSSL::PKey::DSA\b/,
    title: "Ruby OpenSSL::PKey::DSA",
    description:
      "Confirmed DSA usage. Quantum-vulnerable AND deprecated.",
    recommendation:
      "Replace with Ed25519 (near-term) and plan migration to ML-DSA (post-quantum).",
    severity: "high",
    confidence: "high",
  },

  // ---- PHP (OpenSSL constants) -----------------------------------------
  {
    id: "php-openssl-rsa",
    category: "quantum_vulnerable_crypto",
    subType: "PHPOpenSSLRSA",
    pattern: /\bOPENSSL_KEYTYPE_RSA\b/,
    title: "PHP OPENSSL_KEYTYPE_RSA",
    description:
      "PHP code references OPENSSL_KEYTYPE_RSA — direct RSA key generation or operations.",
    recommendation:
      "Inventory openssl_pkey_new() / openssl_sign() call sites and plan migration.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "php-openssl-ec",
    category: "quantum_vulnerable_crypto",
    subType: "PHPOpenSSLEC",
    pattern: /\bOPENSSL_KEYTYPE_EC\b/,
    title: "PHP OPENSSL_KEYTYPE_EC",
    description:
      "PHP code references OPENSSL_KEYTYPE_EC — direct elliptic-curve key usage.",
    recommendation:
      "Plan migration to post-quantum primitives.",
    severity: "high",
    confidence: "high",
  },
  {
    id: "php-openssl-sha1",
    category: "weak_crypto",
    subType: "PHPOpenSSLSHA1",
    pattern: /\bOPENSSL_ALGO_SHA1\b/,
    title: "PHP OPENSSL_ALGO_SHA1",
    description:
      "PHP code uses SHA-1 for OpenSSL signing or hashing.",
    recommendation:
      "Switch to OPENSSL_ALGO_SHA256 or stronger.",
    severity: "medium",
    confidence: "high",
    buildFix: buildTokenSwap(
      ["OPENSSL_ALGO_SHA1"],
      "OPENSSL_ALGO_SHA256",
      "Replace OPENSSL_ALGO_SHA1 with OPENSSL_ALGO_SHA256"
    ),
  },
  {
    id: "php-openssl-md5",
    category: "weak_crypto",
    subType: "PHPOpenSSLMD5",
    pattern: /\bOPENSSL_ALGO_MD5\b/,
    title: "PHP OPENSSL_ALGO_MD5",
    description:
      "PHP code uses MD5 for OpenSSL operations. MD5 is broken.",
    recommendation:
      "Switch to OPENSSL_ALGO_SHA256 or stronger.",
    severity: "medium",
    confidence: "high",
    buildFix: buildTokenSwap(
      ["OPENSSL_ALGO_MD5"],
      "OPENSSL_ALGO_SHA256",
      "Replace OPENSSL_ALGO_MD5 with OPENSSL_ALGO_SHA256"
    ),
  },

  // ---- Node JOSE library -----------------------------------------------
  {
    id: "node-jose",
    category: "quantum_vulnerable_crypto",
    subType: "NodeJose",
    pattern: /['"]jose['"]/,
    title: "Node jose library imported",
    description:
      "This file imports the jose library (JWS / JWE / JWT / JWK). RS / ES / PS algorithms are quantum-vulnerable; HS / dir / A*GCMKW are not.",
    recommendation:
      "Inspect SignJWT / EncryptJWT calls and the algorithm in use.",
    severity: "medium",
    confidence: "low",
  },
];

// --- Inferred crypto usage (library-mediated) ----------------------------
// These rules don't match the literal name of a primitive — they catch
// imports of libraries that USE that primitive internally. By design:
//   - severity capped at "medium"
//   - confidence is "low" or "medium" (never "high")
//   - descriptions explicitly frame uncertainty so the user is prompted
//     to investigate rather than told an issue exists
//
// The frontend dims low-confidence rows so confirmed literal hits lead.
// These rules sit LAST in the master order so any literal-string match
// on the same line takes precedence in the per-line dedup.

const INFERRED_CRYPTO: Rule[] = [
  {
    id: "inf-firebase-admin",
    category: "quantum_vulnerable_crypto",
    subType: "FirebaseAdminSDK",
    pattern: /['"]firebase-admin(?:\/[\w-]+)?['"]/,
    title: "Firebase Admin SDK imported",
    description:
      "This file imports firebase-admin. Service-account credentials sign JWTs with RSA-SHA256, so cryptographic activity may be present even though no algorithm name appears in source. This is an inference, not a confirmed vulnerability — verify before acting.",
    recommendation:
      "Confirm whether Firebase Admin issues tokens consumed by your services here. If yes, track Firebase's post-quantum roadmap and plan migration; if no, this can be safely dismissed.",
    severity: "medium",
    confidence: "low",
  },
  {
    id: "inf-jsonwebtoken",
    category: "quantum_vulnerable_crypto",
    subType: "JsonWebToken",
    pattern: /['"]jsonwebtoken['"]/,
    title: "jsonwebtoken library imported",
    description:
      "This file imports jsonwebtoken. When used with RS256 / ES256 / PS256 / RS512 (common service-to-service defaults), the signatures are quantum-vulnerable. With HS256 the inference does not apply. This is an inference — confirm the algorithm.",
    recommendation:
      "Check the `algorithm` option passed to `jwt.sign()`. HS-prefixed algorithms are symmetric and unaffected; RS / ES / PS-prefixed are quantum-vulnerable.",
    severity: "medium",
    confidence: "low",
  },
  {
    id: "inf-pyjwt",
    category: "quantum_vulnerable_crypto",
    subType: "PyJWT",
    // Strict Python-import shapes only — `import jwt` followed by end of
    // line / comment, or `from jwt import …`. Excludes the JS form
    // `import jwt from 'jsonwebtoken'` which our jsonwebtoken rule
    // already handles.
    pattern: /(?:^|\s)import\s+jwt\s*(?:#|$)|(?:^|\s)from\s+jwt\s+import\b/,
    title: "PyJWT library imported",
    description:
      "This Python file imports PyJWT. When used with RS256 / ES256 / PS256, signatures are quantum-vulnerable. HS-prefixed algorithms are not. This is an inference — confirm the algorithm.",
    recommendation:
      "Inspect the algorithm argument to `jwt.encode()`. HS-prefixed = unaffected; RS / ES / PS-prefixed = plan migration.",
    severity: "medium",
    confidence: "low",
  },
  {
    id: "inf-tls-1-0",
    category: "weak_crypto",
    subType: "TLSv1.0",
    pattern: /\bTLSv1[\._]0\b|tls_v1[\._]0\b|"TLS\s*1\.0"/i,
    title: "TLS 1.0 reference",
    description:
      "Reference to TLS 1.0. Deprecated across all major browsers and standards bodies — should not be enabled in production. This may be a configuration knob, a comment, or a test fixture; verify before treating as live.",
    recommendation:
      "Set the minimum TLS version to 1.2 (1.3 preferred where supported). Audit TLS configuration files and HTTP-client options.",
    severity: "medium",
    confidence: "medium",
    buildFix: buildTokenSwap(
      ["TLSv1.0", "TLSv1_0", "tls_v1.0", "tls_v1_0"],
      "TLSv1.2",
      "Bump TLS minimum to 1.2"
    ),
  },
  {
    id: "inf-tls-1-1",
    category: "weak_crypto",
    subType: "TLSv1.1",
    pattern: /\bTLSv1[\._]1\b|tls_v1[\._]1\b|"TLS\s*1\.1"/i,
    title: "TLS 1.1 reference",
    description:
      "Reference to TLS 1.1. Deprecated by RFC 8996 (2021); should not be enabled. This may be a config knob, a comment, or a test fixture; verify.",
    recommendation:
      "Set the minimum TLS version to 1.2 (1.3 preferred).",
    severity: "medium",
    confidence: "medium",
    buildFix: buildTokenSwap(
      ["TLSv1.1", "TLSv1_1", "tls_v1.1", "tls_v1_1"],
      "TLSv1.2",
      "Bump TLS minimum to 1.2"
    ),
  },
  {
    id: "inf-node-crypto-import",
    category: "quantum_vulnerable_crypto",
    subType: "NodeCryptoModule",
    pattern: /\brequire\s*\(\s*['"]crypto['"]|\bfrom\s+['"](?:node:)?crypto['"]/,
    title: "Node crypto module imported",
    description:
      "This file imports Node's built-in crypto module. The module covers a wide range of primitives (some quantum-vulnerable, some not). This is a broad inference — only useful as a starting point for review.",
    recommendation:
      "Look for createSign / createVerify / publicEncrypt / generateKeyPair calls in this file. RSA / EC operations are quantum-vulnerable; symmetric operations and modern hashes are not.",
    severity: "low",
    confidence: "low",
  },
];

// Rules are ordered so the most specific patterns run first; the engine
// suppresses later rules whose match overlaps an already-claimed span on
// the same line.
//   - SECRETS first → a PEM header like "-----BEGIN RSA PRIVATE KEY-----"
//                     reports one critical finding, not an RSA noise hit.
//   - LANGUAGE_DIRECT next → "crypto/rsa" import wins over the bare RSA
//                            literal rule on the same line.
//   - WEAK_CRYPTO next → 3DES claims its span before DES tries.
//   - QUANTUM_VULNERABLE → broader literal primitives (RSA, DSA, ...).
//   - INFERRED last → library-mediated inferences yield to literal hits.
export const RULES: Rule[] = [
  ...SECRETS,
  ...LANGUAGE_DIRECT,
  ...WEAK_CRYPTO,
  ...QUANTUM_VULNERABLE,
  ...INFERRED_CRYPTO,
];
