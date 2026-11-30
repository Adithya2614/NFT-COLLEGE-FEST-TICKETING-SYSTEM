import { MarketplaceList } from "@/components/marketplace/marketplace-list";

export default function MarketplacePage() {
  return <main className="page-shell page-pad">
    <p className="eyebrow">PEER TO PEER RESALE</p>
    <h1 className="page-title">Marketplace</h1>
    <p className="page-intro">Browse active ticket listings. Payments use the exact listed price.</p>
    <MarketplaceList />
  </main>;
}
