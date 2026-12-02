# Changelog

All notable changes to `@shodai-network/agreements-protocol-evm` are recorded here.

## Unreleased

### Private agreements

An agreement opts in to private contents with a top-level `privacy` section,
`{ "contents": "fingerprint" }`. The service that prepares it for signing puts
each of its STRING values on chain as a salted fingerprint, and writes a random
32-byte `idSalt` into the section before the creator signs. No contract
changes; the names exported from the package root are unchanged.

- **Opaque names.** With `privacy.idSalt`, every state, input and field ID is
  `keccak256(idSalt ‖ name)` instead of `keccak256(name)`, except the
  block-time field, whose ID the contract fixes. The functions that receive the
  agreement JSON read the salt from it: `transformAgreementToOnChainParams`,
  `buildInputPayload`, `getInputFieldMetadata`, `transformActions` and the
  `AgreementEngine` methods. `stateToBytes32`, `inputToBytes32`,
  `fieldToBytes32`, `buildInitVars`, `transformTransitions`,
  `encodeDataField(s)`, `buildSubmitInputPayload`, `buildPayloadFromObject` and
  `buildPayloadFromInputJson` take it as an optional last argument, and
  `transformInputs` takes the agreement's privacy options. Without a salt, IDs
  and deploy parameters are byte-identical to 0.2.0-rc.2.
- **Length limits off chain.** For a private agreement, `minLength` and
  `maxLength` on STRING fields produce no on-chain condition, since the chain
  would measure the fingerprint. The service checks them when it prepares the
  value.
- A malformed `privacy` section, or an `idSalt` that is not 32 bytes of hex, is
  refused when the agreement is transformed.

## 0.2.0

The client for the V1.1 contracts. It does not work against V1.0 deployments:
the permit calls, `predictAddress` and the bundled ABIs all changed with the
contracts. The names exported from the package root are the same as in 0.1.4.

### Breaking changes

- **Permit signatures are a single hex string, not `{ v, r, s }`.**
  `AgreementEngine.createPermitSignature` and
  `AgreementFactory.createPermitSignature` now return `signature` as one `Hex`
  value, and `AgreementEngine.submitInputWithPermit`,
  `AgreementFactory.createAgreementWithPermit` and
  `AgreementFactory.createAgreementDeterministicWithPermit` take it in that
  form. The contracts accept the bytes as they are, either a normal wallet
  signature or one that a smart-account signer (ERC-1271) accepts. The
  `CreateAgreementPermitSignature` type is now `Hex`.

- **Every permit names its signer.** The signed message of all three permit
  types starts with a `signer` address field. Permits signed with 0.1.4 are not
  accepted by the V1.1 contracts, and the other way round.
  An input permit is otherwise as before: it carries the signer's permit nonce
  on that agreement and a deadline, and does not name a state. Several parties
  can sign up front and have their permits submitted in whatever order the
  agreement's transitions allow. One signer has one live input permit per
  agreement at a time, because each permit uses the signer's current nonce.
  A permit that has not been submitted stays usable until its deadline, so
  keep deadlines short, or withdraw it with `cancelPermits` (below).

- **A direct input retires the sender's outstanding input permit.** In V1.1 an
  input accepted through `submitInput` consumes the sender's permit nonce on
  that agreement, as an accepted permit does. An input permit the sender signed
  earlier and that was not submitted is then refused (`InvalidSignature`); sign
  again with `createPermitSignature`, which reads the new nonce. Under V1.0 the
  earlier permit stayed valid and could be submitted the next time the
  agreement accepted its input. Permits signed by other parties are not
  affected. The first direct input an account sends to an agreement costs about
  22,000 more gas than under V1.0, and later ones about 5,000 more.

- **Deterministic creation has its own permit.** A signature from
  `AgreementFactory.createPermitSignature` is no longer accepted by
  `createAgreementDeterministicWithPermit`. Sign with the new
  `AgreementFactory.createDeterministicPermitSignature(walletClient, agreement, salt, deadline, options)`,
  which also binds the salt and the address the agreement will be deployed at.

- **Deterministic addresses belong to their creator.**
  `AgreementFactory.predictAddress` now takes the creator first:
  `predictAddress(creator, salt)`. The creator is the caller of
  `createAgreementDeterministic`, or the signer of a deterministic permit. The
  same salt gives a different address for a different creator, so knowing a
  salt does not let another account deploy to the address it predicts. The
  address does not depend on the agreement's terms: a creator can deploy any
  one agreement at the address of a given salt, so verify a deployed agreement
  before relying on an address that was only predicted. The addresses differ
  from those the V1.0 factory derived for the same salt.

- **ABIs regenerated.** `AgreementEngineABI` and `AgreementFactoryABI` describe
  the V1.1 contracts.

### Added

- `AgreementEngine.cancelPermits(waitForConfirmation?)` withdraws the input
  permit the connected account signed for that agreement and that has not been
  submitted yet (the contract's new `cancelPermits` function). It consumes the
  account's permit nonce, must be sent by the signer itself, and affects no
  other signer or agreement.
- `AgreementFactory.createDeterministicPermitSignature`, described above.
- **Time windows on inputs.** An input in the agreement JSON can carry
  `time: { notBefore, before }`. `notBefore` accepts the input at that moment
  and after it; `before` accepts it only before that moment. Each bound is a
  fixed moment (seconds since 1970-01-01 UTC, or an ISO 8601 date-time with a
  zone) or `"${variables.name}"`, a `uint256` variable that holds seconds and is
  listed in `execution.initialize.data`. The transform turns the window into
  conditions on the block time, which the V1.1 engine reads when the input is
  submitted, directly or by permit. Refused when the agreement is transformed:
  a bound the SDK does not know, anything but exactly one variable reference
  in a bound that names a variable, a date-time without a zone or that does
  not exist, a moment outside 2001 to 2286, a stored date whose value at
  creation is not such a moment, and a window that could never be met (fixed
  bounds in the wrong order, or the same variable on both bounds). An engine
  from before time conditions, V1.0 included, does not enforce a window, and
  an SDK from before them ignores `time`: create such an agreement on a V1.1
  factory with this SDK. `transformInputs` takes an optional third argument,
  the names of the variables stored at creation; it is needed only when a bound
  names a variable. `agreements/delivery-deadline` is an example.
- **Checks and stored values on inputs.** An input can carry `checks`, a list
  of comparisons of one `uint256` field (`equalTo`, `lessThan`,
  `lessThanOrEqualTo`, `greaterThan`, `greaterThanOrEqualTo`) with a whole
  number or a stored `uint256` variable, optionally `plus` or `minus` a whole
  number, and `store`, the fields whose submitted value the agreement keeps.
  With them an agreement can count rounds and repeat one set of states.
  A checked or stored field must be required, and a check the SDK cannot read
  is refused. Also refused: a variable in a check that has no value before the
  check can run, a stored field of another type than the variable it replaces,
  an empty `store` list, and a value at creation for a checked or stored
  variable that is not a whole number written as digits. A check against a
  stored variable, with or without `plus` or `minus`, uses the engine's offset
  comparisons, so an engine from before them, V1.0 included, refuses to create
  the agreement. An SDK from before checks ignores `checks` and `store` and
  deploys the agreement with nothing checked and nothing stored: build such an
  agreement with this version or a later one.
  `agreements/counted-milestones` is an example.

### Limits

- **Actions cannot send native ETH.** A V1.1 agreement has no way to receive
  ETH, so the contracts refuse to create an agreement whose action carries a
  non-zero `value` (`ActionValueNotSupported`), and the SDK refuses to build
  one. Token transfers and other calls with no ETH value are unaffected.
- **`block.timestamp` is a reserved field name.** The engine reads the block
  time for a condition on that field, so an agreement cannot declare an input
  field or a stored variable with it (`ReservedFieldId`), and the SDK refuses
  to build one.
- **An action's target must be a deployed contract when its transition runs.**
  If the target address has no code, the input reverts with
  `ActionTargetHasNoCode` and the state does not move. The target may be
  deployed after the agreement is created.

### Dependencies

- `viem` moves from 2.43.2 to 2.57.20, which brings a patched `ws`. The pin is
  still exact.

### Deployments

The bundled deployment registry (`getDeploymentByChainId` and related helpers)
serves V1.1 deployments only:

| Network | Chain | Factory |
| --- | --- | --- |
| Base | 8453 | `0xdEF723D2821842C7e8221F2c79cC365cf294cB2B` |
| Linea | 59144 | `0x2Ed37Eea6a90E03130a37045486F850C775A90d3` |
| Linea Sepolia | 59141 | `0x21fa3A97d40c31E98352A06CdcD01687E2AA87c5` |
| Ethereum Sepolia | 11155111 | `0x7087953E8fbe85673fEe93e5c137A53fEDb8282f` |
| Base Sepolia | 84532 | `0x85b1494393f4a8451736f4CfaABe1c4f02161a27` |

Each record keeps the V1.0 pair it replaced under `legacy`.

**The lookups for Base and Linea return different factories than in 0.1.4.**
In 0.1.4 they returned the V1.0 factories. They now return the V1.1 factories
above, deployed on 2026-11-30. The V1.0 factories and the agreements created
through them stay on chain, but this client cannot drive a V1.0 factory with
permits, and a V1.0 engine does not enforce a time window. Code that still
needs a V1.0 address reads it from the record's `legacy` field. In the release
candidates (`0.2.0-rc.1`, `0.2.0-rc.2`) the lookups for these two networks
returned `null`.

**A network without a V1.1 deployment returns nothing.** Every lookup returns
`null` for it, and it is absent from `listDeployments` and
`getAllFactoryConfigs`. Every network in this release has a V1.1 deployment.
