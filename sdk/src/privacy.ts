// SPDX-License-Identifier: Apache-2.0

/**
 * An agreement's privacy section, read by the transformer, the payload
 * builder and the engine. Internal to the SDK: the package root exports only
 * the `AgreementPrivacy` and `TransformPrivacyOptions` types.
 */

import { Hex } from "viem";
import { AgreementPrivacy } from "./types.js";

const BYTES32_HEX = /^0x[0-9a-fA-F]{64}$/;

/**
 * Options for transforming an agreement's inputs, read from its privacy
 * section by the functions that receive the whole agreement JSON.
 */
export interface TransformPrivacyOptions {
  /** Salt from which every state, input and field ID is derived. */
  idSalt?: Hex;
  /**
   * The agreement keeps its contents private: its STRING values go on chain
   * as fingerprints, so length limits on STRING fields stay off the chain.
   */
  privateContents?: boolean;
}

/**
 * Reads and checks an agreement's privacy section. An agreement without one
 * is not private and has no salt.
 */
export function readAgreementPrivacy(
  agreement: { privacy?: AgreementPrivacy } | null | undefined
): TransformPrivacyOptions {
  const privacy = (agreement as { privacy?: unknown } | null | undefined)?.privacy;
  if (privacy === undefined) {
    return {};
  }
  if (typeof privacy !== "object" || privacy === null || Array.isArray(privacy)) {
    throw new Error(`'privacy' must be an object such as { "contents": "fingerprint" }`);
  }
  const section = privacy as Record<string, unknown>;
  const unknown = Object.keys(section).filter((key) => key !== "contents" && key !== "idSalt");
  if (unknown.length > 0) {
    throw new Error(`'privacy' has an unknown key '${unknown[0]}'. It has 'contents' and, once prepared, 'idSalt'.`);
  }
  if (section.contents !== "fingerprint") {
    throw new Error(`'privacy.contents' must be "fingerprint", received '${String(section.contents)}'`);
  }
  if (section.idSalt !== undefined) {
    assertIdSalt(section.idSalt);
  }
  return {
    idSalt: section.idSalt as Hex | undefined,
    privateContents: true,
  };
}

/**
 * The salt from which an agreement's state, input and field IDs are derived,
 * or undefined when its IDs are the hash of the name alone.
 */
export function agreementIdSalt(
  agreement: { privacy?: AgreementPrivacy } | null | undefined
): Hex | undefined {
  return readAgreementPrivacy(agreement).idSalt;
}

export function assertIdSalt(idSalt: unknown): asserts idSalt is Hex {
  if (typeof idSalt !== "string" || !BYTES32_HEX.test(idSalt)) {
    throw new Error(`'privacy.idSalt' must be 32 bytes as a 0x-prefixed hex string, received '${String(idSalt)}'`);
  }
}
