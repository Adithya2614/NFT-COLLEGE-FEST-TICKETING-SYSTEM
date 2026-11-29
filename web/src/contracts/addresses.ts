import anvil from "./deployments/anvil.json";

export const contractAddresses = {
  chainId: anvil.chainId,
  ticketNFT: anvil.ticketNFT,
  resaleMarketplace: anvil.resaleMarketplace,
  deployBlockNumber: anvil.deployBlockNumber,
} as const;
