import anvil from "./deployments/anvil.json";
import sepolia from "./deployments/sepolia.json";

export type NetworkDeployment = {
  chainId: number;
  deployBlockNumber: number;
  ticketNFT: `0x${string}`;
  resaleMarketplace: `0x${string}`;
};

export const deployments: Record<number, NetworkDeployment> = {
  [anvil.chainId]: anvil as NetworkDeployment,
  [sepolia.chainId]: sepolia as NetworkDeployment,
};

export function getDeployment(chainId: number | undefined) {
  return chainId === undefined ? undefined : deployments[chainId];
}
