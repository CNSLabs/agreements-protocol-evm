// SPDX-License-Identifier: Apache-2.0
//
// The lookups serve only deployments of the contract version this SDK is the
// client for. The bundled registry holds no other version once every network
// is on V1.1, so the rule is checked here against a registry that does.

import { describe, it, expect, jest } from "@jest/globals";

const V11_FACTORY = "0x1111111111111111111111111111111111111111";
const V10_FACTORY = "0x2222222222222222222222222222222222222222";
const V20_FACTORY = "0x3333333333333333333333333333333333333333";
const REPLACED_FACTORY = "0x4444444444444444444444444444444444444444";

jest.mock("../src/generated/DeploymentsRegistry", () => ({
  DeploymentsRegistry: {
    deployments: {
      "901": {
        implementation: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        factory: "0x1111111111111111111111111111111111111111",
        chainId: "901",
        network: "current",
        deployedAt: "2026-11-30T00:00:00.000Z",
        deployer: "0xdddddddddddddddddddddddddddddddddddddddd",
        version: "1.1",
        legacy: {
          version: "1.0",
          implementation: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          factory: "0x4444444444444444444444444444444444444444",
          deployedAt: "2026-04-28T00:00:00.000Z",
          deployer: "0xdddddddddddddddddddddddddddddddddddddddd",
          deprecated: true,
        },
      },
      // A V1.0 record carries no version.
      "902": {
        implementation: "0xcccccccccccccccccccccccccccccccccccccccc",
        factory: "0x2222222222222222222222222222222222222222",
        chainId: "902",
        network: "older",
        deployedAt: "2026-04-28T00:00:00.000Z",
        deployer: "0xdddddddddddddddddddddddddddddddddddddddd",
      },
      "903": {
        implementation: "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
        factory: "0x3333333333333333333333333333333333333333",
        chainId: "903",
        network: "newer",
        deployedAt: "2027-01-01T00:00:00.000Z",
        deployer: "0xdddddddddddddddddddddddddddddddddddddddd",
        version: "2.0",
      },
    },
  },
}));

import {
  getDeploymentByChainId,
  getDeploymentByNetwork,
  getFactoryConfigByChainId,
  getFactoryConfigByNetwork,
  listDeployments,
  getAllFactoryConfigs,
} from "../src/deployments";

describe("the version rule of the deployment lookups", () => {
  it("serves the V1.1 deployment", () => {
    expect(getDeploymentByChainId(901)?.factory).toBe(V11_FACTORY);
    expect(getDeploymentByNetwork("CURRENT")?.factory).toBe(V11_FACTORY);
    expect(getFactoryConfigByChainId(901n)).toEqual({ factoryAddress: V11_FACTORY, chainId: 901 });
    expect(getFactoryConfigByNetwork("current")).toEqual({ factoryAddress: V11_FACTORY, chainId: 901 });
  });

  it.each([
    ["a V1.0 record, which has no version", 902, "older"],
    ["a record of a later version", 903, "newer"],
  ])("serves nothing for %s", (_label, chainId, network) => {
    expect(getDeploymentByChainId(chainId)).toBeNull();
    expect(getDeploymentByNetwork(network)).toBeNull();
    expect(getFactoryConfigByChainId(chainId)).toBeNull();
    expect(getFactoryConfigByNetwork(network)).toBeNull();
  });

  it("lists the V1.1 deployment alone, and never the factory it replaced", () => {
    expect(listDeployments().map((deployment) => deployment.chainId)).toEqual(["901"]);
    const served = getAllFactoryConfigs().map((config) => config.factoryAddress);
    expect(served).toEqual([V11_FACTORY]);
    expect(served).not.toContain(V10_FACTORY);
    expect(served).not.toContain(V20_FACTORY);
    expect(served).not.toContain(REPLACED_FACTORY);
  });
});
